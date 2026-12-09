import { GEAR_SLOTS, ITEMS } from '../data/items';
import type { SaveData } from '../persistence/save';
import { weaponClass, type WeaponClassId } from '../data/weapons';

export interface HunterStats {
  maxHp: number;
  attack: number;
  defense: number;
  partDamageMult: number;
  revealCloak: boolean;
  revealDecoys: boolean;
  /** Acid cannot corrode the hunter (Ch2.2). */
  corrosionResist: boolean;
  /** Statuses last half as long (Ch2.3). */
  statusGuard: boolean;
  /** A bellow cannot stun the hunter (Ch2.4). */
  stunResist: boolean;
  /** Heavy armor: hits do not knock the hunter back (Ch3.2). */
  steadfast: boolean;
  /** Cannot be set Burning (Ch3.3). */
  burnResist: boolean;
  weaponClass: WeaponClassId;
  // Augment effects (M8.5); 1 / 0 when none are installed.
  moveSpeedMult: number;
  dodgeCostMult: number;
  dodgeIframeMs: number;
  skillCostMult: number;
  staminaRegenMult: number;
  healMult: number;
  looks: { weapon: string; head: string; body: string; arms: string; waist: string; legs: string };
}

export const BASE_HP = 100;

export function hunterStats(save: SaveData): HunterStats {
  const stats: HunterStats = {
    maxHp: BASE_HP, attack: 10, defense: 0, partDamageMult: 1, revealCloak: false, revealDecoys: false, corrosionResist: false, statusGuard: false, stunResist: false, steadfast: false, burnResist: false, weaponClass: 'mono_blade',
    moveSpeedMult: 1, dodgeCostMult: 1, dodgeIframeMs: 0, skillCostMult: 1, staminaRegenMult: 1, healMult: 1,
    looks: { weapon: 'salvage', head: 'cyan', body: 'jacket', arms: 'guild', waist: 'guild', legs: 'guild' },
  };
  for (const slot of GEAR_SLOTS) {
    const id = save.equipped[slot];
    const def = id ? ITEMS[id] : undefined;
    if (!def?.stats) continue;
    if (slot === 'weapon') {
      stats.attack = def.stats.attack ?? stats.attack;
      stats.weaponClass = def.weaponClass ?? 'mono_blade';
    }
    stats.defense += def.stats.defense ?? 0;
    stats.maxHp += def.stats.maxHp ?? 0;
    stats.partDamageMult *= def.stats.partDamageMult ?? 1;
    stats.revealCloak ||= !!def.stats.revealCloak;
    stats.revealDecoys ||= !!def.stats.revealDecoys;
    stats.corrosionResist ||= !!def.stats.corrosionResist;
    stats.statusGuard ||= !!def.stats.statusGuard;
    stats.stunResist ||= !!def.stats.stunResist;
    stats.steadfast ||= !!def.stats.steadfast;
    stats.burnResist ||= !!def.stats.burnResist;
    if (def.look) stats.looks[slot] = def.look;
  }
  for (const id of save.augments ?? []) {
    const st = id ? ITEMS[id]?.stats : undefined;
    if (!st) continue;
    stats.maxHp += st.maxHp ?? 0;
    stats.revealCloak ||= !!st.revealCloak;
    stats.revealDecoys ||= !!st.revealDecoys;
    stats.moveSpeedMult *= st.moveSpeedMult ?? 1;
    stats.dodgeCostMult *= st.dodgeCostMult ?? 1;
    stats.dodgeIframeMs += st.dodgeIframeMs ?? 0;
    stats.skillCostMult *= st.skillCostMult ?? 1;
    stats.staminaRegenMult *= st.staminaRegenMult ?? 1;
    stats.healMult *= st.healMult ?? 1;
  }
  // The weapon class itself is better or worse at breaking parts (Impact Hammer).
  stats.partDamageMult = Math.round(stats.partDamageMult * weaponClass(stats.weaponClass).partDamageMult * 100) / 100;
  return stats;
}

