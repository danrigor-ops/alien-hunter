import { describe, expect, it } from 'vitest';
import { WEAPON_CLASSES, type WeaponClassDef } from '../src/data/weapons';
import { RECIPES } from '../src/data/recipes';
import { craft, equip } from '../src/systems/crafting';
import { defaultSave, deserialize } from '../src/persistence/save';
import { hunterStats } from '../src/systems/stats';

const meleeDps = (c: WeaponClassDef) =>
  c.combo.reduce((s, st) => s + st.mult, 0) / (c.combo.reduce((s, st) => s + st.windup + st.active + st.recover, 0) / 1000);

/** Sustained damage multiplier per second over a minute of firing, counting reloads or charge regrowth. */
function rangedDps(c: WeaponClassDef): number {
  const r = c.ranged!, st = c.combo[0], cycle = st.windup + st.active + st.recover;
  let t = 0, dmg = 0, ammo = r.ammo.kind === 'magazine' ? r.ammo.size : r.ammo.max, regen = 0;
  while (t < 60000) {
    if (ammo > 0) { ammo--; dmg += st.mult; t += cycle; if (r.ammo.kind === 'charges') regen += cycle; }
    else if (r.ammo.kind === 'magazine') { t += r.ammo.reloadMs; ammo = r.ammo.size; }
    else { t += 50; regen += 50; }
    if (r.ammo.kind === 'charges') while (regen >= r.ammo.regenMs) { regen -= r.ammo.regenMs; ammo = Math.min(r.ammo.max, ammo + 1); }
  }
  return dmg / (t / 1000);
}

describe('M8.3 ranged classes', () => {
  const rifle = WEAPON_CLASSES.rail_rifle!, caster = WEAPON_CLASSES.bio_caster!, mono = WEAPON_CLASSES.mono_blade!;

  it('use the Spec 01 targets', () => {
    const cyc = (c: WeaponClassDef) => c.combo[0].windup + c.combo[0].active + c.combo[0].recover;
    expect(cyc(rifle)).toBe(800);
    expect(cyc(caster)).toBe(650);
    expect(rifle.ranged!.ammo).toEqual({ kind: 'magazine', size: 6, reloadMs: 1400 });
    expect(caster.ranged!.ammo.kind).toBe('charges');
    if (caster.ranged!.ammo.kind === 'charges') expect(caster.ranged!.ammo.max).toBe(3);
    if (rifle.skill.kind === 'snipe') expect(rifle.skill.chargeMs + rifle.skill.recoverMs).toBe(1500);
    if (caster.skill.kind === 'cloud') expect(caster.skill.castMs + caster.skill.recoverMs).toBe(1100);
  });

  it('trade damage for distance: sustained 55-85% of the Mono Blade', () => {
    for (const c of [rifle, caster]) {
      const k = rangedDps(c) / meleeDps(mono);
      expect(k, c.id).toBeGreaterThan(0.55);
      expect(k, c.id).toBeLessThan(0.85);
    }
  });

  it('reach far beyond any melee swing', () => {
    const meleeReach = Math.max(...Object.values(WEAPON_CLASSES).filter((c) => !c!.ranged).flatMap((c) => c!.combo.map((s) => s.reach + s.r)));
    expect(rifle.ranged!.shot.range).toBeGreaterThan(meleeReach * 4);
    expect(caster.ranged!.shot.range).toBeGreaterThan(meleeReach * 2.5);
  });

  it('equipping switches class', () => {
    expect(hunterStats(equip(defaultSave(), 'salvage_rifle')).weaponClass).toBe('rail_rifle');
    expect(hunterStats(equip(defaultSave(), 'salvage_caster')).weaponClass).toBe('bio_caster');
  });

  it('a v5 save gets one rifle and one caster; MK-II owners get no starter', () => {
    const v5: any = { ...defaultSave(), version: 5, inventory: { salvage_blade: 1, wraith_rifle: 1 } };
    const s = deserialize(JSON.stringify(v5));
    expect(s.inventory.salvage_rifle).toBeUndefined();
    expect(s.inventory.salvage_caster).toBe(1);
  });

  it('Wraithglass Rail Rifle is the Glasswraith signature, MK-II recipes in the T2 band', () => {
    const wr = RECIPES.find((r) => r.id === 'wraith_rifle')!;
    expect(wr.source).toContain('GW-004');
    for (const [id, start, mats] of [
      ['wraith_rifle', 'salvage_rifle', { glass_shard: 4, prism_fragment: 2, mirror_fin: 1 }],
      ['guild_caster', 'salvage_caster', { rift_quill: 3, rift_hide: 2, glass_shard: 2 }],
    ] as const) {
      const r = RECIPES.find((x) => x.id === id)!;
      expect(r.credits).toBeGreaterThanOrEqual(1500);
      expect(r.credits).toBeLessThanOrEqual(3000);
      let s = equip(defaultSave(), start);
      s = { ...s, credits: 3000, inventory: { ...s.inventory, ...mats } };
      const out = craft(s, r);
      expect(out.crafted).toBe(true);
      expect(out.save.equipped.weapon).toBe(id);
    }
  });
});
