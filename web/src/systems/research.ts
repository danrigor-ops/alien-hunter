import { ALIENS, speciesKey } from '../data/aliens';
import { CONTRACTS_BY_ID } from '../data/contracts';
import { MAX_RL, RL_THRESHOLDS, RLXP, TRACKING_INTEL } from '../data/research';
import { EXCHANGE, SRC, variantFlag, type ExchangeEntry } from '../data/exchange';
import type { HuntOutcome, SaveData, SpeciesResearch } from '../persistence/save';

export function rlFor(rlXp: number): number {
  let r = 1;
  while (r < MAX_RL && rlXp >= RL_THRESHOLDS[r]) r++;
  return r;
}

export function researchOf(save: SaveData, speciesId: string): SpeciesResearch & { rl: number; intel: number } {
  const r = save.research[speciesId] ?? { rlXp: 0, src: 0 };
  const rl = rlFor(r.rlXp);
  return { ...r, rl, intel: TRACKING_INTEL[rl - 1] };
}

/** What a hunt did that counts for research. Kept on the hunt instance. */
export interface ResearchEvents {
  /** Indexes of the tracks read this hunt. */
  clues: number[];
  sighted: boolean;
  /** Double threat (M11.4b): the second target was sighted. */
  sightedSecond?: boolean;
}

export type TargetSlot = 'primary' | 'second';

/** The alien a contract sends you after in a slot (M11.4b). */
export function slotAlien(contractId: string, slot: TargetSlot = 'primary') {
  const c = CONTRACTS_BY_ID[contractId];
  return ALIENS[slot === 'second' ? c.second!.alienId : c.targetAlienId];
}

export interface HuntResearch {
  species: string;
  total: number;
  lines: { label: string; xp: number }[];
  before: number;
  after: number;
  /** SRC earned (M9.3). */
  src: number;
}

export function huntResearchXp(events: ResearchEvents, partsBroken: number, success: boolean, outcome: HuntOutcome = 'elimination'): HuntResearch['lines'] {
  const lines: HuntResearch['lines'] = [];
  const clues = new Set(events.clues).size;
  if (clues) lines.push({ label: `Tracks x${clues}`, xp: clues * RLXP.clue });
  if (events.sighted) lines.push({ label: 'Sighting', xp: RLXP.sighting });
  if (partsBroken) lines.push({ label: `Parts x${partsBroken}`, xp: partsBroken * RLXP.partBreak });
  if (success) lines.push(outcome === 'capture' ? { label: 'Capture', xp: RLXP.capture } : { label: 'Elimination', xp: RLXP.elimination });
  return lines;
}

/** Adds one hunt's RLXP to the target species. The caller makes sure a hunt is only applied once. */
export function applyHuntResearch(
  save: SaveData, contractId: string, events: ResearchEvents, brokenParts: string[], success: boolean, outcome?: HuntOutcome,
  slot: TargetSlot = 'primary',
): { save: SaveData; research: HuntResearch } {
  const alien = slotAlien(contractId, slot);
  // A double threat splits the broken parts by target; tracks count toward the first target only.
  const mine = brokenParts.filter((id) => alien.parts.some((p) => p.id === id));
  const partsBroken = mine.length;
  const src = huntSrc(contractId, success, mine, slot);
  const sighted = slot === 'second' ? !!events.sightedSecond : events.sighted;
  const ev: ResearchEvents = slot === 'second' ? { clues: [], sighted } : events;
  // Variants feed their base species' research and SRC (M11.3).
  const species = speciesKey(alien);
  const lines = huntResearchXp(ev, partsBroken, success, outcome);
  let flags = save.flags;
  if (alien.baseId && sighted && !flags.includes(variantFlag(alien.id))) {
    lines.push({ label: `New variant: ${alien.species}`, xp: RLXP.variantDiscovery });
    flags = [...flags, variantFlag(alien.id)];
  }
  const total = lines.reduce((n, l) => n + l.xp, 0);
  const cur = save.research[species] ?? { rlXp: 0, src: 0 };
  const before = rlFor(cur.rlXp);
  const next = { ...cur, rlXp: cur.rlXp + total, src: cur.src + src };
  return {
    save: { ...save, flags, research: { ...save.research, [species]: next } },
    research: { species, total, lines, before, after: rlFor(next.rlXp), src },
  };
}

/** Species with research or a built contract, for the notebook. */
export function knownSpecies(save: SaveData): string[] {
  return Object.keys(ALIENS).filter((id) => !ALIENS[id].baseId && (save.research[id]?.rlXp ?? 0) > 0);
}

/** SRC for one hunt: nothing on failure, +1 on success (+2 for a variant), +1 more with every part broken. */
export function huntSrc(contractId: string, success: boolean, brokenParts: string[], slot: TargetSlot = 'primary'): number {
  if (!success) return 0;
  const alien = slotAlien(contractId, slot);
  const all = alien.parts.every((p) => brokenParts.includes(p.id));
  return (alien.baseId ? SRC.perVariantHunt : SRC.perHunt) + (all ? SRC.allParts : 0);
}

export type ExchangeCheck = { ok: true } | { ok: false; reason: 'rl' | 'src' | 'unknown' | 'variant' };

export function checkExchange(save: SaveData, entry: ExchangeEntry): ExchangeCheck {
  if (!EXCHANGE.includes(entry)) return { ok: false, reason: 'unknown' };
  const r = researchOf(save, entry.species);
  if (entry.variant && !save.flags.includes(variantFlag(entry.variant))) return { ok: false, reason: 'variant' };
  if (r.rl < entry.rl) return { ok: false, reason: 'rl' };
  if (r.src < entry.src) return { ok: false, reason: 'src' };
  return { ok: true };
}

/** Spends that species' SRC on one item. Unchanged when the hunter does not qualify. */
export function exchange(save: SaveData, entry: ExchangeEntry): SaveData {
  if (!checkExchange(save, entry).ok) return save;
  const cur = save.research[entry.species];
  return {
    ...save,
    research: { ...save.research, [entry.species]: { ...cur, src: cur.src - entry.src } },
    inventory: { ...save.inventory, [entry.itemId]: (save.inventory[entry.itemId] ?? 0) + 1 },
  };
}
