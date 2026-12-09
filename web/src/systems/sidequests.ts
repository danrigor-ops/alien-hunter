import { ALIENS, speciesKey } from '../data/aliens';
import { CONTRACTS_BY_ID } from '../data/contracts';
import { SIDE_QUESTS, SIDE_QUESTS_BY_ID, type SideQuest } from '../data/sidequests';
import type { FactionId, NpcId } from '../data/story';
import type { HuntOutcome, SaveData } from '../persistence/save';

export interface QuestRecord {
  state: 'active' | 'done';
  /** Per objective: hunts counted so far. Deliver objectives read the stash instead. */
  progress: number[];
}

export type QuestStatus = 'locked' | 'available' | 'active' | 'ready' | 'done';

function unlocked(save: SaveData, q: SideQuest): boolean {
  const u = q.unlock;
  return (u.flags ?? []).every((f) => save.flags.includes(f))
    && (u.steps ?? []).every((s) => save.story.done.includes(s))
    && save.progression.hunterRank >= (u.hr ?? 1);
}

/** How far one objective is: hunts counted, or items in the stash for a delivery. */
export function objectiveProgress(save: SaveData, q: SideQuest, i: number): number {
  const o = q.objectives[i];
  const rec = save.sideQuests[q.id];
  if (rec?.state === 'done') return o.count;
  if (o.kind === 'deliver') return Math.min(o.count, save.inventory[o.itemId] ?? 0);
  return Math.min(o.count, rec?.progress[i] ?? 0);
}

export function questStatus(save: SaveData, id: string): QuestStatus {
  const q = SIDE_QUESTS_BY_ID[id];
  const rec = save.sideQuests[id];
  if (rec?.state === 'done') return 'done';
  if (rec) return q.objectives.every((o, i) => objectiveProgress(save, q, i) >= o.count) ? 'ready' : 'active';
  return unlocked(save, q) ? 'available' : 'locked';
}

export function acceptQuest(save: SaveData, id: string): SaveData {
  if (questStatus(save, id) !== 'available') return save;
  const q = SIDE_QUESTS_BY_ID[id];
  return { ...save, sideQuests: { ...save.sideQuests, [id]: { state: 'active', progress: q.objectives.map(() => 0) } } };
}

/** Hands a finished quest in: takes delivered items, pays the reward, raises standing. Once only. */
export function turnInQuest(save: SaveData, id: string): SaveData {
  if (questStatus(save, id) !== 'ready') return save;
  const q = SIDE_QUESTS_BY_ID[id];
  const inventory = { ...save.inventory };
  for (const o of q.objectives) if (o.kind === 'deliver') inventory[o.itemId] = (inventory[o.itemId] ?? 0) - o.count;
  for (const [item, n] of Object.entries(q.reward.items ?? {})) inventory[item] = (inventory[item] ?? 0) + n;
  return {
    ...addStanding({ ...save, inventory, credits: save.credits + q.reward.credits }, q.reward.standing),
    sideQuests: { ...save.sideQuests, [id]: { ...save.sideQuests[id], state: 'done' } },
  };
}

export function addStanding(save: SaveData, delta: Partial<Record<FactionId, number>>): SaveData {
  const standing = { ...save.standing };
  for (const [f, n] of Object.entries(delta)) standing[f as FactionId] = (standing[f as FactionId] ?? 0) + (n ?? 0);
  return { ...save, standing };
}

/** What a cast member has for the hunter: a quest to hand in first, then one to offer. */
export function questFor(save: SaveData, npc: NpcId): { quest: SideQuest; action: 'turnIn' | 'offer' } | null {
  const mine = SIDE_QUESTS.filter((q) => q.giver === npc);
  const ready = mine.find((q) => questStatus(save, q.id) === 'ready');
  if (ready) return { quest: ready, action: 'turnIn' };
  const offer = mine.find((q) => questStatus(save, q.id) === 'available');
  return offer ? { quest: offer, action: 'offer' } : null;
}

export interface HuntFacts {
  contractId: string;
  success: boolean;
  outcome?: HuntOutcome;
  secondOutcome?: HuntOutcome;
  brokenParts: string[];
  downs: number;
}

/**
 * Counts a settled hunt toward active quests. Hunts count for each target's species
 * (variants for their base); a break counts when that species' part broke.
 */
export function applyQuestHunt(save: SaveData, h: HuntFacts): SaveData {
  const contract = CONTRACTS_BY_ID[h.contractId];
  const targets = [
    { def: ALIENS[contract.targetAlienId], outcome: h.outcome },
    ...(contract.second ? [{ def: ALIENS[contract.second.alienId], outcome: h.secondOutcome ?? h.outcome }] : []),
  ];
  let changed = false;
  const sideQuests = { ...save.sideQuests };
  for (const [id, rec] of Object.entries(save.sideQuests)) {
    if (rec.state !== 'active') continue;
    const q = SIDE_QUESTS_BY_ID[id];
    const progress = [...rec.progress];
    q.objectives.forEach((o, i) => {
      if (o.kind === 'deliver') return;
      const hits = targets.filter((t) => speciesKey(t.def) === o.species);
      if (!hits.length) return;
      if (o.kind === 'hunt') {
        if (!h.success || (o.noDowns && h.downs > 0)) return;
        progress[i] += hits.filter((t) => !o.outcome || t.outcome === o.outcome).length;
      } else if (h.brokenParts.includes(o.partId) && hits.some((t) => t.def.parts.some((p) => p.id === o.partId))) {
        progress[i] += 1;
      }
    });
    if (progress.some((n, i) => n !== rec.progress[i])) { sideQuests[id] = { ...rec, progress }; changed = true; }
  }
  return changed ? { ...save, sideQuests } : save;
}
