import { CONTRACTS_BY_ID } from '../data/contracts';
import { HRXP, hrThreshold, MAX_HR, PROMOTION_RANKS, PROMOTIONS, type PromotionAssignment } from '../data/ranks';
import type { SaveData } from '../persistence/save';

/** The rank a hunter holds: the highest rank their XP reaches, stopping at any uncleared promotion. */
export function rankFor(hrXp: number, flags: string[]): number {
  let r = 1;
  while (r < MAX_HR && hrXp >= hrThreshold(r + 1)) {
    if ((PROMOTION_RANKS as readonly number[]).includes(r)) {
      const p = PROMOTIONS.find((x) => x.rank === r);
      if (!p || !flags.includes(p.flag)) break;
    }
    r++;
  }
  return r;
}

/** The assignment holding the hunter at their current rank, if any (authored or not). */
export function pendingPromotion(save: SaveData): { rank: number; assignment?: PromotionAssignment } | undefined {
  const r = save.progression.hunterRank;
  if (!(PROMOTION_RANKS as readonly number[]).includes(r) || r >= MAX_HR) return undefined;
  const assignment = PROMOTIONS.find((p) => p.rank === r);
  if (assignment && save.flags.includes(assignment.flag)) return undefined;
  return { rank: r, assignment };
}

export interface HuntXp {
  total: number;
  lines: { label: string; xp: number }[];
}

/** HRXP for one settled hunt. Failure pays only for parts broken. */
export function huntXp(contractId: string, success: boolean, partsBroken: number, downs: number, modBonus = 0): HuntXp {
  const lines: HuntXp['lines'] = [];
  if (success) lines.push({ label: 'Contract', xp: CONTRACTS_BY_ID[contractId]?.hrXp ?? 0 });
  if (partsBroken > 0) lines.push({ label: `Parts x${partsBroken}`, xp: partsBroken * HRXP.perPart });
  if (success && downs === 0) lines.push({ label: 'No incapacitations', xp: HRXP.noDowns });
  // Mission modifiers (M11.4) pay on success only, on top of everything above.
  if (success && modBonus > 0) {
    const base = lines.reduce((n, l) => n + l.xp, 0);
    lines.push({ label: `Modifiers +${Math.round(modBonus * 100)}%`, xp: Math.round(base * modBonus) });
  }
  return { total: lines.reduce((n, l) => n + l.xp, 0), lines };
}

/**
 * Adds HRXP, clears a promotion if this hunt met it, and recomputes the rank.
 * The caller makes sure a hunt is only applied once.
 */
export function applyHuntXp(
  save: SaveData, contractId: string, success: boolean, partsBroken: number, downs: number, modBonus = 0,
): { save: SaveData; xp: HuntXp; rankBefore: number; rankAfter: number; promotion?: PromotionAssignment } {
  const xp = huntXp(contractId, success, partsBroken, downs, modBonus);
  const rankBefore = save.progression.hunterRank;
  const pend = pendingPromotion(save)?.assignment;
  let flags = save.flags;
  let promotion: PromotionAssignment | undefined;
  if (pend && success && pend.contractId === contractId && partsBroken >= pend.minParts && (!pend.noDowns || downs === 0)) {
    flags = [...flags, pend.flag];
    promotion = pend;
  }
  const hrXp = save.progression.hrXp + xp.total;
  const rankAfter = Math.max(rankBefore, rankFor(hrXp, flags));
  return { save: { ...save, flags, progression: { ...save.progression, hrXp, hunterRank: rankAfter } }, xp, rankBefore, rankAfter, promotion };
}
