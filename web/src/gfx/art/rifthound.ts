import { PixelArt, type Shade } from '../pixel';
import { PAL } from '../palette';

/**
 * Rifthound (Broodkin): a lean six-legged pack hound, drawn side-on facing right.
 * PLACEHOLDER ART, code-drawn until approved sprites are uploaded.
 * Body canvas has its feet origin at RF_ORIGIN; jaw, quills and haunch are
 * separate overlays so each can break on its own.
 */
export const RF_W = 72;
export const RF_H = 44;
export const RF_ORIGIN = { x: 36, y: 42 };
/** Overlay centres in feet-origin space (facing right). */
export const RF_HEAD = { x: 22, y: -18 };
export const RF_QUILLS = { x: -6, y: -30 };
export const RF_HAUNCH = { x: -20, y: -13 };

const HIDE: Shade = { light: '#c06a3a', base: '#7a3a24', dark: '#3a1a14', hi: '#ffb07a' };
const HIDE_DARK: Shade = { light: '#7a3a24', base: '#4a2218', dark: '#24100c' };
const BONE = '#e8d8b0';

function o(x: number, y: number): [number, number] {
  return [RF_ORIGIN.x + x, RF_ORIGIN.y + y];
}

function leg(p: PixelArt, a: [number, number], k: [number, number], f: [number, number], c: string) {
  p.line(a[0], a[1], k[0], k[1], c, 3).line(k[0], k[1], f[0], f[1], c, 2);
  p.rect(f[0] - 1, f[1], 3, 1, c);
}

export function drawRiftBody(frame: number, enraged = false): PixelArt {
  const p = new PixelArt(RF_W, RF_H);
  const s = frame === 1 ? 3 : frame === 2 ? -3 : 0;
  const glow = enraged ? PAL.magenta : PAL.amber;
  // Far legs
  leg(p, o(-16, -14), o(-22, -8), o(-26 + s, -1), '#2a120e');
  leg(p, o(0, -14), o(4, -8), o(2 - s, -1), '#2a120e');
  leg(p, o(12, -14), o(18, -8), o(20 + s, -1), '#2a120e');
  // Torso: long, low, ribbed
  p.ellipse(...o(-2, -18), 22, 8, HIDE);
  p.poly([o(-22, -20), o(-34, -24), o(-30, -16)].map((v) => [...v]), HIDE_DARK); // tail stub
  for (let i = 0; i < 5; i++) p.line(...o(-12 + i * 5, -24), ...o(-13 + i * 5, -12), '#3a1a14', 1);
  // Neck
  p.line(...o(14, -20), ...o(20, -18), HIDE.base, 7);
  // Glowing rift seam along the flank
  p.line(...o(-14, -16), ...o(10, -15), glow, 1);
  // Near legs
  leg(p, o(-14, -12), o(-20, -6), o(-22 - s, -1), HIDE.base);
  leg(p, o(2, -12), o(6, -6), o(5 + s, -1), HIDE.base);
  leg(p, o(14, -12), o(19, -6), o(22 - s, -1), HIDE.base);
  return p.outline(PAL.outline);
}

/** Head with the split jaw. Broken: the lower jaw hangs cracked and loose. */
export function drawRiftHead(broken: boolean, enraged = false): PixelArt {
  const p = new PixelArt(26, 20);
  const eye = enraged ? PAL.magenta : PAL.amber;
  p.ellipse(10, 8, 8, 6, HIDE);
  p.poly([[14, 5], [25, 8], [16, 11]], HIDE); // snout
  if (!broken) {
    // Split jaw: two hinged halves with fangs
    p.poly([[12, 11], [24, 12], [14, 16]], HIDE_DARK);
    for (const x of [15, 18, 21]) p.line(x, 11, x, 13, BONE, 1);
    p.line(16, 9, 23, 9, BONE, 1);
  } else {
    p.poly([[11, 12], [20, 17], [13, 18]], HIDE_DARK);
    p.set(16, 15, BONE).set(18, 16, PAL.lime).set(13, 13, PAL.lime);
  }
  p.rect(8, 5, 3, 2, eye).set(12, 6, eye);
  p.poly([[4, 3], [2, -1 + 1], [7, 3]], HIDE_DARK); // ear
  return p.outline(PAL.outline);
}

/** Dorsal quill crest. Broken: snapped stubs. */
export function drawRiftQuills(broken: boolean): PixelArt {
  const p = new PixelArt(30, 16);
  if (!broken) {
    for (let i = 0; i < 6; i++) {
      const x = 3 + i * 4.5, h = 9 + (i % 2) * 4;
      p.poly([[x, 15], [x + 2, 15 - h], [x + 4, 15]], { light: BONE, base: '#b8a070', dark: '#6a5030' });
      p.set(x + 2, 15 - h, PAL.amber);
    }
  } else {
    for (let i = 0; i < 6; i++) p.rect(3 + i * 4.5, 12, 3, 3, '#6a5030');
    p.set(8, 12, PAL.lime).set(17, 12, PAL.lime);
  }
  return p.outline(PAL.outline);
}

/** Heavy hind haunch muscle. Broken: torn, with exposed sinew. */
export function drawRiftHaunch(broken: boolean): PixelArt {
  const p = new PixelArt(20, 18);
  p.ellipse(10, 8, 8, 7, broken ? HIDE_DARK : HIDE);
  if (!broken) p.line(5, 5, 14, 11, HIDE.light, 1);
  else p.line(5, 6, 15, 10, '#ff8a8a', 1).line(6, 9, 13, 13, '#ff8a8a', 1).set(10, 8, PAL.lime);
  p.line(10, 14, 10, 17, broken ? HIDE_DARK.base : HIDE.base, 3);
  return p.outline(PAL.outline);
}

/** Riftling: a small pack member, a cut-down Rifthound. Origin at the feet, facing right. */
export const RL_W = 30;
export const RL_H = 20;
export function drawRiftling(frame: number): PixelArt {
  const p = new PixelArt(RL_W, RL_H);
  const s = frame === 1 ? 2 : 0;
  p.line(8, 13, 6 - s, 19, '#2a120e', 2).line(19, 13, 21 + s, 19, '#2a120e', 2);
  p.ellipse(14, 11, 9, 4, HIDE);
  p.poly([[5, 10], [0, 7], [3, 13]], HIDE_DARK);
  p.ellipse(24, 9, 4, 3, HIDE);
  p.poly([[26, 8], [29, 10], [26, 11]], HIDE_DARK);
  p.set(24, 8, PAL.amber);
  for (const x of [11, 14, 17]) p.set(x, 6, BONE);
  p.line(9, 12, 6 + s, 19, HIDE.base, 2).line(17, 12, 19 - s, 19, HIDE.base, 2);
  return p.outline(PAL.outline);
}

/** A quill in flight. */
export function drawRiftQuillShot(): PixelArt {
  const p = new PixelArt(10, 3);
  p.line(0, 1, 7, 1, BONE, 1).set(8, 1, PAL.amber).set(9, 1, '#ffffff');
  p.set(0, 0, '#6a5030').set(0, 2, '#6a5030');
  return p;
}
