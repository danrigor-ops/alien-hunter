import { describe, expect, it } from 'vitest';
import { HAZARD_WARN_MS, hazardPhase, REGIONS, shortcutFlag, validateRegion, type HazardZone } from '../src/data/regions';
import { defaultSave, migrate } from '../src/persistence/save';

const zone: HazardZone = { id: 'z', kind: 'arc', rect: { x: 0, y: 0, w: 16, h: 16 }, periodMs: 4000, activeMs: 1000, offsetMs: 0, damage: 10 };

describe('M10.3 hazards', () => {
  it('cycles idle, warn, live on the hunt clock', () => {
    expect(hazardPhase(zone, 0)).toBe('idle');
    expect(hazardPhase(zone, 3000 - HAZARD_WARN_MS)).toBe('warn');
    expect(hazardPhase(zone, 3000)).toBe('live');
    expect(hazardPhase(zone, 3999)).toBe('live');
    expect(hazardPhase(zone, 4000)).toBe('idle');
    // The offset staggers zones.
    expect(hazardPhase({ ...zone, offsetMs: 1000 }, 2000)).toBe('live');
  });
  it('every hazard is live for part of its cycle and always warns first', () => {
    for (const r of Object.values(REGIONS)) for (const a of Object.values(r.areas)) for (const z of a.build().hazards) {
      expect(z.activeMs + HAZARD_WARN_MS, `${a.id}.${z.id}`).toBeLessThan(z.periodMs);
      expect(z.damage).toBeGreaterThan(0);
    }
  });
  it('Neon Core has hazards in Power Junction, Rooftop Gardens and Skybridge', () => {
    const with_ = Object.values(REGIONS.neon_core.areas).filter((a) => a.build().hazards.length).map((a) => a.id).sort();
    expect(with_).toEqual(['power_junction', 'rooftop_gardens', 'skybridge']);
  });
});

describe('M10.3 shortcuts', () => {
  it('validator passes: shortcuts pair up and open from exactly one side', () => {
    expect(validateRegion(REGIONS.neon_core)).toEqual([]);
  });
  it('Neon Core has two shortcuts, each opened from the deeper area', () => {
    const found: Record<string, string> = {};
    for (const a of Object.values(REGIONS.neon_core.areas)) for (const e of a.build().exits) if (e.shortcut?.opensFrom) found[e.shortcut.id] = a.id;
    expect(found).toEqual({ nc_hatch: 'power_junction', nc_lift: 'corporate_observatory' });
  });
  it('an opened shortcut is a save flag, so it survives reloads and migrations', () => {
    const s = { ...defaultSave(), flags: [...defaultSave().flags, shortcutFlag('nc_hatch')] };
    expect(migrate(JSON.parse(JSON.stringify(s))).flags).toContain('shortcut.nc_hatch');
  });
});
