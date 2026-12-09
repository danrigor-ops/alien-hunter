import { PixelArt, type Shade } from '../pixel';
import { PAL } from '../palette';

/**
 * Guttermaw (Broodkin): a huge, low sewer maw with a grinder jaw and spade claws, side-on facing
 * right. PLACEHOLDER ART, code-drawn until approved sprites are uploaded.
 * Body canvas has its feet origin at GM_ORIGIN; jaw, bellow sac, claws and hide are separate
 * overlays so each can break on its own.
 */
export const GM_W = 116;
export const GM_H = 64;
export const GM_ORIGIN = { x: 56, y: 62 };
/** Overlay centres in feet-origin space (facing right). */
export const GM_JAW = { x: 36, y: -22 };
export const GM_SAC = { x: 20, y: -11 };
export const GM_CLAWS = { x: 12, y: -6 };
export const GM_HIDE = { x: -16, y: -38 };

const SKIN: Shade = { light: '#a08a7a', base: '#6a5448', dark: '#3a2a24', hi: '#d0bca8' };
const SKIN_DARK: Shade = { light: '#6a5448', base: '#4a3830', dark: '#241812' };
const PLATE: Shade = { light: '#8a9a7a', base: '#56664a', dark: '#2a3424', hi: '#c0d0a8' };
const TOOTH: Shade = { light: '#fff6e0', base: '#e8dcc0', dark: '#8a7a60' };

function o(x: number, y: number): [number, number] {
  return [GM_ORIGIN.x + x, GM_ORIGIN.y + y];
}

/** The long, low body and tail. Frame 0/1 heave. */
export function drawMawBody(frame: number, enraged = false): PixelArt {
  const p = new PixelArt(GM_W, GM_H);
  const h = frame === 1 ? 1 : 0;
  const glow = enraged ? PAL.magenta : PAL.amber;
  // Far legs
  p.line(...o(-26, -10), ...o(-30, -1), '#241812', 6);
  p.line(...o(4, -10), ...o(2, -1), '#241812', 6);
  // Tail tapering back
  p.poly([o(-30, -30), o(-56, -18), o(-54, -12), o(-28, -14)].map((v) => [...v]), SKIN_DARK);
  // Torso: a long barrel
  p.ellipse(...o(-4, -24 - h), 36, 18 + h, SKIN);
  p.ellipse(...o(-4, -14), 30, 6, SKIN.light);
  // Head mass behind the jaw
  p.ellipse(...o(26, -28), 14, 14, SKIN);
  // Pits along the flank (vibration sensors)
  for (const [x, y] of [[-24, -26], [-12, -30], [0, -28], [12, -32], [24, -36]]) {
    p.ellipse(...o(x, y - h), 2, 1.5, '#241812');
    p.set(...o(x, y - h), glow);
  }
  // Near legs
  p.line(...o(-22, -10), ...o(-26, -1), SKIN.base, 7);
  p.rect(...o(-31, -1), 10, 1, '#241812');
  return p.outline(PAL.outline);
}

/** Grinder jaw. Open 0-2 for chomps and charges. Broken: shattered teeth, the gullet showing. */
export function drawMawJaw(broken: boolean, open = 0, enraged = false): PixelArt {
  const p = new PixelArt(34, 30);
  const gape = open * 3;
  if (!broken) {
    // Upper jaw
    p.poly([[0, 4], [30, 6 - gape], [33, 12 - gape], [2, 14]], SKIN);
    // Lower jaw
    p.poly([[0, 16], [32, 18 + gape], [30, 24 + gape], [2, 24]], SKIN_DARK);
    // Grinder teeth
    for (let x = 6; x < 30; x += 5) {
      p.rect(x, 12 - Math.round(gape * x / 32), 3, 3, TOOTH.base);
      p.rect(x, 16 + Math.round(gape * x / 32), 3, 3, TOOTH.base);
    }
    if (open > 0) p.rect(4, 14, 24, 2 + gape, enraged ? '#8a2a70' : '#5a1a1a');
  } else {
    p.poly([[0, 6], [24, 10], [22, 14], [2, 14]], SKIN);
    p.poly([[0, 18], [22, 20], [18, 26], [2, 24]], SKIN_DARK);
    p.ellipse(10, 16, 7, 3, { light: '#ffc0c8', base: '#e06a80', dark: '#8a2a40' });
    p.rect(8, 13, 2, 2, TOOTH.dark).rect(15, 19, 2, 2, TOOTH.dark);
  }
  return p.outline(PAL.outline);
}

/** Bellow sac under the throat. Swell 0-2 before a bellow. Broken: torn and flat. */
export function drawMawSac(broken: boolean, swell = 0): PixelArt {
  const p = new PixelArt(26, 22);
  if (!broken) {
    p.ellipse(13, 11, 8 + swell * 2, 7 + swell * 1.5, { light: '#f0c8b8', base: '#c08878', dark: '#6a4038' });
    p.line(7, 11, 19, 11, '#6a4038', 1);
    p.set(10, 8, '#ffffff');
  } else {
    p.poly([[5, 8], [21, 8], [18, 15], [8, 15]], { light: '#c08878', base: '#6a4038', dark: '#3a2018' });
    p.line(12, 9, 14, 14, '#241812', 1);
  }
  return p.outline(PAL.outline);
}

/** Spade claws on the near foreleg. Severed: a stump. */
export function drawMawClaws(broken: boolean): PixelArt {
  const p = new PixelArt(28, 22);
  p.line(8, 0, 12, 12, SKIN.base, 7);
  if (!broken) {
    for (const dx of [0, 5, 10]) p.poly([[8 + dx, 13], [13 + dx, 13], [15 + dx, 20], [10 + dx, 21]], TOOTH);
  } else {
    p.ellipse(12, 13, 4, 2, '#241812');
    p.set(12, 14, '#e06a80');
  }
  return p.outline(PAL.outline);
}

/** Mineral hide plates over the back. Broken: cracked and peeled. */
export function drawMawHide(broken: boolean): PixelArt {
  const p = new PixelArt(50, 22);
  if (!broken) {
    for (let i = 0; i < 4; i++) {
      const x = 4 + i * 11;
      p.poly([[x, 20], [x + 2, 6 - (i % 2) * 2], [x + 10, 4 - (i % 2) * 2], [x + 12, 20]], PLATE);
      p.line(x + 6, 7, x + 6, 18, PLATE.dark, 1);
    }
  } else {
    for (const x of [6, 28]) p.poly([[x, 20], [x + 3, 12], [x + 11, 14], [x + 12, 20]], PLATE);
    p.ellipse(24, 16, 8, 3, SKIN_DARK);
  }
  return p.outline(PAL.outline);
}

/** The heaving mound of rubble over it while it burrows. Frame 0/1 shift. */
export function drawMawMound(frame: number): PixelArt {
  const p = new PixelArt(40, 16);
  p.ellipse(20, 11, 18, 5, { light: '#5a5f7a', base: '#3a3e52', dark: '#1a1c2a' });
  for (const [x, y] of frame ? [[8, 7], [18, 5], [30, 8]] : [[12, 6], [24, 5], [32, 9]]) p.rect(x, y, 3, 3, '#7a8090');
  return p.outline(PAL.outline);
}
