/** Spec 01 damage model. Pure functions so values can be checked with fixed numbers. */

export const CRIT_MULT = 1.25;

/** Defense never goes negative and never makes damage negative. */
export function defenseFactor(defense: number): number {
  return 100 / (100 + Math.max(0, defense));
}

export interface PhysicalHit {
  attack: number;
  /** Move coefficient: light, heavy, finisher and so on. */
  moveCoef: number;
  /** Hit-zone multiplier of the body part struck. */
  zoneMult: number;
  defense: number;
  crit?: boolean;
  /** Other modifiers already multiplied together and capped by the caller. */
  other?: number;
}

/**
 * Attack x Move x Zone x 100/(100+Defense) x Crit x Other, unrounded.
 * Round once, at the point the damage is applied.
 */
export function physicalRaw(h: PhysicalHit): number {
  return h.attack * h.moveCoef * h.zoneMult * defenseFactor(h.defense) * (h.crit ? CRIT_MULT : 1) * (h.other ?? 1);
}

export function physicalDamage(h: PhysicalHit): number {
  return Math.round(physicalRaw(h));
}

/** Damage an alien move deals to the hunter after armor. Always at least 1. */
export function incomingDamage(raw: number, defense: number): number {
  return Math.max(1, Math.round(raw * defenseFactor(defense)));
}
