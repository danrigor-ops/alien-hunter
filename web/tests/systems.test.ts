import { describe, expect, it } from 'vitest';
import { REWARD_TABLES, REWARD_TABLES_BY_ID } from '../src/data/rewards';
import { RECIPES_BY_ID, RECIPES } from '../src/data/recipes';
import { ITEMS } from '../src/data/items';
import { HEXSTALKER } from '../src/data/aliens';
import { CONTRACTS } from '../src/data/contracts';
import { rollOpportunities, rollTable, validateTables } from '../src/systems/loot';
import { mulberry32 } from '../src/systems/rng';
import {
  claimPendingRewards, completeHunt, failHunt, finalizeHunt, registerDown, registerPartBreak,
  resolveRewards, spendSupplies, startHunt,
} from '../src/systems/hunt';
import { checkRecipe, craft, equip, sell } from '../src/systems/crafting';
import { applyHit, createAlienState } from '../src/systems/alienState';
import {
  type SaveData,
  defaultSave, deserialize, loadSave, MemoryStorage, serialize, writeSave, SAVE_KEY,
} from '../src/persistence/save';
import { SAVE_VERSION } from '../src/persistence/save';
import { hunterStats } from '../src/systems/stats';

const HX_TABLES = REWARD_TABLES.filter((t) => CONTRACTS[0].rewardTableIds.includes(t.id));

function playHunt(save = defaultSave(), nonce = 'n', breaks: string[] = [], success = true) {
  const started = startHunt(save, 'HX-017', nonce);
  const hunt = started.hunt;
  for (const b of breaks) registerPartBreak(hunt, b);
  if (success) completeHunt(hunt, 300_000);
  else failHunt(hunt, 120_000);
  return { save: finalizeHunt(started.save, hunt), hunt };
}

describe('data tables', () => {
  it('all reward tables validate', () => {
    expect(validateTables(REWARD_TABLES)).toEqual([]);
  });
  it('recipes and contracts reference real items and tables', () => {
    for (const r of RECIPES) {
      expect(ITEMS[r.outputItemId]).toBeDefined();
      for (const id of Object.keys(r.materials)) expect(ITEMS[id]).toBeDefined();
    }
    for (const c of CONTRACTS) for (const t of c.rewardTableIds) expect(REWARD_TABLES_BY_ID[t]).toBeDefined();
    for (const p of HEXSTALKER.parts) expect(REWARD_TABLES_BY_ID[p.rewardTableId]).toBeDefined();
  });
});

describe('contract replay', () => {
  it('replaying a completed contract keeps access and issues a distinct hunt instance', () => {
    let save = defaultSave();
    const ids = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const r = playHunt(save, 'same-nonce');
      save = claimPendingRewards(r.save);
      ids.add(r.hunt.huntId);
      expect(save.unlockedContractIds).toContain('HX-017');
    }
    expect(ids.size).toBe(12);
    expect(save.clears['HX-017']).toBe(12);
    expect(save.flags).toContain('cleared:HX-017');
  });
  it('locked or unbuilt contracts cannot start', () => {
    expect(() => startHunt(defaultSave(), 'RF-002', 'x')).toThrow();
  });
});

describe('part breaks', () => {
  it('breaking the crest once yields at most one crest opportunity', () => {
    const { hunt } = startHunt(defaultSave(), 'HX-017', 'a');
    expect(registerPartBreak(hunt, 'crest')).toBe(true);
    expect(registerPartBreak(hunt, 'crest')).toBe(false);
    expect(registerPartBreak(hunt, 'crest')).toBe(false);
    completeHunt(hunt, 1000);
    expect(hunt.opportunities.filter((o) => o === 'partBreak:crest')).toHaveLength(1);
    const res = resolveRewards(hunt);
    expect(res.opportunities.filter((o) => o.opportunity === 'partBreak:crest')).toHaveLength(1);
  });
  it('each scythe is its own sever opportunity', () => {
    const { hunt } = startHunt(defaultSave(), 'HX-017', 'b');
    registerPartBreak(hunt, 'scythe_l');
    registerPartBreak(hunt, 'scythe_r');
    registerPartBreak(hunt, 'scythe_l');
    expect(hunt.opportunities.filter((o) => o === 'partSever:scythe_l')).toHaveLength(1);
    expect(hunt.opportunities.filter((o) => o === 'partSever:scythe_r')).toHaveLength(1);
  });
  it('part damage reaches main HP once, using the part multiplier', () => {
    const st = createAlienState(HEXSTALKER);
    const out = applyHit(HEXSTALKER, st, 'crest', 40);
    expect(out.partDamage).toBe(40);
    expect(out.mainDamage).toBe(50); // 40 * 1.25
    expect(st.hp).toBe(HEXSTALKER.maxHp - 50);
    const body = applyHit(HEXSTALKER, st, 'body', 40);
    expect(body.mainDamage).toBe(40);
    expect(body.partDamage).toBe(0);
  });
  it('a part reports its break exactly once', () => {
    const st = createAlienState(HEXSTALKER);
    let breaks = 0;
    for (let i = 0; i < 30; i++) if (applyHit(HEXSTALKER, st, 'crest', 30).brokePart) breaks++;
    expect(breaks).toBe(1);
    expect(st.parts.crest.broken).toBe(true);
  });
  it('killing before a break misses that reward', () => {
    const { hunt } = startHunt(defaultSave(), 'HX-017', 'c');
    completeHunt(hunt, 1000);
    expect(registerPartBreak(hunt, 'crest')).toBe(false);
    expect(hunt.opportunities).not.toContain('partBreak:crest');
  });
});

describe('rewards', () => {
  it('a failed hunt awards no completion rewards', () => {
    const { save, hunt } = playHunt(defaultSave(), 'f', ['crest'], false);
    expect(hunt.state).toBe('failed');
    expect(save.pendingRewards?.success).toBe(false);
    expect(save.pendingRewards?.result.credits).toBe(0);
    expect(save.pendingRewards?.result.items).toEqual({});
    expect(save.flags).not.toContain('cleared:HX-017');
    const claimed = claimPendingRewards(save);
    expect(claimed.inventory).toEqual(defaultSave().inventory);
  });
  it('same seed and same events give the same rewards', () => {
    const a = startHunt(defaultSave(), 'HX-017', 'fixed').hunt;
    const b = startHunt(defaultSave(), 'HX-017', 'fixed').hunt;
    expect(a.seed).toBe(b.seed);
    registerPartBreak(a, 'crest'); registerPartBreak(a, 'scythe_l');
    registerPartBreak(b, 'scythe_l'); registerPartBreak(b, 'crest'); // order does not matter
    completeHunt(a, 1); completeHunt(b, 1);
    expect(resolveRewards(a)).toEqual(resolveRewards(b));
  });
  it('claiming twice does not duplicate items', () => {
    const { save } = playHunt(defaultSave(), 'd', ['crest', 'scythe_l']);
    const once = claimPendingRewards(save);
    const twice = claimPendingRewards(once);
    expect(twice.inventory).toEqual(once.inventory);
    expect(twice.credits).toBe(once.credits);
    expect(once.credits).toBeGreaterThan(save.credits);
  });
  it('finalizing the same hunt twice does not reroll', () => {
    const started = startHunt(defaultSave(), 'HX-017', 'e');
    completeHunt(started.hunt, 1);
    const s1 = finalizeHunt(started.save, started.hunt);
    const s2 = finalizeHunt(s1, started.hunt);
    expect(s2).toBe(s1);
  });
  it('downs remove the no-incapacitation bonus', () => {
    const { hunt } = startHunt(defaultSave(), 'HX-017', 'g');
    registerDown(hunt);
    completeHunt(hunt, 1);
    expect(hunt.opportunities).not.toContain('optional:noDowns');
  });
  it('completion always grants exactly 3 hex chitin; part breaks always grant their fragment', () => {
    for (let i = 0; i < 200; i++) {
      expect(rollTable(REWARD_TABLES_BY_ID.hx2_completion, mulberry32(i)).hex_chitin).toBe(3);
      expect(rollTable(REWARD_TABLES_BY_ID.hx2_crest_break, mulberry32(i)).optical_fragment).toBe(2);
      expect(rollTable(REWARD_TABLES_BY_ID.hx2_scythe_l_sever, mulberry32(i)).scythe_shard).toBe(1);
      expect(rollTable(REWARD_TABLES_BY_ID.hx2_plating_break, mulberry32(i)).reinforced_chitin).toBe(2);
    }
  });
  it('100,000 seeded rolls land near configured odds', () => {
    const N = 100_000;
    const counts: Record<string, number> = {};
    for (let i = 0; i < N; i++) {
      const r = rollOpportunities(i * 7919 + 13, ['completion', 'elimination', 'partBreak:crest', 'partSever:scythe_l', 'partBreak:plating'], HX_TABLES);
      for (const o of r.opportunities) for (const id of Object.keys(o.items)) counts[id] = (counts[id] ?? 0) + 1;
    }
    const expectRate = (id: string, p: number) => {
      const observed = (counts[id] ?? 0) / N;
      const sd = Math.sqrt((p * (1 - p)) / N);
      expect(Math.abs(observed - p)).toBeLessThan(5 * sd);
    };
    expectRate('razor_talon', 0.5);
    expectRate('neural_core', 0.03);
    expectRate('optical_membrane', 0.25);
    expectRate('phase_lens', 0.12);
    expectRate('pristine_scythe', 0.07);
    expectRate('phase_membrane', 0.15);
  });
});

describe('crafting', () => {
  it('a successful craft consumes exact materials and adds the item once', () => {
    const save = { ...defaultSave(), credits: 1000, inventory: { ...defaultSave().inventory, hex_chitin: 9, razor_talon: 3 } };
    const r = craft(save, RECIPES_BY_ID.talon_edge);
    expect(r.crafted).toBe(true);
    expect(r.save.inventory.hex_chitin).toBe(5);
    expect(r.save.inventory.razor_talon).toBe(1);
    expect(r.save.inventory.talon_edge).toBe(1);
    expect(r.save.credits).toBe(750);
    const again = craft(r.save, RECIPES_BY_ID.talon_edge);
    expect(again.crafted).toBe(false);
    expect(checkRecipe(r.save, RECIPES_BY_ID.talon_edge).reason).toBe('owned');
  });
  it('insufficient ingredients cannot craft or go negative', () => {
    const save = { ...defaultSave(), inventory: { ...defaultSave().inventory, hex_chitin: 3, razor_talon: 2 } };
    const check = checkRecipe(save, RECIPES_BY_ID.talon_edge);
    expect(check.ok).toBe(false);
    expect(check.missing).toEqual({ hex_chitin: 1 });
    const r = craft(save, RECIPES_BY_ID.talon_edge);
    expect(r.crafted).toBe(false);
    expect(r.save).toBe(save);
    const broke = { ...save, credits: 0, inventory: { ...save.inventory, hex_chitin: 4 } };
    expect(checkRecipe(broke, RECIPES_BY_ID.talon_edge).reason).toBe('credits');
    expect(craft(broke, RECIPES_BY_ID.talon_edge).save.credits).toBe(0);
  });
  it('stackable recipes can be crafted repeatedly', () => {
    let save: SaveData = { ...defaultSave(), inventory: { ...defaultSave().inventory, hex_chitin: 2, medgel: 0 } };
    save = craft(save, RECIPES_BY_ID.medgel_pack).save;
    save = craft(save, RECIPES_BY_ID.medgel_pack).save;
    expect(save.inventory.medgel).toBe(4);
    expect(save.inventory.hex_chitin).toBe(0);
    expect(craft(save, RECIPES_BY_ID.medgel_pack).crafted).toBe(false);
  });
  it('equipping changes stats and looks; only owned gear can be equipped', () => {
    let save = defaultSave();
    expect(equip(save, 'hex_phase_blade')).toBe(save);
    save = { ...save, inventory: { ...save.inventory, hex_phase_blade: 1 } };
    save = equip(save, 'hex_phase_blade');
    const st = hunterStats(save);
    expect(st.attack).toBe(42);
    expect(st.partDamageMult).toBe(1.5);
    expect(st.looks.weapon).toBe('phase');
  });
  it('selling never sells gear or goes negative', () => {
    const save = { ...defaultSave(), inventory: { ...defaultSave().inventory, hex_chitin: 2 } };
    expect(sell(save, 'salvage_blade', 1)).toBe(save);
    expect(sell(save, 'hex_chitin', 3)).toBe(save);
    expect(sell(save, 'hex_chitin', 2).inventory.hex_chitin).toBe(0);
  });
});

describe('persistence', () => {
  it('save/load keeps unlocked missions, crafting results and equipped gear', () => {
    const storage = new MemoryStorage();
    let save: SaveData = { ...defaultSave(), credits: 2000, inventory: { ...defaultSave().inventory, hex_chitin: 8, scythe_shard: 2 } };
    save = craft(save, RECIPES_BY_ID.chitin_plate).save;
    save = equip(save, 'chitin_plate');
    save = claimPendingRewards(playHunt(save, 'p', ['crest']).save);
    writeSave(storage, save);
    const { save: loaded, existed } = loadSave(storage);
    expect(existed).toBe(true);
    expect(loaded).toEqual(save);
    expect(loaded.unlockedContractIds).toContain('HX-017');
    expect(loaded.equipped.body).toBe('chitin_plate');
    expect(loaded.inventory.chitin_plate).toBe(1);
  });
  it('corrupt saves fall back to a new game and keep a backup', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, '{not json');
    const { save, existed } = loadSave(storage);
    expect(existed).toBe(false);
    const { saveId: _a, createdAt: _b, updatedAt: _c, ...rest } = save;
    const { saveId: _d, createdAt: _e, updatedAt: _f, ...fresh } = defaultSave();
    expect(rest).toEqual(fresh);
    expect(storage.getItem(SAVE_KEY)).toBe('{not json');
  });
  it('older saves without newer fields migrate', () => {
    const old = { credits: 5, inventory: { hex_chitin: 1 }, equipped: { weapon: 'salvage_blade' } };
    const migrated = deserialize(JSON.stringify(old));
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.inventory.salvage_razors).toBe(1);
    expect(migrated.credits).toBe(5);
    expect(migrated.equipped.head).toBe('cyan_visor');
    expect(migrated.unlockedContractIds).toContain('HX-017');
    expect(deserialize(serialize(migrated))).toEqual(migrated);
  });
  it('supplies used are spent even on failure', () => {
    const save = spendSupplies(defaultSave(), { medgel: 2 });
    expect(save.inventory.medgel).toBe(2);
    expect(spendSupplies(save, { medgel: 9 }).inventory.medgel).toBe(0);
  });
});
