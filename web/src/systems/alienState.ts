import type { AlienDefinition } from '../data/aliens';

export interface PartState {
  id: string;
  hp: number;
  maxHp: number;
  broken: boolean;
}

export interface AlienState {
  defId: string;
  hp: number;
  maxHp: number;
  parts: Record<string, PartState>;
}

export interface HitOutcome {
  mainDamage: number;
  partDamage: number;
  brokePart?: string;
  killed: boolean;
}

export function createAlienState(def: AlienDefinition): AlienState {
  const parts: Record<string, PartState> = {};
  for (const p of def.parts) parts[p.id] = { id: p.id, hp: p.maxHp, maxHp: p.maxHp, broken: false };
  return { defId: def.id, hp: def.maxHp, maxHp: def.maxHp, parts };
}

/** True when a weak zone's covering part is broken, so the zone can be struck. */
export function isZoneExposed(def: AlienDefinition, state: AlienState, zoneId: string): boolean {
  const z = def.weakZones.find((w) => w.id === zoneId);
  return !!z && !!state.parts[z.exposedBy]?.broken;
}

/**
 * Applies one hit. `region` is a part id, an exposed weak zone id or 'body'.
 * `base` is the unrounded hit before the zone multiplier (attack, move, defense
 * already applied). Main HP takes round(base x zone) exactly once; an intact part
 * also takes round(base x partDamageMult) durability. A broken part counts as body.
 */
export function applyHit(
  def: AlienDefinition,
  state: AlienState,
  region: string,
  base: number,
  partDamageMult = 1,
): HitOutcome {
  if (state.hp <= 0) return { mainDamage: 0, partDamage: 0, killed: false };
  const part = def.parts.find((p) => p.id === region);
  const ps = part ? state.parts[part.id] : undefined;
  let zone = 1;
  let partDamage = 0;
  let brokePart: string | undefined;
  if (part && ps && !ps.broken) {
    partDamage = Math.min(ps.hp, Math.round(base * partDamageMult));
    ps.hp -= partDamage;
    zone = part.mainHpMultiplier;
    if (ps.hp <= 0) {
      ps.broken = true;
      brokePart = part.id;
    }
  } else if (isZoneExposed(def, state, region)) {
    zone = def.weakZones.find((w) => w.id === region)!.zoneMult;
  }
  const mainDamage = Math.min(state.hp, Math.round(base * zone));
  state.hp -= mainDamage;
  return { mainDamage, partDamage, brokePart, killed: state.hp <= 0 };
}

/**
 * True when the alien should break off now: the next unused threshold in
 * retreatAt has been crossed. Each threshold fires once, so retreats are finite.
 */
export function shouldRetreat(def: AlienDefinition, retreatsUsed: number, hpFrac: number): boolean {
  const at = def.retreatAt[retreatsUsed];
  return at !== undefined && hpFrac > 0 && hpFrac <= at;
}

export function partCondition(ps: PartState): 'INTACT' | 'DAMAGED' | 'CRITICAL' | 'BROKEN' {
  if (ps.broken) return 'BROKEN';
  const f = ps.hp / ps.maxHp;
  if (f > 0.75) return 'INTACT';
  if (f > 0.3) return 'DAMAGED';
  return 'CRITICAL';
}

/** How a part ended a hunt (M11.2). Severed is a broken part whose break kind is a sever. */
export type PartOutcome = 'intact' | 'damaged' | 'critical' | 'broken' | 'severed';

export function partOutcomes(def: AlienDefinition, state: AlienState): Record<string, PartOutcome> {
  const out: Record<string, PartOutcome> = {};
  for (const p of def.parts) {
    const ps = state.parts[p.id];
    if (ps.broken) out[p.id] = p.breakKind === 'partSever' ? 'severed' : 'broken';
    else out[p.id] = partCondition(ps).toLowerCase() as PartOutcome;
  }
  return out;
}
