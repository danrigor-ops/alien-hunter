import { PixelArt, type Shade } from '../pixel';
import { PAL } from '../palette';

/**
 * Ironmaw (Broodkin): a low, armored siege beast plated in scrap, side-on facing right.
 * PLACEHOLDER ART, code-drawn until approved sprites are uploaded.
 * Body canvas has its feet origin at IM_ORIGIN; mandibles, ram plate, leg armor and the
 * siege shell are separate overlays so each can break on its own.
 */
export const IM_W = 112;
export const IM_H = 66;
export const IM_ORIGIN = { x: 54, y: 64 };
/** Overlay centres in feet-origin space (facing right). */
export const IM_MANDIBLES = { x: 38, y: -14 };
export const IM_RAM = { x: 30, y: -32 };
export const IM_LEGS = { x: 4, y: -8 };
export const IM_SHELL = { x: -12, y: -40 };

const HIDE: Shade = { light: '#8a7068', base: '#5a443e', dark: '#2e201c', hi: '#b89a90' };
const IRON: Shade = { light: '#a8b0bc', base: '#6a7280', dark: '#343a46', hi: '#e0e6f0' };
const RUST: Shade = { light: '#d08850', base: '#9a5428', dark: '#4a2410' };

function o(x: number, y: number): [number, number] {
  return [IM_ORIGIN.x + x, IM_ORIGIN.y + y];
}

/** Squat body on six stubby legs, with a furnace glow along the flank. Frame 0/1 step. */
export function drawIronBody(frame: number, enraged = false): PixelArt {
  const p = new PixelArt(IM_W, IM_H);
  const s = frame === 1 ? 2 : 0;
  const glow = enraged ? PAL.magenta : PAL.amber;
  // Far legs
  for (const x of [-22, -4, 14]) p.line(...o(x, -12), ...o(x - 2 + s, -1), '#2e201c', 6);
  // Torso: a low barrel with a short tail
  p.poly([o(-34, -22), o(-48, -12), o(-46, -8), o(-30, -12)].map((v) => [...v]), HIDE);
  p.ellipse(...o(-4, -24), 34, 16, HIDE);
  p.ellipse(...o(-4, -14), 28, 5, HIDE.light);
  // Head behind the ram and mandibles
  p.ellipse(...o(26, -22), 13, 11, HIDE);
  p.rect(...o(30, -26), 3, 2, glow);
  // Furnace vents along the flank
  for (const x of [-20, -8, 4]) {
    p.rect(...o(x, -20), 5, 3, '#1a1010');
    p.rect(...o(x + 1, -19), 3, 1, glow);
  }
  // Near legs
  for (const x of [-18, 0, 18]) {
    p.line(...o(x, -10), ...o(x + 2 - s, -1), HIDE.base, 7);
    p.rect(...o(x - 3 - s, -1), 8, 1, '#2e201c');
  }
  return p.outline(PAL.outline);
}

/** Scrap mandibles. Open 0-2 for crushes and spits. Broken: snapped stubs. */
export function drawIronMandibles(broken: boolean, open = 0): PixelArt {
  const p = new PixelArt(30, 26);
  const g = open * 3;
  if (!broken) {
    p.poly([[2, 8], [24, 6 - g], [29, 10 - g], [20, 12], [4, 13]], IRON);
    p.poly([[2, 15], [20, 16], [29, 18 + g], [24, 22 + g], [4, 19]], IRON);
    p.set(26, 9 - g, IRON.hi!).set(26, 19 + g, IRON.hi!);
    if (open > 0) p.rect(6, 13, 14, 2 + g, '#3a1010');
  } else {
    p.poly([[2, 9], [12, 8], [13, 12], [4, 13]], IRON);
    p.poly([[2, 15], [12, 16], [11, 19], [4, 19]], IRON);
    p.set(12, 10, '#e06a40').set(11, 17, '#e06a40');
  }
  return p.outline(PAL.outline);
}

/** The ram plate over its brow. Broken: split and bent back. */
export function drawIronRam(broken: boolean): PixelArt {
  const p = new PixelArt(30, 24);
  if (!broken) {
    p.poly([[2, 20], [6, 6], [18, 2], [28, 8], [26, 20]], RUST);
    p.poly([[8, 18], [10, 8], [18, 5], [24, 10], [22, 18]], IRON);
    for (const [x, y] of [[12, 10], [18, 8], [20, 15], [13, 16]]) p.set(x, y, IRON.hi!);
  } else {
    p.poly([[2, 20], [6, 10], [14, 8], [12, 20]], RUST);
    p.poly([[16, 20], [18, 12], [26, 14], [24, 20]], IRON);
    p.line(14, 9, 17, 20, '#1a1010', 1);
  }
  return p.outline(PAL.outline);
}

/** Bolted plates over the near legs. Broken: hanging loose. */
export function drawIronLegs(broken: boolean): PixelArt {
  const p = new PixelArt(50, 16);
  for (const x of [4, 22, 40]) {
    if (!broken) {
      p.rect(x, 2, 8, 10, IRON.base).rect(x, 2, 8, 2, IRON.light).rect(x, 10, 8, 2, IRON.dark);
      p.set(x + 2, 6, IRON.hi!).set(x + 5, 6, IRON.hi!);
    } else {
      p.poly([[x, 6], [x + 7, 4], [x + 8, 12], [x + 1, 14]], RUST);
    }
  }
  return p.outline(PAL.outline);
}

/** The domed siege shell of riveted scrap. Broken: peeled open over the furnace core. */
export function drawIronShell(broken: boolean, enraged = false): PixelArt {
  const p = new PixelArt(56, 30);
  const glow = enraged ? PAL.magenta : PAL.amber;
  if (!broken) {
    p.ellipse(28, 20, 26, 14, IRON);
    for (const x of [12, 22, 32, 42]) p.line(x, 8, x - 2, 28, IRON.dark, 1);
    p.ellipse(18, 14, 6, 3, RUST.base).ellipse(38, 18, 5, 3, RUST.base);
    for (const [x, y] of [[10, 20], [20, 10], [30, 9], [40, 12], [46, 20]]) p.set(x, y, IRON.hi!);
  } else {
    p.poly([[2, 28], [6, 16], [16, 12], [18, 28]], IRON);
    p.poly([[38, 28], [40, 12], [50, 16], [54, 28]], IRON);
    p.ellipse(28, 22, 9, 7, { light: '#fff2c0', base: glow, dark: '#6a2a10', hi: '#ffffff' });
  }
  return p.outline(PAL.outline);
}

/** Curled up into a rolling ball of shell. Frame 0-3 turns it. */
export function drawIronBall(frame: number, enraged = false): PixelArt {
  const p = new PixelArt(48, 48);
  const glow = enraged ? PAL.magenta : PAL.amber;
  p.ellipse(24, 26, 21, 20, IRON);
  const a = frame * Math.PI / 4;
  for (let i = 0; i < 4; i++) {
    const t = a + i * Math.PI / 2;
    p.line(24, 26, 24 + Math.round(Math.cos(t) * 20), 26 + Math.round(Math.sin(t) * 19), IRON.dark, 1);
  }
  p.ellipse(24, 26, 4, 4, { light: '#fff2c0', base: glow, dark: '#6a2a10' });
  return p.outline(PAL.outline);
}

/** A lobbed lump of scrap. */
export function drawIronScrap(): PixelArt {
  const p = new PixelArt(10, 10);
  p.poly([[1, 5], [4, 1], [9, 3], [8, 8], [3, 9]], RUST);
  p.set(4, 4, IRON.hi!);
  return p.outline(PAL.outline);
}
