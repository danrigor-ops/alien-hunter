import { describe, expect, it } from 'vitest';
import { AUGMENT_SLOTS, ITEMS } from '../src/data/items';
import { RECIPES } from '../src/data/recipes';
import { defaultSave, deserialize, SAVE_VERSION } from '../src/persistence/save';
import { craft, installAugment, removeAugment, sell } from '../src/systems/crafting';
import { hunterStats } from '../src/systems/stats';
import { validateContent } from '../src/systems/validateContent';

const AUGS = Object.values(ITEMS).filter((d) => d.kind === 'augment').map((d) => d.id);
const owning = (...ids: string[]) => {
  const s = defaultSave();
  return { ...s, inventory: { ...s.inventory, ...Object.fromEntries(ids.map((id) => [id, 1])) } };
};

describe('M8.5 augments', () => {
  it('save v8 adds three empty slots and changes nothing else', () => {
    const v7: any = { ...defaultSave(), version: 7 };
    delete v7.augments;
    const s = deserialize(JSON.stringify(v7));
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(8);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.augments).toEqual([null, null, null]);
    expect(s.inventory).toEqual(v7.inventory);
    expect(s.equipped).toEqual(v7.equipped);
  });

  it('two augments per category, each craftable, content valid', () => {
    expect(AUGMENT_SLOTS).toBe(3);
    for (const cat of ['optic', 'motor', 'neural', 'bio'])
      expect(AUGS.filter((id) => ITEMS[id].category === cat)).toHaveLength(2);
    for (const id of AUGS) expect(RECIPES.some((r) => r.outputItemId === id)).toBe(true);
    expect(validateContent()).toEqual([]);
  });

  it('install fills the first free slot, refuses duplicates, unowned and a fourth', () => {
    let s = owning('phase_optic', 'sinew_servos', 'focus_core', 'pack_gland');
    const bare = defaultSave();
    expect(installAugment(bare, 'phase_optic')).toBe(bare);
    s = installAugment(s, 'phase_optic');
    expect(installAugment(s, 'phase_optic')).toBe(s);
    s = installAugment(installAugment(s, 'sinew_servos'), 'focus_core');
    expect(s.augments).toEqual(['phase_optic', 'sinew_servos', 'focus_core']);
    expect(installAugment(s, 'pack_gland')).toBe(s);
    s = removeAugment(s, 'sinew_servos');
    expect(s.augments).toEqual(['phase_optic', null, 'focus_core']);
    expect(s.inventory.sinew_servos).toBe(1);
    s = installAugment(s, 'pack_gland');
    expect(s.augments).toEqual(['phase_optic', 'pack_gland', 'focus_core']);
  });

  it('effects reach the hunter stats and stack', () => {
    let s = owning('phase_optic', 'talon_tendons', 'adrenal_culture');
    const base = hunterStats(s);
    expect(base.revealCloak).toBe(false);
    for (const id of ['phase_optic', 'talon_tendons', 'adrenal_culture']) s = installAugment(s, id);
    const st = hunterStats(s);
    expect(st.revealCloak).toBe(true);
    expect(st.dodgeCostMult).toBeCloseTo(0.8);
    expect(st.staminaRegenMult).toBeCloseTo(1.2);
    expect(st.defense).toBe(base.defense);
    // Owned but not installed does nothing.
    expect(hunterStats(owning('focus_core')).skillCostMult).toBe(1);
  });

  it('augments are unique: cannot craft a second or sell one', () => {
    const r = RECIPES.find((x) => x.id === 'talon_tendons')!;
    let s = { ...owning('talon_tendons'), credits: 5000 };
    s = { ...s, inventory: { ...s.inventory, razor_talon: 5, hex_chitin: 10 } };
    expect(craft(s, r).crafted).toBe(false);
    expect(sell(s, 'talon_tendons', 1)).toBe(s);
    s = { ...s, inventory: { ...s.inventory, ['talon_tendons']: 0 } as Record<string, number> };
    const out = craft(s, r);
    expect(out.crafted).toBe(true);
    expect([out.save.inventory.talon_tendons, out.save.inventory.razor_talon, out.save.inventory.hex_chitin]).toEqual([1, 3, 6]);
    expect(out.save.credits).toBe(5000 - r.credits);
  });
});
