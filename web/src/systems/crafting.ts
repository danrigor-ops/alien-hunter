import { AUGMENT_SLOTS, ITEMS, type GearSlot, type ItemId } from '../data/items';
import type { Recipe } from '../data/recipes';
import type { SaveData } from '../persistence/save';

export interface CraftCheck {
  ok: boolean;
  reason?: 'missing' | 'credits' | 'owned';
  missing: Record<ItemId, number>;
  creditsShort: number;
}

export function isUniqueGear(itemId: ItemId): boolean {
  const k = ITEMS[itemId]?.kind;
  return k === 'gear' || k === 'augment';
}

export function checkRecipe(save: SaveData, recipe: Recipe): CraftCheck {
  const missing: Record<ItemId, number> = {};
  for (const [id, need] of Object.entries(recipe.materials)) {
    const have = save.inventory[id] ?? 0;
    if (have < need) missing[id] = need - have;
  }
  const creditsShort = Math.max(0, recipe.credits - save.credits);
  if (isUniqueGear(recipe.outputItemId) && (save.inventory[recipe.outputItemId] ?? 0) > 0)
    return { ok: false, reason: 'owned', missing, creditsShort };
  if (Object.keys(missing).length > 0) return { ok: false, reason: 'missing', missing, creditsShort };
  if (creditsShort > 0) return { ok: false, reason: 'credits', missing, creditsShort };
  return { ok: true, missing, creditsShort };
}

/**
 * Crafts in one step: verify, deduct exact materials and credits, add output.
 * Returns the original save untouched when crafting is not possible.
 */
export function craft(save: SaveData, recipe: Recipe): { save: SaveData; crafted: boolean } {
  if (!checkRecipe(save, recipe).ok) return { save, crafted: false };
  const inventory = { ...save.inventory };
  for (const [id, need] of Object.entries(recipe.materials)) inventory[id] = inventory[id] - need;
  inventory[recipe.outputItemId] = (inventory[recipe.outputItemId] ?? 0) + recipe.outputQty;
  // An upgrade can consume equipped gear (the MK-II blade becomes the Phase Blade).
  // The slot then holds the result if it fits, or another owned piece, never a missing item.
  const equipped = { ...save.equipped };
  const out = ITEMS[recipe.outputItemId];
  for (const slot of Object.keys(equipped) as GearSlot[]) {
    const cur = equipped[slot];
    if (!cur || (inventory[cur] ?? 0) > 0) continue;
    if (out?.kind === 'gear' && out.slot === slot) equipped[slot] = out.id;
    else equipped[slot] = Object.values(ITEMS).find((d) => d.kind === 'gear' && d.slot === slot && (inventory[d.id] ?? 0) > 0)?.id ?? null;
  }
  return { save: { ...save, inventory, equipped, credits: save.credits - recipe.credits }, crafted: true };
}

export function equip(save: SaveData, itemId: ItemId): SaveData {
  const def = ITEMS[itemId];
  if (!def || def.kind !== 'gear' || !def.slot || (save.inventory[itemId] ?? 0) < 1) return save;
  return { ...save, equipped: { ...save.equipped, [def.slot]: itemId } };
}

/** Sells duplicate materials. Never sells gear or below zero. */
export function sell(save: SaveData, itemId: ItemId, qty: number): SaveData {
  const def = ITEMS[itemId];
  const have = save.inventory[itemId] ?? 0;
  if (!def || isUniqueGear(itemId) || qty < 1 || have < qty) return save;
  return {
    ...save,
    inventory: { ...save.inventory, [itemId]: have - qty },
    credits: save.credits + (def.value ?? 0) * qty,
  };
}

/** Installs an owned augment in the first empty slot. Unchanged if it is not owned, already in, or slots are full. */
export function installAugment(save: SaveData, itemId: ItemId): SaveData {
  const def = ITEMS[itemId];
  if (def?.kind !== 'augment' || (save.inventory[itemId] ?? 0) < 1) return save;
  const augments = Array.from({ length: AUGMENT_SLOTS }, (_, i) => save.augments?.[i] ?? null);
  if (augments.includes(itemId)) return save;
  const free = augments.indexOf(null);
  if (free < 0) return save;
  augments[free] = itemId;
  return { ...save, augments };
}

/** Takes an augment out; it stays in the inventory. */
export function removeAugment(save: SaveData, itemId: ItemId): SaveData {
  if (!save.augments?.includes(itemId)) return save;
  return { ...save, augments: save.augments.map((id) => (id === itemId ? null : id)) };
}
