import { describe, expect, it } from 'vitest';
import { REGIONS, reachable, regionExplorable, validateRegion } from '../src/data/regions';
import { GATHER_KINDS } from '../src/data/gathering';
import { chapterFlag } from '../src/data/story';
import { validateContent } from '../src/systems/validateContent';

const rw = REGIONS.rust_warrens;

describe('Ch2.1 Rust Warrens region', () => {
  it('has the six areas from the region plan and validates', () => {
    expect(Object.values(rw.areas).map((a) => a.name)).toEqual(
      ['Lower Market', 'Drainage Canal', 'Spore Nursery', 'Residential Blocks', 'Abandoned Clinic', 'Guttermaw Nest']);
    expect(validateRegion(rw)).toEqual([]);
    expect(validateContent()).toEqual([]);
  });

  it('free roam opens with Chapter 1 complete, not before', () => {
    expect(chapterFlag(1)).toBe('story.chapter_1.completed');
    expect(regionExplorable(['tutorial.hexstalker.completed'], rw)).toBe(false);
    expect(regionExplorable([chapterFlag(1)], rw)).toBe(true);
    expect(rw.beacon).toEqual({ area: 'lower_market', point: 'beacon' });
  });

  it('the canal can only be crossed on its bridges', () => {
    const m = rw.areas.drainage_canal.build();
    const north = m.exits.find((e) => e.id === 'west')!.entry;
    const south = m.exits.find((e) => e.id === 'east')!.entry;
    expect(reachable(m, north, south)).toBe(true);
    // Fill the bridges with canal and the banks are cut off from each other.
    const cut = { ...m, tiles: m.tiles.map((row) => [...row]) };
    for (let y = 12; y <= 15; y++) for (const x of [14, 15, 16, 17, 40, 41, 42, 43]) cut.tiles[y][x] = m.tiles[13][5];
    expect(reachable(cut, north, south)).toBe(false);
  });

  it('the maintenance ladder is a shortcut opened from the clinic side', () => {
    const canal = rw.areas.drainage_canal.build().exits.find((e) => e.id === 'ladder')!;
    const clinic = rw.areas.abandoned_clinic.build().exits.find((e) => e.id === 'ladder')!;
    expect(canal.shortcut).toEqual({ id: 'rw_ladder', opensFrom: false });
    expect(clinic.shortcut).toEqual({ id: 'rw_ladder', opensFrom: true });
  });

  it('every area has gathering nodes of known kinds; the start area is hazard-free', () => {
    let nodes = 0;
    for (const a of Object.values(rw.areas)) {
      const m = a.build();
      for (const n of m.nodes) expect(GATHER_KINDS[n.kind], `${a.id}/${n.id}`).toBeTruthy();
      nodes += m.nodes.length;
    }
    expect(nodes).toBeGreaterThanOrEqual(12);
    expect(rw.areas.lower_market.build().hazards).toEqual([]);
  });
});
