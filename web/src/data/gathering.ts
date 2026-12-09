import type { ItemId } from './items';

/**
 * Gathering (M10.2, Spec 02): ordinary world resources. What you gather rides in your
 * field pack and only reaches the stash when banked: at an extraction beacon, on a
 * successful hunt, or by extracting from free roam. A failed hunt loses the pack.
 */
export interface GatherKind { id: string; itemId: ItemId; label: string; color: string; min: number; max: number }

export const GATHER_KINDS: Record<string, GatherKind> = {
  scrap: { id: 'scrap', itemId: 'scrap_alloy', label: 'SCRAP', color: '#c8ccd8', min: 2, max: 3 },
  copper: { id: 'copper', itemId: 'copper_coil', label: 'COPPER', color: '#f0a060', min: 1, max: 2 },
  moss: { id: 'moss', itemId: 'glowmoss', label: 'GLOWMOSS', color: '#9dff5c', min: 1, max: 3 },
  coolant: { id: 'coolant', itemId: 'coolant_gel', label: 'COOLANT', color: '#3ff0ff', min: 1, max: 1 },
};

/**
 * A node gathered on expedition N is ready again from expedition N + 2. Counting
 * expeditions (not the clock) means leaving and re-entering, reloading the page or
 * changing the system time never refills a node.
 */
export const RESPAWN_EXPEDITIONS = 2;
