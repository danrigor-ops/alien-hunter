import { describe, expect, it } from 'vitest';
import { ALIENS, GLASSWRAITH, RIFTHOUND } from '../src/data/aliens';
import { CONTRACTS_BY_ID } from '../src/data/contracts';
import { RECIPES_BY_ID } from '../src/data/recipes';
import { REWARD_TABLES_BY_ID } from '../src/data/rewards';
import { defaultSave, FLAGS } from '../src/persistence/save';
import { applyHit, createAlienState, shouldRetreat } from '../src/systems/alienState';
import { craft } from '../src/systems/crafting';
import { completeHunt, finalizeHunt, isContractUnlocked, registerPartBreak, startHunt } from '../src/systems/hunt';
import { hunterStats } from '../src/systems/stats';
import { rollTable } from '../src/systems/loot';
import { mulberry32 } from '../src/systems/rng';

const NEW = [
  { def: RIFTHOUND, contract: 'RF-002', origin: 'Broodkin' },
  { def: GLASSWRAITH, contract: 'GW-004', origin: 'Veilborn' },
];

describe('one alien per origin', () => {
  it('Synthera, Broodkin and Veilborn are all represented', () => {
    const origins = new Set(Object.values(ALIENS).map((a) => a.faction));
    expect([...origins].sort()).toEqual(['Broodkin', 'Synthera', 'Veilborn']);
  });
  for (const { def, contract, origin } of NEW) {
    describe(def.species, () => {
      const c = CONTRACTS_BY_ID[contract];
      it(`is ${origin}, medium, with 3-5 attacks (Spec 04)`, () => {
        expect(def.faction).toBe(origin);
        expect(def.classification).toBe('medium');
        const attacks = Object.values(def.moves).filter((m) => m.damage > 0);
        expect(attacks.length).toBeGreaterThanOrEqual(3);
        expect(attacks.length).toBeLessThanOrEqual(5);
      });
      it('every part has a reward table on its contract, and a move it disables that exists', () => {
        for (const p of def.parts) {
          expect(c.rewardTableIds).toContain(p.rewardTableId);
          for (const m of p.onBreakDisableMoves) expect(def.moves[m]).toBeDefined();
        }
      });
      it('every part break pays a guaranteed fragment plus a tagged bonus roll', () => {
        for (const p of def.parts) {
          const t = REWARD_TABLES_BY_ID[p.rewardTableId];
          expect(t.rolls.some((r) => r.chance === 1)).toBe(true);
          for (const r of t.rolls) expect(!!r.bonus).toBe(r.chance < 1);
          for (let i = 0; i < 50; i++) expect(Object.keys(rollTable(t, mulberry32(i))).length).toBeGreaterThan(0);
        }
      });
      it('a part breaks once, and its opportunity is earned once', () => {
        const st = createAlienState(def);
        const p = def.parts[0];
        let breaks = 0;
        for (let i = 0; i < 40; i++) if (applyHit(def, st, p.id, 30).brokePart) breaks++;
        expect(breaks).toBe(1);
        const { hunt } = startHunt({ ...defaultSave(), flags: [FLAGS.hexTutorialDone] }, contract, 'p');
        expect(registerPartBreak(hunt, p.id)).toBe(true);
        expect(registerPartBreak(hunt, p.id)).toBe(false);
      });
      it('retreats at most once', () => {
        expect(def.retreatAt).toHaveLength(1);
        expect(shouldRetreat(def, 1, 0.1)).toBe(false);
      });
      it('unlocks only after the Hexstalker tutorial is cleared', () => {
        expect(isContractUnlocked(defaultSave(), c)).toBe(false);
        expect(() => startHunt(defaultSave(), contract, 'x')).toThrow();
        const { save, hunt } = startHunt(defaultSave(), 'HX-017', 'h');
        completeHunt(hunt, 1);
        const after = finalizeHunt(save, hunt);
        expect(isContractUnlocked(after, c)).toBe(true);
      });
      it('has two track texts for the arena tracks', () => {
        expect(c.tracks).toHaveLength(2);
        expect(c.tutorialTracks).toBeFalsy();
      });
    });
  }
});

describe('new recipes', () => {
  it('Riftfang Coat consumes exactly its materials', () => {
    const s = { ...defaultSave(), credits: 1500, inventory: { ...defaultSave().inventory, rift_hide: 6, rift_fang: 2, rift_sinew: 2 } };
    const r = craft(s, RECIPES_BY_ID.riftfang_coat);
    expect(r.crafted).toBe(true);
    expect(r.save.credits).toBe(0);
    expect(r.save.inventory.riftfang_coat).toBe(1);
    for (const k of ['rift_hide', 'rift_fang', 'rift_sinew']) expect(r.save.inventory[k]).toBe(0);
  });
  it('the Prism Visor lets the hunter see through decoys', () => {
    const s = { ...defaultSave(), credits: 1800, inventory: { ...defaultSave().inventory, glass_shard: 4, prism_fragment: 3, mirror_fin: 1 } };
    const r = craft(s, RECIPES_BY_ID.prism_visor);
    expect(r.crafted).toBe(true);
    const worn = { ...r.save, equipped: { ...r.save.equipped, head: 'prism_visor' } };
    expect(hunterStats(worn).revealDecoys).toBe(true);
    expect(hunterStats(r.save).revealDecoys).toBe(false);
  });
});
