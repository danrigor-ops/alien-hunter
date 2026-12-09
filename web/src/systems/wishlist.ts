import type { ContractDefinition } from '../data/contracts';
import { RECIPES_BY_ID } from '../data/recipes';
import { REWARD_TABLES_BY_ID } from '../data/rewards';
import type { SaveData } from '../persistence/save';
import { checkRecipe } from './crafting';

/** Adds or removes a recipe from the craft wishlist (M9.4). */
export function toggleWish(save: SaveData, recipeId: string): SaveData {
  if (!RECIPES_BY_ID[recipeId]) return save;
  const list = save.wishlist ?? [];
  return { ...save, wishlist: list.includes(recipeId) ? list.filter((id) => id !== recipeId) : [...list, recipeId] };
}

/** Materials still missing across the wishlist, summed. Recipes already owned are skipped. */
export function wishNeeds(save: SaveData): Record<string, number> {
  const need: Record<string, number> = {};
  for (const id of save.wishlist ?? []) {
    const r = RECIPES_BY_ID[id];
    if (!r) continue;
    const chk = checkRecipe(save, r);
    if (chk.reason === 'owned') continue;
    for (const [item, n] of Object.entries(chk.missing)) need[item] = (need[item] ?? 0) + n;
  }
  return need;
}

/** The wishlist materials this contract can drop. */
export function contractWishDrops(save: SaveData, c: ContractDefinition): string[] {
  const need = wishNeeds(save);
  const drops = new Set(c.rewardTableIds.flatMap((t) => REWARD_TABLES_BY_ID[t]?.rolls.map((r) => r.itemId) ?? []));
  return Object.keys(need).filter((id) => drops.has(id));
}

/** Wishlist recipes that can be crafted right now. */
export function readyWishes(save: SaveData): string[] {
  return (save.wishlist ?? []).filter((id) => RECIPES_BY_ID[id] && checkRecipe(save, RECIPES_BY_ID[id]).ok);
}
