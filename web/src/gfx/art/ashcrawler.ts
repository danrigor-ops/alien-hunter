import { PixelArt, type Shade } from '../pixel';
import { PAL } from '../palette';

/**
 * Ashcrawler (Veilborn): a long, low ash lizard with glowing seams, side-on facing right.
 * PLACEHOLDER ART, code-drawn until approved sprites are uploaded.
 * Body canvas has its feet origin at AC_ORIGIN; cinder glands, ash vents and the slag tail are
 * separate overlays so each can break on its own.
 */
export const AC_W = 84;
export const AC_H = 40;
export const AC_ORIGIN = { x: 40, y: 38 };
/** Overlay centres in feet-origin space (facing right). */
export const AC_GLANDS = { x: 20, y: -12 };
export const AC_VENTS = { x: -6, y: -26 };
export const AC_TAIL = { x: -30, y: -10 };

const SCALE: Shade = { light: '#6a6470', base: '#3e3a46', dark: '#1c1a22', hi: '#9a94a0' };
const ASH: Shade = { light: '#a8a2a8', base: '#6a666e', dark: '#34323a' };

function o(x: number, y: number): [number, number] {
  return [AC_ORIGIN.x + x, AC_ORIGIN.y + y];
}

/** Long body on four splayed legs, ember seams along the flank. Frame 0/1 scuttle. */
export function drawAshBody(frame: number, enraged = false): PixelArt {
  const p = new PixelArt(AC_W, AC_H);
  const s = frame === 1 ? 2 : 0;
  const glow = enraged ? '#ffffff' : PAL.amber;
  // Far legs
  p.line(...o(-12, -8), ...o(-16 + s, -1), '#1c1a22', 3);
  p.line(...o(12, -8), ...o(16 - s, -1), '#1c1a22', 3);
  // Body and head
  p.ellipse(...o(-2, -14), 22, 8, SCALE);
  p.ellipse(...o(22, -14), 9, 6, SCALE);
  p.rect(...o(27, -17), 2, 2, glow);
  p.line(...o(22, -11), ...o(30, -12), '#1c1a22', 1);
  // Ember seams
  for (const [x0, x1] of [[-16, -6], [-2, 8], [10, 16]]) p.line(...o(x0, -12), ...o(x1, -14), glow, 1);
  // Near legs
  p.line(...o(-10, -8), ...o(-14 - s, -1), SCALE.base, 4);
  p.line(...o(14, -8), ...o(18 + s, -1), SCALE.base, 4);
  p.rect(...o(-17 - s, -1), 5, 1, '#1c1a22').rect(...o(16 + s, -1), 5, 1, '#1c1a22');
  return p.outline(PAL.outline);
}

/** Throat glands that swell with cinders. Swell 0-2. Broken: burst and dark. */
export function drawAshGlands(broken: boolean, swell = 0, enraged = false): PixelArt {
  const p = new PixelArt(20, 16);
  if (!broken) {
    const r = 4 + swell;
    p.ellipse(10, 9, r + 1, r, { light: '#fff2c0', base: enraged ? '#ffffff' : PAL.amber, dark: '#8a3a10' });
    p.set(8, 7, '#ffffff');
  } else {
    p.poly([[4, 10], [8, 6], [14, 7], [16, 11], [10, 13]], ASH);
    p.set(10, 9, '#8a3a10');
  }
  return p.outline(PAL.outline);
}

/** Chimney vents along the spine, trailing ash. Frame 0/1 puff. Broken: crushed stubs. */
export function drawAshVents(broken: boolean, frame = 0): PixelArt {
  const p = new PixelArt(34, 20);
  if (!broken) {
    for (const [x, h] of [[6, 8], [14, 11], [22, 9]] as const) {
      p.rect(x, 18 - h, 5, h, SCALE.base).rect(x, 18 - h, 5, 1, SCALE.hi!);
      p.rect(x + 1, 18 - h + 1, 3, 1, PAL.amber);
    }
    for (const [x, y] of frame ? [[9, 4], [17, 2], [25, 3]] : [[8, 6], [16, 4], [24, 5]]) p.ellipse(x, y, 2.5, 2, ASH);
  } else {
    for (const x of [6, 14, 22]) p.rect(x, 14, 5, 4, SCALE.dark);
    p.set(16, 15, PAL.amber);
  }
  return p.outline(PAL.outline);
}

/** Heavy tail tipped with a slag club. Frame 0/1 sway. Severed: a stump. */
export function drawAshTail(broken: boolean, frame = 0): PixelArt {
  const p = new PixelArt(34, 18);
  if (!broken) {
    const s = frame === 1 ? 2 : 0;
    p.line(33, 8, 10, 10 - s, SCALE.base, 5);
    p.ellipse(7, 10 - s, 6, 5, { light: '#d08850', base: '#7a4a30', dark: '#3a2010' });
    p.set(5, 8 - s, PAL.amber).set(9, 11 - s, PAL.amber);
  } else {
    p.line(33, 8, 26, 9, SCALE.base, 5);
    p.ellipse(25, 9, 2, 2, '#8a3a10');
  }
  return p.outline(PAL.outline);
}

/** A cinder bolt in flight. */
export function drawCinder(): PixelArt {
  const p = new PixelArt(10, 8);
  p.ellipse(6, 4, 3.5, 2.5, { light: '#fff2c0', base: PAL.amber, dark: '#8a3a10' });
  p.rect(0, 3, 3, 2, '#8a3a10');
  return p.outline(PAL.outline);
}
