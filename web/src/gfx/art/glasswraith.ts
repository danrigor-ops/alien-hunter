import { PixelArt, type Shade } from '../pixel';
import { PAL } from '../palette';

/**
 * Glasswraith (Veilborn): a tall floating figure of living glass, side-on facing right.
 * PLACEHOLDER ART, code-drawn until approved sprites are uploaded.
 * Origin is the point on the ground it hovers over. Prism, fins and shroud are
 * separate overlays so each can break on its own.
 */
export const GW_W = 40;
export const GW_H = 60;
export const GW_ORIGIN = { x: 20, y: 60 };
/** Overlay centres in ground-origin space (facing right), before the hover bob. */
export const GW_PRISM = { x: 2, y: -40 };
export const GW_FINS = { x: -12, y: -50 };
export const GW_SHROUD = { x: -2, y: -16 };
/** How high it floats above its shadow. */
export const GW_HOVER = 8;

const GLASS: Shade = { light: '#e8fbff', base: '#9fd8e8', dark: '#4a7a98', hi: '#ffffff' };
const GLASS_DARK: Shade = { light: '#6aa0b8', base: '#3a6080', dark: '#1e3048' };

function o(x: number, y: number): [number, number] {
  return [GW_ORIGIN.x + x, GW_ORIGIN.y + y];
}

/** Torso and head. Frame 0/1 shimmer the facets. */
export function drawWraithBody(frame: number, enraged = false): PixelArt {
  const p = new PixelArt(GW_W, GW_H);
  const glow = enraged ? PAL.magenta : PAL.cyan;
  // Tall faceted torso
  p.poly([o(-8, -26), o(-6, -48), o(0, -54), o(8, -48), o(10, -28), o(2, -20)].map((v) => [...v]), GLASS);
  p.line(...o(0, -52), ...o(1, -22), GLASS.dark, 1);
  // Arms: long glass blades held low
  p.line(...o(6, -44), ...o(16, -30), GLASS.base, 2).line(...o(16, -30), ...o(18, -22), GLASS.light, 1);
  p.line(...o(-5, -44), ...o(-12, -32), GLASS_DARK.base, 2);
  // Head: a narrow lens
  p.ellipse(...o(4, -56), 4, 5, GLASS);
  p.rect(...o(5, -57), 3, 2, glow);
  // Facet glints shift between frames
  const gl = frame === 0 ? [[-3, -40], [5, -34]] : [[3, -46], [-2, -30]];
  for (const [x, y] of gl) p.set(...o(x, y), '#ffffff');
  return p.outline(PAL.outline);
}

/** Heart prism in the chest. Broken: a dark cracked socket. */
export function drawWraithPrism(broken: boolean, enraged = false): PixelArt {
  const p = new PixelArt(14, 16);
  if (!broken) {
    const c = enraged ? { light: '#ffd6f6', base: PAL.magenta, dark: PAL.magentaDim, hi: '#ffffff' } : { light: '#d8ffff', base: PAL.cyan, dark: PAL.cyanDim, hi: '#ffffff' };
    p.poly([[7, 1], [13, 8], [7, 15], [1, 8]], c);
    p.line(7, 2, 7, 14, '#ffffff', 1);
  } else {
    p.poly([[7, 3], [11, 8], [7, 13], [3, 8]], '#1e3048');
    p.line(5, 6, 9, 11, '#9fd8e8', 1).line(9, 5, 6, 9, '#9fd8e8', 1);
  }
  return p.outline(PAL.outline);
}

/** Two fan-shaped mirror fins behind the head. Broken: jagged stubs. */
export function drawWraithFins(broken: boolean): PixelArt {
  const p = new PixelArt(26, 26);
  const mirror: Shade = { light: '#ffffff', base: '#c8d8f0', dark: '#6a7aa0', hi: '#ffffff' };
  if (!broken) {
    p.poly([[20, 22], [2, 4], [8, 1], [22, 16]], mirror);
    p.poly([[22, 24], [6, 14], [10, 9], [24, 20]], { light: '#e0e8ff', base: '#8a9ac0', dark: '#4a5a80' });
    p.line(5, 4, 19, 18, PAL.violet, 1);
  } else {
    p.poly([[20, 22], [13, 14], [16, 11], [22, 17]], '#6a7aa0');
    p.poly([[22, 24], [16, 19], [19, 16], [24, 21]], '#4a5a80');
  }
  return p.outline(PAL.outline);
}

/** The trailing veil below the torso. Broken: torn rags. */
export function drawWraithShroud(frame: number, broken: boolean): PixelArt {
  const p = new PixelArt(26, 24);
  const silk: Shade = { light: '#e8e0ff', base: '#a090d8', dark: '#5a4a90' };
  if (!broken) {
    const w = frame === 0 ? 0 : 2;
    p.poly([[5, 0], [21, 0], [24 - w, 14], [20, 23], [14, 18], [9, 23 - w], [2, 15]], silk);
    p.line(9, 2, 8, 20, silk.dark, 1).line(16, 2, 17, 19, silk.dark, 1);
  } else {
    p.poly([[6, 0], [20, 0], [18, 6], [14, 4], [11, 8], [8, 5]], silk);
  }
  return p.outline(PAL.outline);
}

/** Small glass shard thrown in the shard ring. */
export function drawWraithShard(): PixelArt {
  const p = new PixelArt(6, 6);
  p.poly([[3, 0], [6, 3], [3, 6], [0, 3]], GLASS);
  return p;
}
