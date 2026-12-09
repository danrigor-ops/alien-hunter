import { describe, expect, it } from 'vitest';
import { REGIONS, reachable, regionExplorable, validateRegion } from '../src/data/regions';
import { GATHER_KINDS } from '../src/data/gathering';
import { chapterFlag } from '../src/data/story';
import { validateContent } from '../src/systems/validateContent';

const sp = REGIONS.the_spill;

describe('Ch3.1 The Spill region', () => {
  it('has the six areas from the region plan and validates', () => {
    expect(Object.values(sp.areas).map((a) => a.name)).toEqual(
      ['Scrap Entrance', 'Smelter Yard', 'Refinery Interior', 'Toxic Reservoir', 'Magnet Crane Field', 'Gravemolt Pit']);
    expect(validateRegion(sp)).toEqual([]);
    expect(validateContent()).toEqual([]);
  });

  it('free roam opens with Chapter 2 complete, not before', () => {
    expect(regionExplorable([chapterFlag(1)], sp)).toBe(false);
    expect(regionExplorable([chapterFlag(1), chapterFlag(2)], sp)).toBe(true);
    expect(sp.beacon).toEqual({ area: 'scrap_entrance', point: 'beacon' });
  });

  it('inside every area, every exit, point and node can be walked to from the spawn', () => {
    for (const a of Object.values(sp.areas)) {
      const m = a.build();
      const targets = [...m.exits.map((e) => [`exit ${e.id}`, e.entry] as const), ...Object.entries(m.points), ...m.nodes.map((n) => [`node ${n.id}`, n] as const)];
      for (const [k, p] of targets) expect(reachable(m, m.spawn, p), `${a.id}: ${k}`).toBe(true);
    }
  });

  it('the conveyor is a shortcut opened from the crane field side', () => {
    const yard = sp.areas.smelter_yard.build().exits.find((e) => e.id === 'conveyor')!;
    const crane = sp.areas.magnet_crane_field.build().exits.find((e) => e.id === 'conveyor')!;
    expect(yard.shortcut).toEqual({ id: 'sp_conveyor', opensFrom: false });
    expect(crane.shortcut).toEqual({ id: 'sp_conveyor', opensFrom: true });
  });

  it('every area has gathering nodes of known kinds; the start area is hazard-free; the crane field arcs', () => {
    let nodes = 0;
    for (const a of Object.values(sp.areas)) {
      const m = a.build();
      for (const n of m.nodes) expect(GATHER_KINDS[n.kind], `${a.id}/${n.id}`).toBeTruthy();
      nodes += m.nodes.length;
    }
    expect(nodes).toBeGreaterThanOrEqual(15);
    expect(sp.areas.scrap_entrance.build().hazards).toEqual([]);
    expect(sp.areas.magnet_crane_field.build().hazards.every((z) => z.kind === 'arc')).toBe(true);
  });
});
