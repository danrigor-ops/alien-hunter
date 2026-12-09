/**
 * Capture (M11.1, Spec 01): bring the target to 25% HP or less, hold it in a
 * compatible trap, and contain it while it is held. Capture and elimination are
 * exclusive outcomes with separate reward pools. All numbers here are proposals.
 */
export type TrapKind = 'shock_trap' | 'gravity_snare';

export interface TrapDef {
  id: TrapKind;
  name: string;
  /** How long a first trap of this kind holds the target. */
  holdMs: number;
  color: string;
}

export const TRAPS: Record<TrapKind, TrapDef> = {
  shock_trap: { id: 'shock_trap', name: 'Shock Trap', holdMs: 6000, color: '#3ff0ff' },
  gravity_snare: { id: 'gravity_snare', name: 'Gravity Snare', holdMs: 7000, color: '#b06aff' },
};
export const TRAP_KINDS = Object.keys(TRAPS) as TrapKind[];

/** Spec 01 proposed capture threshold: target HP at or under this fraction. */
export const CAPTURE_HP_FRAC = 0.25;
/** Each later trap in the same hunt holds for less. Past the end of the list the target tears free at once. */
export const TRAP_DIMINISH = [1, 0.6, 0.35] as const;
/** Containment is a short channel next to the held target. */
export const CONTAIN_MS = 1500;
export const CONTAIN_RANGE = 56;
/** A laid trap arms after this long, then springs when the target steps within its radius. */
export const TRAP_ARM_MS = 600;
export const TRAP_RADIUS = 24;
/** Most traps of each kind carried into a hunt. */
export const MAX_TRAPS_PER_KIND = 2;

/** Story Chapter 2 grants capture: Dr Kade's research request gets the hunter certified. */
export const CAPTURE_LICENSE_FLAG = 'license.capture';
/** The interim Hunter Rank gate (v0.20–v0.31). Saves that passed it keep the licence (save v16). */
export const CAPTURE_LICENSE_HR = 3;
/** Shown wherever capture is still locked. */
export const CAPTURE_LOCKED_TEXT = 'Guild certification comes in Chapter 2, through Dr Kade.';
