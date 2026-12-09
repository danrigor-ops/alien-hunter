import { describe, expect, it } from 'vitest';
import { ALIENS } from '../src/data/aliens';
import { CONTRACTS_BY_ID } from '../src/data/contracts';
import { CORRODE_MULT, corrodedDamage } from '../src/data/environment';
import { EXCHANGE } from '../src/data/exchange';
import { ITEMS } from '../src/data/items';
import { RECIPES_BY_ID } from '../src/data/recipes';
import { RESEARCH_NOTES } from '../src/data/research';
import { REWARD_TABLES_BY_ID } from '../src/data/rewards';
import { REGIONS } from '../src/data/regions';
import { defaultSave, type SaveData } from '../src/persistence/save';
import { claimPendingRewards, completeHunt, finalizeHunt, isContractUnlocked, registerPartBreak, registerSighting, startHunt } from '../src/systems/hunt';
import { hunterStats } from '../src/systems/stats';
import { validateContent } from '../src/systems/validateContent';

const mb = ALIENS.mirebelcher;
const afterCh1 = (): SaveData => ({
  ...defaultSave(),
  flags: ['tutorial.hexstalker.completed', 'cleared:HX-017', 'story.chapter_1.completed'],
  clears: { 'HX-017': 1 },
});

describe('Ch2.2 Mirebelcher species', () => {
  it('is a medium Broodkin with three parts, a soft gut under the shell and five moves (spec: medium 4-5)', () => {
    expect(mb).toMatchObject({ faction: 'Broodkin', classification: 'medium', variant: 'normal', tier: 2 });
    expect(mb.parts.map((p) => p.id)).toEqual(['sacs', 'throat', 'shell']);
    expect(Object.keys(mb.moves).sort()).toEqual(['flop', 'lash', 'mortar', 'roll', 'spray']);
    expect(mb.weakZones).toEqual([expect.objectContaining({ id: 'gut', exposedBy: 'shell' })]);
    expect(validateContent()).toEqual([]);
  });

  it('every break disarms one ranged or rolling attack; the close-range lash and flop remain', () => {
    const disabled = mb.parts.flatMap((p) => p.onBreakDisableMoves).sort();
    expect(disabled).toEqual(['mortar', 'roll', 'spray']);
  });

  it('scalds in steam and shrugs off arc; can be held in a shock trap', () => {
    expect(mb.elements).toEqual({ arc: 0.75, thermal: 1.5 });
    expect(mb.captureTraps).toEqual(['shock_trap']);
  });

  it('has research notes, an exchange catalogue with its organ at RL 5, and craftable signature gear', () => {
    expect(RESEARCH_NOTES.mirebelcher.map((n) => n.rl)).toEqual([1, 2, 3, 4, 5]);
    expect(EXCHANGE.find((e) => e.itemId === 'mire_pearl')).toMatchObject({ species: 'mirebelcher', rl: 5, organ: true });
    const drops = new Set(CONTRACTS_BY_ID['MB-011'].rewardTableIds.flatMap((t) => REWARD_TABLES_BY_ID[t].rolls.map((r) => r.itemId)));
    for (const id of ['mire_caster', 'mire_waders']) {
      for (const m of Object.keys(RECIPES_BY_ID[id].materials)) if (m !== 'salvage_caster') expect(drops.has(m), `${id} needs ${m}`).toBe(true);
    }
    expect(ITEMS.mire_caster).toMatchObject({ slot: 'weapon', weaponClass: 'bio_caster' });
  });
});

describe('Ch2.2 corrosion', () => {
  it('a corroded hunter takes a third more from each hit', () => {
    expect(CORRODE_MULT).toBeCloseTo(1.33);
    expect(corrodedDamage(12, false)).toBe(12);
    expect(corrodedDamage(12, true)).toBe(16);
  });

  it('Mire Waders give corrosion resistance; Guild gear does not', () => {
    expect(hunterStats(defaultSave()).corrosionResist).toBe(false);
    const s = { ...defaultSave(), inventory: { ...defaultSave().inventory, mire_waders: 1 } };
    expect(hunterStats({ ...s, equipped: { ...s.equipped, legs: 'mire_waders' } }).corrosionResist).toBe(true);
  });
});

describe('Ch2.2 contract MB-011', () => {
  const c = CONTRACTS_BY_ID['MB-011'];
  it('is a repeatable Guild hunt in the Rust Warrens, lair in the Drainage Canal, open after Chapter 1', () => {
    expect(c).toMatchObject({ zoneId: 'rust_warrens', targetAlienId: 'mirebelcher', repeatable: true });
    expect(c.lairSite).toEqual({ area: 'drainage_canal', point: 'den' });
    expect(REGIONS.rust_warrens.areas[c.lairSite!.area]).toBeTruthy();
    expect(isContractUnlocked(defaultSave(), c)).toBe(false);
    expect(isContractUnlocked(afterCh1(), c)).toBe(true);
  });

  it('a hunt pays out and counts toward Mirebelcher research', () => {
    const started = startHunt(afterCh1(), 'MB-011', 'n1');
    registerSighting(started.hunt);
    registerPartBreak(started.hunt, 'sacs');
    completeHunt(started.hunt, 90000, 'elimination');
    const s = claimPendingRewards(finalizeHunt(started.save, started.hunt));
    expect(s.clears['MB-011']).toBe(1);
    expect(s.inventory.acid_sac ?? 0).toBeGreaterThanOrEqual(2);
    expect(s.research.mirebelcher.rlXp).toBeGreaterThan(0);
  });
});
