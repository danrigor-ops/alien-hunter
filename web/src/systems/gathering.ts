import { GATHER_KINDS, RESPAWN_EXPEDITIONS } from '../data/gathering';
import type { SaveData } from '../persistence/save';
import { hashString, mulberry32 } from './rng';

export type Pack = Record<string, number>;

export function nodeKey(regionId: string, areaId: string, nodeId: string): string {
  return `${regionId}/${areaId}/${nodeId}`;
}

export function nodeReady(save: SaveData, key: string): boolean {
  const last = save.gathered?.[key];
  return last === undefined || save.expeditions >= last + RESPAWN_EXPEDITIONS;
}

/** Counts a new hunt or free-roam trip. */
export function startExpedition(save: SaveData): SaveData {
  return { ...save, expeditions: (save.expeditions ?? 0) + 1 };
}

/**
 * Gathers a node: marks it spent in the save at once (so abandoning cannot refill it)
 * and returns what goes into the field pack. Yield is seeded by save, node and expedition.
 */
export function gatherNode(save: SaveData, key: string, kind: string): { save: SaveData; itemId: string; qty: number } | null {
  const k = GATHER_KINDS[kind];
  if (!k || !nodeReady(save, key)) return null;
  const rng = mulberry32(hashString(`${save.saveId}|${key}|${save.expeditions}`));
  const qty = k.min + Math.floor(rng() * (k.max - k.min + 1));
  return { save: { ...save, gathered: { ...save.gathered, [key]: save.expeditions } }, itemId: k.itemId, qty };
}

export function addToPack(pack: Pack, itemId: string, qty: number): Pack {
  return { ...pack, [itemId]: (pack[itemId] ?? 0) + qty };
}

/** Moves the field pack into the stash. */
export function bankPack(save: SaveData, pack: Pack): SaveData {
  const inventory = { ...save.inventory };
  for (const [id, n] of Object.entries(pack)) if (n > 0) inventory[id] = (inventory[id] ?? 0) + n;
  return { ...save, inventory };
}

export function packCount(pack: Pack): number {
  return Object.values(pack).reduce((a, b) => a + b, 0);
}
