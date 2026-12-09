import { describe, expect, it } from 'vitest';
import { HEXSTALKER } from '../src/data/aliens';
import { CONTRACTS } from '../src/data/contracts';
import { RECIPES_BY_ID } from '../src/data/recipes';
import { REWARD_TABLES_BY_ID } from '../src/data/rewards';
import { defaultSave } from '../src/persistence/save';
import { applyHit, createAlienState, isZoneExposed, shouldRetreat } from '../src/systems/alienState';
import { defenseFactor, incomingDamage, physicalDamage, physicalRaw } from '../src/systems/combat';
import { checkRecipe, craft } from '../src/systems/crafting';
import { completeHunt, failHunt, registerPartBreak, resolveRewards, startHunt } from '../src/systems/hunt';
import { hunterStats } from '../src/systems/stats';

describe('Spec 01 hit formula', () => {
  it('matches the worked example: 150 x 0.6 x 1.25 x 100/150 = 75', () => {
    expect(physicalDamage({ attack: 150, moveCoef: 0.6, zoneMult: 1.25, defense: 50 })).toBe(75);
  });
  it('crits multiply by 1.25 and round once', () => {
    expect(physicalRaw({ attack: 150, moveCoef: 0.6, zoneMult: 1.25, defense: 50, crit: true })).toBeCloseTo(93.75);
    expect(physicalDamage({ attack: 150, moveCoef: 0.6, zoneMult: 1.25, defense: 50, crit: true })).toBe(94);
  });
  it('negative defense is treated as zero', () => {
    expect(defenseFactor(-40)).toBe(1);
  });
  it('armor reduces incoming damage but never below 1', () => {
    expect(incomingDamage(20, 0)).toBe(20);
    expect(incomingDamage(20, 25)).toBe(16);
    expect(incomingDamage(1, 1000)).toBe(1);
  });
  it('main HP is rounded once, after the zone multiplier', () => {
    const st = createAlienState(HEXSTALKER);
    const out = applyHit(HEXSTALKER, st, 'crest', 10.4); // 10.4 x 1.25 = 13.0
    expect(out.mainDamage).toBe(13);
    expect(out.partDamage).toBe(10);
  });
});

describe('Hexstalker anatomy (Spec 01)', () => {
  const part = (id: string) => HEXSTALKER.parts.find((p) => p.id === id)!;
  it('has crest 180, left and right scythes 240 each, rear plating 300', () => {
    expect(part('crest').maxHp).toBe(180);
    expect(part('scythe_l').maxHp).toBe(240);
    expect(part('scythe_r').maxHp).toBe(240);
    expect(part('plating').maxHp).toBe(300);
  });
  it('each scythe disables only its own attack, and a fallback attack remains', () => {
    expect(part('scythe_l').onBreakDisableMoves).toEqual(['slashL']);
    expect(part('scythe_r').onBreakDisableMoves).toEqual(['slashR']);
    expect(HEXSTALKER.moves.weakSlash).toBeDefined();
  });
  it('crest break disables cloak and pulse', () => {
    expect(part('crest').onBreakDisableMoves).toEqual(expect.arrayContaining(['cloak', 'crestPulse']));
  });
  it('the neural cluster only counts as a weak spot once the plating breaks', () => {
    const st = createAlienState(HEXSTALKER);
    expect(isZoneExposed(HEXSTALKER, st, 'neural')).toBe(false);
    expect(applyHit(HEXSTALKER, st, 'neural', 20).mainDamage).toBe(20);
    let guard = 0;
    while (!st.parts.plating.broken && guard++ < 100) applyHit(HEXSTALKER, st, 'plating', 30);
    expect(isZoneExposed(HEXSTALKER, st, 'neural')).toBe(true);
    expect(applyHit(HEXSTALKER, st, 'neural', 20).mainDamage).toBe(30);
  });
  it('a part breaks exactly once', () => {
    const st = createAlienState(HEXSTALKER);
    let breaks = 0;
    for (let i = 0; i < 40; i++) if (applyHit(HEXSTALKER, st, 'scythe_r', 30).brokePart) breaks++;
    expect(breaks).toBe(1);
  });
});

describe('limited retreat', () => {
  it('retreats once at 40% and never again', () => {
    expect(HEXSTALKER.retreatAt).toEqual([0.4]);
    expect(shouldRetreat(HEXSTALKER, 0, 0.5)).toBe(false);
    expect(shouldRetreat(HEXSTALKER, 0, 0.39)).toBe(true);
    for (const f of [0.39, 0.2, 0.05]) expect(shouldRetreat(HEXSTALKER, 1, f)).toBe(false);
  });
  it('a dead target does not retreat', () => {
    expect(shouldRetreat(HEXSTALKER, 0, 0)).toBe(false);
  });
});

describe('Spec 02 Hexstalker rewards', () => {
  it('HX-017 uses the new tables and no legacy ones', () => {
    const hx = CONTRACTS.find((c) => c.id === 'HX-017')!;
    for (const id of hx.rewardTableIds) expect(REWARD_TABLES_BY_ID[id].legacy).toBeFalsy();
    for (const p of HEXSTALKER.parts) expect(hx.rewardTableIds).toContain(p.rewardTableId);
  });
  it('a successful hunt earns completion and elimination, never capture', () => {
    const { hunt } = startHunt(defaultSave(), 'HX-017', 'x');
    completeHunt(hunt, 1);
    expect(hunt.opportunities).toContain('completion');
    expect(hunt.opportunities).toContain('elimination');
    expect(hunt.opportunities).not.toContain('capture');
  });
  it('a failed hunt earns nothing, even after part breaks', () => {
    const { hunt } = startHunt(defaultSave(), 'HX-017', 'y');
    registerPartBreak(hunt, 'crest');
    registerPartBreak(hunt, 'plating');
    failHunt(hunt, 1);
    expect(resolveRewards(hunt)).toEqual({ items: {}, credits: 0, opportunities: [] });
  });
  it('rare drops are tagged as bonus rolls, guaranteed drops are not', () => {
    for (const t of ['hx2_completion', 'hx2_crest_break', 'hx2_scythe_l_sever', 'hx2_plating_break']) {
      for (const r of REWARD_TABLES_BY_ID[t].rolls) expect(!!r.bonus).toBe(r.chance < 1);
    }
  });
});

describe('T3 Phase Blade (Spec 02)', () => {
  const r = RECIPES_BY_ID.hex_phase_blade_t3;
  const ready = () => ({
    ...defaultSave(),
    credits: 6000,
    inventory: { ...defaultSave().inventory, talon_edge: 1, hex_chitin: 8, razor_talon: 3, scythe_shard: 2, phase_lens: 1 },
    equipped: { ...defaultSave().equipped, weapon: 'talon_edge' },
  });
  it('needs no Neural Core', () => {
    expect(r.materials.neural_core).toBeUndefined();
  });
  it('upgrades the equipped MK-II blade: it is used up and the Phase Blade takes its slot', () => {
    const res = craft(ready(), r);
    expect(res.crafted).toBe(true);
    expect(res.save.inventory.talon_edge).toBe(0);
    expect(res.save.inventory.hex_phase_blade).toBe(1);
    expect(res.save.equipped.weapon).toBe('hex_phase_blade');
    expect(res.save.credits).toBe(0);
    for (const k of ['hex_chitin', 'razor_talon', 'scythe_shard', 'phase_lens']) expect(res.save.inventory[k]).toBe(0);
    expect(hunterStats(res.save).attack).toBe(42);
  });
  it('cannot craft without the MK-II blade', () => {
    const s = ready();
    s.inventory.talon_edge = 0;
    s.equipped.weapon = 'salvage_blade';
    expect(checkRecipe(s, r).ok).toBe(false);
    expect(craft(s, r).save).toBe(s);
  });
  it('the old recipe is still craftable for players who farmed for it', () => {
    const old = RECIPES_BY_ID.hex_phase_blade;
    expect(old.legacy).toBe(true);
    expect(old.outputItemId).toBe('hex_phase_blade');
  });
});
