import { describe, expect, it } from 'vitest';
import { ALIENS } from '../src/data/aliens';
import { CONTRACTS_BY_ID } from '../src/data/contracts';
import { STUN_MS } from '../src/data/environment';
import { EXCHANGE } from '../src/data/exchange';
import { ITEMS } from '../src/data/items';
import { RECIPES_BY_ID } from '../src/data/recipes';
import { RESEARCH_NOTES } from '../src/data/research';
import { REWARD_TABLES_BY_ID } from '../src/data/rewards';
import { defaultSave, type SaveData } from '../src/persistence/save';
import { claimPendingRewards, completeHunt, finalizeHunt, isContractUnlocked, registerPartBreak, registerSighting, startHunt } from '../src/systems/hunt';
import { hunterStats } from '../src/systems/stats';
import { validateContent } from '../src/systems/validateContent';

const gm = ALIENS.guttermaw;
const save = (...cleared: string[]): SaveData => ({
  ...defaultSave(),
  flags: ['tutorial.hexstalker.completed', 'cleared:HX-017', 'story.chapter_1.completed', ...cleared.map((c) => `cleared:${c}`)],
  clears: { 'HX-017': 1, ...Object.fromEntries(cleared.map((c) => [c, 1])) },
});

describe('Ch2.4 Guttermaw species', () => {
  it('is a large Broodkin with four parts, a gullet behind the jaw and five moves (spec: large 5-7)', () => {
    expect(gm).toMatchObject({ faction: 'Broodkin', classification: 'large', variant: 'normal', tier: 3 });
    expect(gm.parts.map((p) => p.id)).toEqual(['jaw', 'sac', 'claws', 'hide']);
    expect(gm.parts.find((p) => p.id === 'claws')!.breakKind).toBe('partSever');
    expect(Object.keys(gm.moves).sort()).toEqual(['burrow', 'charge', 'chomp', 'roar', 'slam']);
    expect(gm.weakZones).toEqual([expect.objectContaining({ id: 'gullet', exposedBy: 'jaw' })]);
    expect(validateContent()).toEqual([]);
  });

  it('every part disarms one move; the chomp always remains', () => {
    expect(gm.parts.flatMap((p) => p.onBreakDisableMoves).sort()).toEqual(['burrow', 'charge', 'roar', 'slam']);
  });

  it('arc hurts it badly, steam less; two retreats; shock traps hold it', () => {
    expect(gm.elements).toEqual({ arc: 1.5, thermal: 0.75 });
    expect(gm.retreatAt).toEqual([0.6, 0.3]);
    expect(gm.captureTraps).toEqual(['shock_trap']);
  });

  it('has research notes, an exchange catalogue with its organ at RL 5, and craftable gear', () => {
    expect(RESEARCH_NOTES.guttermaw.map((n) => n.rl)).toEqual([1, 2, 3, 4, 5]);
    expect(EXCHANGE.find((e) => e.itemId === 'maw_heart')).toMatchObject({ species: 'guttermaw', rl: 5, organ: true });
    const drops = new Set(CONTRACTS_BY_ID['GM-014'].rewardTableIds.flatMap((t) => REWARD_TABLES_BY_ID[t].rolls.map((r) => r.itemId)));
    for (const id of ['gutcrusher', 'maw_hauberk']) {
      for (const m of Object.keys(RECIPES_BY_ID[id].materials)) if (m !== 'guild_hammer') expect(drops.has(m), `${id} needs ${m}`).toBe(true);
    }
    expect(ITEMS.gutcrusher).toMatchObject({ slot: 'weapon', weaponClass: 'impact_hammer' });
    expect(ITEMS.gutcrusher.stats!.attack!).toBeGreaterThan(ITEMS.guild_hammer.stats!.attack!);
  });
});

describe('Ch2.4 bellow stun', () => {
  it('a bellow stuns for 1.2 s; the Maw Hauberk resists it', () => {
    expect(STUN_MS).toBe(1200);
    expect(hunterStats(defaultSave()).stunResist).toBe(false);
    const s = { ...defaultSave(), equipped: { ...defaultSave().equipped, body: 'maw_hauberk' } };
    expect(hunterStats(s)).toMatchObject({ stunResist: true, maxHp: 120 });
  });
});

describe('Ch2.4 contract GM-014', () => {
  const c = CONTRACTS_BY_ID['GM-014'];
  it('is the Warrens apex hunt: the Guild posts it after the Chapter 2 finale (Ch2.5)', () => {
    expect(c).toMatchObject({ zoneId: 'rust_warrens', targetAlienId: 'guttermaw', repeatable: true, threatTier: 3 });
    expect(c.lairSite).toEqual({ area: 'guttermaw_nest', point: 'den' });
    expect(isContractUnlocked(save(), c)).toBe(false);
    expect(isContractUnlocked(save('MB-011'), c)).toBe(false);
    expect(isContractUnlocked(save('MB-011', 'SM-013'), c)).toBe(false);
    const after = { ...save('MB-011', 'SM-013'), flags: [...save('MB-011', 'SM-013').flags, 'story.chapter_2.completed'] };
    expect(isContractUnlocked(after, c)).toBe(true);
  });

  it('a hunt pays out and counts toward Guttermaw research', () => {
    const base = save('MB-011', 'SM-013', 'ST-201');
    const started = startHunt({ ...base, flags: [...base.flags, 'story.chapter_2.completed'] }, 'GM-014', 'n1');
    registerSighting(started.hunt);
    registerPartBreak(started.hunt, 'claws');
    completeHunt(started.hunt, 150000, 'elimination');
    const s = claimPendingRewards(finalizeHunt(started.save, started.hunt));
    expect(s.clears['GM-014']).toBe(1);
    expect(s.inventory.digging_claw ?? 0).toBeGreaterThanOrEqual(2);
    expect(s.research.guttermaw.rlXp).toBeGreaterThan(0);
  });
});
