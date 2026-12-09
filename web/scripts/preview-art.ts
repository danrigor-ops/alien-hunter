import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { PixelArt } from '../src/gfx/pixel';
import { drawHunter, drawWeapon, HUNTER_DIRS, HUNTER_POSES } from '../src/gfx/art/hunter';
import { drawHexBody, drawCrest, drawBlade, drawBladeStump, drawSeveredBlade, BODY_ORIGIN, CREST_ANCHOR, BLADE_PIVOT, BLADE_TEX_PIVOT } from '../src/gfx/art/hexstalker';
import { drawTileset } from '../src/gfx/art/tiles';
import * as props from '../src/gfx/art/props';

function png(art: PixelArt, scale: number, file: string, bg = [20, 18, 50]) {
  const w = art.w * scale, h = art.h * scale;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const si = ((Math.floor(y / scale)) * art.w + Math.floor(x / scale)) * 4;
      const a = art.data[si + 3] / 255;
      const o = y * (w * 4 + 1) + 1 + x * 4;
      raw[o] = art.data[si] * a + bg[0] * (1 - a); raw[o + 1] = art.data[si + 1] * a + bg[1] * (1 - a);
      raw[o + 2] = art.data[si + 2] * a + bg[2] * (1 - a); raw[o + 3] = 255;
    }
  }
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (b: Buffer) => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
const out = process.argv[2];
const looks = [{ body: 'jacket', head: 'cyan' }, { body: 'chitin', head: 'stalker' }];
const sheet = new PixelArt(32 * HUNTER_POSES.length, 48 * 6);
looks.forEach((look, li) => HUNTER_DIRS.forEach((d, r) => HUNTER_POSES.forEach((p, c) => sheet.blit(drawHunter(look, d, p), c * 32, (li * 3 + r) * 48))));
png(sheet, 3, `${out}/hunter.png`);
const hx = new PixelArt(150 * 2 + 20, 130);
const assemble = (dx: number, broken: boolean) => {
  const body = drawHexBody(0);
  hx.blit(drawBlade(true), dx + BODY_ORIGIN.x + BLADE_PIVOT.x - BLADE_TEX_PIVOT.x - 4, 8 + BODY_ORIGIN.y + BLADE_PIVOT.y - BLADE_TEX_PIVOT.y - 2);
  hx.blit(body, dx, 8);
  hx.blit(drawCrest(broken), dx + BODY_ORIGIN.x + CREST_ANCHOR.x - 15, 8 + BODY_ORIGIN.y + CREST_ANCHOR.y - 30);
  hx.blit(broken ? drawBladeStump() : drawBlade(false), dx + BODY_ORIGIN.x + BLADE_PIVOT.x - BLADE_TEX_PIVOT.x, 8 + BODY_ORIGIN.y + BLADE_PIVOT.y - BLADE_TEX_PIVOT.y);
};
assemble(0, false); assemble(165, true);
png(hx, 3, `${out}/hexstalker.png`);
png(drawTileset(), 4, `${out}/tiles.png`);
const pr = new PixelArt(420, 70);
let x = 0;
for (const a of [props.drawPillar(), props.drawLamp(), props.drawBountyBoard(), props.drawForge(), props.drawKiosk(), props.drawGate(), props.drawTracks(), props.drawTrainCar(), drawWeapon('salvage'), drawWeapon('talon'), drawWeapon('phase'), drawSeveredBlade()]) {
  if (x + a.w > 420) break; pr.blit(a, x, 2); x += a.w + 4;
}
png(pr, 3, `${out}/props.png`);
