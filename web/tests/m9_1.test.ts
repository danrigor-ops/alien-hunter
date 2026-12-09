import { describe, expect, it } from 'vitest';
import { CONTRACTS, CONTRACTS_BY_ID } from '../src/data/contracts';
import { ALIENS } from '../src/data/aliens';
import { hrThreshold, PROMOTIONS } from '../src/data/ranks';
import { defaultSave, deserialize, type SaveData } from '../src/persistence/save';
import { completeHunt, finalizeHunt, registerDown, registerPartBreak, startHunt } from '../src/systems/hunt';
import { huntXp, pendingPromotion, rankFor } from '../src/systems/rank';
import { validateContent } from '../src/systems/validateContent';

/** Plays one hunt through the real hunt systems. */
function play(save: SaveData, contractId: string, opts: { parts?: number; downs?: number; fail?: boolean } = {}) {
  const r = startHunt(save, contractId, `n${save.huntCounter}`);
  const alien = ALIENS[CONTRACTS_BY_ID[contractId].targetAlienId];
  for (const p of alien.parts.slice(0, opts.parts ?? 0)) registerPartBreak(r.hunt, p.id);
  for (let i = 0; i < (opts.downs ?? 0); i++) registerDown(r.hunt);
  if (opts.fail) r.hunt.state = 'failed'; else completeHunt(r.hunt, 60000);
  return finalizeHunt(r.save, r.hunt);
}

describe('M9.1 Hunter Rank', () => {
  it('uses the spec curve 100*(HR-1)^2', () => {
    expect([1, 2, 3, 4, 5, 11, 30].map(hrThreshold)).toEqual([0, 100, 400, 900, 1600, 10000, 84100]);
    expect(rankFor(0, [])).toBe(1);
    expect(rankFor(399, [])).toBe(2);
    expect(rankFor(400, [])).toBe(3);
  });

  it('a promotion holds the rank and banks the XP until it is cleared', () => {
    expect(rankFor(5000, [])).toBe(4);
    expect(rankFor(5000, ['promotion.hr4'])).toBe(7);
    expect(rankFor(1e9, ['promotion.hr4', 'promotion.hr7'])).toBe(11); // HR 11 assignment not authored yet
  });

  it('pays XP once per hunt: contract, parts, no downs; failure pays parts only', () => {
    expect(huntXp('GW-004', true, 2, 0).total).toBe(120 + 30 + 20);
    expect(huntXp('GW-004', true, 2, 1).total).toBe(150);
    expect(huntXp('GW-004', false, 2, 0).total).toBe(30);
    let s = play(defaultSave(), 'HX-017', { parts: 2 });
    expect(s.progression.hrXp).toBe(80 + 30 + 20);
    expect(s.progression.hunterRank).toBe(2);
    expect(s.pendingRewards!.rank).toMatchObject({ xp: 130, before: 1, after: 2 });
    expect(s.ledger[s.ledger.length - 1].hrXp).toBe(130);
    // Settling the same hunt again adds nothing.
    const r = startHunt(s, 'HX-017', 'again');
    completeHunt(r.hunt, 1000);
    s = finalizeHunt(r.save, r.hunt);
    const xp = s.progression.hrXp;
    expect(finalizeHunt(s, r.hunt).progression.hrXp).toBe(xp);
    s = play(s, 'RF-002', { parts: 1, fail: true });
    expect(s.progression.hrXp).toBe(xp + 15);
  });

  it('the HR4 promotion is cleared only by meeting its conditions, then the banked XP counts', () => {
    let s: SaveData = { ...defaultSave(), flags: ['tutorial.hexstalker.completed'], progression: { hrXp: 2000, hunterRank: 4 } };
    expect(pendingPromotion(s)?.assignment?.title).toBe('Glass Ceiling');
    s = play(s, 'RF-002', { parts: 3 });
    expect(s.progression.hunterRank).toBe(4);
    s = play(s, 'GW-004', { parts: 1 });
    expect(s.progression.hunterRank).toBe(4);
    s = play(s, 'GW-004', { parts: 2, downs: 1 });
    expect(s.flags).toContain('promotion.hr4');
    expect(s.pendingRewards!.rank!.promotion).toBe('Glass Ceiling');
    expect(s.progression.hunterRank).toBe(rankFor(s.progression.hrXp, s.flags));
    expect(s.progression.hunterRank).toBeGreaterThanOrEqual(5);
    expect(pendingPromotion(s)).toBeUndefined();
  });

  it('save v9 back-pays clear XP for contracts already cleared', () => {
    const v8: any = { ...defaultSave(), version: 8, clears: { 'HX-017': 5, 'RF-002': 2, 'GW-004': 1 } };
    const s = deserialize(JSON.stringify(v8));
    expect(s.progression.hrXp).toBe(5 * 80 + 2 * 100 + 120);
    expect(s.progression.hunterRank).toBe(rankFor(720, []));
    expect(s.inventory).toEqual(v8.inventory);
  });

  it('every contract has a rank and XP, every promotion points at a real contract', () => {
    for (const c of CONTRACTS) expect(c.recommendedHr >= 1 && c.hrXp > 0).toBe(true);
    for (const p of PROMOTIONS) expect(CONTRACTS_BY_ID[p.contractId]).toBeTruthy();
    expect(validateContent()).toEqual([]);
  });
});
