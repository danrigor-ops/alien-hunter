import { describe, expect, it } from 'vitest';
import { ALIENS } from '../src/data/aliens';
import { CONTRACTS_BY_ID } from '../src/data/contracts';
import { SPORED_MS, SPORED_REGEN, STATUS_GUARD_MULT } from '../src/data/environment';
import { EXCHANGE } from '../src/data/exchange';
import { ITEMS } from '../src/data/items';
import { RECIPES_BY_ID } from '../src/data/recipes';
import { RESEARCH_NOTES } from '../src/data/research';
import { REWARD_TABLES_BY_ID } from '../src/data/rewards';
import { defaultSave, type SaveData } from '../src/persistence/save';
import { claimPendingRewards, completeHunt, finalizeHunt, isContractUnlocked, registerPartBreak, registerSighting, startHunt } from '../src/systems/hunt';
import { hunterStats } from '../src/systems/stats';
import { validateContent } from '../src/systems/validateContent';

const sm = ALIENS.sporemother;
const afterCh1 = (): SaveData => ({
  ...defaultSave(),
  flags: ['tutorial.hexstalker.completed', 'cleared:HX-017', 'story.chapter_1.completed'],
  clears: { 'HX-017': 1 },
});

describe('Ch2.3 Sporemother species', () => {
  it('is a large Veilborn with four parts, a heart behind the veil and six moves (spec: large 5-7)', () => {
    expect(sm).toMatchObject({ faction: 'Veilborn', classification: 'large', variant: 'normal', tier: 3 });
    expect(sm.parts.map((p) => p.id)).toEqual(['crown', 'pods', 'tendrils', 'veil']);
    expect(sm.parts.find((p) => p.id === 'tendrils')!.breakKind).toBe('partSever');
    expect(Object.keys(sm.moves)).toHaveLength(6);
    expect(sm.weakZones).toEqual([expect.objectContaining({ id: 'heart', exposedBy: 'veil' })]);
    expect(validateContent()).toEqual([]);
  });

  it('every part disarms one move; the bite and root spears always remain', () => {
    const disabled = sm.parts.flatMap((p) => p.onBreakDisableMoves).sort();
    expect(disabled).toEqual(['burst', 'mines', 'sweep', 'veilStep']);
  });

  it('as a large species it can break off twice (spec: up to two)', () => {
    expect(sm.retreatAt).toEqual([0.55, 0.25]);
    expect(sm.captureTraps).toEqual(['gravity_snare']);
  });

  it('has research notes, an exchange catalogue with its organ at RL 5, and craftable gear', () => {
    expect(RESEARCH_NOTES.sporemother.map((n) => n.rl)).toEqual([1, 2, 3, 4, 5]);
    expect(EXCHANGE.find((e) => e.itemId === 'mycelial_heart')).toMatchObject({ species: 'sporemother', rl: 5, organ: true });
    const drops = new Set(CONTRACTS_BY_ID['SM-013'].rewardTableIds.flatMap((t) => REWARD_TABLES_BY_ID[t].rolls.map((r) => r.itemId)));
    for (const id of ['brood_caster', 'sporeveil_hood']) {
      for (const m of Object.keys(RECIPES_BY_ID[id].materials)) if (m !== 'mire_caster') expect(drops.has(m), `${id} needs ${m}`).toBe(true);
    }
    // The MK-III caster builds on the Mirebelcher's MK-II.
    expect(RECIPES_BY_ID.brood_caster.materials.mire_caster).toBe(1);
    expect(ITEMS.brood_caster.stats!.attack!).toBeGreaterThan(ITEMS.mire_caster.stats!.attack!);
  });
});

describe('Ch2.3 spores and the status guard', () => {
  it('spored stamina recovers at about a third of its rate, for five seconds', () => {
    expect(SPORED_REGEN).toBeCloseTo(0.35);
    expect(SPORED_MS).toBe(5000);
  });

  it('the Sporeveil Hood halves statuses; it does not grant corrosion immunity', () => {
    expect(STATUS_GUARD_MULT).toBe(0.5);
    const s = { ...defaultSave(), equipped: { ...defaultSave().equipped, head: 'sporeveil_hood' } };
    const st = hunterStats(s);
    expect(st.statusGuard).toBe(true);
    expect(st.corrosionResist).toBe(false);
  });
});

describe('Ch2.3 contract SM-013', () => {
  const c = CONTRACTS_BY_ID['SM-013'];
  it('is a repeatable tier 3 Guild hunt with its lair in the Spore Nursery, open after Chapter 1', () => {
    expect(c).toMatchObject({ zoneId: 'rust_warrens', targetAlienId: 'sporemother', repeatable: true, threatTier: 3 });
    expect(c.lairSite).toEqual({ area: 'spore_nursery', point: 'den' });
    expect(isContractUnlocked(defaultSave(), c)).toBe(false);
    expect(isContractUnlocked(afterCh1(), c)).toBe(true);
  });

  it('a hunt pays out and counts toward Sporemother research', () => {
    const started = startHunt(afterCh1(), 'SM-013', 'n1');
    registerSighting(started.hunt);
    registerPartBreak(started.hunt, 'tendrils');
    completeHunt(started.hunt, 120000, 'elimination');
    const s = claimPendingRewards(finalizeHunt(started.save, started.hunt));
    expect(s.clears['SM-013']).toBe(1);
    expect(s.inventory.tendril_fiber ?? 0).toBeGreaterThanOrEqual(2);
    expect(s.research.sporemother.rlXp).toBeGreaterThan(0);
  });
});
