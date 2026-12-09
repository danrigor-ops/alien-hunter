import { describe, expect, it } from 'vitest';
import { WEAPON_CLASSES } from '../src/data/weapons';
import { RECIPES } from '../src/data/recipes';
import { craft, equip } from '../src/systems/crafting';
import { defaultSave, deserialize } from '../src/persistence/save';
import { SAVE_VERSION } from '../src/persistence/save';
import { hunterStats } from '../src/systems/stats';

describe('Great Sword (7th class)', () => {
  const gs = WEAPON_CLASSES.great_sword!, hammer = WEAPON_CLASSES.impact_hammer!, mono = WEAPON_CLASSES.mono_blade!;
  const avgCycle = (c: typeof gs) => c.combo.reduce((s, st) => s + st.windup + st.active + st.recover, 0) / c.combo.length;

  it('sits between the Mono Blade and the Hammer in speed, with the widest swing', () => {
    expect(avgCycle(gs)).toBeGreaterThan(avgCycle(mono));
    expect(avgCycle(gs)).toBeLessThan(avgCycle(hammer));
    for (const c of Object.values(WEAPON_CLASSES)) if (c!.id !== 'great_sword') expect(gs.arcHalf).toBeGreaterThan(c!.arcHalf);
  });

  it('Charged Cleave is the biggest single hit and halves damage taken while charging', () => {
    const sk = gs.skill;
    expect(sk.kind).toBe('charge');
    if (sk.kind !== 'charge') return;
    expect(sk.armor).toBe(0.5);
    for (const c of Object.values(WEAPON_CLASSES)) for (const st of c!.combo) expect(sk.mult).toBeGreaterThan(st.mult);
  });

  it('equipping the greatblade switches class, no part bonus', () => {
    const st = hunterStats(equip(defaultSave(), 'salvage_greatsword'));
    expect(st.weaponClass).toBe('great_sword');
    expect(st.partDamageMult).toBe(1);
  });

  it('a v4 save gets one starter great sword and nothing else changes', () => {
    const v4: any = { ...defaultSave(), version: 4, inventory: { salvage_blade: 1, medgel: 2 } };
    const s = deserialize(JSON.stringify(v4));
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.inventory).toEqual({ salvage_blade: 1, medgel: 2, salvage_greatsword: 1, salvage_rifle: 1, salvage_caster: 1, guild_gloves: 1, guild_belt: 1, guild_boots: 1 });
  });

  it('the Guild Cleaver MK-II upgrades the starter in the T2 band', () => {
    const r = RECIPES.find((x) => x.id === 'guild_greatsword')!;
    let s = equip(defaultSave(), 'salvage_greatsword');
    s = { ...s, credits: 2000, inventory: { ...s.inventory, hex_chitin: 6, scythe_shard: 2, rift_hide: 3 } };
    const out = craft(s, r);
    expect(out.crafted).toBe(true);
    expect(out.save.equipped.weapon).toBe('guild_greatsword');
    expect(r.credits).toBeGreaterThanOrEqual(1500);
  });
});
