import { describe, expect, it } from 'vitest';
import { ALIENS } from '../src/data/aliens';
import { CONTRACTS_BY_ID } from '../src/data/contracts';
import { REWARD_TABLES_BY_ID } from '../src/data/rewards';
import { RECIPES_BY_ID } from '../src/data/recipes';
import { ITEMS } from '../src/data/items';
import { CAPTURE_LICENSE_FLAG, CAPTURE_LICENSE_HR, MAX_TRAPS_PER_KIND, TRAPS } from '../src/data/capture';
import { defaultSave, type SaveData } from '../src/persistence/save';
import {
  canContain, captureThresholdMet, captureUnlocked, contractAllowsCapture, pickTrap, trapCompatible, trapHoldMs, trapsToCarry,
} from '../src/systems/capture';
import { claimPendingRewards, completeHunt, finalizeHunt, resolveRewards, startHunt } from '../src/systems/hunt';
import { huntResearchXp } from '../src/systems/research';
import { validateContent } from '../src/systems/validateContent';
import { loadSupplies } from '../src/state/game';

const open = (): SaveData => ({ ...defaultSave(), flags: [...defaultSave().flags, 'tutorial.hexstalker.completed'] });
const atRank = (hr: number): SaveData => ({ ...defaultSave(), progression: { hrXp: 0, hunterRank: hr } });
const tablesFor = (o: string, contractId: string) =>
  CONTRACTS_BY_ID[contractId].rewardTableIds.filter((id) => REWARD_TABLES_BY_ID[id].opportunity === o);

describe('M11.1 capture rules', () => {
  it('capture opens with the licence flag only (Chapter 2 grants it; Hunter Rank alone does not)', () => {
    expect(captureUnlocked(atRank(1))).toBe(false);
    expect(captureUnlocked(atRank(CAPTURE_LICENSE_HR))).toBe(false);
    expect(captureUnlocked({ ...atRank(1), flags: [CAPTURE_LICENSE_FLAG] })).toBe(true);
  });

  it('only compatible traps hold a species', () => {
    expect(trapCompatible('shock_trap', ALIENS.rifthound)).toBe(true);
    expect(trapCompatible('gravity_snare', ALIENS.rifthound)).toBe(false);
    expect(trapCompatible('shock_trap', ALIENS.glasswraith)).toBe(false);
    expect(trapCompatible('gravity_snare', ALIENS.glasswraith)).toBe(true);
    expect(ALIENS.hexstalker.captureTraps).toEqual(['shock_trap', 'gravity_snare']);
    expect(trapHoldMs('shock_trap', ALIENS.glasswraith, 0)).toBe(0);
    expect(pickTrap({ shock_trap: 2, gravity_snare: 0 }, ALIENS.glasswraith)).toBeNull();
    expect(pickTrap({ shock_trap: 2, gravity_snare: 1 }, ALIENS.glasswraith)).toBe('gravity_snare');
  });

  it('repeated traps hold for less each time, then not at all', () => {
    const holds = [0, 1, 2, 3, 4].map((n) => trapHoldMs('shock_trap', ALIENS.rifthound, n));
    expect(holds[0]).toBe(TRAPS.shock_trap.holdMs);
    for (let i = 1; i < holds.length; i++) expect(holds[i]).toBeLessThan(holds[i - 1] || 1);
    expect(holds[3]).toBe(0);
    expect(holds[4]).toBe(0);
  });

  it('containment needs the licence, a paying contract, a held target and 25% HP or less', () => {
    const ok = { hpFrac: 0.2, trapped: true, allowed: true, licensed: true };
    expect(canContain(ok)).toBe(true);
    expect(canContain({ ...ok, hpFrac: 0.3 })).toBe(false);
    expect(canContain({ ...ok, hpFrac: 0 })).toBe(false);
    expect(canContain({ ...ok, trapped: false })).toBe(false);
    expect(canContain({ ...ok, allowed: false })).toBe(false);
    expect(canContain({ ...ok, licensed: false })).toBe(false);
    expect(captureThresholdMet(0.25)).toBe(true);
  });

  it('traps go into a hunt only once certified, capped per kind', () => {
    const s = { ...atRank(1), inventory: { ...defaultSave().inventory, shock_trap: 5, gravity_snare: 1 } };
    expect(trapsToCarry(s)).toEqual({ shock_trap: 0, gravity_snare: 0 });
    const c = { ...s, flags: [CAPTURE_LICENSE_FLAG] };
    expect(trapsToCarry(c)).toEqual({ shock_trap: MAX_TRAPS_PER_KIND, gravity_snare: 1 });
    expect(loadSupplies(c).traps).toEqual({ shock_trap: 2, gravity_snare: 1 });
    expect(loadSupplies(c).trapsUsed).toEqual({ shock_trap: 0, gravity_snare: 0 });
  });
});

describe('M11.1 capture and elimination pools', () => {
  for (const id of ['HX-017', 'RF-002', 'GW-004']) {
    it(`${id} pays exactly one of capture or elimination`, () => {
      expect(contractAllowsCapture(CONTRACTS_BY_ID[id])).toBe(true);
      const cap = tablesFor('capture', id), elim = tablesFor('elimination', id);
      expect(cap).toHaveLength(1);
      expect(elim).toHaveLength(1);
      for (const outcome of ['capture', 'elimination'] as const) {
        const r = startHunt(open(), id, outcome);
        completeHunt(r.hunt, 1000, outcome);
        const tables = resolveRewards(r.hunt).opportunities.map((o) => o.tableId);
        expect(tables).toContain(outcome === 'capture' ? cap[0] : elim[0]);
        expect(tables).not.toContain(outcome === 'capture' ? elim[0] : cap[0]);
      }
    });
  }

  it('capture-only materials come only from capture tables', () => {
    const captureOnly = ['preserved_neural_tissue', 'intact_optical_membrane', 'preserved_rift_marrow', 'living_veil_strand'];
    for (const t of Object.values(REWARD_TABLES_BY_ID)) for (const r of t.rolls)
      if (captureOnly.includes(r.itemId)) expect(['capture', 'capture:second'], t.id).toContain(t.opportunity);
    const hx = REWARD_TABLES_BY_ID.hx2_capture.rolls;
    expect(hx).toEqual([
      { itemId: 'preserved_neural_tissue', chance: 1, quantityMin: 1, quantityMax: 1 },
      { itemId: 'intact_optical_membrane', chance: 0.35, quantityMin: 1, quantityMax: 1, bonus: true },
    ]);
  });

  it('part breaks earned before a capture still pay', () => {
    const r = startHunt(open(), 'RF-002', 'p');
    r.hunt.opportunities.push('partBreak:jaw');
    r.hunt.brokenParts.push('jaw');
    completeHunt(r.hunt, 1000, 'capture');
    const opps = resolveRewards(r.hunt).opportunities.map((o) => o.opportunity);
    expect(opps).toEqual(expect.arrayContaining(['completion', 'capture', 'partBreak:jaw']));
    expect(opps).not.toContain('elimination');
  });

  it('the outcome resolves once: a later call cannot change it', () => {
    const r = startHunt(open(), 'GW-004', 'o');
    completeHunt(r.hunt, 1000, 'capture');
    completeHunt(r.hunt, 2000, 'elimination');
    expect(r.hunt.outcome).toBe('capture');
    expect(r.hunt.opportunities.filter((o) => o === 'capture' || o === 'elimination')).toEqual(['capture']);
  });

  it('a capture on a contract that does not pay for one counts as elimination', () => {
    const c = CONTRACTS_BY_ID['RF-002'];
    const was = c.allowCapture;
    c.allowCapture = false;
    try {
      const r = startHunt(open(), 'RF-002', 'x');
      completeHunt(r.hunt, 1000, 'capture');
      expect(r.hunt.outcome).toBe('elimination');
      expect(r.hunt.opportunities).not.toContain('capture');
    } finally { c.allowCapture = was; }
  });

  it('settling records the outcome, pays 75 RLXP for a capture, and never pays twice', () => {
    const r = startHunt(open(), 'RF-002', 's');
    completeHunt(r.hunt, 1000, 'capture');
    const s1 = finalizeHunt(r.save, r.hunt);
    expect(s1.pendingRewards?.outcome).toBe('capture');
    expect(s1.ledger[s1.ledger.length - 1]?.ended).toBe('capture');
    expect(s1.pendingRewards?.research?.lines).toContainEqual({ label: 'Capture', xp: 75 });
    expect(finalizeHunt(s1, r.hunt)).toBe(s1);
    const c1 = claimPendingRewards(s1);
    expect(c1.inventory.preserved_rift_marrow).toBe(1);
    expect(claimPendingRewards(c1)).toBe(c1);
    expect(huntResearchXp({ clues: [], sighted: false }, 0, true)).toContainEqual({ label: 'Elimination', xp: 60 });
  });

  it('a failed hunt has no outcome and earns nothing', () => {
    const r = startHunt(open(), 'GW-004', 'f');
    r.hunt.state = 'failed';
    const s = finalizeHunt(r.save, r.hunt);
    expect(s.pendingRewards?.outcome).toBeUndefined();
    expect(s.pendingRewards?.result.opportunities).toEqual([]);
  });
});

describe('M11.1 content', () => {
  it('traps are consumables with recipes, and content validates', () => {
    for (const k of Object.keys(TRAPS)) {
      expect(ITEMS[k].kind).toBe('consumable');
      expect(RECIPES_BY_ID[k].outputItemId).toBe(k);
    }
    expect(validateContent()).toEqual([]);
  });
});
