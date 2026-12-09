import { ARC_STUN_MS, ENV_TARGET_DAMAGE_MULT, SCALD_MS, STUN_DIMINISH, type Element, type Reaction } from '../data/environment';
import type { AlienDefinition } from '../data/aliens';
import type { HazardZone } from '../data/regions';

export function reactionOf(def: AlienDefinition, el: Element): Reaction {
  return def.elements?.[el] ?? 1;
}

export function reactionLabel(r: Reaction): string {
  if (r === 0) return 'immune';
  if (r < 1) return r <= 0.5 ? 'strongly resists' : 'resists';
  if (r > 1) return r >= 1.5 ? 'very weak to' : 'weak to';
  return 'neutral to';
}

/** Which live window of its cycle a hazard is in, so a pulse hits a target at most once. */
export function hazardPulse(z: HazardZone, timeMs: number): number {
  return Math.floor((timeMs + z.offsetMs) / z.periodMs);
}

export interface EnvEffect { damage: number; stunMs: number; scaldMs: number }

/**
 * What one hazard pulse does to a target. Immunity cancels damage and status for that
 * element only. `stunsBefore` is how many arc stuns already landed this hunt.
 */
export function envEffect(def: AlienDefinition, el: Element, hazardDamage: number, stunsBefore: number): EnvEffect {
  const r = reactionOf(def, el);
  if (r === 0) return { damage: 0, stunMs: 0, scaldMs: 0 };
  const damage = Math.round(hazardDamage * ENV_TARGET_DAMAGE_MULT * r);
  if (el === 'arc') return { damage, stunMs: Math.round(ARC_STUN_MS * Math.min(1, r) * (STUN_DIMINISH[stunsBefore] ?? 0)), scaldMs: 0 };
  return { damage, stunMs: 0, scaldMs: Math.round(SCALD_MS * r) };
}
