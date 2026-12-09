import { PixelArt, type Shade } from '../pixel';
import { PAL } from '../palette';

export const HUNTER_W = 32;
export const HUNTER_H = 48;
export type Dir4 = 'down' | 'up' | 'side';
export const HUNTER_POSES = ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3', 'atk0', 'atk1', 'dodge', 'down'] as const;
export type Pose = (typeof HUNTER_POSES)[number];
export const HUNTER_DIRS: Dir4[] = ['down', 'up', 'side'];

export interface HunterLook {
  body: string; // jacket | chitin | riftfang | glass | npcA | npcB
  head: string; // cyan | stalker | prism | rift | npcA | npcB
  /** M8.4 layers. 'guild' (or missing) keeps the colours the chest piece gives. */
  arms?: string;
  waist?: string;
  legs?: string;
}

interface BodyPal { main: Shade; trim: string; pants: string; boots: string; scarf: string; pad: Shade }
interface HeadPal { helm: Shade; visor: string; visorHi: string; fins: boolean }
/** Gloves, with an optional forearm guard band. */
interface ArmsPal { sleeve?: string; glove: string; guard?: string }
/** Belt and clasp, with optional plates hanging over the hips. */
interface WaistPal { belt: string; clasp: string; tassets?: string }
/** Leggings and boots, with an optional knee plate. */
interface LegsPal { pants: string; boots: string; knee?: string }

/** Every layer resolved to colours for one frame. */
interface Kit { b: BodyPal; h: HeadPal; a: ArmsPal; w: WaistPal; l: LegsPal }

const BODY: Record<string, BodyPal> = {
  jacket: {
    main: { light: '#4a5590', base: '#2c3260', dark: '#1a1c3a' }, trim: PAL.cyan,
    pants: '#1e2036', boots: '#0e0f1e', scarf: '#d0285a',
    pad: { light: '#6a7098', base: '#454a70', dark: '#25284a' },
  },
  chitin: {
    main: { light: '#3f6a7a', base: '#2a4552', dark: '#16242e', hi: '#8fd3d8' }, trim: PAL.lime,
    pants: '#1a2028', boots: '#0b0f14', scarf: '#d0285a',
    pad: { light: '#8fd3d8', base: '#3f6a7a', dark: '#1b2b3a', hi: '#d8fbff' },
  },
  riftfang: {
    main: { light: '#c06a3a', base: '#7a3a24', dark: '#3a1a14', hi: '#ffb07a' }, trim: PAL.amber,
    pants: '#22181a', boots: '#100a0c', scarf: '#e8d8b0',
    pad: { light: '#e8d8b0', base: '#b8a070', dark: '#6a5030' },
  },
  glass: {
    main: { light: '#c8f0ff', base: '#7ab0c8', dark: '#3a5a78', hi: '#ffffff' }, trim: PAL.violet,
    pants: '#262a44', boots: '#1a1c3a', scarf: '#c8b8ff',
    pad: { light: '#e8fbff', base: '#9fd8e8', dark: '#4a7a98' },
  },
  maw: {
    main: { light: '#8a9a7a', base: '#56664a', dark: '#2a3424', hi: '#c0d0a8' }, trim: PAL.amber,
    pants: '#2a2420', boots: '#160f0c', scarf: '#c08878',
    pad: { light: '#a08a7a', base: '#6a5448', dark: '#3a2a24' },
  },
  iron: {
    main: { light: '#a8b0bc', base: '#6a7280', dark: '#343a46', hi: '#e0e6f0' }, trim: PAL.amber,
    pants: '#2a2420', boots: '#120e0c', scarf: '#9a5428',
    pad: { light: '#d08850', base: '#9a5428', dark: '#4a2410' },
  },
  shrike: {
    main: { light: '#6a86a8', base: '#3a4e70', dark: '#1c2640', hi: '#a8c8e8' }, trim: PAL.cyan,
    pants: '#1a2030', boots: '#0c1018', scarf: '#c07038',
    pad: { light: '#a8c8e8', base: '#4a70a8', dark: '#22345a' },
  },
  npcA: {
    main: { light: '#9a5a3a', base: '#6a3a2a', dark: '#3a1e18' }, trim: PAL.amber,
    pants: '#22202a', boots: '#100e14', scarf: '#2a8a6a',
    pad: { light: '#c07a4a', base: '#8a4a30', dark: '#4a2418' },
  },
  npcB: {
    main: { light: '#6a4a9a', base: '#432e6a', dark: '#24183a' }, trim: PAL.magenta,
    pants: '#1c1a2a', boots: '#0c0a14', scarf: '#ffb03b',
    pad: { light: '#8a6ab8', base: '#5a3e8a', dark: '#2c1e48' },
  },
};

const HEAD: Record<string, HeadPal> = {
  cyan: { helm: { light: '#7a83aa', base: '#4a5074', dark: '#262a44', hi: '#c0c8e8' }, visor: PAL.cyan, visorHi: '#d8ffff', fins: false },
  stalker: { helm: { light: '#8a5aaa', base: '#55306e', dark: '#2a1638', hi: '#d0a0ff' }, visor: PAL.magenta, visorHi: '#ffd6f6', fins: true },
  spore: { helm: { light: '#c8a8d8', base: '#8a6aa0', dark: '#4a3460', hi: '#efe0ff' }, visor: PAL.violet, visorHi: '#efe0ff', fins: false },
  prism: { helm: { light: '#e8fbff', base: '#9fd8e8', dark: '#4a7a98', hi: '#ffffff' }, visor: PAL.violet, visorHi: '#e8e0ff', fins: false },
  rift: { helm: { light: '#c06a3a', base: '#7a3a24', dark: '#3a1a14', hi: '#ffb07a' }, visor: PAL.amber, visorHi: '#fff0c0', fins: true },
  npcA: { helm: { light: '#8a8a7a', base: '#5a5a4a', dark: '#2a2a22' }, visor: PAL.amber, visorHi: '#fff0c0', fins: false },
  npcB: { helm: { light: '#5a8a8a', base: '#365a5a', dark: '#1a2e2e' }, visor: PAL.lime, visorHi: '#eaffd0', fins: false },
};

const ARMS: Record<string, ArmsPal> = {
  hex: { sleeve: '#16242e', glove: '#0b0f14', guard: '#8fd3d8' },
  rift: { sleeve: '#3a1a14', glove: '#100a0c', guard: '#e8d8b0' },
  glass: { sleeve: '#4a7a98', glove: '#262a44', guard: '#e8fbff' },
  ash: { sleeve: '#3e3a46', glove: '#1c1a22', guard: PAL.amber },
};

const WAIST: Record<string, WaistPal> = {
  hex: { belt: '#2a4552', clasp: PAL.lime, tassets: '#3f6a7a' },
  rift: { belt: '#6a5030', clasp: PAL.amber, tassets: '#7a3a24' },
  glass: { belt: '#9fd8e8', clasp: PAL.violet, tassets: '#c8b8ff' },
};

const LEGS: Record<string, LegsPal> = {
  hex: { pants: '#1a2028', boots: '#16242e', knee: '#8fd3d8' },
  rift: { pants: '#3a1a14', boots: '#100a0c', knee: '#e8d8b0' },
  glass: { pants: '#262a44', boots: '#4a7a98', knee: '#e8fbff' },
  mire: { pants: '#3a4a1c', boots: '#4a220e', knee: '#d08040' },
};

/** Resolves every layer; a Guild-issue (or unknown) piece falls back to the chest piece's colours. */
function kit(look: HunterLook): Kit {
  const b = BODY[look.body] ?? BODY.jacket;
  return {
    b,
    h: HEAD[look.head] ?? HEAD.cyan,
    a: ARMS[look.arms ?? ''] ?? { glove: b.boots },
    w: WAIST[look.waist ?? ''] ?? { belt: b.boots, clasp: b.trim },
    l: LEGS[look.legs ?? ''] ?? { pants: b.pants, boots: b.boots },
  };
}

/** Draws one hunter frame. Feet rest on y = 46. */
export function drawHunter(look: HunterLook, dir: Dir4, pose: Pose): PixelArt {
  const p = new PixelArt(HUNTER_W, HUNTER_H);
  const k = kit(look);

  if (pose === 'down') return drawDowned(p, k);

  // Pose parameters.
  let bob = 0, legA = 0, legB = 0, armA = 0, armB = 0, crouch = 0, lean = 0;
  switch (pose) {
    case 'idle1': bob = 1; break;
    case 'walk0': legA = -2; legB = 2; armA = 2; armB = -2; break;
    case 'walk1': bob = 1; break;
    case 'walk2': legA = 2; legB = -2; armA = -2; armB = 2; break;
    case 'walk3': bob = 1; break;
    case 'atk0': armA = -3; lean = -1; break;
    case 'atk1': armA = 4; lean = 2; legA = 1; legB = -1; break;
    case 'dodge': crouch = 6; lean = 2; break;
  }
  const top = 9 + bob + crouch; // helmet top
  const torsoY = 21 + bob + crouch;

  if (dir === 'side') drawSide(p, k, { top, torsoY, legA, legB, armA, armB, crouch, lean, pose });
  else drawFrontBack(p, k, dir === 'up', { top, torsoY, legA, legB, armA, armB, crouch });
  p.outline(PAL.outline);
  return p;
}

interface Params { top: number; torsoY: number; legA: number; legB: number; armA: number; armB: number; crouch: number; lean?: number; pose?: Pose }

function drawFrontBack(p: PixelArt, k: Kit, back: boolean, o: Params) {
  const { b, a, w, l } = k;
  const { torsoY } = o;
  const legTop = torsoY + 11;
  const legLen = 46 - legTop;
  // Scarf tail behind body when seen from the back.
  if (back) p.rect(15, torsoY + 2, 3, 9, b.scarf).rect(16, torsoY + 11, 2, 2, b.scarf);
  // Legs
  const lA = Math.max(3, legLen + Math.min(0, o.legA)), lB = Math.max(3, legLen + Math.min(0, o.legB));
  p.rect(12, legTop, 4, lA - 2, l.pants).rect(12, legTop + lA - 2, 4, 2, l.boots);
  p.rect(17, legTop, 4, lB - 2, l.pants).rect(17, legTop + lB - 2, 4, 2, l.boots);
  if (l.knee) {
    // Knee plates and boot shafts.
    if (lA > 7) p.rect(12, legTop + 3, 4, 2, l.knee).rect(12, legTop + lA - 4, 4, 2, l.boots);
    if (lB > 7) p.rect(17, legTop + 3, 4, 2, l.knee).rect(17, legTop + lB - 4, 4, 2, l.boots);
  } else {
    p.rect(12, legTop + 3, 1, 3, '#2e3150').rect(20, legTop + 3, 1, 3, '#2e3150');
  }
  // Arms
  const sleeve = a.sleeve ?? b.main.dark;
  for (const [ax, off] of [[8, Math.max(0, o.armA)], [22, Math.max(0, o.armB)]] as const) {
    p.rect(ax, torsoY + 2 + off, 3, 9, sleeve).rect(ax, torsoY + 10 + off, 3, 2, a.glove);
    if (a.guard) p.rect(ax, torsoY + 7 + off, 3, 2, a.guard);
  }
  // Torso
  p.poly([[10, torsoY], [23, torsoY], [22, torsoY + 12], [11, torsoY + 12]], b.main);
  p.rect(11, torsoY + 10, 11, 2, w.belt);
  if (w.tassets) p.rect(11, torsoY + 12, 3, 3, w.tassets).rect(19, torsoY + 12, 3, 3, w.tassets);
  if (!back) {
    p.rect(13, torsoY + 3, 7, 1, b.trim).rect(16, torsoY + 4, 1, 5, b.trim);
    p.set(16, torsoY + 10, w.clasp);
  } else {
    p.rect(12, torsoY + 2, 9, 7, b.pad.dark).rect(13, torsoY + 3, 7, 5, b.pad.base);
    p.set(14, torsoY + 4, b.trim).set(18, torsoY + 4, b.trim);
  }
  // Shoulder pads
  p.ellipse(10, torsoY + 2, 3, 2.5, b.pad).ellipse(23, torsoY + 2, 3, 2.5, b.pad);
  // Scarf at neck
  p.rect(12, torsoY - 1, 9, 2, b.scarf);
  // Helmet
  const { h } = k;
  const cy = o.top + 6;
  p.ellipse(16.5, cy, 6.5, 6.5, h.helm);
  if (h.fins) {
    p.poly([[12, cy - 4], [10, cy - 10], [14, cy - 6]], h.helm.light);
    p.poly([[21, cy - 4], [23, cy - 10], [19, cy - 6]], h.helm.light);
  }
  if (!back) {
    p.rect(11, cy - 1, 11, 3, h.visor).rect(12, cy - 1, 3, 1, h.visorHi);
    p.rect(14, cy + 3, 5, 1, h.helm.dark);
  } else {
    p.rect(15, o.top + 1, 3, 2, h.helm.light);
    p.rect(14, cy + 2, 5, 2, h.helm.dark);
    p.set(16, cy, h.visor);
  }
}

function drawSide(p: PixelArt, k: Kit, o: Params) {
  const { b, h, a, w, l } = k;
  const { top, torsoY, lean = 0 } = o;
  const legTop = torsoY + 11;
  const legLen = 46 - legTop;
  const lx = 15 + lean;
  // Scarf trailing behind
  const flutter = o.pose === 'walk0' || o.pose === 'walk2' || o.pose === 'dodge' ? 2 : 0;
  p.poly([[13 + lean, torsoY], [8 - flutter, torsoY + 4 + flutter], [7 - flutter, torsoY + 7], [12 + lean, torsoY + 3]], b.scarf);
  // Far leg (darker), near leg
  p.rect(lx - 1 + o.legB, legTop, 4, legLen - 2, '#151729').rect(lx - 1 + o.legB, legTop + legLen - 2, 5, 2, l.boots);
  p.rect(lx + 1 + o.legA, legTop, 4, legLen - 2, l.pants).rect(lx + 1 + o.legA, legTop + legLen - 2, 5, 2, l.boots);
  if (l.knee && legLen > 7) p.rect(lx + 2 + o.legA, legTop + 3, 3, 2, l.knee).rect(lx + 1 + o.legA, legTop + legLen - 4, 4, 2, l.boots);
  // Far arm
  const sleeve = a.sleeve ?? b.main.dark;
  p.rect(lx - 2 + o.armB, torsoY + 2, 3, 8, sleeve);
  // Torso
  p.poly([[11 + lean, torsoY], [21 + lean, torsoY], [20 + lean, torsoY + 12], [12 + lean, torsoY + 12]], b.main);
  p.rect(12 + lean, torsoY + 10, 8, 2, w.belt).set(18 + lean, torsoY + 10, w.clasp);
  if (w.tassets) p.rect(13 + lean, torsoY + 12, 4, 3, w.tassets);
  p.rect(18 + lean, torsoY + 3, 2, 6, b.trim);
  // Pack on back
  p.rect(9 + lean, torsoY + 2, 3, 7, b.pad.dark);
  // Near arm reaches forward on attack
  if (o.pose === 'atk1') {
    p.rect(19 + lean, torsoY + 4, 7, 3, sleeve).rect(25 + lean, torsoY + 4, 2, 3, a.glove);
    if (a.guard) p.rect(22 + lean, torsoY + 4, 2, 3, a.guard);
  } else {
    const ax = 15 + lean + Math.round(o.armA / 2);
    p.rect(ax, torsoY + 2, 3, 9, sleeve).rect(ax, torsoY + 10, 3, 2, a.glove);
    if (a.guard) p.rect(ax, torsoY + 7, 3, 2, a.guard);
  }
  p.ellipse(16 + lean, torsoY + 2, 3.5, 2.5, b.pad);
  p.rect(14 + lean, torsoY - 1, 7, 2, b.scarf);
  // Helmet
  const cy = top + 6;
  const hx = 16.5 + lean;
  p.ellipse(hx, cy, 6, 6.5, h.helm);
  if (h.fins) p.poly([[hx - 3, cy - 4], [hx - 7, cy - 10], [hx - 1, cy - 6]], h.helm.light);
  p.rect(Math.round(hx) + 1, cy - 1, 5, 3, h.visor).set(Math.round(hx) + 4, cy - 1, h.visorHi);
  p.rect(Math.round(hx) - 4, cy + 2, 3, 2, h.helm.dark);
}

function drawDowned(p: PixelArt, k: Kit): PixelArt {
  const { b, h, l } = k;
  // Lying on the ground, side-on.
  p.rect(4, 40, 16, 5, b.main.base).rect(4, 40, 16, 1, b.main.light);
  p.rect(20, 41, 8, 3, l.pants).rect(27, 41, 2, 3, l.boots);
  p.rect(6, 45, 10, 1, b.scarf);
  p.ellipse(4, 41, 4, 4, h.helm);
  p.rect(1, 41, 3, 2, h.visor);
  p.outline(PAL.outline);
  return p;
}

/** Weapons point right; the grip sits at (2, h/2). */
export function drawWeapon(look: string): PixelArt {
  if (look === 'hammer' || look === 'guild_hammer') {
    // Impact Hammer: haft with a heavy head at the far end. PLACEHOLDER ART.
    const guild = look === 'guild_hammer';
    const p = new PixelArt(26, 14);
    p.rect(0, 6, 16, 2, guild ? '#3a3a52' : '#3a2a22').rect(2, 5, 3, 4, '#22202a');
    const head = guild ? { light: '#9fe8f0', base: '#5a8a9a', dark: '#2a4a5a' } : { light: '#c8ccd8', base: '#7a8090', dark: '#3a4050' };
    p.rect(16, 1, 9, 12, head.base).rect(16, 1, 9, 2, head.light).rect(16, 11, 9, 2, head.dark);
    p.rect(19, 5, 3, 4, guild ? PAL.cyan : '#ffb03b');
    return p.outline(PAL.outline);
  }
  if (look === 'greatsword' || look === 'guild_greatsword') {
    // Great Sword: long grip, wide crossguard, broad heavy blade. PLACEHOLDER ART.
    const guild = look === 'guild_greatsword';
    const p = new PixelArt(40, 13);
    p.rect(0, 5, 7, 3, '#22202a').rect(7, 1, 2, 11, guild ? PAL.cyan : '#5a5f7a');
    const steel = guild ? { light: '#e8fbff', base: '#9fb8c8', dark: '#4a6070', hi: '#ffffff' } : { light: '#d8deec', base: '#9aa3b8', dark: '#5a6078' };
    p.poly([[9, 2], [34, 3], [39, 6], [34, 10], [9, 10]], steel);
    p.rect(10, 6, 23, 1, guild ? '#ffffff' : '#eef2ff');
    if (guild) for (const x of [14, 22, 30]) p.set(x, 9, PAL.cyan);
    return p.outline(PAL.outline);
  }
  if (look === 'rifle' || look === 'wraith_rifle') {
    // Rail Rifle: stock, body, twin rails. PLACEHOLDER ART.
    const w = look === 'wraith_rifle';
    const p = new PixelArt(30, 9);
    p.rect(0, 3, 6, 4, '#3a2a22').rect(6, 2, 10, 5, w ? '#4a6a80' : '#4a4f62').rect(9, 6, 2, 3, '#22202a');
    p.rect(16, 2, 13, 1, w ? '#e8fbff' : '#9aa3b8').rect(16, 5, 13, 1, w ? '#e8fbff' : '#9aa3b8');
    p.rect(17, 3, 11, 2, w ? PAL.cyan : '#2a3048');
    p.rect(8, 1, 4, 1, w ? PAL.cyan : '#ffb03b');
    return p.outline(PAL.outline);
  }
  if (look === 'cinder_rifle') {
    // Cinder Rail Rifle (Ch3.3): sooted body, vent-chimney cooling fins, ember-hot rails. PLACEHOLDER ART.
    const p = new PixelArt(30, 10);
    p.rect(0, 3, 6, 4, '#2a2228').rect(6, 2, 10, 6, '#3e3a46').rect(9, 7, 2, 3, '#1c1a22');
    for (const x of [8, 11, 14]) p.rect(x, 0, 2, 2, '#6a666e');
    p.rect(16, 2, 13, 1, '#fff2c0').rect(16, 6, 13, 1, '#fff2c0');
    p.rect(17, 3, 11, 3, PAL.amber);
    return p.outline(PAL.outline);
  }
  if (look === 'siegebreaker') {
    // Siegebreaker (Ch3.2): a ram-plate head with a furnace core. PLACEHOLDER ART.
    const p = new PixelArt(30, 18);
    p.rect(0, 8, 17, 2, '#4a3830').rect(2, 7, 3, 4, '#241812');
    p.rect(17, 1, 12, 16, '#6a7280').rect(17, 1, 12, 2, '#a8b0bc').rect(17, 15, 12, 2, '#343a46');
    p.rect(27, 3, 3, 12, '#9a5428');
    p.rect(21, 7, 4, 4, PAL.amber).set(22, 8, '#fff2c0');
    return p.outline(PAL.outline);
  }
  if (look === 'gutcrusher') {
    // Gutcrusher (Ch2.4): sump-plate head studded with grinder teeth. PLACEHOLDER ART.
    const p = new PixelArt(28, 16);
    p.rect(0, 7, 16, 2, '#4a3830').rect(2, 6, 3, 4, '#241812');
    p.rect(16, 1, 11, 14, '#56664a').rect(16, 1, 11, 2, '#8a9a7a').rect(16, 13, 11, 2, '#2a3424');
    for (const y of [3, 7, 11]) p.rect(26, y, 2, 2, '#e8dcc0');
    p.rect(20, 6, 3, 4, PAL.amber);
    return p.outline(PAL.outline);
  }
  if (look === 'brood_caster') {
    // Broodbloom Caster (Ch2.3): tendril-wrapped grip, spore culture bulb. PLACEHOLDER ART.
    const p = new PixelArt(26, 13);
    p.rect(0, 6, 6, 3, '#4a3460').rect(4, 8, 2, 4, '#8a6aa0');
    for (const x of [1, 3, 5]) p.set(x, 5, '#c8a8d8');
    p.ellipse(12, 6, 6, 6, { light: '#efe0ff', base: '#b090d0', dark: '#6a4a90' });
    p.set(10, 4, '#ffffff').set(13, 7, PAL.violet).set(11, 8, PAL.violet);
    p.rect(18, 5, 6, 2, '#8a6aa0').rect(24, 4, 2, 4, '#e8c8a0');
    return p.outline(PAL.outline);
  }
  if (look === 'mire_caster') {
    // Mirebelch Caster (Ch2.2): shell-plate grip, acid sac flask. PLACEHOLDER ART.
    const p = new PixelArt(24, 12);
    p.rect(0, 5, 6, 3, '#4a220e').rect(4, 7, 2, 4, '#9a4c22');
    p.ellipse(11, 6, 5, 5, { light: '#eaffb0', base: '#9dff5c', dark: '#4a9a2a' });
    p.ellipse(11, 2, 3, 1.5, '#56682a');
    p.set(9, 4, '#ffffff').set(13, 8, '#eaffb0');
    p.rect(16, 5, 6, 2, '#9a4c22').rect(22, 4, 2, 4, '#d08040');
    return p.outline(PAL.outline);
  }
  if (look === 'caster' || look === 'guild_caster') {
    // Bio-Caster: grip, culture flask, nozzle. PLACEHOLDER ART.
    const g = look === 'guild_caster';
    const p = new PixelArt(24, 12);
    p.rect(0, 5, 6, 3, '#22202a').rect(4, 7, 2, 4, '#22202a');
    p.ellipse(11, 6, 5, 5, { light: '#d8ffb0', base: '#7ad04a', dark: '#3a7a2a' });
    p.set(9, 4, '#ffffff').set(12, 7, '#d8ffb0');
    p.rect(16, 5, 6, 2, g ? '#c8a070' : '#5a5f7a').rect(22, 4, 2, 4, g ? '#f4e0b0' : '#9aa3b8');
    return p.outline(PAL.outline);
  }
  if (look === 'lance' || look === 'guild_lance') {
    // Mag Lance: long haft, coil rings, narrow tip. PLACEHOLDER ART.
    const guild = look === 'guild_lance';
    const p = new PixelArt(40, 7);
    p.rect(0, 3, 30, 1, guild ? '#4a5a80' : '#4a4050').rect(0, 2, 4, 3, '#22202a');
    for (const x of [10, 15, 20]) p.rect(x, 2, 2, 3, guild ? PAL.cyan : '#ffb03b');
    p.poly([[30, 1], [39, 3], [30, 5]], guild ? { light: '#ffffff', base: '#c8d8f0', dark: '#6a7aa0' } : { light: '#d8deec', base: '#9aa3b8', dark: '#5a6078' });
    return p.outline(PAL.outline);
  }
  if (look === 'razors' || look === 'rift_razors') {
    // Twin Razors: one short hooked blade; the hunter carries a pair. PLACEHOLDER ART.
    const rift = look === 'rift_razors';
    const p = new PixelArt(18, 9);
    p.rect(0, 3, 4, 3, rift ? '#3a1a14' : '#22202a').rect(4, 2, 1, 5, rift ? PAL.amberDim : '#5a5f7a');
    const steel = rift ? { light: '#f4e0b0', base: '#d8c090', dark: '#8a6a40' } : { light: '#d8deec', base: '#9aa3b8', dark: '#5a6078' };
    p.poly([[5, 3], [13, 2], [17, 1], [15, 5], [5, 6]], steel);
    p.rect(6, 3, 8, 1, rift ? PAL.amber : '#eef2ff');
    if (rift) p.set(9, 6, '#f4e0b0').set(12, 5, '#f4e0b0');
    return p.outline(PAL.outline);
  }
  if (look === 'phase') {
    const p = new PixelArt(32, 11);
    p.rect(0, 4, 6, 3, '#2a1638').rect(5, 2, 2, 7, PAL.cyan);
    p.poly([[7, 3], [27, 2], [31, 5], [27, 8], [7, 7]], { light: '#ffd6f6', base: PAL.magenta, dark: '#9a2a8a', hi: '#ffffff' });
    p.rect(9, 5, 17, 1, '#fff0fb');
    p.set(13, 3, PAL.cyan).set(19, 7, PAL.cyan).set(24, 3, PAL.cyan);
    return p.outline('#2a0a28');
  }
  if (look === 'storm') {
    // Stormtalon Blade (M12.2): coil-wound grip, talon-studded blade. PLACEHOLDER ART.
    const p = new PixelArt(28, 10);
    p.rect(0, 4, 5, 2, '#1c2640');
    for (const x of [1, 3]) p.set(x, 3, '#c07038').set(x, 6, '#c07038');
    p.rect(5, 2, 2, 6, '#c07038');
    p.poly([[7, 3], [24, 2], [27, 5], [22, 7], [7, 6]], { light: '#e8fbff', base: '#9fb8d8', dark: '#4a5a80' });
    for (const x of [10, 15, 20]) p.set(x, 7, '#e8e0c8').set(x + 1, 8, '#e8e0c8');
    p.rect(8, 4, 14, 1, PAL.cyan);
    return p.outline(PAL.outline);
  }
  if (look === 'talon') {
    const p = new PixelArt(28, 10);
    p.rect(0, 4, 5, 2, '#2a1a12').rect(5, 2, 2, 6, PAL.amberDim);
    p.poly([[7, 3], [24, 2], [27, 5], [22, 7], [7, 6]], { light: '#f4e0b0', base: '#c8a070', dark: '#7a5a3a' });
    for (const x of [10, 14, 18]) p.set(x, 7, '#f4e0b0').set(x + 1, 8, '#c8a070');
    p.rect(8, 4, 14, 1, PAL.amber);
    return p.outline(PAL.outline);
  }
  const p = new PixelArt(24, 8);
  p.rect(0, 3, 5, 2, '#22202a').rect(5, 1, 2, 6, '#5a5f7a');
  p.poly([[7, 2], [21, 2], [23, 4], [21, 5], [7, 5]], { light: '#d8deec', base: '#9aa3b8', dark: '#5a6078' });
  p.rect(8, 2, 12, 1, '#eef2ff');
  return p.outline(PAL.outline);
}

/** The glow colour Dennis's hunter sprite takes for this gear: a crafted helmet's visor, else the chest trim. */
export function hunterAccent(look: HunterLook): string {
  const head = look.head && look.head !== 'cyan' ? HEAD[look.head] : undefined;
  return head?.visor ?? (BODY[look.body] ?? BODY.jacket).trim;
}
