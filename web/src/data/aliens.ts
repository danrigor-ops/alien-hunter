import type { TrapKind } from './capture';
import type { Element, Reaction } from './environment';

// Aura colours for variant placeholders (kept here so data stays free of Phaser imports).
const PAL_AMBER = '#ffb03b';
const PAL_MAGENTA = '#ff4fd8';
const PAL_VIOLET = '#8a5cff';
export type BreakKind = 'partBreak' | 'partSever';

export interface AlienPartDef {
  id: string;
  name: string;
  maxHp: number;
  breakKind: BreakKind;
  /** Hit-zone multiplier for main HP damage on hits here (Spec 01 HitZoneMultiplier). */
  mainHpMultiplier: number;
  onBreakDisableMoves: string[];
  rewardTableId: string;
  /** Hit region in sprite-local space for an alien facing right (origin at its feet). */
  region: { x: number; y: number; r: number };
}

/** A soft spot that only becomes hittable once a covering part breaks. Main HP only. */
export interface WeakZoneDef {
  id: string;
  name: string;
  exposedBy: string;
  zoneMult: number;
  region: { x: number; y: number; r: number };
}

export interface AlienMoveDef {
  id: string;
  name: string;
  damage: number;
  telegraphMs: number;
  activeMs: number;
  recoverMs: number;
}

export interface AlienDefinition {
  id: string;
  species: string;
  faction: 'Broodkin' | 'Veilborn' | 'Synthera';
  variant: 'normal' | 'alpha' | 'mutated' | 'apex';
  maxHp: number;
  speed: number;
  /** Fraction of max HP at which phase two (enraged) begins. */
  phaseTwoAt: number;
  bodyRegion: { x: number; y: number; r: number };
  /** Physical defense in the Spec 01 formula: damage x 100 / (100 + defense). */
  defense: number;
  parts: AlienPartDef[];
  weakZones: WeakZoneDef[];
  /** Fractions of max HP at which it breaks off and retreats. Length = most retreats per hunt. */
  retreatAt: number[];
  /** Threat tier shown in briefings and the sighting banner. */
  tier: number;
  classification: 'medium' | 'large' | 'apex';
  /** Physics footprint (top-down) in world pixels. */
  footprint: { w: number; h: number };
  /** Distance it tries to hold from the hunter while pursuing. */
  keepDistance: number;
  /** One-time hint naming where its parts are. */
  partsTip: string;
  enrageText: string;
  moves: Record<string, AlienMoveDef>;
  /** Small pack members it calls in when enraged. They carry no parts and drop nothing. */
  pack?: PackDef;
  /** Traps that can hold it for capture (M11.1). Empty means it cannot be captured. */
  captureTraps: TrapKind[];
  /** Reactions to environmental elements (M11.2). Missing means neutral (1). */
  elements?: Partial<Record<Element, Reaction>>;
  /** Variants (M11.3): the standard species it is a configuration of. Research, SRC and the entity class follow it. */
  baseId?: string;
  /** Placeholder look for a variant until Dennis's art arrives: a tint and an aura colour. */
  look?: { tint: number; aura: string };
  /** What sets the variant apart, shown in field notes once discovered. */
  variantNotes?: string[];
}

/** The standard species a definition belongs to: its own id, or its base for a variant. */
export function speciesKey(def: AlienDefinition): string {
  return def.baseId ?? def.id;
}

/** Copies a move list with damage scaled, for variants that hit harder. */
function scaleMoves(moves: Record<string, AlienMoveDef>, mul: number): Record<string, AlienMoveDef> {
  return Object.fromEntries(Object.entries(moves).map(([k, m]) => [k, { ...m, damage: Math.round(m.damage * mul) }]));
}

/** Copies part definitions with HP scaled and selected break effects replaced. */
function scaleParts(parts: AlienPartDef[], mul: number, disables: Record<string, string[]> = {}): AlienPartDef[] {
  return parts.map((p) => ({ ...p, maxHp: Math.round(p.maxHp * mul), onBreakDisableMoves: disables[p.id] ?? p.onBreakDisableMoves }));
}

export interface PackDef {
  name: string;
  count: number;
  maxHp: number;
  speed: number;
  biteDamage: number;
}

export const HEXSTALKER: AlienDefinition = {
  id: 'hexstalker',
  elements: { arc: 1.5, thermal: 0.75 },
  captureTraps: ['shock_trap', 'gravity_snare'],
  species: 'Hexstalker',
  faction: 'Synthera',
  variant: 'normal',
  maxHp: 1400,
  speed: 46,
  phaseTwoAt: 0.5,
  bodyRegion: { x: -14, y: -32, r: 28 },
  defense: 0,
  // Spec 01 anatomy. Right scythe is the near arm, left the far (raised) arm.
  parts: [
    {
      id: 'crest', name: 'Optical Crest', maxHp: 180, breakKind: 'partBreak', mainHpMultiplier: 1.25,
      onBreakDisableMoves: ['cloak', 'crestPulse'], rewardTableId: 'hx2_crest_break',
      region: { x: 22, y: -80, r: 13 },
    },
    {
      id: 'scythe_r', name: 'Right Scythe', maxHp: 240, breakKind: 'partSever', mainHpMultiplier: 0.9,
      onBreakDisableMoves: ['slashR'], rewardTableId: 'hx2_scythe_r_sever',
      region: { x: 40, y: -36, r: 14 },
    },
    {
      id: 'scythe_l', name: 'Left Scythe', maxHp: 240, breakKind: 'partSever', mainHpMultiplier: 0.9,
      onBreakDisableMoves: ['slashL'], rewardTableId: 'hx2_scythe_l_sever',
      region: { x: 42, y: -60, r: 12 },
    },
    {
      id: 'plating', name: 'Rear Plating', maxHp: 300, breakKind: 'partBreak', mainHpMultiplier: 0.7,
      onBreakDisableMoves: [], rewardTableId: 'hx2_plating_break',
      region: { x: -38, y: -34, r: 15 },
    },
  ],
  weakZones: [
    { id: 'neural', name: 'Neural Cluster', exposedBy: 'plating', zoneMult: 1.5, region: { x: -36, y: -34, r: 13 } },
  ],
  retreatAt: [0.4],
  tier: 2,
  classification: 'large',
  footprint: { w: 44, h: 14 },
  keepDistance: 52,
  partsTip: 'Crest on its head, two scythes in front, plating on its back. Each part you break earns extra loot.',
  enrageText: 'Faster attacks. Watch for it vanishing.',
  moves: {
    slashR: { id: 'slashR', name: 'Right Scythe Sweep', damage: 20, telegraphMs: 620, activeMs: 160, recoverMs: 650 },
    slashL: { id: 'slashL', name: 'Left Scythe Chop', damage: 17, telegraphMs: 560, activeMs: 150, recoverMs: 600 },
    weakSlash: { id: 'weakSlash', name: 'Stump Swipe', damage: 11, telegraphMs: 520, activeMs: 140, recoverMs: 520 },
    lunge: { id: 'lunge', name: 'Rail Lunge', damage: 24, telegraphMs: 820, activeMs: 420, recoverMs: 900 },
    crestPulse: { id: 'crestPulse', name: 'Crest Pulse', damage: 15, telegraphMs: 900, activeMs: 420, recoverMs: 700 },
    cloak: { id: 'cloak', name: 'Refraction Cloak', damage: 0, telegraphMs: 400, activeMs: 2600, recoverMs: 300 },
  },
};

/**
 * Rifthound: a Broodkin pack predator of the Neon Core rooftops. Medium, fast,
 * fights up close and from the air. Regions are for a hound facing right.
 */
export const RIFTHOUND: AlienDefinition = {
  id: 'rifthound',
  elements: { arc: 1.25, thermal: 1.25 },
  captureTraps: ['shock_trap'],
  species: 'Rifthound',
  faction: 'Broodkin',
  variant: 'normal',
  maxHp: 900,
  speed: 64,
  phaseTwoAt: 0.45,
  bodyRegion: { x: -4, y: -16, r: 18 },
  defense: 0,
  parts: [
    {
      id: 'jaw', name: 'Split Jaw', maxHp: 130, breakKind: 'partBreak', mainHpMultiplier: 1.2,
      onBreakDisableMoves: ['bite'], rewardTableId: 'rf_jaw_break',
      region: { x: 24, y: -16, r: 10 },
    },
    {
      id: 'quills', name: 'Dorsal Quills', maxHp: 150, breakKind: 'partBreak', mainHpMultiplier: 0.9,
      onBreakDisableMoves: ['quillVolley'], rewardTableId: 'rf_quills_break',
      region: { x: -6, y: -30, r: 11 },
    },
    {
      id: 'haunches', name: 'Hind Haunches', maxHp: 170, breakKind: 'partBreak', mainHpMultiplier: 0.9,
      onBreakDisableMoves: ['pounce', 'ambush'], rewardTableId: 'rf_haunch_break',
      region: { x: -22, y: -12, r: 11 },
    },
  ],
  weakZones: [],
  retreatAt: [0.35],
  tier: 1,
  classification: 'medium',
  footprint: { w: 34, h: 12 },
  keepDistance: 34,
  partsTip: 'Jaw at the front, quills along its back, haunches behind. Breaking the haunches stops its leaps.',
  enrageText: 'It howls for its pack. Two Riftlings join the hunt.',
  pack: { name: 'Riftling', count: 2, maxHp: 60, speed: 78, biteDamage: 6 },
  moves: {
    bite: { id: 'bite', name: 'Snap Bite', damage: 14, telegraphMs: 420, activeMs: 140, recoverMs: 420 },
    claw: { id: 'claw', name: 'Claw Rake', damage: 10, telegraphMs: 380, activeMs: 140, recoverMs: 380 },
    pounce: { id: 'pounce', name: 'Rooftop Pounce', damage: 18, telegraphMs: 700, activeMs: 420, recoverMs: 650 },
    quillVolley: { id: 'quillVolley', name: 'Quill Volley', damage: 9, telegraphMs: 650, activeMs: 200, recoverMs: 600 },
    ambush: { id: 'ambush', name: 'Shadow Ambush', damage: 0, telegraphMs: 350, activeMs: 1600, recoverMs: 200 },
  },
};

/**
 * Glasswraith: a Veilborn optical predator. Medium, floats, keeps its distance,
 * fights with light and hides among mirror decoys. Regions are for facing right.
 */
export const GLASSWRAITH: AlienDefinition = {
  id: 'glasswraith',
  elements: { arc: 1.25, thermal: 0.5 },
  captureTraps: ['gravity_snare'],
  species: 'Glasswraith',
  faction: 'Veilborn',
  variant: 'normal',
  maxHp: 1000,
  speed: 48,
  phaseTwoAt: 0.5,
  bodyRegion: { x: 0, y: -34, r: 16 },
  defense: 10,
  parts: [
    {
      id: 'prism', name: 'Heart Prism', maxHp: 160, breakKind: 'partBreak', mainHpMultiplier: 1.3,
      onBreakDisableMoves: ['decoys'], rewardTableId: 'gw_prism_break',
      region: { x: 2, y: -40, r: 9 },
    },
    {
      id: 'fins', name: 'Mirror Fins', maxHp: 190, breakKind: 'partBreak', mainHpMultiplier: 0.9,
      onBreakDisableMoves: ['beam'], rewardTableId: 'gw_fins_break',
      region: { x: -14, y: -48, r: 11 },
    },
    {
      id: 'shroud', name: 'Veil Shroud', maxHp: 170, breakKind: 'partSever', mainHpMultiplier: 0.8,
      onBreakDisableMoves: ['shardRing'], rewardTableId: 'gw_shroud_sever',
      region: { x: -4, y: -14, r: 11 },
    },
  ],
  weakZones: [],
  retreatAt: [0.4],
  tier: 2,
  classification: 'medium',
  footprint: { w: 22, h: 10 },
  keepDistance: 92,
  partsTip: 'Prism in its chest, mirror fins behind its head, the veil shroud below. Decoys have no shadow.',
  enrageText: 'Its light sharpens. Decoys come faster.',
  moves: {
    beam: { id: 'beam', name: 'Refraction Beam', damage: 18, telegraphMs: 900, activeMs: 380, recoverMs: 700 },
    shardRing: { id: 'shardRing', name: 'Shard Ring', damage: 12, telegraphMs: 750, activeMs: 450, recoverMs: 650 },
    decoys: { id: 'decoys', name: 'Mirror Decoys', damage: 0, telegraphMs: 500, activeMs: 200, recoverMs: 300 },
    blink: { id: 'blink', name: 'Glass Blink', damage: 0, telegraphMs: 450, activeMs: 160, recoverMs: 250 },
    lash: { id: 'lash', name: 'Shroud Lash', damage: 10, telegraphMs: 420, activeMs: 140, recoverMs: 450 },
  },
};

/**
 * Mirebelcher (Ch2.2): a Broodkin sump bloater from the Rust Warrens drains. Medium; squats at
 * middle range spraying acid and lobbing bile, rolls in its rust shell. Acid corrodes the hunter
 * (takes more damage for a while) unless their armor resists it. All numbers are proposals.
 * Regions are for facing right.
 */
export const MIREBELCHER: AlienDefinition = {
  id: 'mirebelcher',
  elements: { arc: 0.75, thermal: 1.5 },
  captureTraps: ['shock_trap'],
  species: 'Mirebelcher',
  faction: 'Broodkin',
  variant: 'normal',
  maxHp: 1250,
  speed: 44,
  phaseTwoAt: 0.5,
  bodyRegion: { x: -2, y: -16, r: 19 },
  defense: 6,
  parts: [
    {
      id: 'sacs', name: 'Acid Sacs', maxHp: 170, breakKind: 'partBreak', mainHpMultiplier: 1.3,
      onBreakDisableMoves: ['spray'], rewardTableId: 'mb_sacs_break',
      region: { x: -10, y: -30, r: 11 },
    },
    {
      id: 'throat', name: 'Belch Throat', maxHp: 150, breakKind: 'partBreak', mainHpMultiplier: 1.2,
      onBreakDisableMoves: ['mortar'], rewardTableId: 'mb_throat_break',
      region: { x: 20, y: -16, r: 9 },
    },
    {
      id: 'shell', name: 'Rust Shell', maxHp: 220, breakKind: 'partBreak', mainHpMultiplier: 0.7,
      onBreakDisableMoves: ['roll'], rewardTableId: 'mb_shell_break',
      region: { x: -20, y: -18, r: 11 },
    },
  ],
  weakZones: [
    { id: 'gut', name: 'Soft Gut', exposedBy: 'shell', zoneMult: 1.5, region: { x: -14, y: -10, r: 9 } },
  ],
  retreatAt: [0.4],
  tier: 2,
  classification: 'medium',
  footprint: { w: 40, h: 14 },
  keepDistance: 62,
  partsTip: 'Acid sacs on its back, throat under the jaw, rust shell over the rump. The shell hides a soft gut.',
  enrageText: 'It swells with bile. The puddles spread wider.',
  moves: {
    lash: { id: 'lash', name: 'Tongue Lash', damage: 12, telegraphMs: 520, activeMs: 160, recoverMs: 480 },
    flop: { id: 'flop', name: 'Belly Flop', damage: 16, telegraphMs: 680, activeMs: 220, recoverMs: 700 },
    spray: { id: 'spray', name: 'Acid Spray', damage: 10, telegraphMs: 700, activeMs: 600, recoverMs: 600 },
    mortar: { id: 'mortar', name: 'Bile Mortar', damage: 12, telegraphMs: 900, activeMs: 300, recoverMs: 650 },
    roll: { id: 'roll', name: 'Shell Roll', damage: 17, telegraphMs: 750, activeMs: 650, recoverMs: 800 },
  },
};

/**
 * Sporemother (Ch2.3): a Veilborn fungal brood-mother rooted in the Spore Nursery. Large and slow;
 * fills the floor with spore clouds that leave the hunter Spored (stamina recovers slowly), throws
 * drifting spore mines, sends roots along a line and steps through the veil. All numbers are
 * proposals. Regions are for facing right.
 */
export const SPOREMOTHER: AlienDefinition = {
  id: 'sporemother',
  elements: { arc: 1.25, thermal: 1.25 },
  captureTraps: ['gravity_snare'],
  species: 'Sporemother',
  faction: 'Veilborn',
  variant: 'normal',
  maxHp: 1800,
  speed: 36,
  phaseTwoAt: 0.5,
  bodyRegion: { x: 0, y: -28, r: 24 },
  defense: 8,
  parts: [
    {
      id: 'crown', name: 'Spore Crown', maxHp: 200, breakKind: 'partBreak', mainHpMultiplier: 1.3,
      onBreakDisableMoves: ['burst'], rewardTableId: 'sm_crown_break',
      region: { x: 4, y: -54, r: 13 },
    },
    {
      id: 'pods', name: 'Brood Pods', maxHp: 180, breakKind: 'partBreak', mainHpMultiplier: 1.1,
      onBreakDisableMoves: ['mines'], rewardTableId: 'sm_pods_break',
      region: { x: -22, y: -30, r: 12 },
    },
    {
      id: 'tendrils', name: 'Feeding Tendrils', maxHp: 220, breakKind: 'partSever', mainHpMultiplier: 0.9,
      onBreakDisableMoves: ['sweep'], rewardTableId: 'sm_tendrils_sever',
      region: { x: 30, y: -14, r: 12 },
    },
    {
      id: 'veil', name: 'Veil Membrane', maxHp: 240, breakKind: 'partBreak', mainHpMultiplier: 0.8,
      onBreakDisableMoves: ['veilStep'], rewardTableId: 'sm_veil_break',
      region: { x: -4, y: -12, r: 13 },
    },
  ],
  weakZones: [
    { id: 'heart', name: 'Mycelial Heart', exposedBy: 'veil', zoneMult: 1.5, region: { x: -2, y: -20, r: 10 } },
  ],
  retreatAt: [0.55, 0.25],
  tier: 3,
  classification: 'large',
  footprint: { w: 52, h: 16 },
  keepDistance: 70,
  partsTip: 'Spore crown on top, brood pods on its flank, tendrils in front, veil membrane below. The veil hides its heart.',
  enrageText: 'The nursery exhales. Clouds spread faster.',
  moves: {
    bite: { id: 'bite', name: 'Cap Bite', damage: 14, telegraphMs: 500, activeMs: 160, recoverMs: 500 },
    sweep: { id: 'sweep', name: 'Tendril Sweep', damage: 16, telegraphMs: 700, activeMs: 220, recoverMs: 650 },
    roots: { id: 'roots', name: 'Root Spears', damage: 18, telegraphMs: 900, activeMs: 360, recoverMs: 700 },
    burst: { id: 'burst', name: 'Spore Burst', damage: 14, telegraphMs: 1000, activeMs: 300, recoverMs: 800 },
    mines: { id: 'mines', name: 'Spore Mines', damage: 9, telegraphMs: 700, activeMs: 200, recoverMs: 600 },
    veilStep: { id: 'veilStep', name: 'Veil Step', damage: 0, telegraphMs: 600, activeMs: 400, recoverMs: 300 },
  },
};

/**
 * Guttermaw (Ch2.4): the Broodkin apex of the Rust Warrens and the Chapter 2 boss. A huge sewer
 * maw that burrows and hunts by vibration: underground it follows a moving hunter quickly and
 * loses a still one. Its bellow staggers (stuns) a hunter without sonic dampers. All numbers are
 * proposals. Regions are for facing right.
 */
export const GUTTERMAW: AlienDefinition = {
  id: 'guttermaw',
  elements: { arc: 1.5, thermal: 0.75 },
  captureTraps: ['shock_trap'],
  species: 'Guttermaw',
  faction: 'Broodkin',
  variant: 'normal',
  maxHp: 2300,
  speed: 48,
  phaseTwoAt: 0.5,
  bodyRegion: { x: -4, y: -24, r: 26 },
  defense: 12,
  parts: [
    {
      id: 'jaw', name: 'Grinder Jaw', maxHp: 260, breakKind: 'partBreak', mainHpMultiplier: 1.3,
      onBreakDisableMoves: ['charge'], rewardTableId: 'gm_jaw_break',
      region: { x: 34, y: -22, r: 14 },
    },
    {
      id: 'sac', name: 'Bellow Sac', maxHp: 220, breakKind: 'partBreak', mainHpMultiplier: 1.2,
      onBreakDisableMoves: ['roar'], rewardTableId: 'gm_sac_break',
      region: { x: 20, y: -12, r: 11 },
    },
    {
      id: 'claws', name: 'Digging Claws', maxHp: 280, breakKind: 'partSever', mainHpMultiplier: 0.9,
      onBreakDisableMoves: ['burrow'], rewardTableId: 'gm_claws_sever',
      region: { x: 12, y: -6, r: 12 },
    },
    {
      id: 'hide', name: 'Sump Hide', maxHp: 320, breakKind: 'partBreak', mainHpMultiplier: 0.8,
      onBreakDisableMoves: ['slam'], rewardTableId: 'gm_hide_break',
      region: { x: -18, y: -36, r: 14 },
    },
  ],
  weakZones: [
    { id: 'gullet', name: 'Gullet', exposedBy: 'jaw', zoneMult: 1.5, region: { x: 28, y: -26, r: 10 } },
  ],
  retreatAt: [0.6, 0.3],
  tier: 3,
  classification: 'large',
  footprint: { w: 60, h: 18 },
  keepDistance: 50,
  partsTip: 'Jaw at the front, bellow sac under its throat, digging claws below, thick hide on its back. Breaking the jaw opens its gullet.',
  enrageText: 'It thrashes. Burrows come faster. Keep still when it is under the floor.',
  moves: {
    chomp: { id: 'chomp', name: 'Grinder Chomp', damage: 18, telegraphMs: 600, activeMs: 180, recoverMs: 600 },
    slam: { id: 'slam', name: 'Body Slam', damage: 22, telegraphMs: 850, activeMs: 250, recoverMs: 800 },
    roar: { id: 'roar', name: 'Bellow', damage: 8, telegraphMs: 1000, activeMs: 500, recoverMs: 700 },
    burrow: { id: 'burrow', name: 'Burrow Strike', damage: 24, telegraphMs: 650, activeMs: 2600, recoverMs: 900 },
    charge: { id: 'charge', name: 'Gulp Charge', damage: 20, telegraphMs: 800, activeMs: 600, recoverMs: 850 },
  },
};

/**
 * Ironmaw (Ch3.2): a Broodkin siege organism from The Spill, plated in scrap it has grown into its
 * hide. Large and slow. While its Siege Shell holds, hits on its body glance off for half damage;
 * aim for the parts. Siege Charge runs a long straight line and leaves it dazed if it hits a wall.
 * All numbers are proposals. Regions are for facing right.
 */
export const IRONMAW: AlienDefinition = {
  id: 'ironmaw',
  elements: { arc: 1.25, thermal: 0.75 },
  captureTraps: ['gravity_snare'],
  species: 'Ironmaw',
  faction: 'Broodkin',
  variant: 'normal',
  maxHp: 2600,
  speed: 44,
  phaseTwoAt: 0.5,
  bodyRegion: { x: -4, y: -24, r: 26 },
  defense: 16,
  parts: [
    {
      id: 'mandibles', name: 'Scrap Mandibles', maxHp: 260, breakKind: 'partBreak', mainHpMultiplier: 1.2,
      onBreakDisableMoves: ['spit'], rewardTableId: 'im_mandibles_break',
      region: { x: 38, y: -14, r: 12 },
    },
    {
      id: 'ram', name: 'Ram Plate', maxHp: 300, breakKind: 'partBreak', mainHpMultiplier: 1.1,
      onBreakDisableMoves: ['charge'], rewardTableId: 'im_ram_break',
      region: { x: 30, y: -32, r: 12 },
    },
    {
      id: 'legs', name: 'Leg Armor', maxHp: 280, breakKind: 'partBreak', mainHpMultiplier: 0.9,
      onBreakDisableMoves: ['stomp'], rewardTableId: 'im_legs_break',
      region: { x: 4, y: -8, r: 12 },
    },
    {
      id: 'shell', name: 'Siege Shell', maxHp: 360, breakKind: 'partBreak', mainHpMultiplier: 0.8,
      onBreakDisableMoves: ['roll'], rewardTableId: 'im_shell_break',
      region: { x: -14, y: -40, r: 16 },
    },
  ],
  weakZones: [
    { id: 'core', name: 'Furnace Core', exposedBy: 'shell', zoneMult: 1.5, region: { x: -10, y: -30, r: 10 } },
  ],
  retreatAt: [0.6, 0.3],
  tier: 4,
  classification: 'large',
  footprint: { w: 64, h: 20 },
  keepDistance: 48,
  partsTip: 'Mandibles at the front, ram plate on its head, armored legs below, siege shell on its back. Its body shrugs off half of every hit until the shell cracks, and the shell hides its core.',
  enrageText: 'Its furnace roars. It charges further and spits more scrap.',
  moves: {
    crush: { id: 'crush', name: 'Mandible Crush', damage: 20, telegraphMs: 650, activeMs: 200, recoverMs: 650 },
    stomp: { id: 'stomp', name: 'Quake Stomp', damage: 24, telegraphMs: 900, activeMs: 250, recoverMs: 850 },
    charge: { id: 'charge', name: 'Siege Charge', damage: 28, telegraphMs: 950, activeMs: 750, recoverMs: 900 },
    roll: { id: 'roll', name: 'Shell Roll', damage: 22, telegraphMs: 800, activeMs: 1300, recoverMs: 900 },
    spit: { id: 'spit', name: 'Scrap Spit', damage: 14, telegraphMs: 750, activeMs: 200, recoverMs: 650 },
  },
};

/**
 * Ashcrawler (Ch3.3): a Veilborn ash lizard from The Spill's smelters. Medium and quick. Its fire
 * sets the hunter Burning (roll to put it out), Ember Dash leaves a burning trail, and Ash Veil
 * vanishes into smoke and comes out on the hunter's flank. All numbers are proposals. Regions are
 * for facing right.
 */
export const ASHCRAWLER: AlienDefinition = {
  id: 'ashcrawler',
  elements: { arc: 1.25, thermal: 0.5 },
  captureTraps: ['shock_trap'],
  species: 'Ashcrawler',
  faction: 'Veilborn',
  variant: 'normal',
  maxHp: 1450,
  speed: 62,
  phaseTwoAt: 0.5,
  bodyRegion: { x: -2, y: -14, r: 18 },
  defense: 8,
  parts: [
    {
      id: 'glands', name: 'Cinder Glands', maxHp: 180, breakKind: 'partBreak', mainHpMultiplier: 1.3,
      onBreakDisableMoves: ['spit'], rewardTableId: 'ac_glands_break',
      region: { x: 20, y: -12, r: 9 },
    },
    {
      id: 'vents', name: 'Ash Vents', maxHp: 200, breakKind: 'partBreak', mainHpMultiplier: 1.0,
      onBreakDisableMoves: ['veil'], rewardTableId: 'ac_vents_break',
      region: { x: -6, y: -26, r: 11 },
    },
    {
      id: 'tail', name: 'Slag Tail', maxHp: 190, breakKind: 'partSever', mainHpMultiplier: 0.8,
      onBreakDisableMoves: ['lash'], rewardTableId: 'ac_tail_sever',
      region: { x: -30, y: -10, r: 10 },
    },
  ],
  weakZones: [
    { id: 'ember', name: 'Ember Heart', exposedBy: 'vents', zoneMult: 1.5, region: { x: -4, y: -18, r: 8 } },
  ],
  retreatAt: [0.4],
  tier: 3,
  classification: 'medium',
  footprint: { w: 44, h: 14 },
  keepDistance: 70,
  partsTip: 'Cinder glands at its throat, ash vents along its back, a slag tail behind. Break the vents to stop it vanishing and bare its ember heart. If you catch fire, roll.',
  enrageText: 'It glows white-hot. Its trail burns longer.',
  moves: {
    claw: { id: 'claw', name: 'Ember Claw', damage: 13, telegraphMs: 520, activeMs: 160, recoverMs: 480 },
    spit: { id: 'spit', name: 'Cinder Spit', damage: 11, telegraphMs: 650, activeMs: 200, recoverMs: 550 },
    dash: { id: 'dash', name: 'Ember Dash', damage: 16, telegraphMs: 700, activeMs: 450, recoverMs: 650 },
    veil: { id: 'veil', name: 'Ash Veil', damage: 0, telegraphMs: 500, activeMs: 600, recoverMs: 250 },
    lash: { id: 'lash', name: 'Slag Lash', damage: 15, telegraphMs: 600, activeMs: 220, recoverMs: 600 },
  },
};

/**
 * Voltshrike (M12.2): a Synthera storm raptor grown around salvaged grid hardware, the Neon Core
 * apex and the Chapter 1 boss. Large; fights at middle range with lightning and dives. All numbers
 * are proposals. Regions are for facing right.
 */
export const VOLTSHRIKE: AlienDefinition = {
  id: 'voltshrike',
  elements: { arc: 0.5, thermal: 1.25 },
  captureTraps: ['gravity_snare'],
  species: 'Voltshrike',
  faction: 'Synthera',
  variant: 'normal',
  maxHp: 1900,
  speed: 50,
  phaseTwoAt: 0.5,
  bodyRegion: { x: -2, y: -34, r: 24 },
  defense: 10,
  parts: [
    {
      id: 'crest', name: 'Coil Crest', maxHp: 200, breakKind: 'partBreak', mainHpMultiplier: 1.25,
      onBreakDisableMoves: ['stormCall'], rewardTableId: 'vs_crest_break',
      region: { x: 34, y: -66, r: 10 },
    },
    {
      id: 'wings', name: 'Storm Wings', maxHp: 280, breakKind: 'partBreak', mainHpMultiplier: 0.9,
      onBreakDisableMoves: ['dive'], rewardTableId: 'vs_wings_break',
      region: { x: -8, y: -62, r: 16 },
    },
    {
      id: 'talons', name: 'Shock Talons', maxHp: 240, breakKind: 'partSever', mainHpMultiplier: 0.9,
      onBreakDisableMoves: ['rake'], rewardTableId: 'vs_talons_sever',
      region: { x: 10, y: -12, r: 11 },
    },
    {
      id: 'capacitor', name: 'Tail Capacitor', maxHp: 260, breakKind: 'partBreak', mainHpMultiplier: 0.8,
      onBreakDisableMoves: ['overcharge'], rewardTableId: 'vs_capacitor_break',
      region: { x: -40, y: -30, r: 10 },
    },
  ],
  weakZones: [
    { id: 'core', name: 'Charge Core', exposedBy: 'capacitor', zoneMult: 1.5, region: { x: -40, y: -30, r: 9 } },
  ],
  retreatAt: [0.45],
  tier: 3,
  classification: 'large',
  footprint: { w: 48, h: 16 },
  keepDistance: 72,
  partsTip: 'Coil crest on its head, wings on its back, talons below, a capacitor on its tail. Each break disarms an attack.',
  enrageText: 'Its capacitor screams. Overcharge comes often now.',
  moves: {
    peck: { id: 'peck', name: 'Hook Beak', damage: 12, telegraphMs: 450, activeMs: 140, recoverMs: 450 },
    rake: { id: 'rake', name: 'Talon Rake', damage: 20, telegraphMs: 620, activeMs: 180, recoverMs: 620 },
    dive: { id: 'dive', name: 'Storm Dive', damage: 26, telegraphMs: 950, activeMs: 450, recoverMs: 800 },
    arcBolt: { id: 'arcBolt', name: 'Arc Bolt', damage: 18, telegraphMs: 750, activeMs: 160, recoverMs: 600 },
    stormCall: { id: 'stormCall', name: 'Lightning Call', damage: 16, telegraphMs: 1050, activeMs: 280, recoverMs: 650 },
    overcharge: { id: 'overcharge', name: 'Overcharge', damage: 30, telegraphMs: 1150, activeMs: 300, recoverMs: 1000 },
  },
};

// ---------- Variants (M11.3) ----------
// Spec 04: an Alpha reuses the skeleton with 1–2 distinct patterns; a Mutated variant is visibly
// different and adds at least one new major mechanic. All numbers are proposals. Art is placeholder.

export const ALPHA_RIFTHOUND: AlienDefinition = {
  ...RIFTHOUND,
  id: 'rifthound_alpha',
  baseId: 'rifthound',
  species: 'Alpha Rifthound',
  variant: 'alpha',
  maxHp: 1350,
  speed: 70,
  defense: 8,
  phaseTwoAt: 0.55,
  tier: 2,
  parts: scaleParts(RIFTHOUND.parts, 1.3),
  moves: scaleMoves(RIFTHOUND.moves, 1.15),
  pack: { name: 'Riftling', count: 3, maxHp: 70, speed: 82, biteDamage: 7 },
  look: { tint: 0xffb070, aura: PAL_AMBER },
  partsTip: 'Same anatomy as a Rifthound, tougher. Breaking the haunches still ends its leaps.',
  enrageText: 'The pack leader howls. Three Riftlings answer.',
  variantNotes: [
    'Double Pounce: after it lands it can leap again at once. Keep rolling after the first landing.',
    'Quill Storm: its volley fires five quills in a wider fan.',
  ],
};

export const ALPHA_HEXSTALKER: AlienDefinition = {
  ...HEXSTALKER,
  id: 'hexstalker_alpha',
  baseId: 'hexstalker',
  species: 'Alpha Hexstalker',
  variant: 'alpha',
  maxHp: 2000,
  speed: 50,
  defense: 15,
  tier: 3,
  retreatAt: [0.6, 0.3],
  parts: scaleParts(HEXSTALKER.parts, 1.3),
  moves: scaleMoves(HEXSTALKER.moves, 1.15),
  look: { tint: 0xffd890, aura: PAL_AMBER },
  partsTip: 'Same anatomy as a Hexstalker, heavier plating. Severing a scythe still removes its attacks.',
  enrageText: 'Its scythes blur. Expect follow-up cuts.',
  variantNotes: [
    'Twin Reap: a right-scythe sweep chains straight into a left-scythe chop. Sever either scythe to break the chain.',
    'Rail Lunge chains: after a lunge it can lunge again from where it stopped.',
    'It breaks off twice, at about 60% and 30% health.',
  ],
};

export const MUTATED_GLASSWRAITH: AlienDefinition = {
  ...GLASSWRAITH,
  id: 'glasswraith_mutated',
  baseId: 'glasswraith',
  species: 'Mutated Glasswraith',
  variant: 'mutated',
  maxHp: 1250,
  defense: 15,
  tier: 3,
  elements: { arc: 1.5, thermal: 0 },
  parts: scaleParts(GLASSWRAITH.parts, 1.25, { prism: ['decoys', 'bloom'] }),
  moves: {
    ...scaleMoves(GLASSWRAITH.moves, 1.1),
    bloom: { id: 'bloom', name: 'Crystal Bloom', damage: 16, telegraphMs: 600, activeMs: 200, recoverMs: 500 },
  },
  look: { tint: 0xff8fd0, aura: PAL_MAGENTA },
  partsTip: 'Prism in its chest, fins behind its head, shroud below. Crystal nodes around you shield it: shatter them.',
  enrageText: 'Crystal grows faster. Break the nodes.',
  variantNotes: [
    'Crystal Bloom: grows three crystal nodes around you. While any node stands it takes half damage.',
    'Each node bursts after a few seconds. One hit from most weapons shatters a node.',
    'Cracking the heart prism stops both the decoys and the bloom. Immune to thermal hazards.',
  ],
};

export const MUTATED_HEXSTALKER: AlienDefinition = {
  ...HEXSTALKER,
  id: 'hexstalker_mutated',
  baseId: 'hexstalker',
  species: 'Mutated Hexstalker',
  variant: 'mutated',
  maxHp: 2200,
  defense: 15,
  tier: 3,
  elements: { arc: 0.5, thermal: 1.25 },
  parts: scaleParts(HEXSTALKER.parts, 1.3, { plating: ['surge'] }),
  moves: {
    ...scaleMoves(HEXSTALKER.moves, 1.1),
    surge: { id: 'surge', name: 'Neural Surge', damage: 14, telegraphMs: 1000, activeMs: 900, recoverMs: 700 },
  },
  look: { tint: 0xc890ff, aura: PAL_VIOLET },
  partsTip: 'Crest, two scythes, rear plating. Its swollen neural cluster under the plating drives the surge.',
  enrageText: 'Neural static everywhere. Surges come faster.',
  variantNotes: [
    'Neural Surge: three shock rings roll outward one after another. Roll through each ring as it reaches you.',
    'Breaking the rear plating ends the surge for good.',
    'Resists arc hazards; thermal vents hurt it more.',
  ],
};

export const ALIENS: Record<string, AlienDefinition> = {
  hexstalker: HEXSTALKER,
  rifthound: RIFTHOUND,
  glasswraith: GLASSWRAITH,
  voltshrike: VOLTSHRIKE,
  mirebelcher: MIREBELCHER,
  sporemother: SPOREMOTHER,
  guttermaw: GUTTERMAW,
  ironmaw: IRONMAW,
  ashcrawler: ASHCRAWLER,
  rifthound_alpha: ALPHA_RIFTHOUND,
  hexstalker_alpha: ALPHA_HEXSTALKER,
  glasswraith_mutated: MUTATED_GLASSWRAITH,
  hexstalker_mutated: MUTATED_HEXSTALKER,
};
