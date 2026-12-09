import { describe, expect, it } from 'vitest';
import { WEAPON_CLASSES } from '../src/data/weapons';
import { RECIPES } from '../src/data/recipes';
import { craft, equip } from '../src/systems/crafting';
import { defaultSave, deserialize } from '../src/persistence/save';
import { hunterStats } from '../src/systems/stats';

describe('M8.2 Impact Hammer and Mag Lance', () => {
  const hammer = WEAPON_CLASSES.impact_hammer!, lance = WEAPON_CLASSES.mag_lance!, mono = WEAPON_CLASSES.mono_blade!;
  const cycle = (s: { windup: number; active: number; recover: number }) => s.windup + s.active + s.recover;

  it('use the Spec 01 timing targets', () => {
    expect(hammer.combo.map(cycle)).toEqual([850, 1350]);
    expect(lance.combo.map(cycle)).toEqual([600, 600, 950]);
  });

  it('the hammer hits less often but harder, and breaks parts better', () => {
    expect(hammer.combo.length).toBeLessThan(mono.combo.length);
    expect(Math.min(...hammer.combo.map((s) => s.mult))).toBeGreaterThan(Math.max(...mono.combo.map((s) => s.mult)));
    const s = equip(defaultSave(), 'salvage_hammer');
    expect(hunterStats(s).partDamageMult).toBe(1.25);
    expect(hunterStats(s).weaponClass).toBe('impact_hammer');
  });

  it('the lance reaches furthest, with the narrowest hits', () => {
    for (const c of [mono, hammer, WEAPON_CLASSES.twin_razors!]) {
      expect(Math.min(...lance.combo.map((s) => s.reach))).toBeGreaterThan(Math.max(...c.combo.map((s) => s.reach)));
      expect(Math.max(...lance.combo.map((s) => s.r))).toBeLessThan(Math.min(...c.combo.map((s) => s.r)));
    }
  });

  it('a blocked hit makes the Magnetic Thrust stronger', () => {
    const sk = lance.skill;
    expect(sk.kind).toBe('guardThrust');
    if (sk.kind === 'guardThrust') expect(sk.counterMult).toBeGreaterThan(sk.mult);
  });

  it('a v3 save gets one hammer and one lance; owners of the MK-II get no starter', () => {
    const v3: any = { ...defaultSave(), version: 3, inventory: { salvage_blade: 1, salvage_razors: 1, guild_lance: 1 } };
    const s = deserialize(JSON.stringify(v3));
    expect(s.inventory.salvage_hammer).toBe(1);
    expect(s.inventory.salvage_lance).toBeUndefined();
    expect(s.inventory.salvage_razors).toBe(1);
  });

  it('Guild MK-II recipes upgrade the starter and stay in the T2 band', () => {
    for (const id of ['guild_hammer', 'guild_lance']) {
      const r = RECIPES.find((x) => x.id === id)!;
      expect(r.credits).toBeGreaterThanOrEqual(1500);
      expect(r.credits).toBeLessThanOrEqual(3000);
      let s = equip(defaultSave(), id === 'guild_hammer' ? 'salvage_hammer' : 'salvage_lance');
      s = { ...s, credits: 2000, inventory: { ...s.inventory, hex_chitin: 6, rift_hide: 4, glass_shard: 2, rift_sinew: 2, mirror_fin: 1 } };
      const out = craft(s, r);
      expect(out.crafted).toBe(true);
      expect(out.save.equipped.weapon).toBe(id);
      expect(out.save.credits).toBe(200);
    }
  });
});
