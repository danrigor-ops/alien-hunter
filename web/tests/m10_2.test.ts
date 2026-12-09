import { describe, expect, it } from 'vitest';
import { defaultSave, migrate, SAVE_VERSION } from '../src/persistence/save';
import { addToPack, bankPack, gatherNode, nodeKey, nodeReady, packCount, startExpedition } from '../src/systems/gathering';
import { RESPAWN_EXPEDITIONS, GATHER_KINDS } from '../src/data/gathering';
import { REGIONS, reachable, regionExplorable } from '../src/data/regions';
import { startHunt } from '../src/systems/hunt';
import { craft } from '../src/systems/crafting';
import { RECIPES_BY_ID } from '../src/data/recipes';
import { ITEMS } from '../src/data/items';

const key = nodeKey('neon_core', 'rainmarket_alley', 'g1');

describe('M10.2 save v13', () => {
  it('migrates a v12 save: expeditions from the hunt counter, nothing gathered', () => {
    const v12 = { ...defaultSave(), version: 12, huntCounter: 7 } as any;
    delete v12.expeditions; delete v12.gathered;
    const s = migrate(v12);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.expeditions).toBe(7);
    expect(s.gathered).toEqual({});
  });
  it('starting a hunt counts an expedition', () => {
    const s = { ...defaultSave() };
    expect(startHunt(s, 'HX-017', 'n').save.expeditions).toBe(1);
    expect(startExpedition(s).expeditions).toBe(1);
  });
});

describe('M10.2 gathering', () => {
  it('gathers within the kind range and marks the node spent in the save', () => {
    const s = startExpedition(defaultSave());
    const r = gatherNode(s, key, 'scrap')!;
    expect(r.itemId).toBe('scrap_alloy');
    expect(r.qty).toBeGreaterThanOrEqual(GATHER_KINDS.scrap.min);
    expect(r.qty).toBeLessThanOrEqual(GATHER_KINDS.scrap.max);
    expect(r.save.gathered[key]).toBe(1);
    // The stash is untouched: gathering goes to the field pack.
    expect(r.save.inventory.scrap_alloy ?? 0).toBe(0);
  });
  it('is deterministic for the same save, node and expedition', () => {
    const s = startExpedition(defaultSave());
    expect(gatherNode(s, key, 'moss')!.qty).toBe(gatherNode(s, key, 'moss')!.qty);
  });
  it('no reset exploit: a spent node stays spent this trip and the next, whatever happens', () => {
    let s = startExpedition(defaultSave());
    s = gatherNode(s, key, 'scrap')!.save;
    expect(gatherNode(s, key, 'scrap')).toBeNull(); // same trip, e.g. after leaving and coming back
    // A reload is the same save: still spent.
    expect(nodeReady(migrate(JSON.parse(JSON.stringify(s))), key)).toBe(false);
    for (let i = 1; i < RESPAWN_EXPEDITIONS; i++) { s = startExpedition(s); expect(nodeReady(s, key)).toBe(false); }
    s = startExpedition(s);
    expect(nodeReady(s, key)).toBe(true);
  });
  it('banking moves the pack into the stash once', () => {
    let pack = addToPack({}, 'glowmoss', 2);
    pack = addToPack(pack, 'glowmoss', 1);
    expect(packCount(pack)).toBe(3);
    const s = bankPack(defaultSave(), pack);
    expect(s.inventory.glowmoss).toBe(3);
  });
  it('gathered items exist and Field Medgel turns them into two medgels', () => {
    for (const k of Object.values(GATHER_KINDS)) expect(ITEMS[k.itemId]?.kind).toBe('material');
    const s = { ...defaultSave(), inventory: { ...defaultSave().inventory, glowmoss: 2, coolant_gel: 1, medgel: 0 } };
    const r = craft(s, RECIPES_BY_ID.field_medgel);
    expect(r.crafted).toBe(true);
    expect(r.save.inventory.medgel).toBe(2);
    expect(r.save.inventory.glowmoss).toBe(0);
  });
});

describe('M10.2 free roam', () => {
  it('Neon Core opens after the tutorial; Ghost Rail has no free roam yet', () => {
    expect(regionExplorable([], REGIONS.neon_core)).toBe(false);
    expect(regionExplorable(['tutorial.hexstalker.completed'], REGIONS.neon_core)).toBe(true);
    expect(regionExplorable(['tutorial.hexstalker.completed'], REGIONS.ghost_rail)).toBe(false);
  });
  it('every node and the beacon can be walked to', () => {
    for (const a of Object.values(REGIONS.neon_core.areas)) {
      const m = a.build();
      for (const n of m.nodes) expect(reachable(m, m.spawn, n), `${a.id}.${n.id}`).toBe(true);
    }
    const b = REGIONS.neon_core.beacon!;
    const m = REGIONS.neon_core.areas[b.area].build();
    expect(reachable(m, m.spawn, m.points[b.point])).toBe(true);
  });
  it('every Neon Core area has something to gather, and every kind appears', () => {
    const kinds = new Set<string>();
    for (const a of Object.values(REGIONS.neon_core.areas)) {
      const nodes = a.build().nodes;
      expect(nodes.length, a.id).toBeGreaterThan(0);
      nodes.forEach((n) => kinds.add(n.kind));
    }
    expect([...kinds].sort()).toEqual(Object.keys(GATHER_KINDS).sort());
  });
});
