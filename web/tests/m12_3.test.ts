import { describe, expect, it } from 'vitest';
import { SIDE_QUESTS, SIDE_QUESTS_BY_ID } from '../src/data/sidequests';
import { CUTSCENES, questChoiceId } from '../src/data/story';
import { defaultSave, migrate, SAVE_VERSION, type SaveData } from '../src/persistence/save';
import { completeHunt, finalizeHunt, registerDown, registerPartBreak, registerSighting, startHunt } from '../src/systems/hunt';
import { acceptQuest, applyQuestHunt, objectiveProgress, questFor, questStatus, turnInQuest } from '../src/systems/sidequests';
import { choose } from '../src/systems/story';
import { validateContent } from '../src/systems/validateContent';

const base = (hr = 1, extra: Partial<SaveData> = {}): SaveData => ({
  ...defaultSave(),
  flags: ['tutorial.hexstalker.completed', 'cleared:HX-017', 'cleared:RF-002', 'cleared:GW-004'],
  clears: { 'HX-017': 1, 'RF-002': 1, 'GW-004': 1 },
  progression: { hrXp: 0, hunterRank: hr },
  ...extra,
});

function hunt(s: SaveData, id: string, o: { outcome?: 'elimination' | 'capture'; parts?: string[]; downs?: number; fail?: boolean } = {}): SaveData {
  const started = startHunt(s, id, `n${Math.random()}`);
  registerSighting(started.hunt);
  for (const p of o.parts ?? []) registerPartBreak(started.hunt, p);
  for (let i = 0; i < (o.downs ?? 0); i++) registerDown(started.hunt);
  if (o.fail) { started.hunt.state = 'failed'; } else completeHunt(started.hunt, 60000, o.outcome ?? 'elimination');
  return finalizeHunt(started.save, started.hunt);
}

describe('M12.3 side quest content', () => {
  it('six side quests now, each with offer and turn-in scenes; the content validates', () => {
    expect(SIDE_QUESTS).toHaveLength(6);
    for (const q of SIDE_QUESTS) {
      expect(CUTSCENES[`${questChoiceId(q.id)}:offer`].choice!.options.map((o) => o.id)).toEqual(['accept', 'later']);
      expect(CUTSCENES[`${questChoiceId(q.id)}:done`].lines.length).toBeGreaterThan(0);
    }
    expect(validateContent()).toEqual([]);
  });

  it('quests open from flags, story steps and Hunter Rank', () => {
    expect(questStatus(defaultSave(), 'sq_rooftop_pests')).toBe('locked');
    expect(questStatus(base(), 'sq_rooftop_pests')).toBe('available');
    expect(questStatus(base(2), 'sq_live_specimen')).toBe('locked');
    expect(questStatus(base(3), 'sq_live_specimen')).toBe('available');
    expect(questStatus(base(), 'sq_signal_noise')).toBe('locked');
    const s = base(1, { story: { done: ['ch1_nyx'], seen: [], choices: {} } });
    expect(questStatus(s, 'sq_signal_noise')).toBe('available');
  });
});

describe('M12.3 quest progress', () => {
  it('hunts count only after accepting, only on success, for the right species', () => {
    let s = hunt(base(), 'RF-002');
    expect(objectiveProgress(s, SIDE_QUESTS_BY_ID.sq_rooftop_pests, 0)).toBe(0);
    s = acceptQuest(s, 'sq_rooftop_pests');
    s = hunt(s, 'GW-004');
    s = hunt(s, 'RF-002', { fail: true });
    expect(objectiveProgress(s, SIDE_QUESTS_BY_ID.sq_rooftop_pests, 0)).toBe(0);
    s = hunt(hunt(s, 'RF-002'), 'RF-002');
    expect(questStatus(s, 'sq_rooftop_pests')).toBe('ready');
  });

  it('a capture objective ignores eliminations; a no-downs objective ignores hunts with downs', () => {
    let s = acceptQuest(base(3), 'sq_live_specimen');
    s = hunt(s, 'RF-002', { outcome: 'elimination' });
    expect(questStatus(s, 'sq_live_specimen')).toBe('active');
    s = hunt(s, 'RF-002', { outcome: 'capture' });
    expect(questStatus(s, 'sq_live_specimen')).toBe('ready');
    let c = acceptQuest(base(2), 'sq_clean_hunt');
    c = hunt(c, 'HX-017', { downs: 1 });
    expect(questStatus(c, 'sq_clean_hunt')).toBe('active');
    c = hunt(c, 'HX-017');
    expect(questStatus(c, 'sq_clean_hunt')).toBe('ready');
  });

  it('variants count for their base species; double threats count both targets', () => {
    let s = acceptQuest(base(), 'sq_rooftop_pests');
    s = applyQuestHunt(s, { contractId: 'RF-A11', success: true, outcome: 'elimination', brokenParts: [], downs: 0 });
    s = applyQuestHunt(s, { contractId: 'DT-501', success: true, outcome: 'elimination', secondOutcome: 'capture', brokenParts: [], downs: 0 });
    expect(objectiveProgress(s, SIDE_QUESTS_BY_ID.sq_rooftop_pests, 0)).toBe(2);
  });

  it('break objectives need that part of that species; deliveries read the stash', () => {
    let s = acceptQuest(base(), 'sq_glass_samples');
    s = hunt(s, 'GW-004', { parts: ['fins'] });
    expect(objectiveProgress(s, SIDE_QUESTS_BY_ID.sq_glass_samples, 0)).toBe(0);
    s = hunt(s, 'GW-004', { parts: ['prism'] });
    expect(objectiveProgress(s, SIDE_QUESTS_BY_ID.sq_glass_samples, 0)).toBe(1);
    s = { ...s, inventory: { ...s.inventory, glass_shard: 3 } };
    expect(questStatus(s, 'sq_glass_samples')).toBe('active');
    s = { ...s, inventory: { ...s.inventory, glass_shard: 5 } };
    expect(questStatus(s, 'sq_glass_samples')).toBe('ready');
  });
});

describe('M12.3 turn-in, givers and standing', () => {
  it('turning in pays once, takes delivered items, raises standing and closes the quest', () => {
    let s = acceptQuest(base(), 'sq_glass_samples');
    s = hunt(s, 'GW-004', { parts: ['prism'] });
    s = { ...s, credits: 100, inventory: { ...s.inventory, glass_shard: 5, prism_fragment: 0 } };
    const t = turnInQuest(s, 'sq_glass_samples');
    expect(t.credits).toBe(600);
    expect(t.inventory.glass_shard).toBe(1);
    expect(t.inventory.prism_fragment).toBe(2);
    expect(t.standing.guild).toBe(1);
    expect(questStatus(t, 'sq_glass_samples')).toBe('done');
    expect(turnInQuest(t, 'sq_glass_samples')).toBe(t);
  });

  it('givers hand in before they offer, and NOT NOW leaves the offer open', () => {
    const s = base();
    expect(questFor(s, 'jax')).toMatchObject({ action: 'offer', quest: { id: 'sq_rooftop_pests' } });
    let a = acceptQuest(s, 'sq_rooftop_pests');
    a = hunt(hunt(a, 'RF-002'), 'RF-002');
    expect(questFor(a, 'jax')).toMatchObject({ action: 'turnIn', quest: { id: 'sq_rooftop_pests' } });
    expect(questFor(s, 'mara')).toBeNull();
  });

  it('story choices move faction standing', () => {
    expect(choose(defaultSave(), 'ch1_relay', 'guild').standing).toEqual({ guild: 1 });
    expect(choose(defaultSave(), 'ch1_relay', 'circuit').standing).toEqual({ circuit: 1, helix: -1 });
  });
});

describe('M12.3 save v15', () => {
  it('v14 saves get no quests and standing rebuilt from their choices', () => {
    const v14 = { ...defaultSave(), version: 14, story: { done: ['ch1_nyx'], seen: [], choices: { ch1_relay: 'circuit' } } } as any;
    delete v14.sideQuests; delete v14.standing;
    const s = migrate(v14);
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(15);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.sideQuests).toEqual({});
    expect(s.standing).toEqual({ circuit: 1, helix: -1 });
  });
});
