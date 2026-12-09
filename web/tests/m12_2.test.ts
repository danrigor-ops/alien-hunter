import { describe, expect, it } from 'vitest';
import { ALIENS } from '../src/data/aliens';
import { CONTRACTS, CONTRACTS_BY_ID } from '../src/data/contracts';
import { REWARD_TABLES_BY_ID } from '../src/data/rewards';
import { RECIPES_BY_ID } from '../src/data/recipes';
import { EXCHANGE } from '../src/data/exchange';
import { RESEARCH_NOTES } from '../src/data/research';
import { chapterFlag, CUTSCENES } from '../src/data/story';
import { defaultSave, type SaveData } from '../src/persistence/save';
import { completeHunt, finalizeHunt, isContractUnlocked, registerSighting, startHunt, storyMissionDone } from '../src/systems/hunt';
import { activeStep, advanceStory, choose, talkTo } from '../src/systems/story';
import { validateContent } from '../src/systems/validateContent';

const cleared = (s: SaveData, ...ids: string[]): SaveData => ({
  ...s,
  clears: { ...s.clears, ...Object.fromEntries(ids.map((id) => [id, 1])) },
  flags: [...s.flags, 'tutorial.hexstalker.completed', ...ids.map((id) => `cleared:${id}`)],
});

/** A save standing at the Chapter 1 finale briefing, having made the relay choice. */
function atVoss(choice: 'guild' | 'circuit'): SaveData {
  let s = advanceStory(cleared(defaultSave(), 'HX-017', 'RF-002', 'GW-004')).save;
  s = talkTo(s, 'mara')!.save;
  s = talkTo(s, 'sera')!.save;
  s = talkTo(s, 'nyx')!.save;
  return choose(s, 'ch1_relay', choice);
}

/** Plays a real hunt of a contract through settlement. */
function hunt(s: SaveData, id: string): SaveData {
  const started = startHunt(s, id, 'n1');
  registerSighting(started.hunt);
  completeHunt(started.hunt, 90000, 'elimination');
  return finalizeHunt(started.save, started.hunt);
}

describe('M12.2 Voltshrike', () => {
  const vs = ALIENS.voltshrike;
  it('is a large Synthera species with four parts, a weak zone and 6 moves (spec: large 5-7)', () => {
    expect(vs).toMatchObject({ faction: 'Synthera', classification: 'large', variant: 'normal' });
    expect(vs.parts.map((p) => p.id)).toEqual(['crest', 'wings', 'talons', 'capacitor']);
    expect(Object.keys(vs.moves)).toHaveLength(6);
    expect(vs.weakZones).toEqual([expect.objectContaining({ id: 'core', exposedBy: 'capacitor' })]);
    expect(validateContent()).toEqual([]);
  });

  it('every part break disarms one attack, and the close-range peck always remains', () => {
    const disabled = vs.parts.flatMap((p) => p.onBreakDisableMoves);
    expect(disabled.sort()).toEqual(['dive', 'overcharge', 'rake', 'stormCall']);
    expect(disabled).not.toContain('peck');
    expect(disabled).not.toContain('arcBolt');
  });

  it('reacts on the Spec 01 scale: resists arc, scalds in steam', () => {
    expect(vs.elements).toEqual({ arc: 0.5, thermal: 1.25 });
  });

  it('has research notes, an exchange catalogue with its organ at RL 5, and a craftable signature blade', () => {
    expect(RESEARCH_NOTES.voltshrike.map((n) => n.rl)).toEqual([1, 2, 3, 4, 5]);
    expect(EXCHANGE.find((e) => e.itemId === 'storm_heart')).toMatchObject({ species: 'voltshrike', rl: 5, organ: true });
    const drops = new Set(['vs_completion', 'vs_elimination', 'vs_crest_break', 'vs_wings_break', 'vs_talons_sever', 'vs_capacitor_break']
      .flatMap((t) => REWARD_TABLES_BY_ID[t].rolls.map((r) => r.itemId)));
    for (const id of ['stormtalon_blade', 'shrike_mantle']) {
      for (const m of Object.keys(RECIPES_BY_ID[id].materials)) if (m !== 'salvage_blade') expect(drops.has(m)).toBe(true);
    }
  });
});

describe('M12.2 Chapter 1 finale', () => {
  it('Voss briefs the finale and opens the one-time story mission', () => {
    const s = atVoss('guild');
    expect(activeStep(s)!.step.id).toBe('ch1_voss');
    expect(isContractUnlocked(s, CONTRACTS_BY_ID['ST-101'])).toBe(false);
    const r = talkTo(s, 'mara')!;
    expect(r.scenes).toEqual(['ch1_finale_brief']);
    expect(isContractUnlocked(r.save, CONTRACTS_BY_ID['ST-101'])).toBe(true);
    expect(isContractUnlocked(r.save, CONTRACTS_BY_ID['VS-006'])).toBe(false);
  });

  for (const choice of ['guild', 'circuit'] as const) {
    it(`both relay choices complete Chapter 1 (${choice})`, () => {
      let s = talkTo(atVoss(choice), 'mara')!.save;
      s = hunt(s, 'ST-101');
      const r = advanceStory(s);
      expect(r.scenes).toEqual(['ch1_finale_done']);
      expect(r.save.flags).toContain(chapterFlag(1));
      expect(r.save.story.choices.ch1_relay).toBe(choice);
    });
  }

  it('the story fight plays once; the Guild contract repeats', () => {
    let s = talkTo(atVoss('guild'), 'mara')!.save;
    s = advanceStory(hunt(s, 'ST-101')).save;
    const st = CONTRACTS_BY_ID['ST-101'], vs = CONTRACTS_BY_ID['VS-006'];
    expect(storyMissionDone(s, st)).toBe(true);
    expect(isContractUnlocked(s, st)).toBe(false);
    expect(() => startHunt(s, 'ST-101', 'again')).toThrow();
    expect(isContractUnlocked(s, vs)).toBe(true);
    s = hunt(hunt(s, 'VS-006'), 'VS-006');
    expect(s.clears['VS-006']).toBe(2);
    expect(isContractUnlocked(s, vs)).toBe(true);
    // The finale scene does not fire again.
    expect(advanceStory(s).scenes).toEqual([]);
  });

  it('the story payout is its own one-time completion table; repeat hunts pay the Guild table', () => {
    expect(CONTRACTS_BY_ID['ST-101'].rewardTableIds).toContain('st1_completion');
    expect(CONTRACTS.filter((c) => c.rewardTableIds.includes('st1_completion')).map((c) => c.id)).toEqual(['ST-101']);
    expect(CONTRACTS_BY_ID['VS-006'].rewardTableIds).toContain('vs_completion');
    expect(CONTRACTS_BY_ID['ST-101'].repeatable).toBe(false);
    // Nothing the story pays is unobtainable later: every story drop is also in a repeatable table.
    const repeat = new Set(CONTRACTS_BY_ID['VS-006'].rewardTableIds.flatMap((t) => REWARD_TABLES_BY_ID[t].rolls.map((r) => r.itemId)));
    for (const r of REWARD_TABLES_BY_ID.st1_completion.rolls) expect(repeat.has(r.itemId)).toBe(true);
  });

  it('the story hunt counts toward Voltshrike research', () => {
    const s = hunt(talkTo(atVoss('guild'), 'mara')!.save, 'ST-101');
    expect(s.research.voltshrike.rlXp).toBeGreaterThan(0);
    expect(s.research.voltshrike.src).toBe(1);
  });

  it('closing lines follow the relay choice', () => {
    const lines = CUTSCENES.ch1_finale_done.lines;
    expect(lines.filter((l) => l.if?.option === 'guild')).toHaveLength(1);
    expect(lines.filter((l) => l.if?.option === 'circuit')).toHaveLength(1);
    expect(CONTRACTS_BY_ID['ST-101'].cinematic).toBe('ch1_voltshrike_reveal');
  });
});
