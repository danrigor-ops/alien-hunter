import { describe, expect, it } from 'vitest';
import { ALIENS, speciesKey } from '../src/data/aliens';
import { CONTRACTS, CONTRACTS_BY_ID } from '../src/data/contracts';
import { REWARD_TABLES_BY_ID } from '../src/data/rewards';
import { EXCHANGE, SRC, variantFlag } from '../src/data/exchange';
import { RL_THRESHOLDS, RLXP } from '../src/data/research';
import { defaultSave, type SaveData } from '../src/persistence/save';
import { gateMet, isContractUnlocked } from '../src/systems/hunt';
import { applyHuntResearch, checkExchange, huntSrc, knownSpecies } from '../src/systems/research';
import { validateContent } from '../src/systems/validateContent';

const VARIANTS = ['rifthound_alpha', 'hexstalker_alpha', 'glasswraith_mutated', 'hexstalker_mutated'];
const with_ = (hr: number, research: Record<string, number> = {}): SaveData => ({
  ...defaultSave(),
  flags: ['tutorial.hexstalker.completed'],
  progression: { hrXp: 0, hunterRank: hr },
  research: Object.fromEntries(Object.entries(research).map(([k, rl]) => [k, { rlXp: RL_THRESHOLDS[rl - 1], src: 0 }])),
});
const contractFor = (alienId: string) => CONTRACTS.find((c) => c.targetAlienId === alienId)!;

describe('M11.3 variant definitions', () => {
  it('the four agreed variants exist, each on a standard species with a built entity class', () => {
    expect(VARIANTS.map((id) => ALIENS[id].variant)).toEqual(['alpha', 'alpha', 'mutated', 'mutated']);
    for (const id of VARIANTS) {
      const a = ALIENS[id];
      expect(ALIENS[a.baseId!].variant).toBe('normal');
      expect(['hexstalker', 'rifthound', 'glasswraith']).toContain(speciesKey(a));
      expect(a.look).toBeTruthy();
      expect(a.maxHp).toBeGreaterThan(ALIENS[a.baseId!].maxHp);
    }
    expect(validateContent()).toEqual([]);
  });

  it('Alphas keep the base skeleton: same parts and moves, tougher', () => {
    for (const id of ['rifthound_alpha', 'hexstalker_alpha']) {
      const a = ALIENS[id], b = ALIENS[a.baseId!];
      expect(a.parts.map((p) => p.id)).toEqual(b.parts.map((p) => p.id));
      expect(Object.keys(a.moves).sort()).toEqual(Object.keys(b.moves).sort());
      a.parts.forEach((p, i) => expect(p.maxHp).toBeGreaterThan(b.parts[i].maxHp));
    }
    expect(ALIENS.rifthound_alpha.pack!.count).toBe(3);
    expect(ALIENS.hexstalker_alpha.retreatAt).toEqual([0.6, 0.3]);
  });

  it('each Mutated variant adds a new major move, stopped by breaking a part', () => {
    const gw = ALIENS.glasswraith_mutated, hx = ALIENS.hexstalker_mutated;
    expect(gw.moves.bloom).toBeTruthy();
    expect(ALIENS.glasswraith.moves.bloom).toBeUndefined();
    expect(gw.parts.find((p) => p.id === 'prism')!.onBreakDisableMoves).toContain('bloom');
    expect(hx.moves.surge).toBeTruthy();
    expect(ALIENS.hexstalker.moves.surge).toBeUndefined();
    expect(hx.parts.find((p) => p.id === 'plating')!.onBreakDisableMoves).toEqual(['surge']);
    // Base species are untouched.
    expect(ALIENS.glasswraith.parts.find((p) => p.id === 'prism')!.onBreakDisableMoves).toEqual(['decoys']);
  });

  it('reactions stay on the Spec 01 scale', () => {
    const scale = [0, 0.5, 0.75, 1, 1.25, 1.5];
    for (const id of VARIANTS) for (const r of Object.values(ALIENS[id].elements ?? {})) expect(scale).toContain(r);
  });
});

describe('M11.3 variant contracts', () => {
  it('one repeatable contract per variant, with its own completion pool and the base part tables', () => {
    for (const id of VARIANTS) {
      const c = contractFor(id);
      expect(c.repeatable).toBe(true);
      expect(c.gate).toBeTruthy();
      const comp = c.rewardTableIds.filter((t) => REWARD_TABLES_BY_ID[t].opportunity === 'completion');
      expect(comp).toHaveLength(1);
      expect(CONTRACTS.filter((o) => o.rewardTableIds.includes(comp[0]))).toHaveLength(1);
    }
  });

  it('interim gates: Hunter Rank and research level on the base species', () => {
    const rf = CONTRACTS_BY_ID['RF-A11'];
    expect(isContractUnlocked(with_(4, { rifthound: 5 }), rf)).toBe(false);
    expect(isContractUnlocked(with_(5, { rifthound: 1 }), rf)).toBe(false);
    expect(isContractUnlocked(with_(5, { rifthound: 2 }), rf)).toBe(true);
    // Research on another species does not count.
    expect(gateMet(with_(11, { glasswraith: 5 }), rf)).toBe(false);
    expect(CONTRACTS_BY_ID['HX-A31'].gate).toEqual({ hr: 9, rl: 2 });
    expect(CONTRACTS_BY_ID['HX-M41'].gate).toEqual({ hr: 11, rl: 3 });
    expect(CONTRACTS_BY_ID['GW-M21'].gate).toEqual({ hr: 7, rl: 3 });
    expect(isContractUnlocked(with_(11, { hexstalker: 3 }), CONTRACTS_BY_ID['HX-M41'])).toBe(true);
    // Standard contracts have no gate.
    expect(gateMet(with_(1), CONTRACTS_BY_ID['RF-002'])).toBe(true);
  });
});

describe('M11.3 research and SRC', () => {
  it('a variant hunt pays +2 SRC to its base species (Spec 02)', () => {
    expect(huntSrc('RF-A11', true, [])).toBe(SRC.perVariantHunt);
    expect(huntSrc('RF-A11', true, ['jaw', 'quills', 'haunches'])).toBe(SRC.perVariantHunt + SRC.allParts);
    expect(huntSrc('RF-A11', false, ['jaw'])).toBe(0);
    expect(huntSrc('RF-002', true, [])).toBe(SRC.perHunt);
    const { save, research } = applyHuntResearch(with_(5), 'RF-A11', { clues: [], sighted: true }, [], true);
    expect(research.species).toBe('rifthound');
    expect(save.research.rifthound.src).toBe(2);
    expect(save.research.rifthound_alpha).toBeUndefined();
  });

  it('discovering a variant pays +40 RLXP once and records it', () => {
    const first = applyHuntResearch(with_(5), 'RF-A11', { clues: [], sighted: true }, [], false);
    expect(first.research.lines.find((l) => l.label.startsWith('New variant'))?.xp).toBe(RLXP.variantDiscovery);
    expect(first.save.flags).toContain(variantFlag('rifthound_alpha'));
    const again = applyHuntResearch(first.save, 'RF-A11', { clues: [], sighted: true }, [], false);
    expect(again.research.lines.some((l) => l.label.startsWith('New variant'))).toBe(false);
    // Not sighting it does not count as discovery.
    const unseen = applyHuntResearch(with_(5), 'RF-A11', { clues: [], sighted: false }, [], false);
    expect(unseen.save.flags).not.toContain(variantFlag('rifthound_alpha'));
    // A standard hunt never adds a discovery line.
    expect(applyHuntResearch(with_(1), 'RF-002', { clues: [], sighted: true }, [], true).research.lines.some((l) => l.label.startsWith('New'))).toBe(false);
  });

  it('variants are not listed as separate species in the notebook', () => {
    const s = applyHuntResearch(with_(5), 'RF-A11', { clues: [], sighted: true }, [], true).save;
    expect(knownSpecies(s)).toEqual(['rifthound']);
  });

  it('mutated specials cost 16 SRC at RL 5 and need the variant discovered', () => {
    const e = EXCHANGE.find((x) => x.itemId === 'mutated_neural_core')!;
    expect(e).toMatchObject({ species: 'hexstalker', src: 16, rl: 5, variant: 'hexstalker_mutated' });
    const rich = { ...with_(11), research: { hexstalker: { rlXp: RL_THRESHOLDS[4], src: 30 } } };
    expect(checkExchange(rich, e)).toEqual({ ok: false, reason: 'variant' });
    expect(checkExchange({ ...rich, flags: [...rich.flags, variantFlag('hexstalker_mutated')] }, e)).toEqual({ ok: true });
    expect(EXCHANGE.some((x) => x.itemId === 'mutated_heart_prism' && x.variant === 'glasswraith_mutated')).toBe(true);
  });
});

describe('M11.3 settlement', () => {
  it('finalizing a variant hunt keeps the discovery flag and pays the base species', async () => {
    const { startHunt, completeHunt, finalizeHunt, registerSighting } = await import('../src/systems/hunt');
    const base = with_(11, { hexstalker: 3 });
    const started = startHunt(base, 'HX-M41', 'n1');
    registerSighting(started.hunt);
    completeHunt(started.hunt, 60000, 'elimination');
    const s = finalizeHunt(started.save, started.hunt);
    expect(s.flags).toContain(variantFlag('hexstalker_mutated'));
    expect(s.flags).toContain('cleared:HX-M41');
    expect(s.research.hexstalker.src).toBe(2);
    expect(s.pendingRewards?.research?.species).toBe('hexstalker');
  });
});
