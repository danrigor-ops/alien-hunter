import { PixelArt, type Shade } from '../pixel';
import { PAL } from '../palette';

/**
 * Voltshrike (Synthera): a large storm raptor grown around salvaged grid hardware,
 * drawn side-on facing right. PLACEHOLDER ART, code-drawn until approved sprites are uploaded.
 * Body canvas has its feet origin at VS_ORIGIN; crest, wings, talons and the tail
 * capacitor are separate overlays so each can break on its own.
 */
export const VS_W = 112;
export const VS_H = 72;
export const VS_ORIGIN = { x: 56, y: 70 };
/** Overlay centres in feet-origin space (facing right). */
export const VS_CREST = { x: 34, y: -68 };
export const VS_WINGS = { x: -8, y: -62 };
export const VS_TALONS = { x: 8, y: -10 };
export const VS_CAPACITOR = { x: -40, y: -30 };

const PLATE: Shade = { light: '#6a86a8', base: '#3a4e70', dark: '#1c2640', hi: '#a8c8e8' };
const PLATE_DARK: Shade = { light: '#3a4e70', base: '#26344e', dark: '#121a2c' };
const COPPER: Shade = { light: '#f0b070', base: '#c07038', dark: '#6a3818' };

function o(x: number, y: number): [number, number] {
  return [VS_ORIGIN.x + x, VS_ORIGIN.y + y];
}

/** Torso, neck, head and tail. Frame 0/1 shift the cable glow. */
export function drawShrikeBody(frame: number, enraged = false): PixelArt {
  const p = new PixelArt(VS_W, VS_H);
  const glow = enraged ? PAL.magenta : PAL.cyan;
  // Far leg stub behind the talons overlay.
  p.line(...o(-2, -22), ...o(-6, -6), '#121a2c', 4);
  // Tail: a tapering cable-spine back to the capacitor.
  p.poly([o(-20, -40), o(-52, -32), o(-54, -28), o(-20, -26)].map((v) => [...v]), PLATE_DARK);
  // Torso: a deep keel of armour plates.
  p.ellipse(...o(-2, -34), 26, 13, PLATE);
  for (let i = 0; i < 4; i++) p.line(...o(-18 + i * 9, -45), ...o(-20 + i * 9, -24), PLATE.dark, 1);
  // Neck rising to the head.
  p.line(...o(16, -40), ...o(28, -56), PLATE.base, 8);
  p.line(...o(18, -42), ...o(28, -55), PLATE.light, 2);
  // Head: hooked shrike beak.
  p.ellipse(...o(32, -60), 7, 6, PLATE);
  p.poly([o(36, -63), o(50, -60), o(46, -56), o(37, -56)].map((v) => [...v]), { light: '#e8e0c8', base: '#b8a888', dark: '#6a5a48' });
  p.set(...o(49, -58), '#6a5a48');
  p.rect(...o(33, -62), 3, 2, glow);
  // Live cables along the flank.
  const s = frame === 0 ? 0 : 3;
  p.line(...o(-20, -32), ...o(18, -38), '#0e1424', 2);
  for (let x = -18 + s; x < 16; x += 6) p.set(...o(x, -33 - Math.round((x + 18) / 6)), glow);
  return p.outline(PAL.outline);
}

/** Copper coil crest. Broken: snapped stubs. */
export function drawShrikeCrest(broken: boolean, enraged = false): PixelArt {
  const p = new PixelArt(22, 18);
  const glow = enraged ? PAL.magenta : PAL.cyan;
  if (!broken) {
    for (const [x, h] of [[4, 12], [10, 16], [16, 11]] as const) {
      p.line(x, 17, x + 2, 17 - h, COPPER.base, 3);
      p.set(x + 2, 17 - h, glow).set(x + 1, 16 - h, '#ffffff');
      for (let y = 15; y > 17 - h; y -= 3) p.set(x + 1, y, COPPER.light);
    }
  } else {
    for (const x of [4, 10, 16]) p.line(x, 17, x + 1, 13, COPPER.dark, 3);
    p.set(11, 12, '#ffd0a0');
  }
  return p.outline(PAL.outline);
}

/** Folded storm wings. Frame 0/1 flex. Broken: torn membrane on bare struts. */
export function drawShrikeWings(frame: number, broken: boolean): PixelArt {
  const p = new PixelArt(52, 40);
  const lift = frame === 1 ? 2 : 0;
  const mem: Shade = { light: '#8ab8e8', base: '#4a70a8', dark: '#22345a', hi: '#d0f0ff' };
  // Struts
  p.line(40, 38, 6, 2 + lift, '#1c2640', 3);
  p.line(40, 38, 22, 0 + lift, '#1c2640', 2);
  if (!broken) {
    p.poly([[40, 38], [6, 2 + lift], [10, 16], [22, 0 + lift], [30, 22]], mem);
    p.poly([[34, 36], [20, 24], [8, 22], [16, 30]], { light: '#6a96c8', base: '#3a5a90', dark: '#1a2a4a' });
    for (const [x, y] of [[14, 10], [24, 14], [30, 26]]) p.set(x, y + lift, PAL.cyan);
  } else {
    p.poly([[40, 38], [28, 18], [30, 26]], mem);
    p.poly([[22, 0 + lift], [20, 8], [24, 6]], '#22345a');
    p.set(10, 6, '#22345a').set(26, 12, '#d0f0ff');
  }
  return p.outline(PAL.outline);
}

/** Near leg with shock talons. Severed: a sparking stump. */
export function drawShrikeTalons(broken: boolean, enraged = false): PixelArt {
  const p = new PixelArt(24, 28);
  const glow = enraged ? PAL.magenta : PAL.cyan;
  p.line(8, 0, 12, 12, PLATE.base, 5);
  if (!broken) {
    p.line(12, 12, 10, 22, PLATE.dark, 3);
    for (const [dx, dy] of [[8, 4], [5, 5], [-4, 4]]) p.line(10, 22, 10 + dx, 22 + dy, '#e8e0c8', 2);
    p.set(18, 26, glow).set(15, 27, glow);
  } else {
    p.ellipse(12, 13, 3, 2, '#1c2640');
    p.set(13, 15, glow).set(11, 16, '#ffffff');
  }
  return p.outline(PAL.outline);
}

/** Tail capacitor sac. Broken: cracked casing showing the charge core. */
export function drawShrikeCapacitor(broken: boolean, enraged = false, charge = 0): PixelArt {
  const p = new PixelArt(22, 18);
  const glow = enraged ? PAL.magenta : PAL.cyan;
  if (!broken) {
    p.ellipse(11, 9, 9, 7, { light: '#5a6a88', base: '#2a3654', dark: '#141a2c' });
    p.ellipse(11, 9, 5 + charge, 3 + Math.min(1, charge), glow);
    p.rect(9, 8, 4, 2, '#ffffff');
    p.line(2, 9, 20, 9, COPPER.dark, 1);
  } else {
    p.poly([[3, 6], [9, 2], [14, 4], [19, 10], [12, 16], [4, 13]], '#141a2c');
    p.ellipse(11, 9, 4, 3, { light: '#ffd6f6', base: PAL.magenta, dark: PAL.magentaDim });
    p.line(5, 5, 9, 9, '#5a6a88', 1).line(16, 6, 13, 10, '#5a6a88', 1);
  }
  return p.outline(PAL.outline);
}
