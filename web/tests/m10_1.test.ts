import { describe, expect, it } from 'vitest';
import { REGIONS, reachable, validateRegion } from '../src/data/regions';
import { CONTRACTS } from '../src/data/contracts';
import { validateContent } from '../src/systems/validateContent';

describe('M10.1 region networks', () => {
  it('content validates', () => {
    expect(validateContent()).toEqual([]);
  });

  for (const r of Object.values(REGIONS)) {
    it(`${r.id}: exits pair up, every area is reachable, no point sits in a wall`, () => {
      expect(validateRegion(r)).toEqual([]);
    });

    it(`${r.id}: in every area, all exits and points can be walked to from the spawn`, () => {
      for (const [id, a] of Object.entries(r.areas)) {
        const m = a.build();
        for (const e of m.exits) expect(reachable(m, m.spawn, e.entry), `${id} -> exit ${e.id}`).toBe(true);
        for (const [k, p] of Object.entries(m.points)) expect(reachable(m, m.spawn, p), `${id} -> ${k}`).toBe(true);
      }
    });

    it(`${r.id}: exits face each other (east leads to west, north to south)`, () => {
      const opposite = { n: 's', s: 'n', e: 'w', w: 'e' } as const;
      for (const a of Object.values(r.areas)) for (const e of a.build().exits) {
        const there = r.areas[e.to].build().exits.find((x) => x.id === e.toExit)!;
        expect(there.side, `${a.id}.${e.id}`).toBe(opposite[e.side]);
      }
    });
  }

  it('Neon Core has the six areas from the region plan', () => {
    expect(Object.values(REGIONS.neon_core.areas).map((a) => a.name)).toEqual(
      ['Rainmarket Alley', 'Holo-Plaza', 'Power Junction', 'Rooftop Gardens', 'Skybridge', 'Corporate Observatory']);
  });

  it('the Hexstalker training sector stays a single closed area', () => {
    const r = REGIONS.ghost_rail;
    expect(Object.keys(r.areas)).toEqual(['training_sector']);
    expect(r.areas.training_sector.build().exits).toEqual([]);
  });

  it('Neon Core contracts spread their tracks and lair over different areas', () => {
    for (const c of CONTRACTS.filter((x) => x.zoneId === 'neon_core')) {
      const areas = new Set([...c.trackSites.map((s) => s.area), c.lairSite.area]);
      expect(areas.size, c.id).toBe(3);
      expect(c.lairSite.area, c.id).not.toBe(REGIONS.neon_core.startArea);
    }
  });
});
