import { describe, expect, it } from 'vitest';
import { REGIONS, regionExplorable, validateRegion } from '../src/data/regions';
import { FLAGS, defaultSave } from '../src/persistence/save';
import { hubMap } from '../src/data/maps';
import { SOLID_TILES, TILE } from '../src/gfx/art/tiles';
import { finalizeHunt, completeHunt, startHunt } from '../src/systems/hunt';

describe('M10.4 Ghost Rail access', () => {
  const line = REGIONS.ghost_rail_line;
  it('the full network is six valid areas from the region plan', () => {
    expect(validateRegion(line)).toEqual([]);
    expect(Object.values(line.areas).map((a) => a.name)).toEqual(
      ['Entry Station', 'Platform 09', 'Service Tunnel', 'Train Graveyard', 'Power Substation', 'Alien Nest']);
  });
  it('clearing the HX-017 training hunt never opens the full network', () => {
    const r = startHunt(defaultSave(), 'HX-017', 'n');
    completeHunt(r.hunt, 60000);
    const s = finalizeHunt(r.save, r.hunt);
    expect(s.flags).toContain('tutorial.hexstalker.completed');
    expect(s.flags).toContain(FLAGS.ghostRailTraining);
    expect(s.flags).not.toContain(FLAGS.ghostRailFull);
    expect(regionExplorable(s.flags, line)).toBe(false);
  });
  it('full access opens free roam; the training sector itself stays contract-only', () => {
    expect(regionExplorable([FLAGS.ghostRailFull], line)).toBe(true);
    expect(REGIONS.ghost_rail.explore).toBeUndefined();
    expect(Object.keys(REGIONS.ghost_rail.areas)).toEqual(['training_sector']);
  });
});

describe('M10.4 Nexus District hub', () => {
  it('has the six facilities from the blueprint, each on open floor', () => {
    const m = hubMap();
    const ids = m.props.filter((p) => p.id).map((p) => p.id);
    for (const f of ['board', 'forge', 'clinic', 'institute', 'kiosk', 'quarters', 'gate']) expect(ids, f).toContain(f);
    for (const k of ['board', 'forge', 'clinic', 'institute', 'kiosk', 'quarters', 'gate', 'clerk', 'npcA', 'npcB']) {
      const p = m.points[k];
      expect(SOLID_TILES.includes(m.tiles[Math.floor(p.y / TILE)][Math.floor(p.x / TILE)] as never), k).toBe(false);
    }
  });
});
