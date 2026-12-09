// Bakes the Phaser build's code-drawn placeholder art to PNGs for the Godot port.
// Run: npx vite-node --config port/vite.bake.ts port/bake-art.ts <outDir>
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

class FakeCanvas {
  width = 0; height = 0; data = new Uint8ClampedArray(0);
  private sized() { if (this.data.length !== this.width * this.height * 4) this.data = new Uint8ClampedArray(this.width * this.height * 4); }
  getContext() {
    const c = this;
    return {
      createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (img: { width: number; data: Uint8ClampedArray }, x: number, y: number) => { c.sized(); c.blit(img.data, img.width, x, y); },
      drawImage: (src: FakeCanvas, x: number, y: number) => { c.sized(); c.blit(src.data, src.width, x, y); },
      createRadialGradient: () => ({ addColorStop() {} }),
      fillRect() {}, fillStyle: '',
    };
  }
  blit(src: Uint8ClampedArray, sw: number, ox: number, oy: number) {
    const sh = src.length / 4 / sw;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const tx = x + ox, ty = y + oy;
      if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) continue;
      const si = (y * sw + x) * 4, ti = (ty * this.width + tx) * 4;
      if (src[si + 3] === 0) continue;
      for (let k = 0; k < 4; k++) this.data[ti + k] = src[si + k];
    }
  }
}
(globalThis as any).document = { createElement: () => new FakeCanvas() };

const out = process.argv[2];
mkdirSync(out, { recursive: true });
const textures: Record<string, FakeCanvas> = {};
const frames: Record<string, Record<string, [number, number, number, number]>> = {};
const scene: any = {
  textures: {
    exists: (k: string) => k in textures,
    remove: (k: string) => { delete textures[k]; },
    addCanvas: (k: string, c: FakeCanvas) => {
      textures[k] = c;
      return { add: (name: string, _s: number, x: number, y: number, w: number, h: number) => { (frames[k] ??= {})[name] = [x, y, w, h]; } };
    },
  },
  make: { graphics: () => new Proxy({}, { get: (_t, p) => (p === 'destroy' ? () => {} : function (this: any) { return this; }) }) },
};

function png(c: FakeCanvas, file: string) {
  const w = c.width, h = c.height;
  if (!w || !h) return;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w * 4; x++) raw[y * (w * 4 + 1) + 1 + x] = c.data[y * w * 4 + x] ?? 0;
  }
  const crcT = new Int32Array(256).map((_, n) => { let v = n; for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1; return v; });
  const crc = (b: Buffer) => { let v = -1; for (const x of b) v = crcT[(v ^ x) & 255] ^ (v >>> 8); return (v ^ -1) >>> 0; };
  const chunk = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const cc = Buffer.alloc(4); cc.writeUInt32BE(crc(td)); return Buffer.concat([l, td, cc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

const { generateTextures, ensureHunterTexture } = await import('../src/gfx/textures');
const { ITEMS } = await import('../src/data/items');
generateTextures(scene);
// Every hunter look the gear can produce (head x body), with guild layers.
const heads = new Set<string>(['cyan']), bodies = new Set<string>(['jacket']);
for (const d of Object.values(ITEMS) as any[]) {
  if (d.kind !== 'gear' || !d.look) continue;
  if (d.slot === 'head') heads.add(d.look);
  if (d.slot === 'body') bodies.add(d.look);
}
for (const h of heads) for (const b of bodies) ensureHunterTexture(scene, { body: b, head: h });
const manifest: Record<string, { w: number; h: number; frames?: unknown }> = {};
for (const [k, c] of Object.entries(textures)) {
  if (!c.width || !c.data.some((v, i) => i % 4 === 3 && v > 0)) continue;
  png(c, `${out}/${k}.png`);
  manifest[k] = { w: c.width, h: c.height, ...(frames[k] ? { frames: frames[k] } : {}) };
}
writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest));
console.log(Object.keys(manifest).length, 'textures', [...heads], [...bodies]);
