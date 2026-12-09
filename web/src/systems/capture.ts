import { CAPTURE_HP_FRAC, CAPTURE_LICENSE_FLAG, MAX_TRAPS_PER_KIND, TRAPS, TRAP_DIMINISH, TRAP_KINDS, type TrapKind } from '../data/capture';
import type { AlienDefinition } from '../data/aliens';
import type { ContractDefinition } from '../data/contracts';
import type { SaveData } from '../persistence/save';

/** Capture is open once the Guild has certified the hunter (story Chapter 2). */
export function captureUnlocked(save: SaveData): boolean {
  return save.flags.includes(CAPTURE_LICENSE_FLAG);
}

export function contractAllowsCapture(c: ContractDefinition): boolean {
  return c.allowCapture !== false;
}

export function trapCompatible(kind: TrapKind, def: AlienDefinition): boolean {
  return def.captureTraps.includes(kind);
}

/**
 * How long a trap holds the target, given how many traps have already sprung on it
 * this hunt. Repeated traps hold for less; 0 means it tears free at once.
 */
export function trapHoldMs(kind: TrapKind, def: AlienDefinition, sprungBefore: number): number {
  if (!trapCompatible(kind, def)) return 0;
  const k = TRAP_DIMINISH[sprungBefore] ?? 0;
  return Math.round(TRAPS[kind].holdMs * k);
}

/** The target is weak enough to contain. */
export function captureThresholdMet(hpFrac: number): boolean {
  return hpFrac > 0 && hpFrac <= CAPTURE_HP_FRAC;
}

/** Everything containment needs, in one check. */
export function canContain(o: { hpFrac: number; trapped: boolean; allowed: boolean; licensed: boolean }): boolean {
  return o.licensed && o.allowed && o.trapped && captureThresholdMet(o.hpFrac);
}

/** Traps carried into a hunt: up to the per-kind cap of each kind owned, none without the licence. */
export function trapsToCarry(save: SaveData): Record<TrapKind, number> {
  const out = {} as Record<TrapKind, number>;
  for (const k of TRAP_KINDS) out[k] = captureUnlocked(save) ? Math.min(MAX_TRAPS_PER_KIND, save.inventory[k] ?? 0) : 0;
  return out;
}

/** The first carried trap kind that can hold this target, if any. */
export function pickTrap(left: Record<TrapKind, number>, def: AlienDefinition): TrapKind | null {
  return TRAP_KINDS.find((k) => (left[k] ?? 0) > 0 && trapCompatible(k, def)) ?? null;
}
