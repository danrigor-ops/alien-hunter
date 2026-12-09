import type { ItemId, GearSlot } from '../data/items';
import type { ModifierId } from '../data/modifiers';
import type { RewardResult } from '../systems/loot';
import { CONTRACTS_BY_ID } from '../data/contracts';
import { rankFor } from '../systems/rank';
import { RLXP } from '../data/research';
import { emptyStory, type StoryState } from '../systems/story';
import type { QuestRecord } from '../systems/sidequests';
import { CUTSCENES, type FactionId } from '../data/story';
import { CAPTURE_LICENSE_FLAG, CAPTURE_LICENSE_HR } from '../data/capture';

export const SAVE_VERSION = 16;
/** Bumped when content IDs change in a way a save needs to know about. */
export const CONTENT_VERSION = '0.36.1';
export const SAVE_KEY = 'alien-hunter/save';

export interface PendingRewards {
  huntId: string;
  contractId: string;
  success: boolean;
  elapsedMs: number;
  brokenParts: string[];
  downs: number;
  result: RewardResult;
  claimed: boolean;
  /** How each part ended the hunt (M11.2). Missing on hunts settled before v0.21. */
  partOutcomes?: Record<string, 'intact' | 'damaged' | 'critical' | 'broken' | 'severed'>;
  /** Hazard pulses that hit the target (M11.2). */
  env?: { arc: number; thermal: number; damage: number; stuns: number };
  /** How a successful hunt ended (M11.1). Missing means elimination. */
  outcome?: HuntOutcome;
  /** Double threat (M11.4b): how the second target ended, and its research. */
  secondOutcome?: HuntOutcome;
  research2?: { species: string; total: number; lines: { label: string; xp: number }[]; before: number; after: number; src?: number };
  /** Mission modifiers the hunter chose (M11.4). */
  modifiers?: ModifierId[];
  /** Hunter Rank change from this hunt (M9.1). Missing on hunts settled before v0.12. */
  /** Species research from this hunt (M9.2). */
  research?: { species: string; total: number; lines: { label: string; xp: number }[]; before: number; after: number; src?: number };
  rank?: { xp: number; lines: { label: string; xp: number }[]; before: number; after: number; promotion?: string };
}

/** One settled hunt. A hunt ID appears here at most once, so it can never pay twice. */
export interface LedgerEntry {
  huntId: string;
  contractId: string;
  outcome: 'success' | 'failed';
  settledAt: number;
  credits: number;
  items: Record<ItemId, number>;
  hrXp?: number;
  rlXp?: number;
  /** Set on successful hunts from M11.1 on. */
  ended?: HuntOutcome;
}

/** Capture and elimination are mutually exclusive ways for a successful hunt to end. */
export type HuntOutcome = 'elimination' | 'capture';

/** Per-species research. RL XP and SRC are separate balances and never convert into each other. */
export interface SpeciesResearch {
  rlXp: number;
  src: number;
}

/** Story and access flags from Spec 03, kept as plain strings in `flags`. */
export const FLAGS = {
  ghostRailTraining: 'region.ghost_rail.training_access',
  ghostRailFull: 'region.ghost_rail.full_access',
  hexTutorialDone: 'tutorial.hexstalker.completed',
} as const;

export interface SaveData {
  version: number;
  /** Random ID for this save, used to tell exported saves apart. */
  saveId: string;
  /** Goes up by one on every write. */
  revision: number;
  createdAt: number;
  updatedAt: number;
  contentVersion: string;
  credits: number;
  inventory: Record<ItemId, number>;
  equipped: Record<GearSlot, ItemId | null>;
  /** Installed augments, one entry per slot (M8.5). */
  augments: (ItemId | null)[];
  unlockedContractIds: string[];
  flags: string[];
  /** Best clear time in ms per contract. */
  bestHunts: Record<string, number>;
  clears: Record<string, number>;
  completedHuntIds: string[];
  huntCounter: number;
  pendingRewards?: PendingRewards;
  /** Hunter Rank progress (M9.1). XP past a promotion is banked until the assignment is cleared. */
  progression: { hrXp: number; hunterRank: number };
  research: Record<string, SpeciesResearch>;
  ledger: LedgerEntry[];
  /** Recipe ids the hunter is working toward (M9.4). */
  wishlist: string[];
  /** Hunts and free-roam trips started, ever (M10.2). Gathering nodes respawn by this count, not by clock. */
  expeditions: number;
  /** Gathering node key -> the expedition it was last gathered on (M10.2). */
  gathered: Record<string, number>;
  /** Campaign progress (M12): steps done, cutscenes seen, choices made. */
  story: StoryState;
  /** Side quests accepted (M12.3), by id. Missing means never accepted. */
  sideQuests: Record<string, QuestRecord>;
  /** Faction standing (M12.3), raised by choices and side quests. Endings will read it. */
  standing: Partial<Record<FactionId, number>>;
}

function newSaveId(): string {
  return `sv-${Date.now().toString(36)}-${Math.floor(Math.random() * 0xffffff).toString(36)}`;
}

export function defaultSave(now = Date.now()): SaveData {
  return {
    version: SAVE_VERSION,
    saveId: newSaveId(),
    revision: 0,
    createdAt: now,
    updatedAt: now,
    contentVersion: CONTENT_VERSION,
    credits: 400,
    inventory: { salvage_blade: 1, salvage_razors: 1, salvage_hammer: 1, salvage_lance: 1, salvage_greatsword: 1, salvage_rifle: 1, salvage_caster: 1, cyan_visor: 1, street_jacket: 1, guild_gloves: 1, guild_belt: 1, guild_boots: 1, medgel: 4 },
    equipped: { weapon: 'salvage_blade', head: 'cyan_visor', body: 'street_jacket', arms: 'guild_gloves', waist: 'guild_belt', legs: 'guild_boots' },
    augments: [null, null, null],
    unlockedContractIds: ['HX-017'],
    flags: [FLAGS.ghostRailTraining],
    bestHunts: {},
    clears: {},
    completedHuntIds: [],
    huntCounter: 0,
    progression: { hrXp: 0, hunterRank: 1 },
    research: {},
    ledger: [],
    wishlist: [],
    expeditions: 0,
    gathered: {},
    story: emptyStory(),
    sideQuests: {},
    standing: {},
  };
}

/** Minimal storage surface so tests can use an in-memory store. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStorage implements StorageLike {
  private data = new Map<string, string>();
  getItem(key: string) { return this.data.has(key) ? this.data.get(key)! : null; }
  setItem(key: string, value: string) { this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
}

/**
 * Upgrades older save shapes one version at a time. Every step only adds or
 * renames; nothing the player owns is dropped.
 */
export function migrate(raw: any): SaveData {
  if (!raw || typeof raw !== 'object') return defaultSave();
  let v = typeof raw.version === 'number' ? raw.version : 0;
  if (v > SAVE_VERSION) throw new Error(`Save version ${v} is newer than this build`);
  let save: any = raw;
  if (v < 1) { save = migrateV0toV1(save); v = 1; }
  if (v < 2) { save = migrateV1toV2(save); v = 2; }
  if (v < 3) { save = migrateV2toV3(save); v = 3; }
  if (v < 4) { save = migrateV3toV4(save); v = 4; }
  if (v < 5) { save = migrateV4toV5(save); v = 5; }
  if (v < 6) { save = migrateV5toV6(save); v = 6; }
  if (v < 7) { save = migrateV6toV7(save); v = 7; }
  if (v < 8) { save = migrateV7toV8(save); v = 8; }
  if (v < 9) { save = migrateV8toV9(save); v = 9; }
  if (v < 10) { save = migrateV9toV10(save); v = 10; }
  if (v < 11) { save = migrateV10toV11(save); v = 11; }
  if (v < 12) { save = { ...save, version: 12, contentVersion: CONTENT_VERSION, wishlist: Array.isArray(save.wishlist) ? save.wishlist : [] }; v = 12; } // M9.4: empty wishlist
  // M10.2: expedition count starts from the hunts already played; no node has been gathered yet.
  if (v < 13) { save = { ...save, version: 13, contentVersion: CONTENT_VERSION, expeditions: save.huntCounter ?? 0, gathered: {} }; v = 13; }
  // M12.1: the story starts at the beginning. Past clears complete their steps the next time the hub opens.
  if (v < 14) { save = { ...save, version: 14, contentVersion: CONTENT_VERSION, story: save.story ?? emptyStory() }; v = 14; }
  if (v < 15) { save = migrateV14toV15(save); v = 15; }
  if (v < 16) { save = migrateV15toV16(save); v = 16; }
  return save as SaveData;
}

/** v0 -> v1: fill in fields that did not exist yet. */
function migrateV0toV1(raw: any): any {
  const base = defaultSave();
  const { saveId: _a, revision: _b, createdAt: _c, updatedAt: _d, contentVersion: _e, progression: _f, research: _g, ledger: _h, ...v1base } = base;
  return {
    ...v1base,
    ...raw,
    flags: Array.isArray(raw.flags) ? raw.flags : [],
    inventory: { ...(raw.inventory ?? base.inventory) },
    equipped: { ...base.equipped, ...(raw.equipped ?? {}) },
    version: 1,
  };
}

/**
 * v1 -> v2: adds save identity, progression, research and the reward ledger,
 * and the Ghost Rail access flags. Old saves keep training access; the Hexstalker
 * tutorial counts as done only if HX-017 was actually cleared. Chapter 4 full
 * access is never granted by migration.
 */
function migrateV1toV2(v1: any): any {
  const now = Date.now();
  const flags: string[] = [...v1.flags];
  const add = (f: string) => { if (!flags.includes(f)) flags.push(f); };
  add(FLAGS.ghostRailTraining);
  if (flags.includes('cleared:HX-017') || (v1.clears?.['HX-017'] ?? 0) > 0) add(FLAGS.hexTutorialDone);
  return {
    ...v1,
    version: 2,
    saveId: v1.saveId ?? newSaveId(),
    revision: v1.revision ?? 0,
    createdAt: v1.createdAt ?? now,
    updatedAt: v1.updatedAt ?? now,
    contentVersion: CONTENT_VERSION,
    flags,
    progression: v1.progression ?? { hrXp: 0, hunterRank: 1 },
    research: v1.research ?? {},
    ledger: v1.ledger ?? [],
  };
}

/**
 * v2 -> v3 (M8.1 weapon classes): every hunter gets the Guild-issue Salvage Razors
 * so the second weapon class can be tried. Nothing is removed or re-equipped.
 */
function migrateV2toV3(v2: any): any {
  const inventory = { ...v2.inventory };
  const ownsRazors = (inventory.salvage_razors ?? 0) > 0 || (inventory.rift_razors ?? 0) > 0
    || v2.equipped?.weapon === 'salvage_razors' || v2.equipped?.weapon === 'rift_razors';
  if (!ownsRazors) inventory.salvage_razors = 1;
  return { ...v2, version: 3, contentVersion: CONTENT_VERSION, inventory };
}

/** v3 -> v4 (M8.2): the Guild-issue Impact Hammer and Mag Lance, once each, for hunters who have neither. */
function migrateV3toV4(v3: any): any {
  const inventory = { ...v3.inventory };
  const has = (...ids: string[]) => ids.some((id) => (inventory[id] ?? 0) > 0 || v3.equipped?.weapon === id);
  if (!has('salvage_hammer', 'guild_hammer')) inventory.salvage_hammer = 1;
  if (!has('salvage_lance', 'guild_lance')) inventory.salvage_lance = 1;
  return { ...v3, version: 4, contentVersion: CONTENT_VERSION, inventory };
}

/** v4 -> v5: the seventh class, Great Sword. One starter, only for hunters with no great sword. */
function migrateV4toV5(v4: any): any {
  const inventory = { ...v4.inventory };
  const has = ['salvage_greatsword', 'guild_greatsword'].some((id) => (inventory[id] ?? 0) > 0 || v4.equipped?.weapon === id);
  if (!has) inventory.salvage_greatsword = 1;
  return { ...v4, version: 5, contentVersion: CONTENT_VERSION, inventory };
}

/** v5 -> v6 (M8.3): starter Rail Rifle and Bio-Caster, each only for hunters with none of that class. */
function migrateV5toV6(v5: any): any {
  const inventory = { ...v5.inventory };
  const has = (...ids: string[]) => ids.some((id) => (inventory[id] ?? 0) > 0 || v5.equipped?.weapon === id);
  if (!has('salvage_rifle', 'wraith_rifle')) inventory.salvage_rifle = 1;
  if (!has('salvage_caster', 'guild_caster')) inventory.salvage_caster = 1;
  return { ...v5, version: 6, contentVersion: CONTENT_VERSION, inventory };
}

/**
 * v6 -> v7 (M8.4): arms, waist and legs slots. Everyone gets the Guild-issue
 * gloves, belt and boots (no defense) and wears them in any slot that is empty.
 */
function migrateV6toV7(v6: any): any {
  const inventory = { ...v6.inventory };
  const equipped = { ...v6.equipped };
  for (const [slot, id] of [['arms', 'guild_gloves'], ['waist', 'guild_belt'], ['legs', 'guild_boots']] as const) {
    if ((inventory[id] ?? 0) < 1) inventory[id] = 1;
    if (!equipped[slot]) equipped[slot] = id;
  }
  return { ...v6, version: 7, contentVersion: CONTENT_VERSION, inventory, equipped };
}

/** v7 -> v8 (M8.5): three empty augment slots. Nothing else changes. */
function migrateV7toV8(v7: any): any {
  return { ...v7, version: 8, contentVersion: CONTENT_VERSION, augments: Array.isArray(v7.augments) ? v7.augments : [null, null, null] };
}

/**
 * v8 -> v9 (M9.1): Hunter Rank starts counting. Every contract already cleared pays its
 * clear XP once, so veterans start ranked. Part and no-down bonuses are not back-paid.
 */
function migrateV8toV9(v8: any): any {
  const earned = Object.entries(v8.clears ?? {}).reduce((n, [id, c]) => n + (CONTRACTS_BY_ID[id]?.hrXp ?? 0) * (c as number), 0);
  const hrXp = Math.max(v8.progression?.hrXp ?? 0, earned);
  const flags = v8.flags ?? [];
  return {
    ...v8, version: 9, contentVersion: CONTENT_VERSION,
    progression: { ...v8.progression, hrXp, hunterRank: Math.max(v8.progression?.hunterRank ?? 1, rankFor(hrXp, flags)) },
  };
}

/**
 * v9 -> v10 (M9.2): species research starts counting. Each past clear of a species' contract
 * credits the elimination RLXP once; tracks, sightings and parts are not back-paid. SRC stays as is.
 */
function migrateV9toV10(v9: any): any {
  const research: Record<string, SpeciesResearch> = { ...(v9.research ?? {}) };
  for (const [id, c] of Object.entries(v9.clears ?? {})) {
    const species = CONTRACTS_BY_ID[id]?.targetAlienId;
    if (!species) continue;
    const cur = research[species] ?? { rlXp: 0, src: 0 };
    research[species] = { ...cur, rlXp: cur.rlXp + RLXP.elimination * (c as number) };
  }
  return { ...v9, version: 10, contentVersion: CONTENT_VERSION, research };
}

/** v10 -> v11 (M9.3): SRC starts counting. Each past clear credits 1 SRC to its species; part bonuses are not back-paid. */
function migrateV10toV11(v10: any): any {
  const research: Record<string, SpeciesResearch> = { ...(v10.research ?? {}) };
  for (const [id, c] of Object.entries(v10.clears ?? {})) {
    const species = CONTRACTS_BY_ID[id]?.targetAlienId;
    if (!species) continue;
    const cur = research[species] ?? { rlXp: 0, src: 0 };
    research[species] = { ...cur, src: cur.src + (c as number) };
  }
  return { ...v10, version: 11, contentVersion: CONTENT_VERSION, research };
}

export function serialize(save: SaveData): string {
  return JSON.stringify(save);
}

export function deserialize(json: string): SaveData {
  return migrate(JSON.parse(json));
}

export function loadSave(storage: StorageLike): { save: SaveData; existed: boolean } {
  const json = storage.getItem(SAVE_KEY);
  if (!json) return { save: defaultSave(), existed: false };
  try {
    const raw = JSON.parse(json);
    const from = typeof raw?.version === 'number' ? raw.version : 0;
    const save = migrate(raw);
    // Keep the pre-upgrade save once, so a bad migration can be rolled back by hand.
    if (from < SAVE_VERSION) {
      const backupKey = `${SAVE_KEY}/backup-v${from}`;
      if (storage.getItem(backupKey) === null) storage.setItem(backupKey, json);
    }
    return { save, existed: true };
  } catch {
    // Keep the unreadable save so it is not silently lost.
    storage.setItem(`${SAVE_KEY}/corrupt-${Date.now()}`, json);
    return { save: defaultSave(), existed: false };
  }
}

export function writeSave(storage: StorageLike, save: SaveData): void {
  storage.setItem(SAVE_KEY, serialize(save));
}

/** Marks a save as one revision newer. */
export function stampSave(save: SaveData, now = Date.now()): SaveData {
  return { ...save, revision: save.revision + 1, updatedAt: now };
}

export function deleteSave(storage: StorageLike): void {
  storage.removeItem(SAVE_KEY);
}

export function hasSave(storage: StorageLike): boolean {
  return storage.getItem(SAVE_KEY) !== null;
}

/** v14 -> v15 (M12.3): no side quests yet; standing starts from the choices already made. */
function migrateV14toV15(v14: any): any {
  const standing: Partial<Record<FactionId, number>> = {};
  for (const [choiceId, optionId] of Object.entries<string>(v14.story?.choices ?? {})) {
    const opt = Object.values(CUTSCENES).find((c) => c.choice?.id === choiceId)?.choice?.options.find((o) => o.id === optionId);
    for (const [f, n] of Object.entries(opt?.standing ?? {})) standing[f as FactionId] = (standing[f as FactionId] ?? 0) + (n ?? 0);
  }
  return { ...v14, version: 15, contentVersion: CONTENT_VERSION, sideQuests: v14.sideQuests ?? {}, standing };
}

/**
 * v15 -> v16 (Ch2.5): capture now comes from the Chapter 2 story, not Hunter Rank 3,
 * and GM-014 from the Chapter 2 finale, not the interim MB-011 + SM-013 gate.
 * Nothing a hunter already had is taken away: past the old rank gate keeps the licence,
 * and a Guttermaw already hunted keeps its contract.
 */
function migrateV15toV16(v15: any): any {
  const flags: string[] = Array.isArray(v15.flags) ? [...v15.flags] : [];
  if ((v15.progression?.hunterRank ?? 1) >= CAPTURE_LICENSE_HR && !flags.includes(CAPTURE_LICENSE_FLAG)) flags.push(CAPTURE_LICENSE_FLAG);
  const unlocked: string[] = Array.isArray(v15.unlockedContractIds) ? [...v15.unlockedContractIds] : [];
  const hadGm = (v15.clears?.['GM-014'] ?? 0) > 0 || flags.includes('cleared:GM-014')
    || ['story.chapter_1.completed', 'cleared:MB-011', 'cleared:SM-013'].every((f) => flags.includes(f));
  if (hadGm && !unlocked.includes('GM-014')) unlocked.push('GM-014');
  return { ...v15, version: 16, contentVersion: CONTENT_VERSION, flags, unlockedContractIds: unlocked };
}
