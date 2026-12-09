import { PixelArt, type Shade } from '../pixel';
import { PAL } from '../palette';

/**
 * Sporemother (Veilborn): a hulking fungal brood-mother on four root legs, side-on facing right.
 * PLACEHOLDER ART, code-drawn until approved sprites are uploaded.
 * Body canvas has its feet origin at SM_ORIGIN; crown, pods, tendrils and the veil membrane
 * are separate overlays so each can break on its own.
 */
export const SM_W = 100;
export const SM_H = 72;
export const SM_ORIGIN = { x: 50, y: 70 };
/** Overlay centres in feet-origin space (facing right). */
export const SM_CROWN = { x: 4, y: -56 };
export const SM_PODS = { x: -22, y: -31 };
export const SM_TENDRILS = { x: 31, y: -14 };
export const SM_VEIL = { x: -4, y: -12 };

const FLESH: Shade = { light: '#c8a8d8', base: '#8a6aa0', dark: '#4a3460', hi: '#efe0ff' };
const FLESH_DARK: Shade = { light: '#8a6aa0', base: '#5a4270', dark: '#2a1c38' };
const CAP: Shade = { light: '#e8c8a0', base: '#b88a60', dark: '#6a4a30', hi: '#fff0d8' };

function o(x: number, y: number): [number, number] {
  return [SM_ORIGIN.x + x, SM_ORIGIN.y + y];
}

/** Mound body on root legs, with a blunt head. Frame 0/1 breathe. */
export function drawSporeBody(frame: number, enraged = false): PixelArt {
  const p = new PixelArt(SM_W, SM_H);
  const b = frame === 1 ? 1 : 0;
  const glow = enraged ? PAL.magenta : PAL.violet;
  // Far root legs
  p.line(...o(-20, -14), ...o(-26, -1), '#2a1c38', 5);
  p.line(...o(12, -14), ...o(16, -1), '#2a1c38', 5);
  // The mound
  p.ellipse(...o(-2, -28), 30 + b, 20 + b, FLESH);
  p.ellipse(...o(-6, -38), 18, 8, FLESH.light);
  // Gill ridges
  for (let i = 0; i < 5; i++) p.line(...o(-24 + i * 9, -42), ...o(-26 + i * 9, -16), FLESH.dark, 1);
  // Head
  p.ellipse(...o(24, -30), 10, 9, FLESH);
  p.rect(...o(26, -34), 3, 2, glow).rect(...o(30, -32), 2, 2, glow);
  p.line(...o(22, -24), ...o(33, -25), '#2a1c38', 1);
  // Glowing veins
  for (const [x0, y0, x1, y1] of [[-18, -30, -6, -22], [-4, -40, 6, -30], [8, -24, 18, -30]]) p.line(...o(x0, y0 - b), ...o(x1, y1 - b), glow, 1);
  // Near root legs
  p.line(...o(-16, -12), ...o(-20, -1), FLESH_DARK.base, 6);
  p.line(...o(14, -12), ...o(18, -1), FLESH_DARK.base, 6);
  p.rect(...o(-24, -1), 8, 1, '#2a1c38').rect(...o(15, -1), 8, 1, '#2a1c38');
  return p.outline(PAL.outline);
}

/** A ring of mushroom caps on top. Broken: torn stalks. Swell 0-2 puffs them up before a burst. */
export function drawSporeCrown(broken: boolean, enraged = false, swell = 0): PixelArt {
  const p = new PixelArt(34, 22);
  const dust = enraged ? PAL.magenta : PAL.violet;
  if (!broken) {
    for (const [x, h, r] of [[7, 8, 5], [17, 13, 7], [27, 9, 5]] as const) {
      p.line(x, 21, x, 21 - h, CAP.dark, 2);
      p.ellipse(x, 21 - h, r + swell, 3 + swell * 0.5, CAP);
      p.set(x - 1, 20 - h, CAP.hi!).set(x + 2, 22 - h, dust);
    }
  } else {
    for (const x of [7, 17, 27]) p.line(x, 21, x + 1, 16, CAP.dark, 2);
    p.set(18, 15, dust).set(8, 16, dust);
  }
  return p.outline(PAL.outline);
}

/** Cluster of brood pods on the flank. Broken: split husks. */
export function drawSporePods(broken: boolean, enraged = false): PixelArt {
  const p = new PixelArt(26, 20);
  const glow = enraged ? PAL.magenta : PAL.violet;
  if (!broken) {
    for (const [x, y, r] of [[7, 8, 5], [16, 6, 6], [12, 14, 5], [20, 14, 4]] as const) {
      p.ellipse(x, y, r, r, { light: '#efe0ff', base: '#b090d0', dark: '#6a4a90' });
      p.set(x, y, glow);
    }
  } else {
    for (const [x, y] of [[7, 9], [16, 7], [12, 14]]) p.poly([[x - 4, y + 3], [x - 2, y - 3], [x + 3, y - 2], [x + 4, y + 3]], FLESH_DARK);
    p.set(16, 8, glow);
  }
  return p.outline(PAL.outline);
}

/** Feeding tendrils hanging from the jaw. Severed: short stumps. Frame 0/1 sway. */
export function drawSporeTendrils(broken: boolean, frame = 0): PixelArt {
  const p = new PixelArt(26, 26);
  if (!broken) {
    const s = frame === 1 ? 2 : 0;
    for (const [x, len] of [[4, 18], [10, 22], [16, 19]] as const) {
      p.line(x, 2, x + 3 + s, 2 + len, FLESH.base, 3);
      p.set(x + 3 + s, 2 + len, '#efe0ff');
    }
  } else {
    for (const x of [4, 10, 16]) p.line(x, 2, x + 1, 7, FLESH.dark, 3);
    p.set(11, 8, '#efe0ff');
  }
  return p.outline(PAL.outline);
}

/** Translucent veil membrane under the belly. Broken: torn rags showing the heart. */
export function drawSporeVeil(broken: boolean, frame = 0): PixelArt {
  const p = new PixelArt(40, 22);
  const veil: Shade = { light: '#d8c8ff', base: '#9a80e0', dark: '#5a40a0' };
  if (!broken) {
    const s = frame === 1 ? 1 : 0;
    p.poly([[2, 2], [38, 2], [36, 14 + s], [28, 20], [20, 16 + s], [12, 21], [4, 15]], veil);
    for (const x of [10, 20, 30]) p.line(x, 4, x - 1, 16, '#efe0ff', 1);
  } else {
    p.ellipse(18, 9, 7, 6, { light: '#ffd6f6', base: '#e060c0', dark: '#8a2a70', hi: '#ffffff' });
    p.poly([[2, 2], [8, 2], [5, 12]], veil).poly([[32, 2], [38, 2], [35, 10]], veil);
  }
  return p.outline(PAL.outline);
}

/** A drifting spore mine. */
export function drawSporeMine(frame: number): PixelArt {
  const p = new PixelArt(10, 10);
  p.ellipse(5, 5, 3 + frame * 0.5, 3 + frame * 0.5, { light: '#efe0ff', base: '#b090d0', dark: '#6a4a90' });
  p.set(4, 4, '#ffffff').set(6, 6, PAL.violet);
  return p.outline(PAL.outline);
}
