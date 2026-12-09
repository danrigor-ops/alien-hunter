import { describe, expect, it } from 'vitest';
import { WEAPON_CLASSES, weaponClass, type WeaponClassDef } from '../src/data/weapons';
import { ITEMS } from '../src/data/items';
import { RECIPES } from '../src/data/recipes';
import { craft, equip } from '../src/systems/crafting';
import { defaultSave, deserialize } from '../src/persistence/save';
import { SAVE_VERSION } from '../src/persistence/save';
import { hunterStats } from '../src/systems/stats';

/** Damage multiplier per second of a full combo, ignoring re-aim and travel. */
function comboDps(c: WeaponClassDef): number {
  const ms = c.combo.reduce((s, st) => s + st.windup + st.active + st.recover, 0);
  return c.combo.reduce((s, st) => s + st.mult, 0) / (ms / 1000);
}

describe('M8.1 weapon classes', () => {
  it('all seven classes are built; every weapon names a built class', () => {
    expect(Object.keys(WEAPON_CLASSES).sort()).toEqual(['bio_caster', 'great_sword', 'impact_hammer', 'mag_lance', 'mono_blade', 'rail_rifle', 'twin_razors']);
    for (const it of Object.values(ITEMS).filter((i) => i.slot === 'weapon')) {
      expect(WEAPON_CLASSES[it.weaponClass!], it.id).toBeDefined();
    }
  });

  it('the Mono Blade keeps the approved prototype combo', () => {
    expect(WEAPON_CLASSES.mono_blade!.combo.map((s) => s.mult)).toEqual([1, 1.1, 1.6]);
  });

  it('every melee class is viable: combo damage per second within 10% of the Mono Blade', () => {
    const mono = comboDps(WEAPON_CLASSES.mono_blade!);
    for (const c of Object.values(WEAPON_CLASSES).filter((x) => !x!.ranged)) expect(Math.abs(comboDps(c!) - mono) / mono, c!.id).toBeLessThan(0.1);
  });

  it('razors trade reach for speed and roll-cancelling', () => {
    const m = WEAPON_CLASSES.mono_blade!, r = WEAPON_CLASSES.twin_razors!;
    expect(Math.max(...r.combo.map((s) => s.reach))).toBeLessThan(Math.max(...m.combo.map((s) => s.reach)));
    expect(r.combo[0].windup + r.combo[0].active).toBeLessThan(m.combo[0].windup + m.combo[0].active);
    expect(r.dodgeCancel).toBe(true);
    expect(m.dodgeCancel).toBe(false);
  });

  it('skills cost stamina the hunter can afford from full', () => {
    for (const c of Object.values(WEAPON_CLASSES)) {
      expect(c!.skill.staminaCost).toBeGreaterThan(0);
      expect(c!.skill.staminaCost).toBeLessThanOrEqual(50);
    }
  });

  it('unknown classes fall back to the Mono Blade', () => {
    expect(weaponClass(undefined).id).toBe('mono_blade');
    expect(weaponClass('flamethrower').id).toBe('mono_blade');
  });

  it('equipping razors switches the hunter to Twin Razors', () => {
    const s = equip(defaultSave(), 'salvage_razors');
    expect(hunterStats(s).weaponClass).toBe('twin_razors');
    expect(hunterStats(defaultSave()).weaponClass).toBe('mono_blade');
  });
});

describe('M8.1 save v3', () => {
  const v2 = () => {
    const s: any = { ...defaultSave(), version: 2 };
    s.inventory = { salvage_blade: 1, talon_edge: 1, cyan_visor: 1, street_jacket: 1, medgel: 2 };
    s.equipped = { weapon: 'talon_edge', head: 'cyan_visor', body: 'street_jacket' };
    return s;
  };

  it('gives one Salvage Razors and changes nothing else', () => {
    const before = v2();
    const after = deserialize(JSON.stringify(before));
    expect(after.version).toBe(SAVE_VERSION);
    expect(after.inventory).toEqual({ ...before.inventory, salvage_razors: 1, salvage_hammer: 1, salvage_lance: 1, salvage_greatsword: 1, salvage_rifle: 1, salvage_caster: 1, guild_gloves: 1, guild_belt: 1, guild_boots: 1 });
    expect(after.equipped).toEqual({ ...before.equipped, arms: 'guild_gloves', waist: 'guild_belt', legs: 'guild_boots' });
  });

  it('does not grant a second pair to a hunter who already has razors', () => {
    const s = v2();
    s.inventory.rift_razors = 1;
    expect(deserialize(JSON.stringify(s)).inventory.salvage_razors).toBeUndefined();
  });
});

describe('M8.1 Riftfang Razors recipe', () => {
  const recipe = RECIPES.find((r) => r.id === 'rift_razors')!;

  it('upgrades the starter pair with Rifthound parts, within the T2 credit band', () => {
    expect(recipe.materials.salvage_razors).toBe(1);
    expect(recipe.credits).toBeGreaterThanOrEqual(1500);
    expect(recipe.credits).toBeLessThanOrEqual(3000);
  });

  it('crafting with the starter pair equipped equips the result', () => {
    let s = equip(defaultSave(), 'salvage_razors');
    s = { ...s, credits: 5000, inventory: { ...s.inventory, rift_fang: 3, rift_quill: 2, rift_sinew: 2 } };
    const out = craft(s, recipe);
    expect(out.crafted).toBe(true);
    expect(out.save.equipped.weapon).toBe('rift_razors');
    expect(out.save.inventory.salvage_razors ?? 0).toBe(0);
    expect(out.save.credits).toBe(5000 - recipe.credits);
  });
});
