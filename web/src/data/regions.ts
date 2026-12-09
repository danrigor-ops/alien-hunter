import { T, TILE, SOLID_TILES } from '../gfx/art/tiles';
import { noise } from '../gfx/pixel';
import { ghostRailMap, type MapDef, type Prop } from './maps';
import { FLAGS } from '../persistence/save';

/**
 * Regions are networks of authored areas joined by exits (M10). An exit is a gap
 * in an area's outer wall; walking into it loads the area it leads to, arriving
 * at that area's matching exit. All area layouts are placeholder blockouts built
 * from the existing tile kit until Dennis supplies region art.
 */
export type Side = 'n' | 's' | 'e' | 'w';

export interface ExitDef {
  id: string;
  /** Area this exit leads to, and the exit there that leads back. */
  to: string;
  toExit: string;
  side: Side;
  /** Pixel rectangle that triggers the move. */
  rect: { x: number; y: number; w: number; h: number };
  /** Where a hunter arriving through this exit appears. */
  entry: { x: number; y: number };
  /** Shortcut (M10.3): sealed until opened from the `opensFrom` side, then open for good (save flag). */
  shortcut?: { id: string; opensFrom: boolean };
}

/**
 * Environmental hazard (M10.3): a floor zone that cycles. It warns for WARN_MS, then is
 * live for activeMs out of every periodMs. Times run off the hunt clock, so they are
 * the same every visit.
 */
export interface HazardZone {
  id: string;
  kind: 'arc' | 'steam';
  rect: { x: number; y: number; w: number; h: number };
  periodMs: number;
  activeMs: number;
  offsetMs: number;
  damage: number;
}

export const HAZARD_WARN_MS = 700;

export function hazardPhase(z: HazardZone, timeMs: number): 'idle' | 'warn' | 'live' {
  const t = (timeMs + z.offsetMs) % z.periodMs;
  if (t >= z.periodMs - z.activeMs) return 'live';
  if (t >= z.periodMs - z.activeMs - HAZARD_WARN_MS) return 'warn';
  return 'idle';
}

export function shortcutFlag(id: string): string { return `shortcut.${id}`; }

/** A gathering node (M10.2), in pixels. */
export interface NodeDef { id: string; kind: string; x: number; y: number }

export interface AreaMap extends MapDef {
  exits: ExitDef[];
  nodes: NodeDef[];
  hazards: HazardZone[];
}

export interface AreaDef { id: string; name: string; build: () => AreaMap }

export interface RegionDef {
  id: string;
  name: string;
  startArea: string;
  areas: Record<string, AreaDef>;
  /** Free roam (M10.2): open once every flag is set. Regions without it are contract-only. */
  explore?: { unlockFlags: string[]; blurb: string; locked: string };
  /** The Guild extraction beacon: bank the field pack here, or leave free roam. */
  beacon?: Site;
}

/** A named point in a named area. */
export interface Site { area: string; point: string }

const px = (t: number) => t * TILE + TILE / 2;

interface ExitSpec { id: string; side: Side; at: number; width: number; to: string; toExit: string; shortcut?: { id: string; opensFrom: boolean } }

type ZoneSpec = [id: string, kind: 'arc' | 'steam', x0: number, y0: number, x1: number, y1: number, periodMs: number, activeMs: number, offsetMs: number, damage: number];

interface AreaSpec {
  w: number; h: number;
  /** Rows of building front along the north edge (the bottom one becomes the wall face). */
  top?: number;
  blocks?: [number, number, number, number][];
  grates?: [number, number, number, number][];
  /** Deep water or sludge (impassable), laid before grates so a grate bridges it. */
  pits?: [number, number, number, number][];
  hazards?: [number, number, number, number][];
  crates?: [number, number][];
  pillars?: [number, number][];
  puddles?: { seed: number; rate: number };
  neonEvery?: number;
  props?: Prop[];
  /** Points in tile coordinates. `spawn` is where a fresh deploy or a revive starts. */
  points: Record<string, [number, number]>;
  exits: ExitSpec[];
  /** Hazard zones in tiles (inclusive corners). */
  zones?: ZoneSpec[];
  /** Gathering nodes: id, kind (see GATHER_KINDS), tile x, tile y. */
  nodes?: [string, string, number, number][];
}

/** Builds an area from a compact blockout: walls, door gaps, features, props and points. */
export function buildArea(s: AreaSpec): AreaMap {
  const { w: W, h: H } = s;
  const top = s.top ?? 3;
  const t: number[][] = Array.from({ length: H }, () => Array(W).fill(T.FLOOR));
  const set = (x: number, y: number, v: number) => { if (x >= 0 && y >= 0 && x < W && y < H) t[y][x] = v; };
  const fill = (x0: number, y0: number, x1: number, y1: number, v: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, v);
  };
  fill(0, 0, W - 1, top - 1, T.WALL_TOP);
  fill(0, H - 3, W - 1, H - 1, T.WALL_TOP);
  fill(0, 0, 1, H - 1, T.WALL_TOP);
  fill(W - 2, 0, W - 1, H - 1, T.WALL_TOP);
  for (const [x0, y0, x1, y1] of s.pits ?? []) fill(x0, y0, x1, y1, T.VOID);
  for (const [x0, y0, x1, y1] of s.grates ?? []) fill(x0, y0, x1, y1, T.GRATE);
  for (const [x0, y0, x1, y1] of s.hazards ?? []) fill(x0, y0, x1, y1, T.HAZARD);
  for (const [x0, y0, x1, y1] of s.blocks ?? []) fill(x0, y0, x1, y1, T.WALL_TOP);
  for (const [x, y] of s.crates ?? []) set(x, y, T.CRATE);
  for (const [x, y] of s.pillars ?? []) set(x, y, T.PILLAR);

  // Door gaps, marked with hazard paint on the threshold.
  const exits: ExitDef[] = [];
  for (const e of s.exits) {
    const a = e.at, b = e.at + e.width - 1, mid = (e.at + e.width / 2) * TILE;
    if (e.side === 'n') {
      fill(a, 0, b, top - 1, T.FLOOR); fill(a, top, b, top, T.HAZARD);
      exits.push({ ...e, rect: { x: a * TILE, y: 0, w: e.width * TILE, h: TILE + 6 }, entry: { x: mid, y: (top + 2) * TILE } });
    } else if (e.side === 's') {
      fill(a, H - 3, b, H - 1, T.FLOOR); fill(a, H - 4, b, H - 4, T.HAZARD);
      exits.push({ ...e, rect: { x: a * TILE, y: (H - 1) * TILE - 6, w: e.width * TILE, h: TILE + 6 }, entry: { x: mid, y: (H - 5) * TILE } });
    } else if (e.side === 'w') {
      fill(0, a, 1, b, T.FLOOR); fill(2, a, 2, b, T.HAZARD);
      exits.push({ ...e, rect: { x: 0, y: a * TILE, w: TILE - 4, h: e.width * TILE }, entry: { x: 4 * TILE, y: mid + 8 } });
    } else {
      fill(W - 2, a, W - 1, b, T.FLOOR); fill(W - 3, a, W - 3, b, T.HAZARD);
      exits.push({ ...e, rect: { x: (W - 1) * TILE + 4, y: a * TILE, w: TILE - 4, h: e.width * TILE }, entry: { x: (W - 4) * TILE, y: mid + 8 } });
    }
  }

  if (s.puddles) {
    for (let y = top; y < H - 3; y++) for (let x = 2; x < W - 2; x++)
      if (t[y][x] === T.FLOOR && noise(x, y, s.puddles.seed) > 1 - s.puddles.rate) t[y][x] = T.PUDDLE;
  }
  // Wall tops with open floor below become front faces (three-quarter view).
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) {
    if (t[y][x] !== T.WALL_TOP || SOLID_TILES.includes(t[y + 1][x] as never)) continue;
    t[y][x] = s.neonEvery && x % s.neonEvery === 3 ? T.WALL_FACE_NEON : T.WALL_FACE;
  }

  const points: Record<string, { x: number; y: number }> = {};
  for (const [k, [x, y]] of Object.entries(s.points)) points[k] = { x: px(x), y: px(y) };
  const props: Prop[] = [
    ...(s.pillars ?? []).map(([x, y]) => ({ key: 'pillar', x: px(x), y: y * TILE + TILE })),
    ...(s.props ?? []),
  ];
  const nodes = (s.nodes ?? []).map(([id, kind, x, y]) => ({ id, kind, x: px(x), y: px(y) }));
  const hazards = (s.zones ?? []).map(([id, kind, x0, y0, x1, y1, periodMs, activeMs, offsetMs, damage]) => ({
    id, kind, rect: { x: x0 * TILE, y: y0 * TILE, w: (x1 - x0 + 1) * TILE, h: (y1 - y0 + 1) * TILE }, periodMs, activeMs, offsetMs, damage,
  }));
  return { w: W, h: H, tiles: t, props, spawn: points.spawn, points, exits, nodes, hazards };
}

const lamp = (x: number, y: number): Prop => ({ key: 'lamp', x: px(x), y: px(y), glow: '#fff2c0' });
const sign = (x: number, top: number, label: string, color: 'cyan' | 'magenta' | 'amber'): Prop =>
  ({ key: `sign-${color}`, x: px(x), y: (top - 1) * TILE + 12, glow: { cyan: '#3ff0ff', magenta: '#ff4fd8', amber: '#ffb03b' }[color], label });

// ---------- Neon Core (Chapter 1) ----------
// Layout: Rooftop Gardens - Skybridge - Corporate Observatory along the top,
// Rainmarket Alley - Holo-Plaza - Power Junction along the bottom, joined at
// both ends, so a fleeing target can be cut off by going the other way round.

function rainmarketAlley(): AreaMap {
  return buildArea({
    w: 52, h: 32, top: 5, neonEvery: 5, puddles: { seed: 91, rate: 0.1 },
    blocks: [[14, 5, 19, 9], [34, 5, 39, 8], [22, 23, 29, 28]],
    grates: [[2, 16, 49, 17]], hazards: [[2, 15, 49, 15]],
    crates: [[7, 11], [8, 11], [7, 12], [24, 11], [31, 21], [32, 21], [43, 12], [10, 25], [36, 26]],
    pillars: [[28, 12], [10, 21], [42, 20]],
    props: [
      { key: 'stall-magenta', x: px(25), y: px(9), body: { w: 46, h: 10 } },
      { key: 'stall-cyan', x: px(45), y: px(9), body: { w: 46, h: 10 } },
      { key: 'stall-amber', x: px(16), y: px(23), body: { w: 46, h: 10 } },
      { key: 'bins', x: px(4), y: px(8), body: { w: 28, h: 8 } },
      lamp(5, 14), lamp(30, 14), lamp(47, 21), lamp(18, 27),
      sign(8, 5, 'RAINMARKET', 'magenta'), sign(27, 5, 'NOODLES 24H', 'cyan'),
    ],
    points: { spawn: [5, 26], clue: [33, 14], den: [44, 26], beacon: [9, 26] },
    nodes: [['g1', 'scrap', 4, 20], ['g2', 'coolant', 48, 12]],
    exits: [
      { id: 'east', side: 'e', at: 18, width: 4, to: 'holo_plaza', toExit: 'west' },
      { id: 'north', side: 'n', at: 44, width: 4, to: 'rooftop_gardens', toExit: 'south' },
      { id: 'hatch', side: 'w', at: 8, width: 4, to: 'power_junction', toExit: 'hatch', shortcut: { id: 'nc_hatch', opensFrom: false } },
    ],
  });
}

function holoPlaza(): AreaMap {
  return buildArea({
    w: 48, h: 32, top: 4, neonEvery: 7, puddles: { seed: 12, rate: 0.05 },
    // The dead holo-fountain in the middle and two kiosks.
    blocks: [[21, 13, 26, 17], [8, 7, 11, 9], [37, 22, 40, 24]],
    hazards: [[20, 12, 27, 12], [20, 18, 27, 18]],
    crates: [[14, 22], [15, 22], [33, 8], [42, 10], [6, 25]],
    pillars: [[14, 12], [33, 12], [14, 19], [33, 19]],
    props: [
      { key: 'stall-cyan', x: px(30), y: px(26), body: { w: 46, h: 10 } },
      { key: 'bins', x: px(44), y: px(27), body: { w: 28, h: 8 } },
      lamp(18, 9), lamp(30, 9), lamp(18, 23), lamp(30, 23),
      sign(12, 4, 'HOLO-PLAZA', 'cyan'), sign(36, 4, 'LIVE FEED', 'magenta'),
    ],
    points: { spawn: [5, 20], clue: [24, 22], den: [40, 15] },
    nodes: [['g1', 'scrap', 6, 8], ['g2', 'copper', 42, 6]],
    exits: [
      { id: 'west', side: 'w', at: 18, width: 4, to: 'rainmarket_alley', toExit: 'east' },
      { id: 'east', side: 'e', at: 13, width: 4, to: 'power_junction', toExit: 'west' },
    ],
  });
}

function powerJunction(): AreaMap {
  return buildArea({
    w: 46, h: 34, top: 4, neonEvery: 9,
    // Transformer banks behind hazard lines, cable trenches as grates.
    blocks: [[8, 8, 12, 11], [32, 8, 36, 11], [8, 22, 12, 25], [32, 22, 36, 25]],
    hazards: [[7, 7, 13, 7], [31, 7, 37, 7], [7, 21, 13, 21], [31, 21, 37, 21]],
    grates: [[2, 16, 43, 17], [21, 4, 23, 30]],
    crates: [[18, 12], [19, 12], [26, 27], [40, 14], [4, 28]],
    pillars: [[17, 20], [28, 13]],
    props: [lamp(4, 10), lamp(41, 10), lamp(16, 28), lamp(29, 28), sign(10, 4, 'GRID 7', 'amber'), sign(34, 4, 'HIGH VOLTAGE', 'amber')],
    points: { spawn: [5, 18], clue: [16, 9], den: [38, 28] },
    nodes: [['g1', 'copper', 4, 6], ['g2', 'coolant', 26, 30]],
    exits: [
      { id: 'west', side: 'w', at: 15, width: 4, to: 'holo_plaza', toExit: 'east' },
      { id: 'north', side: 'n', at: 39, width: 4, to: 'corporate_observatory', toExit: 'south' },
      { id: 'hatch', side: 'e', at: 26, width: 4, to: 'rainmarket_alley', toExit: 'hatch', shortcut: { id: 'nc_hatch', opensFrom: true } },
    ],
    // Live cable trenches arc in turn.
    zones: [
      ['arc_w', 'arc', 6, 16, 16, 17, 4500, 1200, 0, 14],
      ['arc_e', 'arc', 27, 16, 37, 17, 4500, 1200, 1500, 14],
      ['arc_s', 'arc', 21, 20, 23, 28, 4500, 1200, 3000, 14],
    ],
  });
}

function rooftopGardens(): AreaMap {
  return buildArea({
    w: 50, h: 30, top: 3, neonEvery: 11, puddles: { seed: 41, rate: 0.08 },
    // Planters (blocks) in rows, with a vent stack.
    blocks: [[8, 7, 13, 8], [20, 7, 25, 8], [32, 7, 37, 8], [8, 18, 13, 19], [20, 18, 25, 19], [32, 18, 37, 19], [42, 11, 45, 13]],
    crates: [[16, 13], [29, 13], [29, 14], [5, 22], [40, 23]],
    props: [lamp(4, 6), lamp(28, 12), lamp(16, 24), lamp(46, 24), sign(17, 3, 'ROOFTOP GARDENS', 'magenta')],
    points: { spawn: [44, 22], clue: [22, 13], den: [6, 14] },
    nodes: [['g1', 'moss', 16, 8], ['g2', 'moss', 28, 20], ['g3', 'moss', 45, 6]],
    exits: [
      { id: 'south', side: 's', at: 42, width: 4, to: 'rainmarket_alley', toExit: 'north' },
      { id: 'east', side: 'e', at: 13, width: 4, to: 'skybridge', toExit: 'west' },
      { id: 'lift', side: 'w', at: 22, width: 4, to: 'corporate_observatory', toExit: 'lift', shortcut: { id: 'nc_lift', opensFrom: false } },
    ],
    // The vent stack blows scalding steam.
    zones: [['vent', 'steam', 40, 14, 44, 15, 3800, 1300, 0, 10]],
  });
}

function skybridge(): AreaMap {
  return buildArea({
    w: 64, h: 20, top: 3,
    // A long glass bridge: railings top and bottom, support struts as pillars.
    hazards: [[2, 5, 61, 5], [2, 14, 61, 14]],
    grates: [[2, 9, 61, 10]],
    pillars: [[12, 7], [24, 12], [36, 7], [48, 12]],
    crates: [[18, 8], [42, 11], [55, 7]],
    props: [lamp(6, 8), lamp(30, 8), lamp(58, 8), sign(32, 3, 'SKYBRIDGE 3', 'cyan')],
    points: { spawn: [5, 10], clue: [30, 11], den: [56, 12] },
    nodes: [['g1', 'scrap', 44, 7]],
    exits: [
      { id: 'west', side: 'w', at: 8, width: 4, to: 'rooftop_gardens', toExit: 'east' },
      { id: 'east', side: 'e', at: 8, width: 4, to: 'corporate_observatory', toExit: 'west' },
    ],
    // Coolant vents under the walkway grates.
    zones: [
      ['vent_w', 'steam', 14, 9, 17, 10, 3800, 1300, 0, 10],
      ['vent_e', 'steam', 38, 9, 41, 10, 3800, 1300, 1900, 10],
    ],
  });
}

function corporateObservatory(): AreaMap {
  return buildArea({
    w: 48, h: 34, top: 4, neonEvery: 6,
    // A domed hall: a ring of pillars round the telescope plinth.
    blocks: [[21, 14, 26, 18]],
    hazards: [[20, 13, 27, 13]],
    pillars: [[16, 10], [31, 10], [12, 16], [35, 16], [16, 23], [31, 23]],
    crates: [[6, 8], [7, 8], [41, 27], [42, 27], [8, 27]],
    props: [lamp(4, 12), lamp(43, 12), lamp(10, 29), lamp(37, 29), sign(14, 4, 'HELIX DOMINION', 'magenta'), sign(34, 4, 'OBSERVATORY', 'cyan')],
    points: { spawn: [5, 10], clue: [24, 26], den: [24, 9] },
    nodes: [['g1', 'coolant', 6, 12], ['g2', 'moss', 40, 6]],
    exits: [
      { id: 'west', side: 'w', at: 8, width: 4, to: 'skybridge', toExit: 'east' },
      { id: 'south', side: 's', at: 39, width: 4, to: 'power_junction', toExit: 'north' },
      { id: 'lift', side: 'e', at: 20, width: 4, to: 'rooftop_gardens', toExit: 'lift', shortcut: { id: 'nc_lift', opensFrom: true } },
    ],
  });
}

// ---------- Rust Warrens (Chapter 2) ----------
// Layout: Lower Market - Drainage Canal - Spore Nursery along the top, Residential
// Blocks - Abandoned Clinic - Guttermaw Nest below, joined at both ends. A maintenance
// ladder links the canal and the clinic once opened from the clinic side.

function lowerMarket(): AreaMap {
  return buildArea({
    w: 50, h: 32, top: 4, neonEvery: 6, puddles: { seed: 23, rate: 0.12 },
    // Rusted lock-up sheds between the stalls.
    blocks: [[10, 8, 15, 10], [30, 8, 35, 10], [20, 20, 26, 23]],
    crates: [[18, 13], [19, 13], [38, 15], [8, 18], [33, 24], [34, 24], [44, 11]],
    pillars: [[26, 14], [12, 22], [40, 20]],
    props: [
      { key: 'stall-amber', x: px(22), y: px(9), body: { w: 46, h: 10 } },
      { key: 'stall-magenta', x: px(41), y: px(9), body: { w: 46, h: 10 } },
      { key: 'stall-cyan', x: px(15), y: px(26), body: { w: 46, h: 10 } },
      { key: 'bins', x: px(46), y: px(27), body: { w: 28, h: 8 } },
      lamp(5, 14), lamp(28, 18), lamp(45, 18), lamp(29, 27),
      sign(8, 4, 'LOWER MARKET', 'amber'), sign(36, 4, 'RUST & BONE', 'magenta'),
    ],
    points: { spawn: [5, 24], beacon: [5, 20], clue: [28, 15], den: [42, 24] },
    nodes: [['g1', 'scrap', 44, 7], ['g2', 'copper', 4, 10]],
    exits: [
      { id: 'east', side: 'e', at: 10, width: 4, to: 'drainage_canal', toExit: 'west' },
      { id: 'south', side: 's', at: 8, width: 4, to: 'residential_blocks', toExit: 'north' },
    ],
  });
}

function drainageCanal(): AreaMap {
  return buildArea({
    w: 60, h: 28, top: 3, neonEvery: 0, puddles: { seed: 37, rate: 0.14 },
    // The canal runs the full width; two grate bridges cross it.
    pits: [[2, 12, 57, 15]],
    grates: [[14, 12, 17, 15], [40, 12, 43, 15]],
    hazards: [[2, 11, 13, 11], [18, 11, 39, 11], [44, 11, 57, 11], [2, 16, 13, 16], [18, 16, 39, 16], [44, 16, 57, 16]],
    crates: [[24, 6], [25, 6], [50, 20], [8, 22]],
    pillars: [[30, 7], [32, 20]],
    props: [lamp(6, 9), lamp(28, 9), lamp(52, 18), lamp(16, 22), sign(22, 3, 'DRAINAGE 2', 'cyan')],
    points: { spawn: [6, 6], clue: [30, 20], den: [52, 8] },
    nodes: [['g1', 'coolant', 36, 6], ['g2', 'scrap', 10, 21]],
    // Sewer vents on both banks.
    zones: [
      ['vent_s', 'steam', 20, 18, 24, 20, 4000, 1400, 0, 10],
      ['vent_n', 'steam', 46, 6, 50, 7, 4000, 1400, 2000, 10],
    ],
    exits: [
      { id: 'west', side: 'w', at: 5, width: 4, to: 'lower_market', toExit: 'east' },
      { id: 'east', side: 'e', at: 19, width: 4, to: 'spore_nursery', toExit: 'west' },
      { id: 'ladder', side: 's', at: 28, width: 4, to: 'abandoned_clinic', toExit: 'ladder', shortcut: { id: 'rw_ladder', opensFrom: false } },
    ],
  });
}

function sporeNursery(): AreaMap {
  return buildArea({
    w: 48, h: 34, top: 4, neonEvery: 0, puddles: { seed: 71, rate: 0.1 },
    // Fungal beds (blocks) over an old hydroponics floor.
    blocks: [[8, 8, 13, 11], [30, 7, 36, 10], [18, 22, 24, 25], [36, 20, 40, 24]],
    grates: [[16, 4, 18, 18]],
    crates: [[26, 14], [6, 26], [44, 14]],
    props: [lamp(4, 12), lamp(28, 18), lamp(44, 26), sign(24, 4, 'HYDROPONICS', 'magenta')],
    points: { spawn: [6, 17], clue: [24, 10], den: [42, 28] },
    nodes: [['g1', 'moss', 4, 7], ['g2', 'moss', 14, 28], ['g3', 'moss', 44, 8]],
    zones: [
      ['spores_w', 'steam', 19, 13, 23, 15, 4400, 1500, 0, 12],
      ['spores_e', 'steam', 28, 15, 33, 17, 4400, 1500, 2200, 12],
    ],
    exits: [
      { id: 'west', side: 'w', at: 19, width: 4, to: 'drainage_canal', toExit: 'east' },
      { id: 'south', side: 's', at: 22, width: 4, to: 'guttermaw_nest', toExit: 'north' },
    ],
  });
}

function residentialBlocks(): AreaMap {
  return buildArea({
    w: 56, h: 30, top: 4, neonEvery: 7, puddles: { seed: 53, rate: 0.08 },
    // Apartment stacks on a street grid.
    blocks: [[12, 8, 19, 12], [26, 8, 33, 12], [40, 8, 47, 12], [12, 18, 19, 22], [26, 18, 33, 22], [40, 18, 47, 22]],
    crates: [[22, 9], [36, 20], [50, 10], [6, 22]],
    props: [
      { key: 'bins', x: px(23), y: px(16), body: { w: 28, h: 8 } },
      lamp(5, 10), lamp(22, 25), lamp(37, 7), lamp(50, 25),
      sign(26, 4, 'BLOCK 14', 'cyan'), sign(44, 4, 'ROOMS', 'magenta'),
    ],
    points: { spawn: [6, 15], clue: [22, 24], den: [50, 24] },
    nodes: [['g1', 'scrap', 36, 6], ['g2', 'copper', 4, 25]],
    // A burst heating main at the middle crossing.
    zones: [['main', 'steam', 34, 14, 39, 16, 3800, 1300, 0, 10]],
    exits: [
      { id: 'north', side: 'n', at: 8, width: 4, to: 'lower_market', toExit: 'south' },
      { id: 'east', side: 'e', at: 14, width: 4, to: 'abandoned_clinic', toExit: 'west' },
    ],
  });
}

function abandonedClinic(): AreaMap {
  return buildArea({
    w: 48, h: 30, top: 4, neonEvery: 9,
    // Ward partitions either side of the main corridor; beds as crates.
    blocks: [[14, 4, 15, 11], [30, 4, 31, 11], [14, 18, 15, 26], [30, 18, 31, 26]],
    crates: [[6, 7], [7, 7], [22, 7], [23, 7], [6, 22], [22, 23], [38, 23]],
    props: [
      { key: 'clinic', x: px(8), y: px(6) },
      lamp(4, 14), lamp(22, 18), lamp(43, 14),
      sign(20, 4, 'CLINIC', 'cyan'), sign(38, 4, 'NO ENTRY', 'amber'),
    ],
    points: { spawn: [6, 15], clue: [22, 9], den: [40, 22] },
    nodes: [['g1', 'coolant', 9, 24], ['g2', 'scrap', 44, 7]],
    // A ruptured coolant line floods the corridor.
    zones: [['leak', 'steam', 18, 13, 26, 16, 4200, 1300, 0, 10]],
    exits: [
      { id: 'west', side: 'w', at: 13, width: 4, to: 'residential_blocks', toExit: 'east' },
      { id: 'east', side: 'e', at: 13, width: 4, to: 'guttermaw_nest', toExit: 'west' },
      { id: 'ladder', side: 'n', at: 38, width: 4, to: 'drainage_canal', toExit: 'ladder', shortcut: { id: 'rw_ladder', opensFrom: true } },
    ],
  });
}

function guttermawNest(): AreaMap {
  return buildArea({
    w: 52, h: 34, top: 4, neonEvery: 0, puddles: { seed: 83, rate: 0.14 },
    // Bone mounds round a central sludge sump.
    blocks: [[12, 10, 16, 13], [34, 8, 38, 11], [20, 22, 26, 26], [38, 22, 42, 25]],
    pits: [[24, 13, 29, 17]],
    hazards: [[23, 12, 30, 12], [23, 18, 30, 18]],
    crates: [[8, 24], [46, 12]],
    props: [lamp(4, 12), lamp(4, 26), lamp(47, 20), sign(26, 4, 'SUMP 9', 'amber')],
    points: { spawn: [6, 17], clue: [16, 19], den: [44, 16] },
    nodes: [['g1', 'moss', 8, 8], ['g2', 'coolant', 46, 28], ['g3', 'scrap', 32, 28]],
    zones: [
      ['bile_n', 'steam', 28, 6, 33, 7, 4400, 1500, 0, 12],
      ['bile_s', 'steam', 8, 27, 14, 29, 4400, 1500, 2200, 12],
    ],
    exits: [
      { id: 'west', side: 'w', at: 15, width: 4, to: 'abandoned_clinic', toExit: 'east' },
      { id: 'north', side: 'n', at: 22, width: 4, to: 'spore_nursery', toExit: 'south' },
    ],
  });
}

// ---------- The Spill (Chapter 3) ----------
// Layout: Scrap Entrance - Smelter Yard - Refinery Interior along the top,
// Toxic Reservoir - Magnet Crane Field - Gravemolt Pit along the bottom, joined
// at both ends. A conveyor shortcut links the Smelter Yard and the Crane Field,
// opened from the crane side.

function scrapEntrance(): AreaMap {
  return buildArea({
    w: 50, h: 30, top: 4, neonEvery: 8,
    // Car-crusher stacks inside the gate.
    blocks: [[12, 8, 16, 11], [30, 7, 35, 10], [22, 19, 27, 22]],
    crates: [[20, 12], [21, 12], [38, 16], [8, 20], [40, 23], [41, 23], [44, 9]],
    pillars: [[26, 14], [14, 23]],
    props: [
      { key: 'bins', x: px(36), y: px(25), body: { w: 28, h: 8 } },
      lamp(5, 13), lamp(28, 17), lamp(45, 17), lamp(18, 26),
      sign(8, 4, 'THE SPILL', 'amber'), sign(38, 4, 'SCRAP IN', 'cyan'),
    ],
    points: { spawn: [5, 23], beacon: [5, 19], clue: [30, 14], den: [42, 20] },
    nodes: [['g1', 'scrap', 44, 7], ['g2', 'scrap', 9, 9], ['g3', 'copper', 33, 25]],
    exits: [
      { id: 'east', side: 'e', at: 12, width: 4, to: 'smelter_yard', toExit: 'west' },
      { id: 'south', side: 's', at: 22, width: 4, to: 'toxic_reservoir', toExit: 'north' },
    ],
  });
}

function smelterYard(): AreaMap {
  return buildArea({
    w: 58, h: 30, top: 4, neonEvery: 0, puddles: { seed: 41, rate: 0.05 },
    // Furnace blocks with slag channels (hazard paint) in front of them.
    blocks: [[10, 7, 15, 10], [24, 7, 29, 10], [38, 7, 43, 10], [18, 19, 23, 22], [34, 19, 39, 22]],
    hazards: [[10, 11, 15, 11], [24, 11, 29, 11], [38, 11, 43, 11]],
    crates: [[6, 22], [48, 12], [49, 12], [30, 25]],
    pillars: [[20, 14], [46, 22]],
    props: [lamp(5, 10), lamp(32, 15), lamp(52, 18), lamp(12, 25), sign(26, 4, 'SMELTER 3', 'amber')],
    points: { spawn: [6, 15], clue: [30, 16], den: [50, 24] },
    nodes: [['g1', 'scrap', 52, 7], ['g2', 'copper', 8, 26]],
    // Slag vents breathe out in turn.
    zones: [
      ['slag_w', 'steam', 10, 12, 15, 13, 3600, 1300, 0, 12],
      ['slag_mid', 'steam', 24, 12, 29, 13, 3600, 1300, 1200, 12],
      ['slag_e', 'steam', 38, 12, 43, 13, 3600, 1300, 2400, 12],
    ],
    exits: [
      { id: 'west', side: 'w', at: 13, width: 4, to: 'scrap_entrance', toExit: 'east' },
      { id: 'east', side: 'e', at: 14, width: 4, to: 'refinery_interior', toExit: 'west' },
      { id: 'conveyor', side: 's', at: 26, width: 4, to: 'magnet_crane_field', toExit: 'conveyor', shortcut: { id: 'sp_conveyor', opensFrom: false } },
    ],
  });
}

function refineryInterior(): AreaMap {
  return buildArea({
    w: 48, h: 32, top: 4, neonEvery: 9,
    // Tank rows and pipe runs.
    blocks: [[10, 8, 12, 14], [20, 8, 22, 14], [30, 8, 32, 14], [10, 20, 12, 26], [30, 20, 32, 26]],
    grates: [[14, 16, 40, 17]],
    crates: [[16, 9], [26, 22], [42, 9], [6, 26]],
    pillars: [[38, 22]],
    props: [lamp(4, 12), lamp(26, 18), lamp(44, 24), sign(16, 4, 'REFINERY', 'cyan'), sign(36, 4, 'NO FLAME', 'amber')],
    points: { spawn: [5, 17], clue: [24, 24], den: [42, 18] },
    nodes: [['g1', 'coolant', 16, 26], ['g2', 'coolant', 44, 7], ['g3', 'copper', 26, 7]],
    // Burst steam lines across the catwalk.
    zones: [
      ['pipe_w', 'steam', 15, 18, 19, 20, 4000, 1400, 0, 12],
      ['pipe_e', 'steam', 34, 13, 38, 15, 4000, 1400, 2000, 12],
    ],
    exits: [
      { id: 'west', side: 'w', at: 15, width: 4, to: 'smelter_yard', toExit: 'east' },
      { id: 'south', side: 's', at: 22, width: 4, to: 'gravemolt_pit', toExit: 'north' },
    ],
  });
}

function toxicReservoir(): AreaMap {
  return buildArea({
    w: 56, h: 32, top: 4, neonEvery: 0, puddles: { seed: 59, rate: 0.16 },
    // A tailings pond in the middle; two catwalks cross it.
    pits: [[12, 11, 44, 20]],
    grates: [[12, 15, 44, 16], [26, 11, 28, 20]],
    hazards: [[12, 10, 25, 10], [29, 10, 44, 10], [12, 21, 25, 21], [29, 21, 44, 21]],
    crates: [[6, 8], [50, 8], [8, 25], [48, 26]],
    pillars: [[20, 25], [38, 7]],
    props: [lamp(5, 14), lamp(50, 14), lamp(27, 25), sign(20, 4, 'TAILINGS', 'amber')],
    points: { spawn: [6, 17], clue: [22, 25], den: [50, 22] },
    nodes: [['g1', 'moss', 6, 27], ['g2', 'moss', 46, 7], ['g3', 'scrap', 34, 26]],
    // Gas blooms off the pond edge.
    zones: [['bloom', 'steam', 30, 23, 35, 25, 4200, 1500, 0, 12]],
    exits: [
      { id: 'north', side: 'n', at: 22, width: 4, to: 'scrap_entrance', toExit: 'south' },
      { id: 'east', side: 'e', at: 15, width: 4, to: 'magnet_crane_field', toExit: 'west' },
    ],
  });
}

function magnetCraneField(): AreaMap {
  return buildArea({
    w: 54, h: 30, top: 4, neonEvery: 7,
    // Crane footings; the magnets swing over marked bays.
    blocks: [[12, 9, 14, 11], [26, 9, 28, 11], [40, 9, 42, 11], [18, 20, 20, 22], [34, 20, 36, 22]],
    crates: [[8, 8], [9, 8], [46, 23], [24, 25], [48, 7]],
    props: [lamp(5, 12), lamp(30, 16), lamp(48, 16), sign(14, 4, 'CRANE 7', 'cyan'), sign(40, 4, 'MAGNET', 'magenta')],
    points: { spawn: [6, 15], clue: [30, 24], den: [46, 18] },
    nodes: [['g1', 'scrap', 6, 24], ['g2', 'scrap', 34, 7], ['g3', 'copper', 50, 24]],
    // The magnets discharge into the bays when they drop.
    zones: [
      ['bay_w', 'arc', 16, 13, 22, 16, 4400, 1200, 0, 14],
      ['bay_e', 'arc', 32, 13, 38, 16, 4400, 1200, 2200, 14],
    ],
    exits: [
      { id: 'west', side: 'w', at: 13, width: 4, to: 'toxic_reservoir', toExit: 'east' },
      { id: 'east', side: 'e', at: 14, width: 4, to: 'gravemolt_pit', toExit: 'west' },
      { id: 'conveyor', side: 'n', at: 30, width: 4, to: 'smelter_yard', toExit: 'conveyor', shortcut: { id: 'sp_conveyor', opensFrom: true } },
    ],
  });
}

function gravemoltPit(): AreaMap {
  return buildArea({
    w: 52, h: 34, top: 4, neonEvery: 0, puddles: { seed: 97, rate: 0.08 },
    // A sunken quarry floor ringed by slag heaps, a molten sump in the middle.
    blocks: [[10, 9, 14, 12], [36, 8, 41, 11], [12, 23, 17, 26], [34, 23, 39, 26]],
    pits: [[23, 14, 29, 18]],
    hazards: [[22, 13, 30, 13], [22, 19, 30, 19]],
    crates: [[6, 8], [46, 28]],
    props: [lamp(4, 16), lamp(47, 16), lamp(26, 28), sign(26, 4, 'PIT 2', 'amber')],
    points: { spawn: [6, 18], clue: [18, 18], den: [44, 20] },
    nodes: [['g1', 'scrap', 46, 7], ['g2', 'copper', 8, 28], ['g3', 'coolant', 30, 28]],
    zones: [
      ['heap_n', 'steam', 18, 6, 23, 7, 4400, 1500, 0, 12],
      ['heap_s', 'steam', 26, 22, 31, 24, 4400, 1500, 2200, 12],
    ],
    exits: [
      { id: 'west', side: 'w', at: 16, width: 4, to: 'magnet_crane_field', toExit: 'east' },
      { id: 'north', side: 'n', at: 24, width: 4, to: 'refinery_interior', toExit: 'south' },
    ],
  });
}

// ---------- Ghost Rail, full network (Chapter 4) ----------
// Entry Station -> Platform 09 -> Train Graveyard -> Alien Nest along the line;
// Entry Station -> Service Tunnel -> Power Substation below it, joining the
// Graveyard and the Nest. Locked behind full access (Spec 03); the training
// sector stays a separate, single area.

function entryStation(): AreaMap {
  return buildArea({
    w: 46, h: 30, top: 4, neonEvery: 9,
    blocks: [[18, 9, 22, 11], [30, 18, 34, 21]],
    grates: [[2, 14, 43, 15]], hazards: [[2, 13, 43, 13]],
    crates: [[8, 8], [9, 8], [38, 9], [12, 22], [40, 24]],
    pillars: [[12, 10], [28, 10], [20, 21]],
    props: [lamp(5, 8), lamp(40, 8), lamp(24, 24), sign(10, 4, 'GHOST RAIL', 'cyan'), sign(34, 4, 'ENTRY', 'amber')],
    points: { spawn: [5, 20], beacon: [8, 24], clue: [26, 7], den: [40, 18] },
    nodes: [['g1', 'scrap', 36, 6]],
    exits: [
      { id: 'east', side: 'e', at: 6, width: 4, to: 'platform_09', toExit: 'west' },
      { id: 'south', side: 's', at: 22, width: 4, to: 'service_tunnel', toExit: 'north' },
    ],
  });
}

function platform09(): AreaMap {
  return buildArea({
    w: 60, h: 26, top: 4, neonEvery: 9,
    // Twin live rails down the middle, platforms either side.
    hazards: [[2, 9, 57, 9], [2, 16, 57, 16]],
    grates: [[2, 10, 57, 15]],
    pillars: [[10, 6], [24, 6], [38, 6], [52, 6], [17, 19], [45, 19]],
    crates: [[30, 20], [31, 20], [6, 21]],
    props: [lamp(4, 7), lamp(30, 7), lamp(56, 7), lamp(30, 21), sign(16, 4, 'PLATFORM 09', 'cyan'), sign(44, 4, 'MIND THE GAP', 'amber')],
    points: { spawn: [5, 6], clue: [40, 20], den: [54, 21] },
    nodes: [['g1', 'copper', 22, 21]],
    zones: [
      ['rail_n', 'arc', 8, 11, 26, 12, 5000, 1400, 0, 16],
      ['rail_s', 'arc', 34, 13, 52, 14, 5000, 1400, 2500, 16],
    ],
    exits: [
      { id: 'west', side: 'w', at: 4, width: 4, to: 'entry_station', toExit: 'east' },
      { id: 'east', side: 'e', at: 18, width: 4, to: 'train_graveyard', toExit: 'west' },
    ],
  });
}

function serviceTunnel(): AreaMap {
  return buildArea({
    w: 54, h: 22, top: 3, neonEvery: 13,
    blocks: [[12, 3, 14, 8], [26, 13, 28, 18], [40, 3, 42, 8]],
    grates: [[2, 10, 51, 11]],
    crates: [[20, 6], [21, 6], [34, 16], [46, 15]],
    props: [lamp(8, 15), lamp(33, 6), lamp(48, 6), sign(26, 3, 'SERVICE 4', 'amber')],
    points: { spawn: [22, 5], clue: [18, 15], den: [47, 9] },
    nodes: [['g1', 'coolant', 6, 15], ['g2', 'scrap', 36, 6]],
    zones: [['steam', 'steam', 30, 9, 35, 12, 3800, 1300, 0, 10]],
    exits: [
      { id: 'north', side: 'n', at: 20, width: 4, to: 'entry_station', toExit: 'south' },
      { id: 'east', side: 'e', at: 13, width: 4, to: 'power_substation', toExit: 'west' },
    ],
  });
}

function powerSubstation(): AreaMap {
  return buildArea({
    w: 48, h: 32, top: 4, neonEvery: 8,
    blocks: [[10, 9, 14, 12], [33, 9, 37, 12], [10, 21, 14, 24], [33, 21, 37, 24]],
    hazards: [[9, 8, 15, 8], [32, 8, 38, 8], [9, 20, 15, 20], [32, 20, 38, 20]],
    grates: [[2, 15, 45, 16]],
    crates: [[22, 7], [24, 27], [42, 14]],
    pillars: [[23, 11], [23, 22]],
    props: [lamp(4, 9), lamp(43, 9), lamp(18, 27), lamp(30, 27), sign(12, 4, 'SUBSTATION C', 'amber'), sign(36, 4, 'DANGER', 'amber')],
    points: { spawn: [5, 18], clue: [28, 27], den: [42, 27] },
    nodes: [['g1', 'copper', 18, 7], ['g2', 'copper', 6, 27]],
    zones: [
      ['arc_w', 'arc', 16, 15, 22, 16, 4200, 1200, 0, 16],
      ['arc_e', 'arc', 26, 15, 32, 16, 4200, 1200, 2100, 16],
    ],
    exits: [
      { id: 'west', side: 'w', at: 15, width: 4, to: 'service_tunnel', toExit: 'east' },
      { id: 'north', side: 'n', at: 26, width: 4, to: 'train_graveyard', toExit: 'south' },
      { id: 'east', side: 'e', at: 22, width: 4, to: 'alien_nest', toExit: 'west_low' },
    ],
  });
}

function trainGraveyard(): AreaMap {
  return buildArea({
    w: 56, h: 34, top: 4, neonEvery: 11,
    // Dead carriages as long blocks between rail sidings.
    blocks: [[6, 8, 17, 9], [24, 8, 35, 9], [10, 18, 21, 19], [30, 18, 41, 19], [8, 26, 19, 27]],
    grates: [[2, 12, 53, 13], [2, 22, 53, 23]],
    crates: [[44, 8], [45, 8], [26, 27], [48, 27]],
    props: [lamp(4, 6), lamp(40, 14), lamp(24, 24), lamp(50, 29), sign(28, 4, 'YARD 3', 'cyan')],
    points: { spawn: [5, 15], clue: [30, 15], den: [46, 15] },
    nodes: [['g1', 'scrap', 38, 6], ['g2', 'scrap', 22, 29]],
    exits: [
      { id: 'west', side: 'w', at: 13, width: 4, to: 'platform_09', toExit: 'east' },
      { id: 'south', side: 's', at: 28, width: 4, to: 'power_substation', toExit: 'north' },
      { id: 'east', side: 'e', at: 14, width: 4, to: 'alien_nest', toExit: 'west_high' },
    ],
  });
}

function alienNest(): AreaMap {
  return buildArea({
    w: 50, h: 34, top: 4, neonEvery: 0, puddles: { seed: 61, rate: 0.12 },
    // Resin mounds (blocks) and spore vents.
    blocks: [[14, 10, 18, 13], [30, 8, 34, 11], [22, 20, 27, 24], [38, 22, 42, 25]],
    crates: [[8, 24], [44, 12]],
    props: [lamp(4, 10), lamp(4, 26), sign(25, 4, 'NO SIGNAL', 'magenta')],
    points: { spawn: [5, 16], clue: [24, 16], den: [42, 17] },
    nodes: [['g1', 'moss', 10, 7], ['g2', 'moss', 16, 28], ['g3', 'coolant', 46, 7]],
    zones: [
      ['spores_n', 'steam', 20, 6, 27, 8, 4400, 1500, 0, 12],
      ['spores_s', 'steam', 30, 27, 36, 29, 4400, 1500, 2200, 12],
    ],
    exits: [
      { id: 'west_high', side: 'w', at: 13, width: 4, to: 'train_graveyard', toExit: 'east' },
      { id: 'west_low', side: 'w', at: 22, width: 4, to: 'power_substation', toExit: 'east' },
    ],
  });
}

/** The Hexstalker training sector: one closed area (Spec 03 Ghost Rail exception). */
function trainingSector(): AreaMap {
  return { ...ghostRailMap(), exits: [], nodes: [], hazards: [] };
}

export const REGIONS: Record<string, RegionDef> = {
  ghost_rail_line: {
    id: 'ghost_rail_line', name: 'Ghost Rail', startArea: 'entry_station',
    explore: {
      unlockFlags: [FLAGS.ghostRailFull],
      blurb: 'The full six-area Ghost Rail network beyond the training sector. Nullweaver and Railreaper hunts arrive with it.',
      locked: 'Locked. Full Ghost Rail access comes with Chapter 4 of the story. The HX-017 training sector does not unlock it.',
    },
    beacon: { area: 'entry_station', point: 'beacon' },
    areas: {
      entry_station: { id: 'entry_station', name: 'Entry Station', build: entryStation },
      platform_09: { id: 'platform_09', name: 'Platform 09', build: platform09 },
      service_tunnel: { id: 'service_tunnel', name: 'Service Tunnel', build: serviceTunnel },
      train_graveyard: { id: 'train_graveyard', name: 'Train Graveyard', build: trainGraveyard },
      power_substation: { id: 'power_substation', name: 'Power Substation', build: powerSubstation },
      alien_nest: { id: 'alien_nest', name: 'Alien Nest', build: alienNest },
    },
  },
  ghost_rail: {
    id: 'ghost_rail', name: 'Ghost Rail', startArea: 'training_sector',
    areas: { training_sector: { id: 'training_sector', name: 'Training Sector', build: trainingSector } },
  },
  neon_core: {
    id: 'neon_core', name: 'Neon Core', startArea: 'rainmarket_alley',
    explore: {
      unlockFlags: ['tutorial.hexstalker.completed'],
      blurb: 'The six Neon Core areas. Nothing reaches your stash until you bank it at the beacon in Rainmarket Alley.',
      locked: 'Locked. Clear HX-017 first.',
    },
    beacon: { area: 'rainmarket_alley', point: 'beacon' },
    areas: {
      rainmarket_alley: { id: 'rainmarket_alley', name: 'Rainmarket Alley', build: rainmarketAlley },
      holo_plaza: { id: 'holo_plaza', name: 'Holo-Plaza', build: holoPlaza },
      power_junction: { id: 'power_junction', name: 'Power Junction', build: powerJunction },
      rooftop_gardens: { id: 'rooftop_gardens', name: 'Rooftop Gardens', build: rooftopGardens },
      skybridge: { id: 'skybridge', name: 'Skybridge', build: skybridge },
      corporate_observatory: { id: 'corporate_observatory', name: 'Corporate Observatory', build: corporateObservatory },
    },
  },
  rust_warrens: {
    id: 'rust_warrens', name: 'Rust Warrens', startArea: 'lower_market',
    explore: {
      unlockFlags: ['story.chapter_1.completed'],
      blurb: 'The six Rust Warrens areas under the old market. Bank at the beacon in the Lower Market.',
      locked: 'Locked. The Rust Warrens open once Chapter 1 is complete.',
    },
    beacon: { area: 'lower_market', point: 'beacon' },
    areas: {
      lower_market: { id: 'lower_market', name: 'Lower Market', build: lowerMarket },
      drainage_canal: { id: 'drainage_canal', name: 'Drainage Canal', build: drainageCanal },
      spore_nursery: { id: 'spore_nursery', name: 'Spore Nursery', build: sporeNursery },
      residential_blocks: { id: 'residential_blocks', name: 'Residential Blocks', build: residentialBlocks },
      abandoned_clinic: { id: 'abandoned_clinic', name: 'Abandoned Clinic', build: abandonedClinic },
      guttermaw_nest: { id: 'guttermaw_nest', name: 'Guttermaw Nest', build: guttermawNest },
    },
  },
  the_spill: {
    id: 'the_spill', name: 'The Spill', startArea: 'scrap_entrance',
    explore: {
      unlockFlags: ['story.chapter_2.completed'],
      blurb: 'The scrapyards and smelters east of the city. Bank at the beacon by the Scrap Entrance. Its aliens arrive with Chapter 3.',
      locked: 'Locked. The Spill opens once Chapter 2 is complete.',
    },
    beacon: { area: 'scrap_entrance', point: 'beacon' },
    areas: {
      scrap_entrance: { id: 'scrap_entrance', name: 'Scrap Entrance', build: scrapEntrance },
      smelter_yard: { id: 'smelter_yard', name: 'Smelter Yard', build: smelterYard },
      refinery_interior: { id: 'refinery_interior', name: 'Refinery Interior', build: refineryInterior },
      toxic_reservoir: { id: 'toxic_reservoir', name: 'Toxic Reservoir', build: toxicReservoir },
      magnet_crane_field: { id: 'magnet_crane_field', name: 'Magnet Crane Field', build: magnetCraneField },
      gravemolt_pit: { id: 'gravemolt_pit', name: 'Gravemolt Pit', build: gravemoltPit },
    },
  },
};

/** Problems with a region's layout: unpaired exits, unreachable areas, points inside walls. */
export function validateRegion(r: RegionDef): string[] {
  const errors: string[] = [];
  const maps: Record<string, AreaMap> = {};
  for (const [id, a] of Object.entries(r.areas)) maps[id] = a.build();
  if (!maps[r.startArea]) errors.push(`${r.id}: start area "${r.startArea}" missing`);
  const walk = (m: AreaMap, p: { x: number; y: number }) => !SOLID_TILES.includes(m.tiles[Math.floor(p.y / TILE)]?.[Math.floor(p.x / TILE)] as never);
  for (const [id, m] of Object.entries(maps)) {
    for (const [k, p] of Object.entries(m.points)) if (!walk(m, p)) errors.push(`${r.id}/${id}: point ${k} is inside a wall`);
    for (const n of m.nodes) if (!walk(m, n)) errors.push(`${r.id}/${id}: node ${n.id} is inside a wall`);
    // Hazards never sit on places the hunter must stand: spawns, doors, nodes, points.
    const inZone = (p: { x: number; y: number }) => m.hazards.find((z) => p.x >= z.rect.x && p.x < z.rect.x + z.rect.w && p.y >= z.rect.y && p.y < z.rect.y + z.rect.h);
    for (const [k, p] of [...Object.entries(m.points), ...m.exits.map((e) => [`exit ${e.id}`, e.entry] as const), ...m.nodes.map((n) => [`node ${n.id}`, n] as const)]) {
      const z = inZone(p);
      if (z) errors.push(`${r.id}/${id}: ${k} is inside hazard ${z.id}`);
    }
    for (const e of m.exits) {
      const there = maps[e.to]?.exits.find((x) => x.id === e.toExit);
      if (!there) errors.push(`${r.id}/${id}: exit ${e.id} leads to missing ${e.to}.${e.toExit}`);
      else if (there.to !== id || there.toExit !== e.id) errors.push(`${r.id}/${id}: exit ${e.id} is not paired both ways`);
      else if (e.shortcut && (there.shortcut?.id !== e.shortcut.id || there.shortcut.opensFrom === e.shortcut.opensFrom))
        errors.push(`${r.id}/${id}: shortcut ${e.id} must pair with the same shortcut, opened from exactly one side`);
      if (!walk(m, e.entry)) errors.push(`${r.id}/${id}: exit ${e.id} entry is inside a wall`);
      // The threshold must be open floor all the way to the edge.
      const cx = e.rect.x + e.rect.w / 2, cy = e.rect.y + e.rect.h / 2;
      if (!walk(m, { x: cx, y: cy })) errors.push(`${r.id}/${id}: exit ${e.id} is walled off`);
    }
  }
  // Every area reachable from the start.
  const seen = new Set([r.startArea]);
  const queue = [r.startArea];
  // Shortcuts are optional: every area must be reachable without them.
  while (queue.length) for (const e of maps[queue.shift()!]?.exits ?? []) if (!e.shortcut && !seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
  for (const id of Object.keys(maps)) if (!seen.has(id)) errors.push(`${r.id}: area ${id} cannot be reached`);
  if (r.beacon && !maps[r.beacon.area]?.points[r.beacon.point]) errors.push(`${r.id}: beacon point missing`);
  if (r.explore && !r.beacon) errors.push(`${r.id}: free roam needs a beacon to extract at`);
  return errors;
}

/** Tile-level walk check: can you get from one point to another inside one area? */
export function reachable(m: MapDef, a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const W = m.w, H = m.h;
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && !SOLID_TILES.includes(m.tiles[y][x] as never);
  const blocked = new Set<number>();
  // Solid props block too.
  for (const p of m.props) if (p.body) {
    for (let x = Math.floor((p.x - p.body.w / 2) / TILE); x <= Math.floor((p.x + p.body.w / 2) / TILE); x++)
      for (let y = Math.floor((p.y - p.body.h) / TILE); y <= Math.floor(p.y / TILE); y++) blocked.add(y * W + x);
  }
  const sx = Math.floor(a.x / TILE), sy = Math.floor(a.y / TILE), tx = Math.floor(b.x / TILE), ty = Math.floor(b.y / TILE);
  const seen = new Set([sy * W + sx]);
  const q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.shift()!;
    if (x === tx && y === ty) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = ny * W + nx;
      if (!open(nx, ny) || seen.has(k) || (blocked.has(k) && !(nx === tx && ny === ty))) continue;
      seen.add(k); q.push([nx, ny]);
    }
  }
  return false;
}

export function regionExplorable(flags: string[], r: RegionDef): boolean {
  return !!r.explore && r.explore.unlockFlags.every((f) => flags.includes(f));
}
