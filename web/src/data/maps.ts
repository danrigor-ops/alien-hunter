import { T, TILE, SOLID_TILES } from '../gfx/art/tiles';
import { noise } from '../gfx/pixel';

export interface Prop {
  key: string;
  x: number; // pixel, bottom-centre
  y: number;
  /** Collision box relative to the bottom-centre, if solid. */
  body?: { w: number; h: number };
  glow?: string;
  label?: string;
  id?: string;
}

export interface MapDef {
  w: number;
  h: number;
  tiles: number[][];
  spawn: { x: number; y: number };
  props: Prop[];
  points: Record<string, { x: number; y: number }>;
}

const px = (t: number) => t * TILE + TILE / 2;

function blank(w: number, h: number, fill: number): number[][] {
  return Array.from({ length: h }, () => Array(w).fill(fill));
}

/** Converts wall tops that have open floor below into front faces (three-quarter view). */
function resolveFaces(tiles: number[][], face: number, neonEvery = 0): void {
  const h = tiles.length, w = tiles[0].length;
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w; x++) {
      if (tiles[y][x] !== T.WALL_TOP) continue;
      const below = tiles[y + 1][x];
      if (!SOLID_TILES.includes(below as any)) {
        tiles[y][x] = neonEvery && x % neonEvery === 3 ? T.WALL_FACE_NEON : face;
      }
    }
  }
}

export function ghostRailMap(): MapDef {
  const W = 64, H = 38;
  const t = blank(W, H, T.FLOOR);
  const set = (x: number, y: number, v: number) => { if (x >= 0 && y >= 0 && x < W && y < H) t[y][x] = v; };
  const fill = (x0: number, y0: number, x1: number, y1: number, v: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, v);
  };
  // Outer walls
  fill(0, 0, W - 1, 2, T.WALL_TOP);
  fill(0, H - 3, W - 1, H - 1, T.WALL_TOP);
  fill(0, 0, 1, H - 1, T.WALL_TOP);
  fill(W - 2, 0, W - 1, H - 1, T.WALL_TOP);
  // North platform edge, twin tracks, south platform edge
  fill(2, 9, W - 3, 9, T.HAZARD);
  fill(2, 10, W - 3, 14, T.GRATE);
  fill(2, 11, W - 3, 11, T.RAIL);
  fill(2, 13, W - 3, 13, T.RAIL);
  fill(2, 15, W - 3, 15, T.HAZARD);
  // Ticket booth and maintenance blocks
  fill(20, 20, 24, 22, T.WALL_TOP);
  fill(40, 4, 43, 6, T.WALL_TOP);
  fill(56, 27, 61, 30, T.WALL_TOP);
  // Crates
  for (const [x, y] of [[8, 20], [9, 20], [8, 21], [30, 28], [31, 28], [44, 21], [14, 31], [52, 32], [53, 32], [36, 6], [26, 5], [47, 17]]) set(x, y, T.CRATE);
  // Pillars on the north platform
  const pillars: [number, number][] = [];
  for (const x of [10, 20, 30, 50]) { set(x, 6, T.PILLAR); pillars.push([x, 6]); }
  for (const x of [12, 34]) { set(x, 25, T.PILLAR); pillars.push([x, 25]); }
  // Puddles
  for (let y = 16; y < H - 3; y++) for (let x = 2; x < W - 2; x++)
    if (t[y][x] === T.FLOOR && noise(x, y, 77) > 0.94) t[y][x] = T.PUDDLE;
  for (let y = 3; y < 9; y++) for (let x = 2; x < W - 2; x++)
    if (t[y][x] === T.FLOOR && noise(x, y, 78) > 0.95) t[y][x] = T.PUDDLE;
  resolveFaces(t, T.WALL_FACE, 9);

  const props: Prop[] = [
    ...pillars.map(([x, y]) => ({ key: 'pillar', x: px(x), y: y * TILE + TILE })),
    { key: 'train', x: px(8), y: 14 * TILE + 4, body: { w: 116, h: 22 } },
    { key: 'lamp', x: px(6), y: px(26), glow: '#fff2c0' },
    { key: 'lamp', x: px(28), y: px(33), glow: '#fff2c0' },
    { key: 'lamp', x: px(46), y: px(33), glow: '#fff2c0' },
    { key: 'lamp', x: px(58), y: px(18), glow: '#fff2c0' },
    { key: 'sign-cyan', x: px(16), y: 2 * TILE + 12, glow: '#3ff0ff', label: 'GHOST RAIL' },
    { key: 'sign-magenta', x: px(35), y: 2 * TILE + 12, glow: '#ff4fd8', label: 'LINE 9' },
    { key: 'sign-amber', x: px(52), y: 2 * TILE + 12, glow: '#ffb03b', label: 'NO ENTRY' },
  ];
  return {
    w: W, h: H, tiles: t, props,
    spawn: { x: px(5), y: px(29) },
    points: {
      track1: { x: px(15), y: px(22) },
      track2: { x: px(33), y: px(18) },
      lair: { x: px(46), y: px(26) },
      // Places the Hexstalker breaks off to when wounded.
      retreat1: { x: px(56), y: px(6) },
      retreat2: { x: px(6), y: px(5) },
      retreat3: { x: px(26), y: px(31) },
    },
  };
}

/**
 * Nexus District hub (M10.4): the six facilities from the blueprint around one plaza.
 * North wall, left to right: Hunter Guild (board and clerk), Ghost Rail gate, Bioforge.
 * West: Hunter Quarters. East: Augment Clinic. South: Supply Market, Xenobiology Institute.
 */
export function hubMap(): MapDef {
  const W = 48, H = 28;
  const t = blank(W, H, T.HUB_FLOOR);
  const fill = (x0: number, y0: number, x1: number, y1: number, v: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) t[y][x] = v;
  };
  fill(0, 0, W - 1, 3, T.WALL_TOP);
  fill(0, H - 2, W - 1, H - 1, T.WALL_TOP);
  fill(0, 0, 1, H - 1, T.WALL_TOP);
  fill(W - 2, 0, W - 1, H - 1, T.WALL_TOP);
  fill(17, 11, 30, 17, T.HUB_RUG);
  resolveFaces(t, T.HUB_WALL_FACE);
  return {
    w: W, h: H, tiles: t,
    spawn: { x: px(24), y: px(14) },
    props: [
      { key: 'board', x: px(8), y: 6 * TILE, body: { w: 44, h: 10 }, id: 'board', glow: '#ffb03b' },
      { key: 'counter', x: px(14), y: 7 * TILE + 6, body: { w: 62, h: 10 } },
      { key: 'gate', x: px(24), y: 4 * TILE, id: 'gate', glow: '#3ff0ff' },
      { key: 'forge', x: px(38), y: 6 * TILE + 4, body: { w: 52, h: 12 }, id: 'forge', glow: '#ff6a2a' },
      { key: 'quarters', x: px(4), y: 15 * TILE, body: { w: 36, h: 10 }, id: 'quarters', glow: '#ffb03b' },
      { key: 'clinic', x: px(43), y: 15 * TILE, body: { w: 40, h: 10 }, id: 'clinic', glow: '#9dff5c' },
      { key: 'kiosk', x: px(10), y: 24 * TILE, body: { w: 36, h: 10 }, id: 'kiosk', glow: '#ff4fd8' },
      { key: 'institute', x: px(37), y: 24 * TILE, body: { w: 40, h: 10 }, id: 'institute', glow: '#3ff0ff' },
      { key: 'sign-amber', x: px(8), y: 1 * TILE + 10, glow: '#ffb03b', label: 'HUNTER GUILD' },
      { key: 'sign-cyan', x: px(24), y: 1 * TILE + 10, glow: '#3ff0ff', label: 'NEXUS DISTRICT' },
      { key: 'sign-amber', x: px(38), y: 1 * TILE + 10, glow: '#ff6a2a', label: 'BIOFORGE' },
      { key: 'lamp', x: px(3), y: px(9), glow: '#fff2c0' },
      { key: 'lamp', x: px(44), y: px(9), glow: '#fff2c0' },
      { key: 'lamp', x: px(24), y: px(24), glow: '#fff2c0' },
    ],
    points: {
      board: { x: px(8), y: 6 * TILE + 14 },
      forge: { x: px(38), y: 6 * TILE + 18 },
      gate: { x: px(24), y: 4 * TILE + 16 },
      quarters: { x: px(5) + 8, y: 15 * TILE + 12 },
      clinic: { x: px(42) - 8, y: 15 * TILE + 12 },
      kiosk: { x: px(10), y: 24 * TILE + 14 },
      institute: { x: px(37), y: 24 * TILE + 14 },
      clerk: { x: px(14), y: 6 * TILE + 4 },
      npcA: { x: px(30), y: px(15) },
      npcB: { x: px(19), y: px(19) },
      // Story cast (M12.1); Mara Voss stands at the clerk's desk.
      jax: { x: px(30), y: 6 * TILE + 10 },
      sera: { x: px(33), y: 23 * TILE + 10 },
      nyx: { x: px(8), y: 17 * TILE + 10 },
    },
  };
}
