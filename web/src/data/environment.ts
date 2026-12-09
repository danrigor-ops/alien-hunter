import type { HazardZone } from './regions';

/**
 * Environmental effects (M11.2). Hazards hit the target as well as the hunter, as
 * elements from Spec 01. Corrosive, Cryo and Phase arrive with hazards that use them.
 * All numbers are proposals.
 */
export type Element = 'arc' | 'thermal';
export const ELEMENT_NAMES: Record<Element, string> = { arc: 'Arc', thermal: 'Thermal' };

/** Spec 01 reaction scale: vulnerable 1.25/1.5, neutral 1, resist 0.75/0.5, immune 0. */
export type Reaction = 0 | 0.5 | 0.75 | 1 | 1.25 | 1.5;

export const HAZARD_ELEMENT: Record<HazardZone['kind'], Element> = { arc: 'arc', steam: 'thermal' };

/** A hazard pulse hurts a large target this many times more than a hunter. */
export const ENV_TARGET_DAMAGE_MULT = 4;
/** Arc stuns the target. Each stun in the same hunt is shorter; past the list it no longer stuns. */
export const ARC_STUN_MS = 1500;
export const STUN_DIMINISH = [1, 0.5, 0.25] as const;
/** Thermal scalds the target: it moves slower for a while. */
export const SCALD_MS = 3000;
export const SCALD_SPEED = 0.6;

/** Corrosion (Ch2.2): acid leaves the hunter taking this much more damage, for this long. */
export const CORRODE_MULT = 1.33;
export const CORRODE_MS = 6000;

/** Damage the hunter takes from a hit, corroded or not. */
export function corrodedDamage(amount: number, corroded: boolean): number {
  return corroded ? Math.round(amount * CORRODE_MULT) : amount;
}

/** Spored (Ch2.3): stamina recovers at this fraction of its usual rate, for this long. */
export const SPORED_REGEN = 0.35;
export const SPORED_MS = 5000;
/** A status guard (Sporeveil Hood) halves every status duration. */
export const STATUS_GUARD_MULT = 0.5;

/** Stunned (Ch2.4): a Guttermaw bellow leaves the hunter unable to act for this long. */
export const STUN_MS = 1200;

/**
 * Burning (Ch3.3): Ashcrawler fire sets the hunter alight. It burns for this many points every
 * tick until it runs out, and a dodge roll puts it out at once.
 */
export const BURN_MS = 4000;
export const BURN_TICK_MS = 800;
export const BURN_DAMAGE = 3;
