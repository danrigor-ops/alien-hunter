import { describe, expect, it } from 'vitest';
import { ALIENS } from '../src/data/aliens';
import { CONTRACTS_BY_ID } from '../src/data/contracts';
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

const im = ALIENS.ironmaw;
const save = (...flags: string[]): SaveData => ({
  ...defaultSave(),
  flags: ['tutorial.hexstalker.completed', 'cleared:HX-017', 'story.chapter_1.completed', ...flags],
  clears: { 'HX-017': 1 },
});

describe('Ch3.2 Ironmaw species', () => {
  it('is a large Broodkin with four parts, a core behind the shell and five moves (spec: large 5-7)', () => {
    expect(im).toMatchObject({ faction: 'Broodkin', classification: 'large', variant: 'normal', tier: 4 });
    expect(im.parts.map((p) => p.id)).toEqual(['mandibles', 'ram', 'legs', 'shell']);
    expect(Object.keys(im.moves).sort()).toEqual(['charge', 'crush', 'roll', 'spit', 'stomp']);
    expect(im.weakZones).toEqual([expect.objectContaining({ id: 'core', exposedBy: 'shell' })]);
    expect(validateContent()).toEqual([]);
  });

  it('every part disarms one move; the mandible crush always remains', () => {
    expect(im.parts.flatMap((p) => p.onBreakDisableMoves).sort()).toEqual(['charge', 'roll', 'spit', 'stomp']);
  });

  it('arc hurts it more, heat less; two retreats; gravity snares hold it', () => {
    expect(im.elements).toEqual({ arc: 1.25, thermal: 0.75 });
    expect(im.retreatAt).toEqual([0.6, 0.3]);
    expect(im.captureTraps).toEqual(['gravity_snare']);
  });

  it('has research notes, an exchange catalogue with its organ at RL 5, and craftable gear', () => {
    expect(RESEARCH_NOTES.ironmaw.map((n) => n.rl)).toEqual([1, 2, 3, 4, 5]);
    expect(EXCHANGE.find((e) => e.itemId === 'furnace_core')).toMatchObject({ species: 'ironmaw', rl: 5, organ: true });
    const drops = new Set(CONTRACTS_BY_ID['IM-015'].rewardTableIds.flatMap((t) => REWARD_TABLES_BY_ID[t].rolls.map((r) => r.itemId)));
    for (const id of ['siegebreaker', 'ironclad_carapace']) {
      for (const m of Object.keys(RECIPES_BY_ID[id].materials)) if (m !== 'gutcrusher') expect(drops.has(m), `${id} needs ${m}`).toBe(true);
    }
    expect(ITEMS.siegebreaker).toMatchObject({ slot: 'weapon', weaponClass: 'impact_hammer' });
    expect(ITEMS.siegebreaker.stats!.attack!).toBeGreaterThan(ITEMS.gutcrusher.stats!.attack!);
    expect(RECIPES_BY_ID.siegebreaker.materials.gutcrusher).toBe(1);
  });
});

describe('Ch3.2 heavy armor', () => {
  it('the Ironclad Carapace is steadfast heavy armor', () => {
    expect(hunterStats(defaultSave()).steadfast).toBe(false);
    const s = { ...defaultSave(), equipped: { ...defaultSave().equipped, body: 'ironclad_carapace' } };
    const st = hunterStats(s);
    expect(st.steadfast).toBe(true);
    expect(st.maxHp).toBe(125);
    expect(ITEMS.ironclad_carapace.stats!.defense!).toBeGreaterThan(ITEMS.maw_hauberk.stats!.defense!);
  });
});

describe('Ch3.2 contract IM-015', () => {
  const c = CONTRACTS_BY_ID['IM-015'];
  it('hunts the Ironmaw in The Spill, opening with the region after Chapter 2', () => {
    expect(c).toMatchObject({ zoneId: 'the_spill', targetAlienId: 'ironmaw', repeatable: true, threatTier: 4, recommendedHr: 7 });
    expect(c.lairSite).toEqual({ area: 'magnet_crane_field', point: 'den' });
    for (const s of [...c.trackSites!, c.lairSite!]) expect(REGIONS.the_spill.areas[s.area].build().points[s.point]).toBeTruthy();
    expect(isContractUnlocked(save(), c)).toBe(false);
    expect(isContractUnlocked(save('story.chapter_2.completed'), c)).toBe(true);
  });

  it('a hunt pays out and counts toward Ironmaw research', () => {
    const started = startHunt(save('story.chapter_2.completed'), 'IM-015', 'n1');
    registerSighting(started.hunt);
    registerPartBreak(started.hunt, 'ram');
    completeHunt(started.hunt, 150000, 'elimination');
    const s = claimPendingRewards(finalizeHunt(started.save, started.hunt));
    expect(s.clears['IM-015']).toBe(1);
    expect(s.inventory.ram_plate ?? 0).toBeGreaterThanOrEqual(2);
    expect(s.research.ironmaw.rlXp).toBeGreaterThan(0);
  });
});
