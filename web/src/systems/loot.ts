import { ITEMS, type ItemId } from '../data/items';
import type { RewardOpportunity, RewardTable } from '../data/rewards';
import { hashString, mulberry32, randInt } from './rng';

export interface OpportunityResult {
  opportunity: RewardOpportunity;
  tableId: string;
  label: string;
  items: Record<ItemId, number>;
  credits: number;
}

export interface RewardResult {
  items: Record<ItemId, number>;
  credits: number;
  opportunities: OpportunityResult[];
}

/** Returns a list of problems; empty means the table is valid. */
export function validateTable(table: RewardTable): string[] {
  const errors: string[] = [];
  if (table.rolls.length === 0) errors.push(`${table.id}: no rolls`);
  if (table.credits < 0) errors.push(`${table.id}: negative credits`);
  for (const r of table.rolls) {
    if (!ITEMS[r.itemId]) errors.push(`${table.id}: unknown item ${r.itemId}`);
    if (!(r.chance > 0 && r.chance <= 1)) errors.push(`${table.id}: chance out of range for ${r.itemId}`);
    if (!Number.isInteger(r.quantityMin) || !Number.isInteger(r.quantityMax))
      errors.push(`${table.id}: non-integer quantity for ${r.itemId}`);
    if (r.quantityMin < 1 || r.quantityMax < r.quantityMin)
      errors.push(`${table.id}: bad quantity range for ${r.itemId}`);
  }
  return errors;
}

export function validateTables(tables: RewardTable[]): string[] {
  const errors = tables.flatMap(validateTable);
  const ids = new Set<string>();
  for (const t of tables) {
    if (ids.has(t.id)) errors.push(`duplicate table id ${t.id}`);
    ids.add(t.id);
  }
  return errors;
}

/** Each roll in the table is an independent chance check. */
export function rollTable(table: RewardTable, rng: () => number): Record<ItemId, number> {
  const items: Record<ItemId, number> = {};
  for (const r of table.rolls) {
    // Always draw both numbers so one roll's outcome never shifts the next roll.
    const hit = rng() < r.chance;
    const qty = randInt(rng, r.quantityMin, r.quantityMax);
    if (hit) items[r.itemId] = (items[r.itemId] ?? 0) + qty;
  }
  return items;
}

/**
 * Rolls every earned opportunity. Each opportunity gets its own RNG stream derived
 * from the hunt seed, so results do not depend on the order events happened in.
 */
export function rollOpportunities(
  seed: number,
  opportunities: RewardOpportunity[],
  tables: RewardTable[],
): RewardResult {
  const result: RewardResult = { items: {}, credits: 0, opportunities: [] };
  // Walk tables in data order so the result is the same whatever order events happened in.
  const earned = new Set<string>(opportunities);
  for (const table of tables) {
    const opp = table.opportunity;
    if (!earned.has(opp)) continue;
    const rng = mulberry32(hashString(`${seed}|${opp}`));
    const items = rollTable(table, rng);
    result.opportunities.push({ opportunity: opp, tableId: table.id, label: table.label, items, credits: table.credits });
    result.credits += table.credits;
    for (const [id, n] of Object.entries(items)) result.items[id] = (result.items[id] ?? 0) + n;
  }
  return result;
}
