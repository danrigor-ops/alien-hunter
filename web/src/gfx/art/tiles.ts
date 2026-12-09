import { PixelArt, noise } from '../pixel';
import { PAL } from '../palette';

export const TILE = 16;
export const T = {
  FLOOR: 0, GRATE: 1, RAIL: 2, HAZARD: 3, WALL_TOP: 4, WALL_FACE: 5, PUDDLE: 6, CRATE: 7,
  PILLAR: 8, HUB_FLOOR: 9, HUB_RUG: 10, VOID: 11, WALL_FACE_NEON: 12, HUB_WALL_FACE: 13,
} as const;
export const TILE_COUNT = 14;
export const SOLID_TILES = [T.WALL_TOP, T.WALL_FACE, T.CRATE, T.PILLAR, T.VOID, T.WALL_FACE_NEON, T.HUB_WALL_FACE];

function concrete(p: PixelArt, ox: number, seed: number, base = PAL.indigo, speck = '#24214a', dark = '#141230') {
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const n = noise(x, y, seed);
      p.set(ox + x, y, n > 0.92 ? speck : n < 0.06 ? dark : base);
    }
  }
}

export function drawTileset(): PixelArt {
  const p = new PixelArt(TILE * TILE_COUNT, TILE);
  const at = (i: number) => i * TILE;

  // Wet concrete floor with seams
  concrete(p, at(T.FLOOR), 1);
  p.rect(at(T.FLOOR), 15, 16, 1, '#141230').rect(at(T.FLOOR) + 15, 0, 1, 16, '#16143a');

  // Metal grate
  concrete(p, at(T.GRATE), 2, '#1c1a3c');
  for (let i = 1; i < 16; i += 3) p.rect(at(T.GRATE) + i, 1, 1, 14, '#0e0c22');
  p.rect(at(T.GRATE), 0, 16, 1, '#2c2a56').rect(at(T.GRATE), 15, 16, 1, '#0e0c22');

  // Rail track: sleepers plus two steel rails (runs horizontally)
  concrete(p, at(T.RAIL), 3, '#171530', '#201d40', '#0d0b20');
  for (let x = 1; x < 16; x += 5) p.rect(at(T.RAIL) + x, 2, 3, 12, '#2a2232');
  p.rect(at(T.RAIL), 4, 16, 2, '#7c7f9a').rect(at(T.RAIL), 4, 16, 1, '#c0c4dc');
  p.rect(at(T.RAIL), 11, 16, 2, '#7c7f9a').rect(at(T.RAIL), 11, 16, 1, '#c0c4dc');

  // Platform edge hazard stripes
  concrete(p, at(T.HAZARD), 4);
  for (let x = 0; x < 16; x++) for (let y = 0; y < 5; y++) p.set(at(T.HAZARD) + x, y, ((x + y) >> 2) % 2 ? PAL.amberDim : '#2a1c10');
  p.rect(at(T.HAZARD), 5, 16, 1, '#0a0918');

  // Wall top (seen from above)
  p.rect(at(T.WALL_TOP), 0, 16, 16, '#24264a');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (noise(x, y, 5) > 0.9) p.set(at(T.WALL_TOP) + x, y, '#2e3158');
  p.rect(at(T.WALL_TOP), 0, 16, 1, '#3a3e6a');

  // Wall face (south-facing side)
  const face = (i: number, light: string | null, base = '#14142c') => {
    p.rect(at(i), 0, 16, 16, base);
    p.rect(at(i), 0, 16, 2, '#3a3e6a').rect(at(i), 2, 16, 1, '#0a0a1c');
    p.rect(at(i), 8, 16, 1, '#1e1e3c').rect(at(i) + 7, 3, 1, 13, '#1e1e3c');
    p.rect(at(i), 14, 16, 2, '#0a0a18');
    if (light) p.rect(at(i) + 2, 5, 3, 1, light).rect(at(i) + 11, 11, 2, 1, light);
  };
  face(T.WALL_FACE, '#1f6f86');
  face(T.WALL_FACE_NEON, PAL.magenta);
  face(T.HUB_WALL_FACE, PAL.amber, '#1e1426');

  // Puddle reflecting neon
  concrete(p, at(T.PUDDLE), 6);
  p.ellipse(at(T.PUDDLE) + 8, 8, 7, 5, '#0c1030');
  p.rect(at(T.PUDDLE) + 4, 6, 6, 1, '#3a2a7a').rect(at(T.PUDDLE) + 6, 9, 5, 1, '#1f6f86').rect(at(T.PUDDLE) + 9, 7, 2, 1, PAL.magentaDim);

  // Crate (solid)
  concrete(p, at(T.CRATE), 7);
  p.rect(at(T.CRATE) + 1, 1, 14, 14, '#3a2c22').rect(at(T.CRATE) + 1, 1, 14, 5, '#5a4632');
  p.rect(at(T.CRATE) + 1, 6, 14, 1, '#1e140e').rect(at(T.CRATE) + 7, 7, 1, 8, '#2a1e16');
  p.rect(at(T.CRATE) + 3, 9, 3, 2, PAL.amber);

  // Pillar base (solid; a tall sprite is drawn over it)
  concrete(p, at(T.PILLAR), 8);
  p.rect(at(T.PILLAR) + 2, 2, 12, 13, '#2c2e50').rect(at(T.PILLAR) + 2, 2, 12, 2, '#4a4e7a');

  // Guild hub floor: polished tiles with a faint neon grid
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
    p.set(at(T.HUB_FLOOR) + x, y, noise(x, y, 9) > 0.93 ? '#2e2650' : '#211b3e');
  p.rect(at(T.HUB_FLOOR), 0, 16, 1, '#2f2858').rect(at(T.HUB_FLOOR), 0, 1, 16, '#2f2858');

  // Rug
  p.rect(at(T.HUB_RUG), 0, 16, 16, '#3a1830');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + y) % 8 === 0) p.set(at(T.HUB_RUG) + x, y, '#5a2448');

  // Void
  p.rect(at(T.VOID), 0, 16, 16, PAL.void);
  return p;
}
