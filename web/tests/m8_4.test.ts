import { describe, expect, it } from 'vitest';
import { ARMOR_SLOTS, ITEMS } from '../src/data/items';
import { RECIPES } from '../src/data/recipes';
import { defaultSave, deserialize, SAVE_VERSION } from '../src/persistence/save';
import { craft, equip } from '../src/systems/crafting';
import { hunterStats } from '../src/systems/stats';
import { validateContent } from '../src/systems/validateContent';
import { ICON_IDS } from '../src/gfx/art/icons';

const v6 = () => {
  const s: any = { ...defaultSave(), version: 6 };
  s.inventory = { salvage_blade: 1, stalker_visor: 1, chitin_plate: 1, cyan_visor: 1, street_jacket: 1, hex_chitin: 7 };
  s.equipped = { weapon: 'salvage_blade', head: 'stalker_visor', body: 'chitin_plate' };
  return s;
};

describe('M8.4 five armor slots', () => {
  it('save v7 adds the Guild gloves, belt and boots and wears them, keeping everything else', () => {
    const before = v6();
    const after = deserialize(JSON.stringify(before));
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(7);
    expect(after.version).toBe(SAVE_VERSION);
    expect(after.inventory).toEqual({ ...before.inventory, guild_gloves: 1, guild_belt: 1, guild_boots: 1 });
    expect(after.equipped).toEqual({ ...before.equipped, arms: 'guild_gloves', waist: 'guild_belt', legs: 'guild_boots' });
    // The starters add no defense, so the balance Dennis approved holds.
    expect(hunterStats(after).defense).toBe(hunterStats(before).defense);
    expect(hunterStats(after).maxHp).toBe(hunterStats(before).maxHp);
  });

  it('a new hunter wears all five armor slots', () => {
    const s = defaultSave();
    for (const slot of ARMOR_SLOTS) expect(s.equipped[slot]).toBeTruthy();
  });

  it('each species has a full five-piece set, all craftable, with an icon', () => {
    const sets = {
      hex: ['stalker_visor', 'chitin_plate', 'hex_gauntlets', 'hex_belt', 'hex_greaves'],
      rift: ['riftfang_mask', 'riftfang_coat', 'rift_bracers', 'rift_belt', 'rift_boots'],
      glass: ['prism_visor', 'veil_mantle', 'glass_gauntlets', 'veil_sash', 'glass_greaves'],
    };
    for (const ids of Object.values(sets)) {
      expect(ids.map((id) => ITEMS[id].slot)).toEqual([...ARMOR_SLOTS]);
      for (const id of ids) {
        expect(RECIPES.some((r) => r.outputItemId === id)).toBe(true);
        const d = ITEMS[id];
        if (d.slot !== 'head' || d.look === 'rift') expect(ICON_IDS).toContain(`gear-${d.slot}-${d.look}`);
      }
    }
    expect(validateContent()).toEqual([]);
  });

  it('new pieces add stats and change the look of their own slot only', () => {
    let s = deserialize(JSON.stringify(v6()));
    const base = hunterStats(s);
    s = { ...s, credits: 9999, inventory: { ...s.inventory, hex_chitin: 20, razor_talon: 2, reinforced_chitin: 2 } };
    for (const id of ['hex_gauntlets', 'hex_greaves']) {
      const res = craft(s, RECIPES.find((r) => r.id === id)!);
      expect(res.crafted).toBe(true);
      s = equip(res.save, id);
    }
    const st = hunterStats(s);
    expect(st.defense).toBe(base.defense + 6 + 8);
    expect(st.maxHp).toBe(base.maxHp + 10);
    expect(st.looks).toEqual({ ...base.looks, arms: 'hex', legs: 'hex' });
    // Old starters stay owned.
    expect(s.inventory.guild_gloves).toBe(1);
  });

  it('a full set stays a modest step up: no more than +30 defense over chest and head', () => {
    for (const ids of [['hex_gauntlets', 'hex_belt', 'hex_greaves'], ['rift_bracers', 'rift_belt', 'rift_boots'], ['glass_gauntlets', 'veil_sash', 'glass_greaves']]) {
      const def = ids.reduce((n, id) => n + (ITEMS[id].stats?.defense ?? 0), 0);
      expect(def).toBeLessThanOrEqual(30);
    }
  });
});
