import { PixelArt, type Shade } from '../pixel';
import { PAL } from '../palette';

/**
 * Hexstalker: a tall bio-mechanical mantis (Synthera). Drawn side-on facing right.
 * The body canvas has its feet origin at BODY_ORIGIN; crest and blade arm are
 * separate sprites so they can animate, break and be swapped independently.
 */
export const BODY_W = 150;
export const BODY_H = 118;
export const BODY_ORIGIN = { x: 70, y: 112 };
/** Attachment points in feet-origin space (facing right). */
export const CREST_ANCHOR = { x: 23, y: -65 };
export const BLADE_PIVOT = { x: 22, y: -50 };
export const BLADE_TEX_PIVOT = { x: 6, y: 10 };
/** The far (left) scythe rests raised, so it reads as a separate target above the near one. */
export const FAR_BLADE_REST = -0.6;
/** Rear plating overlay: centre in feet-origin space and texture size. */
export const PLATING_ANCHOR = { x: -38, y: -34 };
export const PLATING_W = 30;
export const PLATING_H = 24;

/**
 * Final art (Dennis, 2026-10-24, second sheet): 500x256 frames drawn at twice game resolution, shown at
 * HX_ART_SCALE. Feet origin at HX_ART_ORIGIN in frame pixels. The code-drawn parts below stay hidden;
 * they are the fallback look.
 */
export const HX_ART_FRAME = { w: 500, h: 256 };
export const HX_ART_SCALE = 0.5;
export const HX_ART_ORIGIN = { x: 250, y: 246 };
export const HX_FRAMES = {
  idle: 0, walkA: 1, walkB: 2, sweep: 3, chop: 4, lunge: 5, screech: 6, cloak: 7, crestBreak: 8,
  scytheRGone: 9, scytheLGone: 10, platingBroken: 11, shocked: 12, captured: 13, dead: 14,
} as const;
const span = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
/**
 * Dennis's animation strips (2026-10-25), packed after the 15 sheet frames above in one trimmed atlas.
 * Sequences play across a move's wind-up or active time; loops step on a timer.
 */
export const HX_ANIMS = {
  idle: span(15, 23),
  walk: span(24, 32),
  sweepWindup: [33, 34], sweep: [36, 37],
  chopWindup: [35], chop: [38, 39],
  pulse: [40, 41],
  spin: [42], lunge: [44, 45, 46],
  stagger: [49, 50],
  severReact: [52], crestReact: [53],
  bothSevered: [59, 60, 61],
  oneSevered: [73],
  fall: [62, 63, 64],
} as const;
export const HX_ANIM_MS = { idle: 150, walk: 110, stumps: 220 } as const;

const CHITIN: Shade = { light: '#5fa3a8', base: '#2f5566', dark: '#1b2b3a', hi: '#bfeff0' };
const CHITIN_DARK: Shade = { light: '#2f5566', base: '#1e3644', dark: '#111c26' };
const CHROME = '#a9c6cc';
const GLOW = PAL.lime;

function o(x: number, y: number): [number, number] {
  return [BODY_ORIGIN.x + x, BODY_ORIGIN.y + y];
}

function leg(p: PixelArt, a: [number, number], knee: [number, number], foot: [number, number], c: string, joint: string) {
  p.line(a[0], a[1], knee[0], knee[1], c, 3);
  p.line(knee[0], knee[1], foot[0], foot[1], c, 2);
  p.set(knee[0], knee[1], joint);
  p.rect(foot[0] - 1, foot[1] - 1, 3, 1, c);
}

export function drawHexBody(frame: number, enraged = false): PixelArt {
  const p = new PixelArt(BODY_W, BODY_H);
  const s = frame === 1 ? 3 : frame === 2 ? -3 : 0;
  const glow = enraged ? PAL.magenta : GLOW;
  // Far legs (behind body)
  leg(p, o(-18, -22), o(-34, -36), o(-44 - s, 0), '#132029', '#2f5566');
  leg(p, o(-4, -24), o(4, -40), o(12 + s, 0), '#132029', '#2f5566');
  leg(p, o(8, -30), o(24, -44), o(36 - s, 0), '#132029', '#2f5566');
  // Abdomen: segmented, tapering tail
  p.ellipse(...o(-26, -32), 30, 15, CHITIN);
  p.poly([o(-50, -36), o(-62, -42), o(-56, -30)].map((v) => [...v]), CHITIN_DARK);
  for (let i = 0; i < 5; i++) {
    const x = -46 + i * 9;
    p.line(...o(x, -44), ...o(x - 2, -20), '#16242e', 1);
    p.set(...o(x + 3, -42), glow);
  }
  p.rect(...o(-40, -45), 26, 1, '#8fd3d8');
  // Hexagonal plating that gives the species its name
  for (const [hx, hy] of [[-38, -36], [-28, -40], [-18, -34], [-30, -28], [-44, -28]]) {
    const [cx, cy] = o(hx, hy);
    p.poly([[cx - 3, cy], [cx - 1, cy - 3], [cx + 2, cy - 3], [cx + 4, cy], [cx + 2, cy + 3], [cx - 1, cy + 3]], '#3f7280');
    p.poly([[cx - 2, cy], [cx - 1, cy - 2], [cx + 2, cy - 2], [cx + 3, cy], [cx + 2, cy + 2], [cx - 1, cy + 2]], CHITIN.base);
  }
  // Thorax neck rising to the head
  p.line(...o(-2, -34), ...o(20, -58), CHITIN.dark, 12);
  p.line(...o(-2, -36), ...o(20, -60), CHITIN.base, 9);
  p.line(...o(0, -40), ...o(18, -62), CHITIN.light, 2);
  // Chrome collar rings (machine assimilation)
  p.ellipse(...o(8, -46), 6, 3, CHROME).ellipse(...o(14, -52), 5, 2.5, CHROME);
  p.set(...o(8, -46), '#ffffff');
  // Head
  p.ellipse(...o(27, -62), 10, 7.5, CHITIN);
  p.poly([o(32, -58), o(40, -52), o(35, -50), o(30, -55)].map((v) => [...v]), CHITIN_DARK);
  p.poly([o(31, -56), o(36, -48), o(33, -48)].map((v) => [...v]), CHROME);
  // Compound eye
  p.ellipse(...o(31, -64), 3.5, 3, glow);
  p.set(...o(30, -65), '#ffffff');
  // Near legs (in front)
  leg(p, o(-22, -20), o(-38, -32), o(-50 + s, 0), CHITIN.base, CHROME);
  leg(p, o(-8, -22), o(-2, -38), o(4 - s, 0), CHITIN.base, CHROME);
  leg(p, o(4, -28), o(18, -40), o(28 + s, 0), CHITIN.base, CHROME);
  p.outline(PAL.outline);
  return p;
}

export function drawCrest(broken: boolean, enraged = false): PixelArt {
  const p = new PixelArt(30, 30);
  const eye = enraged ? PAL.magenta : GLOW;
  if (!broken) {
    // Fan-shaped optical membrane with glowing lenses on ribs.
    const mem: Shade = { light: '#7ff8ea', base: '#3fd6c8', dark: '#1a7a78', hi: '#e0fffb' };
    p.poly([[15, 29], [2, 10], [6, 3], [15, 1], [24, 3], [28, 10]], mem);
    for (const [x, y] of [[5, 9], [10, 4], [15, 2], [20, 4], [25, 9]]) p.line(15, 28, x, y, '#1b4a50', 1);
    for (const [x, y] of [[6, 10], [11, 5], [15, 4], [20, 5], [24, 10]]) p.rect(x - 1, y, 2, 2, eye);
    p.rect(13, 26, 5, 4, CHITIN.base);
  } else {
    // Cracked stump of the crest, leaking.
    p.poly([[15, 29], [7, 18], [10, 14], [13, 17], [16, 12], [19, 17], [23, 15], [24, 21]], { light: '#2f6a66', base: '#1e4a48', dark: '#0e2826' });
    p.line(11, 17, 15, 26, '#0b1416', 1).line(19, 17, 17, 24, '#0b1416', 1);
    p.rect(13, 26, 5, 4, CHITIN.base);
    p.set(16, 12, GLOW).set(12, 22, GLOW).set(20, 20, GLOW).set(21, 21, GLOW);
  }
  return p.outline(PAL.outline);
}

/** Blade arm: coxa, scythe femur and hooked tip. Pivot at BLADE_TEX_PIVOT. */
export function drawBlade(far: boolean): PixelArt {
  const p = new PixelArt(62, 46);
  const sh: Shade = far ? CHITIN_DARK : CHITIN;
  const edge = far ? '#7a8a90' : '#e8f4f6';
  const [px, py] = [BLADE_TEX_PIVOT.x, BLADE_TEX_PIVOT.y];
  p.line(px, py, 16, 28, sh.dark, 7);
  p.line(px, py, 16, 28, sh.base, 5);
  p.ellipse(16, 28, 3.5, 3.5, far ? '#55666c' : CHROME);
  // Scythe femur with inner serrations
  p.poly([[14, 26], [44, 6], [50, 6], [48, 12], [18, 32]], sh);
  p.line(17, 30, 46, 11, edge, 1);
  for (let i = 0; i < 6; i++) p.set(20 + i * 5, 31 - i * 3.4, edge).set(21 + i * 5, 32 - i * 3.4, edge);
  // Hooked tibia
  p.poly([[46, 6], [56, 10], [60, 22], [55, 14], [47, 11]], sh);
  p.line(55, 13, 59, 21, edge, 1);
  if (!far) p.set(30, 20, GLOW).set(38, 14, GLOW);
  return p.outline(PAL.outline);
}

export function drawBladeStump(far = false): PixelArt {
  const p = new PixelArt(62, 46);
  const [px, py] = [BLADE_TEX_PIVOT.x, BLADE_TEX_PIVOT.y];
  const sh: Shade = far ? CHITIN_DARK : CHITIN;
  p.line(px, py, 13, 22, sh.dark, 7);
  p.line(px, py, 13, 22, sh.base, 5);
  p.poly([[10, 20], [16, 21], [15, 25], [13, 23], [11, 26]], '#2f6a66');
  p.set(13, 26, GLOW).set(13, 27, GLOW).set(12, 29, GLOW);
  return p.outline(PAL.outline);
}

/** The severed blade lying on the ground as a trophy. */
export function drawSeveredBlade(far = false): PixelArt {
  const p = new PixelArt(48, 20);
  const sh: Shade = far ? CHITIN_DARK : CHITIN;
  p.poly([[2, 14], [34, 4], [40, 4], [38, 9], [6, 18]], sh);
  p.poly([[36, 4], [44, 7], [47, 16], [42, 10], [37, 8]], sh);
  p.line(5, 16, 36, 7, '#e8f4f6', 1);
  p.set(2, 15, GLOW).set(1, 16, GLOW);
  return p.outline(PAL.outline);
}

/**
 * Rear plating over the abdomen: three overlapping hex plates. Broken, it shows
 * the pulsing neural cluster underneath (the exposed weak zone).
 */
export function drawPlating(broken: boolean): PixelArt {
  const p = new PixelArt(PLATING_W, PLATING_H);
  const plate: Shade = { light: '#7fb8bc', base: '#3f7280', dark: '#1e3644', hi: '#d8fbfc' };
  const hex = (cx: number, cy: number, r: number, sh: Shade | string) =>
    p.poly([[cx - r, cy], [cx - r / 2, cy - r], [cx + r / 2, cy - r], [cx + r, cy], [cx + r / 2, cy + r], [cx - r / 2, cy + r]], sh);
  if (!broken) {
    hex(9, 12, 7, plate);
    hex(20, 10, 7, plate);
    hex(15, 17, 6, plate);
    for (const [x, y] of [[9, 12], [20, 10], [15, 17]]) p.set(x, y, GLOW);
    p.line(4, 6, 25, 4, '#d8fbfc', 1);
  } else {
    // Torn plate edges around a glowing knot of neural tissue.
    hex(15, 12, 9, { light: '#2f5566', base: '#1e3644', dark: '#111c26' });
    p.ellipse(15, 12, 6, 5, { light: '#ff9be8', base: '#ff4fd8', dark: '#8a1f78', hi: '#ffffff' });
    for (const [x, y] of [[11, 10], [18, 9], [14, 15], [19, 14]]) p.set(x, y, '#ffffff');
    p.line(4, 4, 8, 9, '#3f7280', 2).line(26, 5, 22, 9, '#3f7280', 2).line(6, 20, 10, 16, '#3f7280', 2);
  }
  return p.outline(PAL.outline);
}
