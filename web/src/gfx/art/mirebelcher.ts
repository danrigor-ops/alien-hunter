import { PixelArt, type Shade } from '../pixel';
import { PAL } from '../palette';

/**
 * Mirebelcher (Broodkin): a squat sump bloater with a wide jaw, drawn side-on facing right.
 * PLACEHOLDER ART, code-drawn until approved sprites are uploaded.
 * Body canvas has its feet origin at MB_ORIGIN; acid sacs, throat and rust shell are
 * separate overlays so each can break on its own.
 */
export const MB_W = 76;
export const MB_H = 46;
export const MB_ORIGIN = { x: 38, y: 44 };
/** Overlay centres in feet-origin space (facing right). */
export const MB_SACS = { x: -10, y: -31 };
export const MB_THROAT = { x: 20, y: -15 };
export const MB_SHELL = { x: -21, y: -19 };

const HIDE: Shade = { light: '#8aa04a', base: '#56682a', dark: '#2a3414', hi: '#c8e070' };
const HIDE_DARK: Shade = { light: '#56682a', base: '#3a4a1c', dark: '#1a220c' };
const RUST: Shade = { light: '#d08040', base: '#9a4c22', dark: '#4a220e', hi: '#f0b070' };
const ACID: Shade = { light: '#eaffb0', base: '#9dff5c', dark: '#4a9a2a', hi: '#ffffff' };

function o(x: number, y: number): [number, number] {
  return [MB_ORIGIN.x + x, MB_ORIGIN.y + y];
}

/** Bloated torso, head and stubby legs. Frame 0/1 squash for the waddle. */
export function drawMireBody(frame: number, enraged = false): PixelArt {
  const p = new PixelArt(MB_W, MB_H);
  const s = frame === 1 ? 1 : 0;
  const glow = enraged ? PAL.magenta : PAL.lime;
  // Far legs
  p.line(...o(-14, -8), ...o(-18, -1), '#1a220c', 4);
  p.line(...o(10, -8), ...o(12, -1), '#1a220c', 4);
  // Torso: a wide, low sack
  p.ellipse(...o(-2, -17 + s), 25, 13 - s, HIDE);
  p.ellipse(...o(-2, -11 + s), 20, 5, HIDE.light);
  // Warts
  for (const [x, y] of [[-14, -24], [-4, -26], [6, -22], [-18, -14]]) p.set(...o(x, y + s), HIDE.dark);
  // Head: flat, wide jaw
  p.ellipse(...o(20, -20 + s), 10, 7, HIDE);
  p.poly([o(14, -18 + s), o(32, -18 + s), o(30, -15 + s), o(16, -14 + s)].map((v) => [...v]), HIDE_DARK);
  p.line(...o(18, -18 + s), ...o(31, -18 + s), '#1a220c', 1);
  // Eyes on stalks
  p.rect(...o(20, -29 + s), 2, 4, HIDE.base).rect(...o(24, -28 + s), 2, 3, HIDE.base);
  p.rect(...o(20, -30 + s), 2, 2, glow).rect(...o(24, -29 + s), 2, 2, glow);
  // Near legs
  p.line(...o(-12, -8), ...o(-14, -1), HIDE.base, 5);
  p.line(...o(8, -8), ...o(8, -1), HIDE.base, 5);
  p.rect(...o(-17, -1), 6, 1, HIDE.dark).rect(...o(5, -1), 6, 1, HIDE.dark);
  // Drip from the jaw
  p.set(...o(26, -14 + s), ACID.base).set(...o(26, -12 + s * 2), ACID.dark);
  return p.outline(PAL.outline);
}

/** Dorsal acid sacs. Burst: torn flaps oozing. Charge 0-2 swells them during a spray. */
export function drawMireSacs(broken: boolean, enraged = false, charge = 0): PixelArt {
  const p = new PixelArt(30, 18);
  const acid = enraged ? { light: '#ffd6f6', base: PAL.magenta, dark: PAL.magentaDim } : ACID;
  if (!broken) {
    for (const [x, r] of [[7, 5], [15, 6], [23, 5]] as const) {
      p.ellipse(x, 11 - charge, r + charge * 0.5, r + charge * 0.5, acid);
      p.set(x - 1, 9 - charge, '#ffffff');
    }
    p.line(3, 16, 27, 16, HIDE.dark, 2);
  } else {
    for (const x of [7, 15, 23]) p.poly([[x - 4, 16], [x - 2, 11], [x + 2, 12], [x + 4, 16]], HIDE_DARK);
    p.set(15, 13, ACID.base).set(8, 14, ACID.dark).set(22, 14, ACID.base);
  }
  return p.outline(PAL.outline);
}

/** Bulging throat pouch under the jaw. Broken: deflated and split. */
export function drawMireThroat(broken: boolean, swell = 0): PixelArt {
  const p = new PixelArt(18, 14);
  if (!broken) {
    p.ellipse(9, 7, 6 + swell, 5 + swell, { light: '#e8d890', base: '#b8a050', dark: '#6a5a28' });
    p.line(5, 7, 13, 7, '#6a5a28', 1);
  } else {
    p.poly([[3, 4], [14, 4], [12, 11], [5, 11]], { light: '#b8a050', base: '#6a5a28', dark: '#3a3014' });
    p.line(8, 5, 9, 10, '#2a2010', 1);
    p.set(9, 11, ACID.dark);
  }
  return p.outline(PAL.outline);
}

/** Rust shell over the rump. Broken: shattered rim showing the soft pink gut. */
export function drawMireShell(broken: boolean): PixelArt {
  const p = new PixelArt(26, 22);
  if (!broken) {
    p.poly([[2, 18], [4, 6], [12, 2], [22, 6], [25, 16], [18, 20]], RUST);
    for (const [x0, y0, x1, y1] of [[6, 8, 10, 18], [13, 4, 15, 19], [19, 7, 21, 18]]) p.line(x0, y0, x1, y1, RUST.dark, 1);
    p.set(10, 5, RUST.hi!).set(18, 7, RUST.hi!);
  } else {
    p.ellipse(13, 13, 9, 7, { light: '#ffc0c8', base: '#e06a80', dark: '#8a2a40' });
    p.poly([[2, 18], [4, 10], [8, 12], [6, 19]], RUST);
    p.poly([[20, 6], [25, 12], [22, 15]], RUST);
    p.set(12, 11, '#ffffff');
  }
  return p.outline(PAL.outline);
}

/** A lobbed bile glob. */
export function drawMireGlob(): PixelArt {
  const p = new PixelArt(8, 8);
  p.ellipse(4, 4, 3, 3, ACID);
  p.set(3, 3, '#ffffff');
  return p.outline(PAL.outline);
}
