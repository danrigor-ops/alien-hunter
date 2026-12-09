import { applyHuntXp } from './rank';
import { applyHuntResearch, researchOf, type ResearchEvents } from './research';
import { CONTRACTS_BY_ID, type ContractDefinition } from '../data/contracts';
import { ALIENS, speciesKey } from '../data/aliens';
import { REWARD_TABLES, type RewardOpportunity } from '../data/rewards';
import type { HuntOutcome, SaveData } from '../persistence/save';
import { contractAllowsCapture } from './capture';
import { applyQuestHunt } from './sidequests';
import type { PartOutcome } from './alienState';
import { rollOpportunities, type RewardResult } from './loot';
import { hashString } from './rng';
import { MODIFIERS, MODIFIER_IDS, type ModifierId } from '../data/modifiers';

export interface HuntInstance {
  huntId: string;
  contractId: string;
  seed: number;
  state: 'active' | 'success' | 'failed';
  brokenParts: string[];
  opportunities: RewardOpportunity[];
  downs: number;
  elapsedMs: number;
  /** Set when the hunt succeeds (M11.1). */
  outcome?: HuntOutcome;
  /** How each part ended the hunt (M11.2), recorded by the scene when the hunt ends. */
  partOutcomes?: Record<string, PartOutcome>;
  /** Hazard pulses that hit the target (M11.2), by element, with damage and stuns. */
  env?: { arc: number; thermal: number; damage: number; stuns: number };
  /** Traps that have sprung on the target this hunt; later ones hold for less. */
  trapsSprung?: number;
  /** Double threat (M11.4b): how the second target ended. */
  secondOutcome?: HuntOutcome;
  /** Mission modifiers chosen at deploy (M11.4). */
  modifiers?: ModifierId[];
  /** Research events (M9.2). Missing on hunts started before v0.13. */
  research?: ResearchEvents;
}

export function isContractUnlocked(save: SaveData, contract: ContractDefinition): boolean {
  if (storyMissionDone(save, contract)) return false;
  if (save.unlockedContractIds.includes(contract.id)) return true;
  if (!(contract.unlockConditions.length > 0 && contract.unlockConditions.every((f) => save.flags.includes(f)))) return false;
  return gateMet(save, contract);
}

/** A story mission (M12.2) plays once: cleared means gone. */
export function storyMissionDone(save: SaveData, contract: ContractDefinition): boolean {
  return !!contract.story && ((save.clears[contract.id] ?? 0) > 0 || save.flags.includes(`cleared:${contract.id}`));
}

/** Variant hunts' Hunter Rank and research gate (M11.3). Contracts without one always pass. */
export function gateMet(save: SaveData, contract: ContractDefinition): boolean {
  const g = contract.gate;
  if (!g) return true;
  const alien = ALIENS[contract.targetAlienId];
  return save.progression.hunterRank >= g.hr && researchOf(save, speciesKey(alien)).rl >= g.rl;
}

/** Starts a new hunt instance. Returns the updated save (hunt counter bumped) and the hunt. */
export function startHunt(save: SaveData, contractId: string, nonce: string, modifiers: ModifierId[] = []): { save: SaveData; hunt: HuntInstance } {
  const contract = CONTRACTS_BY_ID[contractId];
  if (!contract) throw new Error(`Unknown contract ${contractId}`);
  if (contract.comingSoon) throw new Error(`Contract ${contractId} is not playable yet`);
  if (!isContractUnlocked(save, contract)) throw new Error(`Contract ${contractId} is locked`);
  for (const m of modifiers) if (!(contract.modifiers ?? []).includes(m)) throw new Error(`Contract ${contractId} does not allow ${m}`);
  const mods = MODIFIER_IDS.filter((m) => modifiers.includes(m));
  const counter = save.huntCounter + 1;
  const huntId = `${contractId}#${counter}-${nonce}`;
  return {
    save: { ...save, huntCounter: counter, expeditions: (save.expeditions ?? 0) + 1 },
    hunt: {
      huntId,
      contractId,
      seed: hashString(huntId),
      state: 'active',
      brokenParts: [],
      opportunities: [],
      downs: 0,
      elapsedMs: 0,
      research: { clues: [], sighted: false },
      ...(mods.length ? { modifiers: mods } : {}),
    },
  };
}

/** Total bonus fraction for a set of mission modifiers (M11.4). */
export function modifierBonus(mods: ModifierId[] | undefined): number {
  return Math.round((mods ?? []).reduce((n, m) => n + MODIFIERS[m].bonus, 0) * 100) / 100;
}

/** Credits the modifiers add to a successful hunt's rolled rewards, as their own line. Items never change. */
export function applyModifierCredits(result: RewardResult, mods: ModifierId[] | undefined): RewardResult {
  const bonus = modifierBonus(mods);
  if (bonus <= 0 || result.opportunities.length === 0) return result;
  const credits = Math.round(result.credits * bonus);
  return {
    ...result,
    credits: result.credits + credits,
    opportunities: [...result.opportunities, {
      opportunity: 'optional:modifiers', tableId: 'modifiers', label: `Modifiers +${Math.round(bonus * 100)}%`, items: {}, credits,
    }],
  };
}

/**
 * Records a part break. Returns true only the first time a part breaks in this hunt,
 * so a part can earn its reward opportunity at most once.
 */
export function registerPartBreak(hunt: HuntInstance, partId: string): boolean {
  if (hunt.state !== 'active' || hunt.brokenParts.includes(partId)) return false;
  const c = CONTRACTS_BY_ID[hunt.contractId];
  // Double threat (M11.4b): parts of either target count; the validator keeps their ids distinct.
  const part = [ALIENS[c.targetAlienId], c.second ? ALIENS[c.second.alienId] : undefined]
    .flatMap((a) => a?.parts ?? []).find((p) => p.id === partId);
  if (!part) return false;
  hunt.brokenParts.push(partId);
  hunt.opportunities.push(`${part.breakKind}:${partId}` as RewardOpportunity);
  return true;
}

export function registerDown(hunt: HuntInstance): void {
  if (hunt.state === 'active') hunt.downs += 1;
}

/**
 * Ends a hunt in success. The outcome is resolved once: capture and elimination never
 * both apply. A capture on a contract that does not pay for one counts as elimination.
 */
export function completeHunt(hunt: HuntInstance, elapsedMs: number, outcome: HuntOutcome = 'elimination', secondOutcome?: HuntOutcome): void {
  if (hunt.state !== 'active') return;
  const contract = CONTRACTS_BY_ID[hunt.contractId];
  if (outcome === 'capture' && !contractAllowsCapture(contract)) outcome = 'elimination';
  hunt.state = 'success';
  hunt.elapsedMs = elapsedMs;
  hunt.outcome = outcome;
  hunt.opportunities.push('completion');
  hunt.opportunities.push(outcome);
  // Double threat (M11.4b): the second target pays from its own exclusive pool.
  if (contract.second) {
    let o2: HuntOutcome = secondOutcome ?? 'elimination';
    if (o2 === 'capture' && !contractAllowsCapture(contract)) o2 = 'elimination';
    hunt.secondOutcome = o2;
    hunt.opportunities.push(`${o2}:second`);
  }
  if (hunt.downs === 0) hunt.opportunities.push('optional:noDowns');
}

export function failHunt(hunt: HuntInstance, elapsedMs: number): void {
  if (hunt.state !== 'active') return;
  hunt.state = 'failed';
  hunt.elapsedMs = elapsedMs;
}

/** Failed hunts earn nothing: part rewards are success-only in this slice. */
export function resolveRewards(hunt: HuntInstance): RewardResult {
  if (hunt.state !== 'success') return { items: {}, credits: 0, opportunities: [] };
  const contract = CONTRACTS_BY_ID[hunt.contractId];
  const tables = REWARD_TABLES.filter((t) => contract.rewardTableIds.includes(t.id));
  return rollOpportunities(hunt.seed, hunt.opportunities, tables);
}

/**
 * Rolls rewards once and stores them as unclaimed in the save, together with
 * records and unlock flags. Calling again for the same hunt changes nothing.
 */
export function finalizeHunt(save: SaveData, hunt: HuntInstance): SaveData {
  if (hunt.state === 'active') throw new Error('Hunt still active');
  if (isSettled(save, hunt.huntId)) return save;
  const result = applyModifierCredits(resolveRewards(hunt), hunt.modifiers);
  const rank = applyHuntXp(save, hunt.contractId, hunt.state === 'success', hunt.brokenParts.length, hunt.downs, hunt.state === 'success' ? modifierBonus(hunt.modifiers) : 0);
  const outcome = hunt.state === 'success' ? hunt.outcome ?? 'elimination' : undefined;
  const events = hunt.research ?? { clues: [], sighted: false };
  const study = applyHuntResearch(rank.save, hunt.contractId, events, hunt.brokenParts, hunt.state === 'success', outcome);
  // Double threat (M11.4b): the second target's species gets its own research and SRC.
  const study2 = CONTRACTS_BY_ID[hunt.contractId].second
    ? applyHuntResearch(study.save, hunt.contractId, events, hunt.brokenParts, hunt.state === 'success',
      hunt.state === 'success' ? hunt.secondOutcome ?? 'elimination' : undefined, 'second')
    : undefined;
  const studied = study2?.save ?? study.save;
  const next: SaveData = {
    ...save,
    completedHuntIds: [...save.completedHuntIds, hunt.huntId].slice(-200),
    ledger: [...save.ledger, {
      huntId: hunt.huntId,
      contractId: hunt.contractId,
      outcome: hunt.state === 'success' ? 'success' : 'failed',
      settledAt: Date.now(),
      credits: result.credits,
      items: { ...result.items },
      hrXp: rank.xp.total,
      rlXp: study.research.total,
      ...(outcome ? { ended: outcome } : {}),
    }],
    pendingRewards: {
      huntId: hunt.huntId,
      contractId: hunt.contractId,
      success: hunt.state === 'success',
      elapsedMs: hunt.elapsedMs,
      brokenParts: [...hunt.brokenParts],
      downs: hunt.downs,
      result,
      claimed: false,
      ...(outcome ? { outcome } : {}),
      ...(hunt.secondOutcome && outcome ? { secondOutcome: hunt.secondOutcome } : {}),
      ...(study2 ? { research2: study2.research } : {}),
      ...(hunt.modifiers?.length ? { modifiers: [...hunt.modifiers] } : {}),
      ...(hunt.env ? { env: { ...hunt.env } } : {}),
      ...(hunt.partOutcomes ? { partOutcomes: { ...hunt.partOutcomes } } : {}),
      rank: { xp: rank.xp.total, lines: rank.xp.lines, before: rank.rankBefore, after: rank.rankAfter, promotion: rank.promotion?.title },
      research: study.research,
    },
    flags: studied.flags,
    progression: rank.save.progression,
    research: studied.research,
  };
  if (hunt.state === 'success') {
    const contract = CONTRACTS_BY_ID[hunt.contractId];
    const flags = [...next.flags];
    const captured = outcome === 'capture' ? [`captured:${hunt.contractId}`] : [];
    for (const f of [`cleared:${hunt.contractId}`, ...captured, ...(contract.onClearFlags ?? [])]) if (!flags.includes(f)) flags.push(f);
    next.flags = flags;
    next.clears = { ...save.clears, [hunt.contractId]: (save.clears[hunt.contractId] ?? 0) + 1 };
    const best = save.bestHunts[hunt.contractId];
    if (best === undefined || hunt.elapsedMs < best) next.bestHunts = { ...save.bestHunts, [hunt.contractId]: hunt.elapsedMs };
  }
  // Side quests (M12.3) count the settled hunt.
  return applyQuestHunt(next, {
    contractId: hunt.contractId, success: hunt.state === 'success', outcome, secondOutcome: hunt.secondOutcome,
    brokenParts: hunt.brokenParts, downs: hunt.downs,
  });
}

/** True once a hunt has been settled, so its rewards can never be rolled or paid again. */
export function isSettled(save: SaveData, huntId: string): boolean {
  return save.ledger.some((e) => e.huntId === huntId)
    || save.completedHuntIds.includes(huntId)
    || save.pendingRewards?.huntId === huntId;
}

/** Moves pending rewards into the inventory. Claiming twice adds nothing. */
export function claimPendingRewards(save: SaveData): SaveData {
  const pending = save.pendingRewards;
  if (!pending || pending.claimed) return save;
  const inventory = { ...save.inventory };
  for (const [id, n] of Object.entries(pending.result.items)) inventory[id] = (inventory[id] ?? 0) + n;
  return {
    ...save,
    inventory,
    credits: save.credits + pending.result.credits,
    pendingRewards: { ...pending, claimed: true },
  };
}

/** Removes consumables used during a hunt (spent on success or failure). */
export function spendSupplies(save: SaveData, used: Record<string, number>): SaveData {
  const inventory = { ...save.inventory };
  for (const [id, n] of Object.entries(used)) inventory[id] = Math.max(0, (inventory[id] ?? 0) - n);
  return { ...save, inventory };
}

/** A track read for the first time this hunt. */
export function registerClue(hunt: HuntInstance, index: number): void {
  if (hunt.state !== 'active') return;
  hunt.research ??= { clues: [], sighted: false };
  if (!hunt.research.clues.includes(index)) hunt.research.clues.push(index);
}

export function registerSighting(hunt: HuntInstance, slot: 'primary' | 'second' = 'primary'): void {
  if (hunt.state !== 'active') return;
  hunt.research ??= { clues: [], sighted: false };
  if (slot === 'second') hunt.research.sightedSecond = true;
  else hunt.research.sighted = true;
}
