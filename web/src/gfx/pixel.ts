/**
 * Tiny software rasterizer for authoring crisp placeholder pixel art in code.
 * Every operation writes whole pixels (no anti-aliasing), so sprites stay sharp
 * under nearest-neighbour scaling.
 */
export type Color = string; // '#rrggbb' or '#rrggbbaa'

const cache = new Map<string, number[]>();
function rgba(c: Color): number[] {
  let v = cache.get(c);
  if (!v) {
    const h = c.replace('#', '');
    v = [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
      h.length >= 8 ? parseInt(h.slice(6, 8), 16) : 255,
    ];
    cache.set(c, v);
  }
  return v;
}

export interface Shade {
  light: Color;
  base: Color;
  dark: Color;
  /** Optional extra-bright rim on the lit side. */
  hi?: Color;
}

export class PixelArt {
  readonly data: Uint8ClampedArray;
  constructor(readonly w: number, readonly h: number) {
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  set(x: number, y: number, c: Color): this {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    const [r, g, b, a] = rgba(c);
    const i = (y * this.w + x) * 4;
    if (a === 255) {
      this.data[i] = r; this.data[i + 1] = g; this.data[i + 2] = b; this.data[i + 3] = 255;
    } else {
      // Simple alpha-over for translucent colours.
      const da = this.data[i + 3] / 255;
      const sa = a / 255;
      const oa = sa + da * (1 - sa);
      if (oa === 0) return this;
      this.data[i] = (r * sa + this.data[i] * da * (1 - sa)) / oa;
      this.data[i + 1] = (g * sa + this.data[i + 1] * da * (1 - sa)) / oa;
      this.data[i + 2] = (b * sa + this.data[i + 2] * da * (1 - sa)) / oa;
      this.data[i + 3] = oa * 255;
    }
    return this;
  }

  isSet(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return this.data[(y * this.w + x) * 4 + 3] > 0;
  }

  rect(x: number, y: number, w: number, h: number, c: Color): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
    return this;
  }

  /** Filled ellipse; with a Shade it gets top-left lighting. */
  ellipse(cx: number, cy: number, rx: number, ry: number, c: Color | Shade): this {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        const d = nx * nx + ny * ny;
        if (d > 1) continue;
        this.set(x, y, typeof c === 'string' ? c : shadeAt(c, nx, ny, d));
      }
    }
    return this;
  }

  /** Filled polygon (even-odd rule) sampled at pixel centres. */
  poly(pts: number[][], c: Color | Shade): this {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const x0 = Math.floor(Math.min(...xs)), x1 = Math.ceil(Math.max(...xs));
    const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const rx = Math.max(1, (x1 - x0) / 2), ry = Math.max(1, (y1 - y0) / 2);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!inside(pts, x + 0.5, y + 0.5)) continue;
        if (typeof c === 'string') this.set(x, y, c);
        else {
          const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
          this.set(x, y, shadeAt(c, nx, ny, Math.min(1, nx * nx + ny * ny)));
        }
      }
    }
    return this;
  }

  /** Thick line made of discs. */
  line(x0: number, y0: number, x1: number, y1: number, c: Color, thickness = 1): this {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      if (thickness <= 1) this.set(Math.floor(x), Math.floor(y), c);
      else this.ellipse(x, y, thickness / 2, thickness / 2, c);
    }
    return this;
  }

  /** Draws a 1px outline around all opaque pixels. */
  outline(c: Color, diagonal = false): this {
    const marks: number[] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.isSet(x, y)) continue;
        const n = this.isSet(x - 1, y) || this.isSet(x + 1, y) || this.isSet(x, y - 1) || this.isSet(x, y + 1) ||
          (diagonal && (this.isSet(x - 1, y - 1) || this.isSet(x + 1, y - 1) || this.isSet(x - 1, y + 1) || this.isSet(x + 1, y + 1)));
        if (n) marks.push(x, y);
      }
    }
    for (let i = 0; i < marks.length; i += 2) this.set(marks[i], marks[i + 1], c);
    return this;
  }

  /** Copies another image in, skipping transparent pixels. Optional horizontal flip. */
  blit(src: PixelArt, dx: number, dy: number, flip = false): this {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const i = (y * src.w + x) * 4;
        if (src.data[i + 3] === 0) continue;
        const tx = flip ? dx + src.w - 1 - x : dx + x;
        const ty = dy + y;
        if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) continue;
        const o = (ty * this.w + tx) * 4;
        this.data[o] = src.data[i]; this.data[o + 1] = src.data[i + 1];
        this.data[o + 2] = src.data[i + 2]; this.data[o + 3] = src.data[i + 3];
      }
    }
    return this;
  }

  toCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = this.w; canvas.height = this.h;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(this.w, this.h);
    img.data.set(this.data);
    ctx.putImageData(img, 0, 0);
    return canvas;
  }
}

function shadeAt(s: Shade, nx: number, ny: number, d: number): Color {
  const lit = -nx * 0.55 - ny * 0.85;
  if (s.hi && lit > 0.75 && d > 0.35) return s.hi;
  if (lit > 0.35) return s.light;
  if (lit < -0.45 || d > 0.85 && lit < 0) return s.dark;
  return s.base;
}

function inside(pts: number[][], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Deterministic per-coordinate noise for texturing tiles. */
export function noise(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
