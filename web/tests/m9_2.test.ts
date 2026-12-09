import { describe, expect, it } from 'vitest';
import { ALIENS } from '../src/data/aliens';
import { CONTRACTS_BY_ID } from '../src/data/contracts';
import { RL_THRESHOLDS, TRACKING_INTEL } from '../src/data/research';
import { defaultSave, deserialize, SAVE_VERSION, type SaveData } from '../src/persistence/save';
import { completeHunt, finalizeHunt, registerClue, registerPartBreak, registerSighting, startHunt } from '../src/systems/hunt';
import { researchOf, rlFor } from '../src/systems/research';
import { validateContent } from '../src/systems/validateContent';

const unlocked = (): SaveData => ({ ...defaultSave(), flags: ['tutorial.hexstalker.completed'] });

function play(save: SaveData, contractId: string, o: { clues?: number[]; sighted?: boolean; parts?: number; fail?: boolean } = {}) {
  const r = startHunt(save, contractId, `n${save.huntCounter}`);
  for (const c of o.clues ?? []) registerClue(r.hunt, c);
  if (o.sighted) registerSighting(r.hunt);
  const alien = ALIENS[CONTRACTS_BY_ID[contractId].targetAlienId];
  for (const p of alien.parts.slice(0, o.parts ?? 0)) registerPartBreak(r.hunt, p.id);
  if (o.fail) r.hunt.state = 'failed'; else completeHunt(r.hunt, 1000);
  return finalizeHunt(r.save, r.hunt);
}

describe('M9.2 species research', () => {
  it('uses the spec levels and tracking intel', () => {
    expect([...RL_THRESHOLDS]).toEqual([0, 100, 300, 650, 1100]);
    expect([...TRACKING_INTEL]).toEqual([0, 15, 35, 55, 75]);
    expect([0, 99, 100, 299, 300, 650, 1100, 99999].map(rlFor)).toEqual([1, 1, 2, 2, 3, 4, 5, 5]);
  });

  it('pays RLXP for tracks, sighting, parts and elimination, to that species only', () => {
    const s = play(unlocked(), 'RF-002', { clues: [0, 1, 1], sighted: true, parts: 2 });
    expect(s.research.rifthound.rlXp).toBe(2 * 15 + 25 + 2 * 20 + 60);
    expect(s.research.hexstalker).toBeUndefined();
    expect(s.pendingRewards!.research).toMatchObject({ species: 'rifthound', total: 155, before: 1, after: 2 });
    expect(researchOf(s, 'rifthound')).toMatchObject({ rl: 2, intel: 15 });
    // SRC is a separate balance: one for the successful hunt (not every part was broken).
    expect(s.research.rifthound.src).toBe(1);
  });

  it('a failed hunt keeps what was learned but pays no elimination', () => {
    const s = play(unlocked(), 'GW-004', { clues: [0], sighted: true, parts: 1, fail: true });
    expect(s.research.glasswraith.rlXp).toBe(15 + 25 + 20);
  });

  it('cannot be paid twice for the same hunt', () => {
    const r = startHunt(unlocked(), 'HX-017', 'x');
    registerClue(r.hunt, 0);
    completeHunt(r.hunt, 1000);
    const once = finalizeHunt(r.save, r.hunt);
    expect(finalizeHunt(once, r.hunt).research).toEqual(once.research);
  });

  it('save v10 credits elimination RLXP for past clears and keeps SRC', () => {
    const v9: any = { ...defaultSave(), version: 9, clears: { 'HX-017': 3, 'GW-004': 1 }, research: { hexstalker: { rlXp: 10, src: 4 } } };
    const s = deserialize(JSON.stringify(v9));
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(10);
    expect(s.research).toEqual({ hexstalker: { rlXp: 10 + 180, src: 4 + 3 }, glasswraith: { rlXp: 60, src: 1 } }); // v11 adds 1 SRC per clear
  });

  it('every species has notes', () => {
    expect(validateContent()).toEqual([]);
  });
});
