import { describe, expect, it } from 'vitest';
import { CONTRACTS, CONTRACTS_BY_ID } from '../src/data/contracts';
import { MODIFIERS, MODIFIER_IDS } from '../src/data/modifiers';
import { defaultSave, type SaveData } from '../src/persistence/save';
import { applyModifierCredits, completeHunt, failHunt, finalizeHunt, modifierBonus, resolveRewards, startHunt } from '../src/systems/hunt';
import { huntXp } from '../src/systems/rank';
import { validateContent } from '../src/systems/validateContent';

const open = (): SaveData => ({ ...defaultSave(), flags: ['tutorial.hexstalker.completed'] });

describe('M11.4 mission modifiers', () => {
  it('four modifiers, each with a positive bonus; content validates', () => {
    expect(MODIFIER_IDS).toEqual(['storm', 'frenzy', 'lean', 'rush']);
    for (const m of Object.values(MODIFIERS)) expect(m.bonus).toBeGreaterThan(0);
    expect(validateContent()).toEqual([]);
  });

  it('contracts control them: the tutorial and story missions take none, the others allow all four', () => {
    expect(CONTRACTS_BY_ID['HX-017'].modifiers).toBeUndefined();
    expect(CONTRACTS_BY_ID['ST-101'].modifiers).toBeUndefined();
    for (const c of CONTRACTS.filter((x) => !x.tutorialTracks && !x.story)) expect(c.modifiers).toEqual(MODIFIER_IDS);
    expect(() => startHunt(defaultSave(), 'HX-017', 'n', ['storm'])).toThrow();
  });

  it('chosen modifiers are stored on the hunt in a fixed order, without duplicates', () => {
    const { hunt } = startHunt(open(), 'RF-002', 'n', ['rush', 'storm', 'rush']);
    expect(hunt.modifiers).toEqual(['storm', 'rush']);
    expect(startHunt(open(), 'RF-002', 'n').hunt.modifiers).toBeUndefined();
  });

  it('bonuses add up', () => {
    expect(modifierBonus(undefined)).toBe(0);
    expect(modifierBonus(['storm', 'frenzy'])).toBe(0.45);
    expect(modifierBonus(MODIFIER_IDS)).toBe(0.8);
  });

  it('a successful modified hunt pays extra credits and HRXP, with the same items', () => {
    const s0 = open();
    const plain = startHunt(s0, 'RF-002', 'same');
    const modded = startHunt(s0, 'RF-002', 'same', ['frenzy', 'lean']);
    // Same hunt id and seed, so the same rolls.
    expect(modded.hunt.seed).toBe(plain.hunt.seed);
    for (const h of [plain.hunt, modded.hunt]) completeHunt(h, 90000);
    const a = resolveRewards(plain.hunt), b = applyModifierCredits(resolveRewards(modded.hunt), modded.hunt.modifiers);
    expect(b.items).toEqual(a.items);
    expect(b.credits).toBe(a.credits + Math.round(a.credits * 0.4));
    expect(b.opportunities[b.opportunities.length - 1].label).toBe('Modifiers +40%');
    const s = finalizeHunt(modded.save, modded.hunt);
    expect(s.pendingRewards?.modifiers).toEqual(['frenzy', 'lean']);
    const base = huntXp('RF-002', true, 0, 0).total;
    expect(s.pendingRewards?.rank?.xp).toBe(base + Math.round(base * 0.4));
  });

  it('a failed modified hunt pays nothing extra', () => {
    const { save, hunt } = startHunt(open(), 'RF-002', 'f', ['rush']);
    failHunt(hunt, RUSH_MS);
    const s = finalizeHunt(save, hunt);
    expect(s.pendingRewards?.result.credits).toBe(0);
    expect(s.pendingRewards?.rank?.lines.some((l) => l.label.startsWith('Modifiers'))).toBe(false);
  });
});

const RUSH_MS = 8 * 60 * 1000;
