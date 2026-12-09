/**
 * Hunter Rank (Spec 03): HR 1-30, cumulative HRXP threshold 100 * (HR - 1)^2.
 * Promotion assignments hold the rank at 4, 7, 11, 16, 21, 26 and 30; extra XP is banked
 * and counts as soon as the assignment is cleared.
 */
export const MAX_HR = 30;
export const PROMOTION_RANKS = [4, 7, 11, 16, 21, 26, 30] as const;

/** Total HRXP needed to reach a rank. */
export function hrThreshold(rank: number): number {
  return 100 * (rank - 1) ** 2;
}

/** HRXP rewards. Proposed values; the spec gives the curve but not per-hunt amounts. */
export const HRXP = {
  /** Each broken or severed part, paid on success or failure. */
  perPart: 15,
  /** No incapacitations, success only. */
  noDowns: 20,
} as const;

export interface PromotionAssignment {
  /** The rank it holds you at; clearing it lets you advance past this rank. */
  rank: number;
  flag: string;
  title: string;
  contractId: string;
  minParts: number;
  noDowns: boolean;
  /** Shown on the board. */
  text: string;
}

/** Authored so far. Assignments for HR 11 and up arrive with later regions; until then HR 11 is the cap. */
export const PROMOTIONS: PromotionAssignment[] = [
  {
    rank: 4, flag: 'promotion.hr4', title: 'Glass Ceiling', contractId: 'GW-004', minParts: 2, noDowns: false,
    text: 'Clear GW-004 and break at least two of the Glasswraith\'s parts.',
  },
  {
    rank: 7, flag: 'promotion.hr7', title: 'Ghost Protocol', contractId: 'HX-017', minParts: 4, noDowns: true,
    text: 'Clear HX-017 with every Hexstalker part broken and no incapacitations.',
  },
];
