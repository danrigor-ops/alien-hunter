import type Phaser from 'phaser';
import { PAL } from '../palette';

/**
 * Dennis's hunter (final art, 2026-10-25): 117 frames cut from his side and front/back sheets by
 * scripts/cut-hunter-sheets.py, drawn at twice game resolution and shown at HUNTER_ART_SCALE.
 * Every frame shares one cell; the feet sit on HUNTER_ART_ORIGIN.
 */
export const HUNTER_ART_CELL = { w: 112, h: 108 };
export const HUNTER_ART_ORIGIN = { x: 56, y: 104 };
export const HUNTER_ART_SCALE = 0.5;
export const HUNTER_ART_KEY = 'hunter-art';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** Frame lists per animation. Side frames face right and flip for left. */
export const HUNTER_ANIMS = {
  downIdle: range(73, 83),
  downWalk: range(84, 94),
  upIdle: range(95, 105),
  upWalk: range(106, 116),
  sideIdle: range(0, 6),
  sideRun: range(21, 26),
  /** Melee: wind-up, then one strike per combo step, then the follow-through. */
  meleeWindup: [48],
  meleeStrikes: [49, 51, 52],
  meleeFollow: [50],
  /** Ranged: crouch into aim, the shot with its flash, then hold. */
  aim: [31, 32, 33],
  fire: [34, 35, 36, 37],
  aimHold: [38],
  roll: range(39, 47),
  hurt: [56, 57, 58],
  fall: [58, 62, 63],
  lying: [68],
} as const;

/** Frame-to-frame time for the looping animations, in ms. */
export const HUNTER_ANIM_MS = { idleFront: 230, idleSide: 260, walkFront: 85, run: 100 } as const;

/**
 * The sheet with its cyan glow (visor, armour lights, slash arcs, muzzle flash) recoloured to `accent`.
 * Built once per colour from the loaded base sheet; cyan returns the base sheet itself.
 */
export function hunterArtKey(scene: Phaser.Scene, accent: string): string {
  if (accent.toLowerCase() === PAL.cyan.toLowerCase()) return HUNTER_ART_KEY;
  const key = `${HUNTER_ART_KEY}-${accent.replace('#', '')}`;
  if (scene.textures.exists(key)) return key;
  const base = scene.textures.get(HUNTER_ART_KEY);
  const src = base.getSourceImage() as HTMLImageElement;
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const tr = parseInt(accent.slice(1, 3), 16), tg = parseInt(accent.slice(3, 5), 16), tb = parseInt(accent.slice(5, 7), 16);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    // Cyan-ish glow: blue and green well above red.
    if (b > 110 && g > 90 && b - r > 60 && g - r > 40) {
      const lum = Math.max(g, b) / 255;
      const white = Math.max(0, Math.min(1, (r - 90) / 120)); // hot cores stay near white
      d[i] = Math.round(tr * lum * (1 - white) + 255 * white * lum);
      d[i + 1] = Math.round(tg * lum * (1 - white) + 255 * white * lum);
      d[i + 2] = Math.round(tb * lum * (1 - white) + 255 * white * lum);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = scene.textures.addCanvas(key, c)!;
  const cols = Math.floor(c.width / HUNTER_ART_CELL.w), rows = Math.floor(c.height / HUNTER_ART_CELL.h);
  for (let k = 0; k < cols * rows; k++) {
    tex.add(k, 0, (k % cols) * HUNTER_ART_CELL.w, Math.floor(k / cols) * HUNTER_ART_CELL.h, HUNTER_ART_CELL.w, HUNTER_ART_CELL.h);
  }
  return key;
}
