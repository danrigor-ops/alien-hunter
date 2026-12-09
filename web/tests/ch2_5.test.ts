import { describe, expect, it } from 'vitest';
import { CONTRACTS, CONTRACTS_BY_ID } from '../src/data/contracts';
import { REWARD_TABLES_BY_ID } from '../src/data/rewards';
import { CAPTURE_LICENSE_FLAG } from '../src/data/capture';
import { CHAPTERS, chapterFlag, CUTSCENES } from '../src/data/story';
import { defaultSave, migrate, type SaveData } from '../src/persistence/save';
import { claimPendingRewards, completeHunt, finalizeHunt, isContractUnlocked, registerSighting, startHunt, storyMissionDone } from '../src/systems/hunt';
import { captureUnlocked } from '../src/systems/capture';
import { activeStep, advanceStory, choose, objectiveLine, talkTo } from '../src/systems/story';
import { validateContent } from '../src/systems/validateContent';

const cleared = (s: SaveData, ...ids: string[]): SaveData => ({
  ...s,
  clears: { ...s.clears, ...Object.fromEntries(ids.map((id) => [id, 1])) },
  flags: [...s.flags, 'tutorial.hexstalker.completed', ...ids.map((id) => `cleared:${id}`)],
});

/** Plays a real hunt of a contract through settlement and claims it. */
function hunt(s: SaveData, id: string, outcome: 'elimination' | 'capture' = 'elimination'): SaveData {
  const started = startHunt(s, id, `n${s.huntCounter}`);
  registerSighting(started.hunt);
  completeHunt(started.hunt, 90000, outcome);
  return claimPendingRewards(finalizeHunt(started.save, started.hunt));
}

/** A save that has just finished Chapter 1. */
function afterCh1(): SaveData {
  let s = advanceStory(cleared(defaultSave(), 'HX-017', 'RF-002', 'GW-004')).save;
  s = talkTo(s, 'mara')!.save;
  s = talkTo(s, 'sera')!.save;
  s = talkTo(s, 'nyx')!.save;
  s = choose(s, 'ch1_relay', 'guild');
  s = talkTo(s, 'mara')!.save;
  return advanceStory(hunt(s, 'ST-101')).save;
}

const step = (s: SaveData) => activeStep(s)?.step.id;

/** Walks Chapter 2 up to the finale briefing with the given Site Kappa choice. */
function atFinale(choice: 'aegis' | 'circuit'): SaveData {
  let s = talkTo(afterCh1(), 'mara')!.save;
  s = advanceStory(hunt(s, 'MB-011')).save;
  s = talkTo(s, 'sera')!.save;
  s = advanceStory(hunt(s, 'SM-013', 'capture')).save;
  s = talkTo(s, 'nyx')!.save;
  s = choose(s, 'ch2_site', choice);
  return talkTo(s, 'mara')!.save;
}

describe('Ch2.5 Chapter 2 content', () => {
  it('Chapter 2 is playable with seven steps; chapters 3-6 stay blocked', () => {
    const ch2 = CHAPTERS.find((c) => c.n === 2)!;
    expect(ch2.blocked).toBeUndefined();
    expect(ch2.steps.map((s) => s.id)).toEqual(['ch2_briefing', 'ch2_mirebelcher', 'ch2_kade', 'ch2_capture', 'ch2_nyx', 'ch2_voss', 'ch2_finale']);
    for (const c of CHAPTERS.filter((c) => c.n >= 3)) expect(c.blocked).toBeTruthy();
    expect(validateContent()).toEqual([]);
  });

  it('ST-201 is a one-time story Guttermaw fight with its own cinematic', () => {
    expect(CONTRACTS_BY_ID['ST-201']).toMatchObject({ story: true, repeatable: false, targetAlienId: 'guttermaw', cinematic: 'ch2_guttermaw_reveal' });
    expect(CONTRACTS_BY_ID['ST-201'].lairSite).toEqual({ area: 'guttermaw_nest', point: 'den' });
    expect(CONTRACTS.filter((c) => c.rewardTableIds.includes('st2_completion')).map((c) => c.id)).toEqual(['ST-201']);
    const repeat = new Set(CONTRACTS_BY_ID['GM-014'].rewardTableIds.flatMap((t) => REWARD_TABLES_BY_ID[t].rolls.map((r) => r.itemId)));
    for (const r of REWARD_TABLES_BY_ID.st2_completion.rolls) expect(repeat.has(r.itemId)).toBe(true);
  });
});

describe('Ch2.5 route', () => {
  it('Chapter 1 hands straight on to the Chapter 2 briefing', () => {
    const s = afterCh1();
    expect(s.flags).toContain(chapterFlag(1));
    expect(step(s)).toBe('ch2_briefing');
    expect(objectiveLine(s)).toMatch(/^CH2 BENEATH THE SKIN: Report to Commander Mara Voss/);
  });

  it('capture is locked until Dr Kade, whatever the Hunter Rank', () => {
    let s = talkTo(afterCh1(), 'mara')!.save;
    s = { ...s, progression: { hrXp: 9999, hunterRank: 8 } };
    expect(captureUnlocked(s)).toBe(false);
    s = advanceStory(hunt(s, 'MB-011')).save;
    expect(step(s)).toBe('ch2_kade');
    const r = talkTo(s, 'sera')!;
    expect(r.scenes).toEqual(['ch2_kade']);
    expect(r.save.flags).toContain(CAPTURE_LICENSE_FLAG);
    expect(captureUnlocked(r.save)).toBe(true);
  });

  it('only a capture moves the story on: an elimination of the Sporemother does not', () => {
    let s = talkTo(afterCh1(), 'mara')!.save;
    s = advanceStory(hunt(s, 'MB-011')).save;
    s = talkTo(s, 'sera')!.save;
    s = advanceStory(hunt(s, 'SM-013')).save;
    expect(step(s)).toBe('ch2_capture');
    const r = advanceStory(hunt(s, 'MB-011', 'capture'));
    expect(r.save.flags).toContain('captured:MB-011');
    expect(r.scenes).toEqual(['ch2_capture_done']);
    expect(step(r.save)).toBe('ch2_nyx');
  });

  it('Nyx asks the Site Kappa question; the answer moves Aegis and Free Circuit standing', () => {
    const a = atFinale('aegis'), c = atFinale('circuit');
    expect(a.standing.aegis).toBe(1);
    expect(a.standing.circuit).toBe(-1);
    expect(c.standing.circuit).toBe(1 + 0);
    expect(c.standing.aegis).toBe(-1);
    expect(CUTSCENES.ch2_nyx.choice!.id).toBe('ch2_site');
  });

  for (const choice of ['aegis', 'circuit'] as const) {
    it(`Voss opens ST-201, and clearing it completes Chapter 2 (${choice})`, () => {
      let s = atFinale(choice);
      expect(step(s)).toBe('ch2_finale');
      expect(isContractUnlocked(s, CONTRACTS_BY_ID['ST-201'])).toBe(true);
      expect(isContractUnlocked(s, CONTRACTS_BY_ID['GM-014'])).toBe(false);
      s = hunt(s, 'ST-201');
      const r = advanceStory(s);
      expect(r.scenes).toEqual(['ch2_finale_done']);
      expect(r.save.flags).toContain(chapterFlag(2));
      expect(storyMissionDone(r.save, CONTRACTS_BY_ID['ST-201'])).toBe(true);
      expect(isContractUnlocked(r.save, CONTRACTS_BY_ID['ST-201'])).toBe(false);
      expect(isContractUnlocked(r.save, CONTRACTS_BY_ID['GM-014'])).toBe(true);
      expect(objectiveLine(r.save)).toBe('CH3 THE IRON HUNGER: not in this build yet.');
    });
  }

  it('the briefing and closing lines follow the Site Kappa choice', () => {
    for (const id of ['ch2_finale_brief', 'ch2_finale_done']) {
      const lines = CUTSCENES[id].lines;
      expect(lines.filter((l) => l.if?.option === 'aegis')).toHaveLength(1);
      expect(lines.filter((l) => l.if?.option === 'circuit')).toHaveLength(1);
    }
  });

  it('a capture made before reaching the step still counts', () => {
    let s = { ...talkTo(afterCh1(), 'mara')!.save, flags: [...talkTo(afterCh1(), 'mara')!.save.flags, CAPTURE_LICENSE_FLAG] };
    s = hunt(s, 'SM-013', 'capture');
    s = advanceStory(hunt(s, 'MB-011')).save;
    const r = talkTo(s, 'sera')!;
    expect(r.scenes).toEqual(['ch2_kade', 'ch2_capture_done']);
    expect(step(r.save)).toBe('ch2_nyx');
  });
});

describe('Ch2.5 save v16', () => {
  const v15 = (extra: Partial<SaveData>) => ({ ...defaultSave(), version: 15, ...extra }) as any;

  it('a hunter past the old HR 3 capture gate keeps the licence', () => {
    const s = migrate(v15({ progression: { hrXp: 400, hunterRank: 3 } }));
    expect(s.version).toBe(16);
    expect(s.flags).toContain(CAPTURE_LICENSE_FLAG);
    expect(migrate(v15({ progression: { hrXp: 0, hunterRank: 2 } })).flags).not.toContain(CAPTURE_LICENSE_FLAG);
  });

  it('a hunter who had the Guttermaw contract open keeps it', () => {
    const had = migrate(v15({ flags: ['story.chapter_1.completed', 'cleared:MB-011', 'cleared:SM-013'] }));
    expect(isContractUnlocked(had, CONTRACTS_BY_ID['GM-014'])).toBe(true);
    const not = migrate(v15({ flags: ['story.chapter_1.completed', 'cleared:MB-011'] }));
    expect(isContractUnlocked(not, CONTRACTS_BY_ID['GM-014'])).toBe(false);
  });
});
