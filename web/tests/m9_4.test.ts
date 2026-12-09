import { describe, expect, it } from 'vitest';
import { CONTRACTS_BY_ID } from '../src/data/contracts';
import { RECIPES_BY_ID } from '../src/data/recipes';
import { defaultSave, deserialize, SAVE_VERSION, type SaveData } from '../src/persistence/save';
import { contractWishDrops, readyWishes, toggleWish, wishNeeds } from '../src/systems/wishlist';

const s0 = (): SaveData => ({ ...defaultSave(), credits: 5000 });

describe('M9.4 craft wishlist and board filters', () => {
  it('save v12 adds an empty wishlist and keeps everything else', () => {
    const v11: any = { ...defaultSave(), version: 11 };
    delete v11.wishlist;
    const s = deserialize(JSON.stringify(v11));
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.wishlist).toEqual([]);
    expect(s.inventory).toEqual(v11.inventory);
  });

  it('toggles recipes on and off and ignores unknown ids', () => {
    let s = toggleWish(s0(), 'talon_edge');
    expect(s.wishlist).toEqual(['talon_edge']);
    expect(toggleWish(s, 'nope')).toBe(s);
    s = toggleWish(s, 'talon_edge');
    expect(s.wishlist).toEqual([]);
  });

  it('sums what is still missing and maps it to contracts that drop it', () => {
    let s = toggleWish(toggleWish(s0(), 'talon_edge'), 'rift_bracers');
    s = { ...s, inventory: { ...s.inventory, hex_chitin: 1 } };
    // Talon Edge: hex_chitin 4, razor_talon 2. Rift Bracers: rift_hide 3, rift_sinew 1.
    expect(wishNeeds(s)).toEqual({ hex_chitin: 3, razor_talon: 2, rift_hide: 3, rift_sinew: 1 });
    expect(contractWishDrops(s, CONTRACTS_BY_ID['HX-017']).sort()).toEqual(['hex_chitin', 'razor_talon']);
    expect(contractWishDrops(s, CONTRACTS_BY_ID['RF-002']).sort()).toEqual(['rift_hide', 'rift_sinew']);
    expect(contractWishDrops(s, CONTRACTS_BY_ID['GW-004'])).toEqual([]);
  });

  it('reports a wish as ready once it can be crafted, and skips owned gear', () => {
    let s = toggleWish(s0(), 'talon_edge');
    expect(readyWishes(s)).toEqual([]);
    s = { ...s, inventory: { ...s.inventory, ...RECIPES_BY_ID.talon_edge.materials } };
    expect(readyWishes(s)).toEqual(['talon_edge']);
    s = { ...s, inventory: { ...s.inventory, talon_edge: 1 } };
    expect(wishNeeds(s)).toEqual({});
  });
});
