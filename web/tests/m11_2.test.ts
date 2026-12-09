import { describe, expect, it } from 'vitest';
import { ALIENS } from '../src/data/aliens';
import { ARC_STUN_MS, ENV_TARGET_DAMAGE_MULT, HAZARD_ELEMENT, SCALD_MS } from '../src/data/environment';
import { REGIONS, type HazardZone } from '../src/data/regions';
import { envEffect, hazardPulse, reactionLabel, reactionOf } from '../src/systems/environment';
import { createAlienState, applyHit, partOutcomes } from '../src/systems/alienState';
import { completeHunt, finalizeHunt, startHunt } from '../src/systems/hunt';
import { defaultSave } from '../src/persistence/save';
import { validateContent } from '../src/systems/validateContent';

const zone: HazardZone = { id: 'z', kind: 'arc', rect: { x: 0, y: 0, w: 32, h: 32 }, periodMs: 3000, activeMs: 1000, offsetMs: 500, damage: 10 };

describe('M11.2 environmental effects', () => {
  it('hazards map to Spec 01 elements', () => {
    expect(HAZARD_ELEMENT).toEqual({ arc: 'arc', steam: 'thermal' });
  });

  it('damage scales with the species reaction, rounded once', () => {
    const hx = ALIENS.hexstalker;
    expect(reactionOf(hx, 'arc')).toBe(1.5);
    expect(envEffect(hx, 'arc', 10, 0).damage).toBe(Math.round(10 * ENV_TARGET_DAMAGE_MULT * 1.5));
    expect(envEffect(ALIENS.glasswraith, 'thermal', 10, 0).damage).toBe(Math.round(10 * ENV_TARGET_DAMAGE_MULT * 0.5));
  });

  it('immunity cancels damage and status for that element only', () => {
    const immune = { ...ALIENS.rifthound, elements: { arc: 0 as const } };
    expect(envEffect(immune, 'arc', 10, 0)).toEqual({ damage: 0, stunMs: 0, scaldMs: 0 });
    expect(envEffect(immune, 'thermal', 10, 0).damage).toBeGreaterThan(0);
    expect(reactionLabel(0)).toBe('immune');
  });

  it('arc stuns shrink each time and stop after three, so it cannot stun-lock', () => {
    const rf = ALIENS.rifthound;
    const stuns = [0, 1, 2, 3, 4].map((n) => envEffect(rf, 'arc', 10, n).stunMs);
    expect(stuns[0]).toBe(ARC_STUN_MS);
    expect(stuns[1]).toBe(ARC_STUN_MS / 2);
    expect(stuns[2]).toBe(ARC_STUN_MS / 4);
    expect(stuns[3]).toBe(0);
    expect(envEffect(rf, 'arc', 10, 3).damage).toBeGreaterThan(0);
  });

  it('thermal scalds instead of stunning', () => {
    const e = envEffect(ALIENS.rifthound, 'thermal', 10, 0);
    expect(e.stunMs).toBe(0);
    expect(e.scaldMs).toBe(SCALD_MS * 1.25);
  });

  it('a hazard hits a target once per live pulse', () => {
    expect(hazardPulse(zone, 2100)).toBe(hazardPulse(zone, 2400));
    expect(hazardPulse(zone, 5200)).toBe(hazardPulse(zone, 2400) + 1);
  });

  it('current contracts have hazards to lure targets into', () => {
    const nc = REGIONS.neon_core;
    const kinds = new Set(Object.values(nc.areas).flatMap((a) => a.build().hazards.map((h) => h.kind)));
    expect([...kinds].sort()).toEqual(['arc', 'steam']);
  });

  it('reactions stay on the Spec 01 scale', () => {
    expect(validateContent()).toEqual([]);
  });
});

describe('M11.2 part outcomes', () => {
  it('records intact, damaged, critical, broken and severed', () => {
    const hx = ALIENS.hexstalker;
    const st = createAlienState(hx);
    expect(Object.values(partOutcomes(hx, st)).every((o) => o === 'intact')).toBe(true);
    st.parts.crest.hp = st.parts.crest.maxHp * 0.5;
    st.parts.plating.hp = st.parts.plating.maxHp * 0.2;
    applyHit(hx, st, 'scythe_r', 10000, 1);
    applyHit(hx, { ...st, hp: 99999 }, 'scythe_l', 1, 1);
    const o = partOutcomes(hx, st);
    expect(o.crest).toBe('damaged');
    expect(o.plating).toBe('critical');
    expect(o.scythe_r).toBe('severed');
    st.parts.crest.broken = true;
    expect(partOutcomes(hx, st).crest).toBe('broken');
  });

  it('settling keeps part outcomes and hazard stats on the result', () => {
    const r = startHunt(defaultSave(), 'HX-017', 'po');
    r.hunt.partOutcomes = { crest: 'broken', scythe_r: 'severed', scythe_l: 'intact', plating: 'damaged' };
    r.hunt.env = { arc: 2, thermal: 1, damage: 150, stuns: 1 };
    completeHunt(r.hunt, 1000);
    const s = finalizeHunt(r.save, r.hunt);
    expect(s.pendingRewards?.partOutcomes?.scythe_r).toBe('severed');
    expect(s.pendingRewards?.env).toEqual({ arc: 2, thermal: 1, damage: 150, stuns: 1 });
  });
});
