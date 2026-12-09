import { describe, expect, it } from 'vitest';
import {
  defaultSave, deserialize, FLAGS, loadSave, MemoryStorage, SAVE_KEY, SAVE_VERSION, serialize, stampSave, writeSave,
} from '../src/persistence/save';
import { claimPendingRewards, completeHunt, finalizeHunt, isSettled, registerPartBreak, startHunt } from '../src/systems/hunt';
import { FixedStep, STEP_MS } from '../src/systems/fixedStep';
import { validateContent } from '../src/systems/validateContent';

/** A save exactly as v0.2.1 wrote it: version 1, mid-progress, with an unclaimed result. */
const V1_SAVE = {
  version: 1,
  credits: 1730,
  inventory: {
    salvage_blade: 1, cyan_visor: 1, street_jacket: 1, medgel: 2, talon_edge: 1,
    hex_chitin: 9, razor_talon: 3, scythe_shard: 4, optical_membrane: 1, phase_lens: 1, neural_core: 1,
  },
  equipped: { weapon: 'talon_edge', head: 'cyan_visor', body: 'street_jacket' },
  unlockedContractIds: ['HX-017'],
  flags: ['cleared:HX-017', 'intro:seen'],
  bestHunts: { 'HX-017': 241000 },
  clears: { 'HX-017': 3 },
  completedHuntIds: ['HX-017#1-a', 'HX-017#2-b', 'HX-017#3-c'],
  huntCounter: 3,
  pendingRewards: {
    huntId: 'HX-017#3-c', contractId: 'HX-017', success: true, elapsedMs: 241000,
    brokenParts: ['crest'], downs: 0, claimed: false,
    result: { items: { hex_chitin: 3 }, credits: 480, opportunities: [] },
  },
};

describe('save v1 -> v2 migration', () => {
  it('keeps everything the player owns and has done', () => {
    const s = deserialize(JSON.stringify(V1_SAVE));
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.credits).toBe(V1_SAVE.credits);
    expect(s.inventory).toEqual({ ...V1_SAVE.inventory, salvage_razors: 1, salvage_hammer: 1, salvage_lance: 1, salvage_greatsword: 1, salvage_rifle: 1, salvage_caster: 1, guild_gloves: 1, guild_belt: 1, guild_boots: 1 }); // v3-v6 add starter weapons, v7 starter armor
    expect(s.equipped).toEqual({ ...V1_SAVE.equipped, arms: 'guild_gloves', waist: 'guild_belt', legs: 'guild_boots' });
    expect(s.clears).toEqual(V1_SAVE.clears);
    expect(s.bestHunts).toEqual(V1_SAVE.bestHunts);
    expect(s.completedHuntIds).toEqual(V1_SAVE.completedHuntIds);
    expect(s.huntCounter).toBe(3);
    expect(s.pendingRewards).toEqual(V1_SAVE.pendingRewards);
    for (const f of V1_SAVE.flags) expect(s.flags).toContain(f);
  });
  it('adds the new fields empty', () => {
    const s = deserialize(JSON.stringify(V1_SAVE));
    expect(s.progression).toEqual({ hrXp: 240, hunterRank: 2 }); // v9 pays 80 HRXP for each of the 3 HX-017 clears
    expect(s.research).toEqual({ hexstalker: { rlXp: 180, src: 3 } }); // v10/v11 credit 60 RLXP and 1 SRC per past clear
    expect(s.ledger).toEqual([]);
    expect(s.saveId).toMatch(/^sv-/);
  });
  it('grants Ghost Rail training access, and the tutorial flag only after a real clear', () => {
    const cleared = deserialize(JSON.stringify(V1_SAVE));
    expect(cleared.flags).toContain(FLAGS.ghostRailTraining);
    expect(cleared.flags).toContain(FLAGS.hexTutorialDone);
    expect(cleared.flags).not.toContain(FLAGS.ghostRailFull);
    const fresh = deserialize(JSON.stringify({ ...V1_SAVE, flags: [], clears: {} }));
    expect(fresh.flags).toContain(FLAGS.ghostRailTraining);
    expect(fresh.flags).not.toContain(FLAGS.hexTutorialDone);
  });
  it('an unclaimed v1 result can still be claimed once after migrating', () => {
    const s = claimPendingRewards(deserialize(JSON.stringify(V1_SAVE)));
    expect(s.inventory.hex_chitin).toBe(12);
    expect(s.credits).toBe(1730 + 480);
    expect(claimPendingRewards(s)).toEqual(s);
  });
  it('keeps a one-time backup of the pre-upgrade save', () => {
    const storage = new MemoryStorage();
    const json = JSON.stringify(V1_SAVE);
    storage.setItem(SAVE_KEY, json);
    const { save, existed } = loadSave(storage);
    expect(existed).toBe(true);
    expect(storage.getItem(`${SAVE_KEY}/backup-v1`)).toBe(json);
    writeSave(storage, save);
    loadSave(storage);
    expect(storage.getItem(`${SAVE_KEY}/backup-v1`)).toBe(json);
  });
  it('round-trips and is idempotent', () => {
    const s = deserialize(JSON.stringify(V1_SAVE));
    expect(deserialize(serialize(s))).toEqual(s);
  });
  it('refuses saves from a newer build instead of guessing', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify({ ...defaultSave(), version: SAVE_VERSION + 1 }));
    const { existed } = loadSave(storage);
    expect(existed).toBe(false);
  });
  it('every write bumps the revision', () => {
    const s = defaultSave(1000);
    const t = stampSave(stampSave(s, 2000), 3000);
    expect(t.revision).toBe(2);
    expect(t.updatedAt).toBe(3000);
    expect(t.createdAt).toBe(1000);
  });
});

describe('reward ledger', () => {
  const play = () => {
    const { save, hunt } = startHunt(defaultSave(), 'HX-017', 'n');
    registerPartBreak(hunt, 'crest');
    completeHunt(hunt, 60000);
    return { save: finalizeHunt(save, hunt), hunt };
  };
  it('records one entry per settled hunt with what was rolled', () => {
    const { save, hunt } = play();
    expect(save.ledger).toHaveLength(1);
    expect(save.ledger[0].huntId).toBe(hunt.huntId);
    expect(save.ledger[0].outcome).toBe('success');
    expect(save.ledger[0].items).toEqual(save.pendingRewards!.result.items);
  });
  it('a hunt still on the ledger cannot settle again, even after the old ID list is trimmed', () => {
    const { save, hunt } = play();
    const trimmed = { ...save, completedHuntIds: [], pendingRewards: undefined };
    expect(isSettled(trimmed, hunt.huntId)).toBe(true);
    expect(finalizeHunt(trimmed, hunt)).toBe(trimmed);
  });
  it('clearing HX-017 sets the Hexstalker tutorial flag but not full Ghost Rail access', () => {
    const { save } = play();
    expect(save.flags).toContain(FLAGS.hexTutorialDone);
    expect(save.flags).not.toContain(FLAGS.ghostRailFull);
  });
});

describe('fixed 60 Hz step', () => {
  /** Toy simulation: position integrates a velocity that flips every 37 steps. */
  function simulate(frameTimes: number[]) {
    const clock = new FixedStep();
    let steps = 0, x = 0, v = 1;
    for (const ms of frameTimes) {
      const n = clock.advance(ms);
      for (let i = 0; i < n; i++) {
        steps++;
        x += v * (STEP_MS / 1000);
        if (steps % 37 === 0) v = -v * 1.1;
      }
    }
    return { steps, x };
  }
  const repeat = (ms: number, total: number) => Array(Math.round(total / ms)).fill(ms);

  it('30 FPS and 60 FPS produce identical simulations', () => {
    const at60 = simulate(repeat(1000 / 60, 10000));
    const at30 = simulate(repeat(1000 / 30, 10000));
    expect(at30.steps).toBe(600);
    expect(at60.steps).toBe(600);
    expect(at30.x).toBe(at60.x);
  });
  it('uneven frame times still give the same number of steps', () => {
    const jitter = Array.from({ length: 600 }, (_, i) => [8, 25, 16.6667, 17, 33.3333][i % 5]);
    const total = jitter.reduce((a, b) => a + b, 0);
    expect(simulate(jitter).steps).toBe(Math.floor(total / STEP_MS + 1e-9));
  });
  it('a long stall is capped instead of fast-forwarding the fight', () => {
    const clock = new FixedStep();
    expect(clock.advance(5000)).toBe(15);
  });
});

describe('content references', () => {
  it('every item, recipe, reward table, part, move and contract ID points at real content', () => {
    expect(validateContent()).toEqual([]);
  });
});
