import { describe, expect, it } from 'vitest';
import { ALIENS } from '../src/data/aliens';
import { CONTRACTS_BY_ID } from '../src/data/contracts';
import { BURN_DAMAGE, BURN_MS, BURN_TICK_MS } from '../src/data/environment';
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

const ac = ALIENS.ashcrawler;
const save = (...flags: string[]): SaveData => ({
  ...defaultSave(),
  flags: ['tutorial.hexstalker.completed', 'cleared:HX-017', 'story.chapter_1.completed', ...flags],
  clears: { 'HX-017': 1 },
});

describe('Ch3.3 Ashcrawler species', () => {
  it('is a medium Veilborn with three parts, an ember heart behind the vents and five moves (spec: medium 4-5)', () => {
    expect(ac).toMatchObject({ faction: 'Veilborn', classification: 'medium', variant: 'normal', tier: 3 });
    expect(ac.parts.map((p) => p.id)).toEqual(['glands', 'vents', 'tail']);
    expect(ac.parts.find((p) => p.id === 'tail')!.breakKind).toBe('partSever');
    expect(Object.keys(ac.moves).sort()).toEqual(['claw', 'dash', 'lash', 'spit', 'veil']);
    expect(ac.weakZones).toEqual([expect.objectContaining({ id: 'ember', exposedBy: 'vents' })]);
    expect(validateContent()).toEqual([]);
  });

  it('every part disarms one move; the claw and the dash always remain', () => {
    expect(ac.parts.flatMap((p) => p.onBreakDisableMoves).sort()).toEqual(['lash', 'spit', 'veil']);
  });

  it('arc hurts it more, heat barely; one retreat; shock traps hold it', () => {
    expect(ac.elements).toEqual({ arc: 1.25, thermal: 0.5 });
    expect(ac.retreatAt).toEqual([0.4]);
    expect(ac.captureTraps).toEqual(['shock_trap']);
  });

  it('has research notes, an exchange catalogue with its organ at RL 5, and craftable gear', () => {
    expect(RESEARCH_NOTES.ashcrawler.map((n) => n.rl)).toEqual([1, 2, 3, 4, 5]);
    expect(EXCHANGE.find((e) => e.itemId === 'ember_heart')).toMatchObject({ species: 'ashcrawler', rl: 5, organ: true });
    const drops = new Set(CONTRACTS_BY_ID['AC-016'].rewardTableIds.flatMap((t) => REWARD_TABLES_BY_ID[t].rolls.map((r) => r.itemId)));
    for (const id of ['cinder_rifle', 'ashweave_gauntlets']) {
      for (const m of Object.keys(RECIPES_BY_ID[id].materials)) if (m !== 'wraith_rifle') expect(drops.has(m), `${id} needs ${m}`).toBe(true);
    }
    expect(ITEMS.cinder_rifle).toMatchObject({ slot: 'weapon', weaponClass: 'rail_rifle' });
    expect(ITEMS.cinder_rifle.stats!.attack!).toBeGreaterThan(ITEMS.wraith_rifle.stats!.attack!);
  });
});

describe('Ch3.3 Burning', () => {
  it('burns 3 every 0.8 s for 4 s; the Ashweave Gauntlets stop it catching', () => {
    expect([BURN_MS, BURN_TICK_MS, BURN_DAMAGE]).toEqual([4000, 800, 3]);
    expect(hunterStats(defaultSave()).burnResist).toBe(false);
    const s = { ...defaultSave(), equipped: { ...defaultSave().equipped, arms: 'ashweave_gauntlets' } };
    expect(hunterStats(s).burnResist).toBe(true);
  });
});

describe('Ch3.3 contract AC-016', () => {
  const c = CONTRACTS_BY_ID['AC-016'];
  it('hunts the Ashcrawler in the Smelter Yard, opening after Chapter 2', () => {
    expect(c).toMatchObject({ zoneId: 'the_spill', targetAlienId: 'ashcrawler', repeatable: true, recommendedHr: 8 });
    expect(c.lairSite).toEqual({ area: 'smelter_yard', point: 'den' });
    for (const s of [...c.trackSites!, c.lairSite!]) expect(REGIONS.the_spill.areas[s.area].build().points[s.point]).toBeTruthy();
    expect(isContractUnlocked(save(), c)).toBe(false);
    expect(isContractUnlocked(save('story.chapter_2.completed'), c)).toBe(true);
  });

  it('a hunt pays out and counts toward Ashcrawler research', () => {
    const started = startHunt(save('story.chapter_2.completed'), 'AC-016', 'n1');
    registerSighting(started.hunt);
    registerPartBreak(started.hunt, 'vents');
    completeHunt(started.hunt, 120000, 'elimination');
    const s = claimPendingRewards(finalizeHunt(started.save, started.hunt));
    expect(s.clears['AC-016']).toBe(1);
    expect(s.inventory.vent_chimney ?? 0).toBeGreaterThanOrEqual(2);
    expect(s.research.ashcrawler.rlXp).toBeGreaterThan(0);
  });
});
