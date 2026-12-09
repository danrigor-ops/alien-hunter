/**
 * Weapon classes (Spec 01 "Moves and weapon classes"). One weapon is equipped per
 * hunt; its class decides the combo, the skill and whether a roll can cancel a swing.
 * Timings are starting targets, not final balance.
 */
export type WeaponClassId = 'mono_blade' | 'twin_razors' | 'impact_hammer' | 'mag_lance' | 'rail_rifle' | 'bio_caster' | 'great_sword';

/** One swing. Times in ms; reach is how far in front of the hunter the hit circle sits. */
export interface ComboStep { windup: number; active: number; recover: number; mult: number; reach: number; r: number }

export type SkillDef =
  | {
    kind: 'counter'; id: string; name: string; staminaCost: number;
    /** A hit landing inside this window is negated and answered with the riposte. */
    windowMs: number; recoverMs: number; riposte: ComboStep;
  }
  | {
    kind: 'rush'; id: string; name: string; staminaCost: number;
    ms: number; speed: number; iframeMs: number; hits: number; mult: number; r: number;
  }
  | {
    /** Planted ground slam: a ring of damage round a point just in front of the hunter. */
    kind: 'slam'; id: string; name: string; staminaCost: number;
    windupMs: number; activeMs: number; recoverMs: number; mult: number; r: number; offset: number;
  }
  | {
    /** Guard first (frontal hits are blocked), then a lunging thrust. A blocked hit strengthens the thrust. */
    kind: 'guardThrust'; id: string; name: string; staminaCost: number;
    guardMs: number; thrustMs: number; recoverMs: number; speed: number;
    mult: number; counterMult: number; reach: number; r: number;
    /** Half-angle in radians of the guarded arc in front of the hunter. */
    guardArc: number;
  }
  | {
    /** Wind up a cleave without being knocked out of it; hits taken while charging are reduced. */
    kind: 'charge'; id: string; name: string; staminaCost: number;
    chargeMs: number; activeMs: number; recoverMs: number; mult: number; reach: number; r: number;
    /** Fraction of incoming damage taken while charging. */
    armor: number;
  }
  | {
    /** Planted aim, then one fast shot that passes through decoys and pack members. Uses a round. */
    kind: 'snipe'; id: string; name: string; staminaCost: number;
    chargeMs: number; recoverMs: number; mult: number; speed: number; range: number; r: number;
  }
  | {
    /** Cast a lingering cloud ahead that hits on every tick. */
    kind: 'cloud'; id: string; name: string; staminaCost: number;
    castMs: number; recoverMs: number; mult: number; r: number; distance: number; durationMs: number; tickMs: number;
  };

/** Ranged classes: what a basic attack fires and what it costs. */
export interface RangedDef {
  ammo: { kind: 'magazine'; size: number; reloadMs: number } | { kind: 'charges'; max: number; regenMs: number };
  shot: {
    speed: number; range: number; r: number; color: string;
    /** Lobbed shots burst where they land, hitting a wider circle. */
    lob: boolean; burstR: number;
  };
}

export interface WeaponClassDef {
  id: WeaponClassId;
  name: string;
  combo: ComboStep[];
  skill: SkillDef;
  /** A roll may cut a swing short at any point, not just in recovery. */
  dodgeCancel: boolean;
  /** How swings are drawn: a sweeping arc, a straight thrust, or a shot. */
  swing: 'arc' | 'thrust' | 'shot';
  ranged?: RangedDef;
  /** Half-angle of a sweeping swing's drawn arc, in radians. */
  arcHalf: number;
  /** Forward speed during a swing's active frames. */
  stepSpeed: number;
  /** Extra multiplier on damage to breakable parts. */
  partDamageMult: number;
  /** Short line for the loadout and forge. */
  blurb: string;
}

export const WEAPON_CLASSES: Partial<Record<WeaponClassId, WeaponClassDef>> = {
  mono_blade: {
    id: 'mono_blade',
    name: 'Mono Blade',
    // The approved prototype combo; the third swing is the heavy finisher.
    combo: [
      { windup: 60, active: 90, recover: 190, mult: 1, reach: 18, r: 16 },
      { windup: 60, active: 90, recover: 210, mult: 1.1, reach: 18, r: 16 },
      { windup: 120, active: 110, recover: 340, mult: 1.6, reach: 22, r: 20 },
    ],
    skill: {
      kind: 'counter', id: 'phase_counter', name: 'Phase Counter', staminaCost: 20,
      windowMs: 350, recoverMs: 260,
      riposte: { windup: 40, active: 110, recover: 300, mult: 2.4, reach: 22, r: 22 },
    },
    dodgeCancel: false,
    swing: 'arc', arcHalf: 1.3, stepSpeed: 55, partDamageMult: 1,
    blurb: 'Balanced reach. Skill: Phase Counter, block one hit and answer with a heavy riposte.',
  },
  twin_razors: {
    id: 'twin_razors',
    name: 'Twin Razors',
    // Four quick cuts; about the same damage per second as the Mono Blade, in smaller pieces.
    combo: [
      { windup: 40, active: 70, recover: 120, mult: 0.65, reach: 16, r: 14 },
      { windup: 40, active: 70, recover: 120, mult: 0.65, reach: 16, r: 14 },
      { windup: 40, active: 70, recover: 130, mult: 0.75, reach: 16, r: 14 },
      { windup: 70, active: 90, recover: 220, mult: 1.0, reach: 18, r: 16 },
    ],
    skill: {
      kind: 'rush', id: 'predator_rush', name: 'Predator Rush', staminaCost: 30,
      ms: 300, speed: 300, iframeMs: 180, hits: 3, mult: 0.7, r: 18,
    },
    dodgeCancel: true,
    swing: 'arc', arcHalf: 1.3, stepSpeed: 55, partDamageMult: 1,
    blurb: 'Fast, short reach, roll out of any swing. Skill: Predator Rush, a dash that cuts three times.',
  },
  impact_hammer: {
    id: 'impact_hammer',
    name: 'Impact Hammer',
    // Spec 01 targets: 850 ms blow, 1350 ms heavy. Fewer, bigger hits, and better at breaking parts.
    combo: [
      { windup: 300, active: 120, recover: 430, mult: 2.2, reach: 20, r: 20 },
      { windup: 520, active: 150, recover: 680, mult: 3.8, reach: 22, r: 24 },
    ],
    skill: {
      kind: 'slam', id: 'seismic_break', name: 'Seismic Break', staminaCost: 35,
      windupMs: 450, activeMs: 120, recoverMs: 420, mult: 2.8, r: 40, offset: 12,
    },
    dodgeCancel: false,
    swing: 'arc', arcHalf: 1.3, stepSpeed: 30, partDamageMult: 1.25,
    blurb: 'Slow, heavy, part damage x1.25. Skill: Seismic Break, a planted slam that hits all round you.',
  },
  mag_lance: {
    id: 'mag_lance',
    name: 'Mag Lance',
    // Spec 01 targets: 600 ms thrust, 950 ms heavy. Long and narrow: hits far, misses wide.
    combo: [
      { windup: 140, active: 100, recover: 360, mult: 1.6, reach: 32, r: 11 },
      { windup: 140, active: 100, recover: 360, mult: 1.6, reach: 32, r: 11 },
      { windup: 260, active: 140, recover: 550, mult: 2.8, reach: 36, r: 13 },
    ],
    skill: {
      kind: 'guardThrust', id: 'magnetic_thrust', name: 'Magnetic Thrust', staminaCost: 25,
      guardMs: 450, thrustMs: 200, recoverMs: 300, speed: 260,
      mult: 2.2, counterMult: 3.3, reach: 34, r: 14, guardArc: 1.2,
    },
    dodgeCancel: false,
    swing: 'thrust', arcHalf: 0, stepSpeed: 70, partDamageMult: 1,
    blurb: 'Longest reach, narrow. Skill: Magnetic Thrust, guard then lunge; blocking a hit powers the lunge.',
  },
  great_sword: {
    id: 'great_sword',
    name: 'Great Sword',
    // Seventh class, added at Dennis's request (2026-10-22). Wide, heavy sweeps: slower than the
    // Mono Blade, faster than the Hammer, with the widest swing of any class.
    combo: [
      { windup: 260, active: 140, recover: 420, mult: 2.1, reach: 24, r: 22 },
      { windup: 260, active: 140, recover: 440, mult: 2.2, reach: 24, r: 22 },
      { windup: 420, active: 160, recover: 680, mult: 3.6, reach: 26, r: 26 },
    ],
    skill: {
      kind: 'charge', id: 'charged_cleave', name: 'Charged Cleave', staminaCost: 35,
      chargeMs: 700, activeMs: 160, recoverMs: 520, mult: 4.5, reach: 26, r: 30, armor: 0.5,
    },
    dodgeCancel: false,
    swing: 'arc', arcHalf: 1.7, stepSpeed: 40, partDamageMult: 1,
    blurb: 'Wide, heavy sweeps. Skill: Charged Cleave, wind up a huge cut; hits only half-hurt you while charging.',
  },
  rail_rifle: {
    id: 'rail_rifle',
    name: 'Rail Rifle',
    // Spec 01: ~800 ms firing cycle, 1500 ms charged Core Piercer, six-round magazine, 1.4 s reload.
    // Ranged classes trade damage per second for distance.
    combo: [{ windup: 120, active: 40, recover: 640, mult: 2.0, reach: 0, r: 6 }],
    skill: {
      kind: 'snipe', id: 'core_piercer', name: 'Core Piercer', staminaCost: 30,
      chargeMs: 1100, recoverMs: 400, mult: 5.0, speed: 900, range: 320, r: 8,
    },
    dodgeCancel: true,
    swing: 'shot', arcHalf: 0, stepSpeed: 0, partDamageMult: 1,
    ranged: {
      ammo: { kind: 'magazine', size: 6, reloadMs: 1400 },
      shot: { speed: 520, range: 240, r: 6, color: '#7ff8ea', lob: false, burstR: 0 },
    },
    blurb: 'Fires at range, 6 rounds then a 1.4 s reload. Skill: Core Piercer, a planted charged shot that pierces decoys.',
  },
  bio_caster: {
    id: 'bio_caster',
    name: 'Bio-Caster',
    // Spec 01: ~650 ms cast, 1100 ms Overload, three regenerating charges.
    combo: [{ windup: 200, active: 40, recover: 410, mult: 2.2, reach: 0, r: 10 }],
    skill: {
      kind: 'cloud', id: 'overload', name: 'Overload', staminaCost: 35,
      castMs: 600, recoverMs: 500, mult: 1.3, r: 32, distance: 70, durationMs: 1600, tickMs: 400,
    },
    dodgeCancel: true,
    swing: 'shot', arcHalf: 0, stepSpeed: 0, partDamageMult: 1,
    ranged: {
      ammo: { kind: 'charges', max: 3, regenMs: 1200 },
      shot: { speed: 260, range: 150, r: 10, color: '#9dff4a', lob: true, burstR: 20 },
    },
    blurb: 'Lobs bio-globs that burst where they land; 3 charges refill over time. Skill: Overload, a cloud that keeps hitting.',
  },
};

export function weaponClass(id: string | undefined): WeaponClassDef {
  return WEAPON_CLASSES[id as WeaponClassId] ?? WEAPON_CLASSES.mono_blade!;
}
