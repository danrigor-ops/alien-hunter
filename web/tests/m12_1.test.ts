import { describe, expect, it } from 'vitest';
import { CHAPTERS, chapterFlag, CUTSCENES, ENDINGS, FACTIONS, NPCS } from '../src/data/story';
import { defaultSave, migrate, SAVE_VERSION, type SaveData } from '../src/persistence/save';
import { activeStep, advanceStory, choose, hasStoryFor, markSeen, objectiveLine, talkTo } from '../src/systems/story';
import { validateContent } from '../src/systems/validateContent';

const cleared = (s: SaveData, ...ids: string[]): SaveData => ({
  ...s,
  clears: { ...s.clears, ...Object.fromEntries(ids.map((id) => [id, 1])) },
  flags: [...s.flags, ...ids.map((id) => `cleared:${id}`)],
});
const stepId = (s: SaveData) => activeStep(s)?.step.id;

describe('M12.1 story content', () => {
  it('has the five factions, seven principal NPCs, six chapters plus the prologue and three endings', () => {
    expect(Object.keys(FACTIONS)).toHaveLength(5);
    expect(Object.keys(NPCS)).toHaveLength(7);
    expect(CHAPTERS.map((c) => c.n)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(ENDINGS.map((e) => e.id)).toEqual(['containment', 'research', 'liberation']);
    expect(validateContent()).toEqual([]);
  });

  it('chapters 3-6 are marked as not in this build, with the reason', () => {
    for (const c of CHAPTERS.filter((c) => c.n >= 3)) {
      expect(c.blocked).toBeTruthy();
      expect(c.steps).toHaveLength(0);
    }
  });
});

describe('M12.1 Chapter 1 route', () => {
  it('a fresh save walks prologue -> briefing -> RF-002 -> Kade -> GW-004 -> Nyx -> Voss', () => {
    let s = defaultSave();
    expect(stepId(s)).toBe('prologue');
    expect(advanceStory(s).scenes).toEqual([]);

    s = cleared(s, 'HX-017');
    let r = advanceStory(s);
    expect(r.scenes).toEqual(['prologue_done']);
    s = r.save;
    expect(s.flags).toContain(chapterFlag(0));
    expect(stepId(s)).toBe('ch1_briefing');
    expect(hasStoryFor(s, 'mara')).toBe(true);
    expect(talkTo(s, 'jax')).toBeNull();

    r = talkTo(s, 'mara')!;
    expect(r.scenes).toEqual(['ch1_briefing']);
    s = r.save;
    expect(stepId(s)).toBe('ch1_rifthound');
    expect(talkTo(s, 'sera')).toBeNull(); // not her turn yet

    s = advanceStory(cleared(s, 'RF-002')).save;
    expect(stepId(s)).toBe('ch1_kade');
    s = talkTo(s, 'sera')!.save;
    r = advanceStory(cleared(s, 'GW-004'));
    expect(r.scenes).toEqual(['ch1_glasswraith_done']);
    s = talkTo(r.save, 'nyx')!.save;
    // M12.2 continues the route: back to Voss for the finale briefing.
    expect(stepId(s)).toBe('ch1_voss');
    expect(advanceStory(s).scenes).toEqual([]);
    expect(s.flags).not.toContain(chapterFlag(1));
  });

  it('clears made before a step is reached complete it without re-hunting', () => {
    let s = cleared(defaultSave(), 'HX-017', 'RF-002', 'GW-004');
    s = advanceStory(s).save;
    expect(stepId(s)).toBe('ch1_briefing');
    const r = talkTo(s, 'mara')!;
    // Briefing, then the Rifthound step completes at once, and the story waits for Kade.
    expect(r.scenes).toEqual(['ch1_briefing', 'ch1_rifthound_done']);
    expect(stepId(r.save)).toBe('ch1_kade');
    const k = talkTo(r.save, 'sera')!;
    expect(k.scenes).toEqual(['ch1_kade', 'ch1_glasswraith_done']);
    expect(stepId(k.save)).toBe('ch1_nyx');
  });

  it('each story scene plays once: completed steps never fire again', () => {
    const s = advanceStory(cleared(defaultSave(), 'HX-017')).save;
    expect(advanceStory(s).scenes).toEqual([]);
    expect(advanceStory(cleared(s, 'HX-017')).scenes).toEqual([]);
  });

  it('the objective line names the chapter and the next thing to do', () => {
    expect(objectiveLine(defaultSave())).toMatch(/^CH0 NIGHT SHIFT: .*HX-017/);
    const s = advanceStory(cleared(defaultSave(), 'HX-017')).save;
    expect(objectiveLine(s)).toMatch(/^CH1 CITY OF TEETH: Report to Commander Mara Voss/);
  });
});

describe('M12.1 choices and cutscenes', () => {
  it('records a choice once; the first answer stands', () => {
    let s = choose(defaultSave(), 'ch1_relay', 'circuit');
    s = choose(s, 'ch1_relay', 'guild');
    expect(s.story.choices).toEqual({ ch1_relay: 'circuit' });
    expect(() => choose(defaultSave(), 'ch1_relay', 'nobody')).toThrow();
    expect(CUTSCENES.ch1_nyx.choice!.options.map((o) => o.id)).toEqual(['guild', 'circuit']);
  });

  it('marks cutscenes seen without duplicates', () => {
    let s = markSeen(defaultSave(), 'ch1_briefing');
    s = markSeen(s, 'ch1_briefing');
    expect(s.story.seen).toEqual(['ch1_briefing']);
  });
});

describe('M12.1 save v14', () => {
  it('v13 saves gain an empty story and keep everything else', () => {
    const v13 = { ...defaultSave(), version: 13, credits: 1234, flags: ['cleared:HX-017'] } as any;
    delete v13.story;
    const s = migrate(v13);
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(14);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.credits).toBe(1234);
    expect(s.story).toEqual({ done: [], seen: [], choices: {} });
    // Their old clear carries them through the prologue on the next hub visit.
    expect(stepId(advanceStory(s).save)).toBe('ch1_briefing');
  });
});
