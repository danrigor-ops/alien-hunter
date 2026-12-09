import { PixelArt, noise } from '../pixel';
import { PAL } from '../palette';

/** Concrete support pillar, 16 wide, base sits on y = h-1. */
export function drawPillar(): PixelArt {
  const p = new PixelArt(18, 56);
  p.rect(2, 4, 14, 52, '#24264a');
  p.rect(2, 4, 4, 52, '#33365e').rect(13, 4, 3, 52, '#181a36');
  p.rect(0, 0, 18, 5, '#3a3e6a').rect(0, 0, 18, 1, '#5a5e8a');
  p.rect(0, 50, 18, 6, '#2c2e50');
  // Hazard band and a small cyan status light
  for (let x = 2; x < 16; x++) for (let y = 40; y < 44; y++) p.set(x, y, ((x + y) >> 1) % 2 ? PAL.amberDim : '#2a1c10');
  p.rect(8, 14, 2, 2, PAL.cyan);
  return p.outline(PAL.outline);
}

/** Wall-mounted neon sign without lettering (text is rendered separately). */
export function drawNeonSign(w: number, h: number, color: string): PixelArt {
  const p = new PixelArt(w, h);
  p.rect(0, 0, w, h, '#0e0c1e');
  p.rect(0, 0, w, 1, color).rect(0, h - 1, w, 1, color).rect(0, 0, 1, h, color).rect(w - 1, 0, 1, h, color);
  p.rect(2, 2, w - 4, 1, color + '66').rect(2, h - 3, w - 4, 1, color + '66');
  return p;
}

export function drawLamp(): PixelArt {
  const p = new PixelArt(10, 44);
  p.rect(4, 6, 2, 38, '#2c2e50').rect(4, 6, 1, 38, '#4a4e7a');
  p.rect(0, 2, 10, 4, '#3a3e6a').rect(1, 5, 8, 2, '#fff2c0');
  p.rect(2, 42, 6, 2, '#1a1a34');
  return p.outline(PAL.outline);
}

export function drawBountyBoard(): PixelArt {
  const p = new PixelArt(48, 40);
  p.rect(2, 4, 44, 30, '#3a2418').rect(2, 4, 44, 2, '#5a3a24');
  p.rect(4, 7, 40, 25, '#2a1810');
  const notes = [[6, 9, '#c9c0a0'], [16, 8, '#e0d8b8'], [27, 10, '#c9c0a0'], [36, 8, '#d8c890'], [8, 20, '#e0d8b8'], [20, 19, '#c9c0a0'], [31, 21, '#e0d8b8']] as const;
  for (const [x, y, c] of notes) {
    p.rect(x, y, 8, 9, c).rect(x + 1, y + 2, 6, 1, '#6a6050').rect(x + 1, y + 4, 5, 1, '#6a6050');
    p.set(x + 3, y, PAL.red);
  }
  p.rect(17, 9, 6, 1, PAL.red); // urgent tag
  p.rect(6, 34, 3, 6, '#2a1810').rect(39, 34, 3, 6, '#2a1810');
  p.rect(0, 0, 48, 4, '#1a1020').rect(4, 1, 40, 2, PAL.amber);
  return p.outline(PAL.outline);
}

export function drawForge(): PixelArt {
  const p = new PixelArt(56, 44);
  // Furnace with glowing mouth
  p.rect(2, 2, 26, 38, '#2a2430').rect(2, 2, 26, 3, '#4a3e50');
  p.rect(7, 16, 16, 14, '#120a08');
  for (let y = 18; y < 30; y++) for (let x = 8; x < 22; x++) {
    const n = noise(x, y, 3);
    p.set(x, y, n > 0.6 ? PAL.amber : n > 0.3 ? '#ff6a2a' : '#a02a10');
  }
  p.rect(10, 0, 8, 3, '#3a3040');
  // Anvil / workbench
  p.rect(30, 22, 24, 6, '#5a5f7a').rect(30, 22, 24, 2, '#9aa3b8').rect(34, 28, 6, 12, '#3a3e5a').rect(46, 28, 6, 12, '#3a3e5a');
  p.rect(32, 18, 10, 4, '#7c7f9a');
  p.rect(44, 14, 2, 8, '#6a4a30').rect(42, 12, 6, 3, '#8a8fa8');
  return p.outline(PAL.outline);
}

export function drawKiosk(): PixelArt {
  const p = new PixelArt(40, 44);
  p.rect(2, 10, 36, 30, '#1c2440').rect(2, 10, 36, 2, '#3a4a7a');
  p.rect(6, 14, 28, 14, '#0a1a2a');
  p.rect(8, 16, 10, 2, PAL.cyan).rect(8, 20, 18, 1, PAL.cyanDim).rect(8, 23, 14, 1, PAL.cyanDim);
  p.ellipse(28, 21, 3, 3, PAL.lime);
  p.rect(4, 30, 32, 4, '#2c3458');
  p.rect(0, 2, 40, 8, '#2a1830').rect(2, 4, 36, 4, PAL.magentaDim).rect(2, 5, 36, 1, PAL.magenta);
  return p.outline(PAL.outline);
}

export function drawGate(): PixelArt {
  const p = new PixelArt(48, 40);
  p.rect(0, 0, 48, 40, '#14142c');
  p.rect(4, 6, 40, 34, '#0b0a1c');
  for (let x = 6; x < 42; x += 4) p.rect(x, 8, 2, 32, '#20203e');
  p.rect(0, 0, 48, 4, '#3a3e6a').rect(4, 4, 40, 2, PAL.cyan);
  return p.outline(PAL.outline);
}

export function drawCounter(): PixelArt {
  const p = new PixelArt(64, 18);
  p.rect(0, 0, 64, 6, '#5a3a24').rect(0, 0, 64, 1, '#8a5a34');
  p.rect(0, 6, 64, 12, '#2a1810');
  for (let x = 4; x < 64; x += 12) p.rect(x, 9, 6, 6, '#3a2418');
  p.rect(0, 16, 64, 2, PAL.amberDim);
  return p.outline(PAL.outline);
}

/** Claw marks and acid residue left by the Hexstalker. */
export function drawTracks(): PixelArt {
  const p = new PixelArt(28, 20);
  const claw = (x: number, y: number) => {
    for (let i = 0; i < 3; i++) p.line(x + i * 3, y, x + i * 3 + 3, y + 6, '#6affc0', 1);
  };
  claw(2, 2); claw(14, 9);
  p.ellipse(10, 15, 3, 1.5, '#4fae2a').ellipse(22, 5, 2, 1, '#4fae2a');
  p.set(9, 14, PAL.lime).set(22, 5, PAL.lime);
  return p;
}

export function drawTrainCar(): PixelArt {
  const p = new PixelArt(120, 44);
  p.rect(0, 8, 120, 32, '#2a2c48').rect(0, 8, 120, 3, '#4a4e7a').rect(0, 36, 120, 4, '#14142a');
  for (let x = 8; x < 112; x += 18) {
    p.rect(x, 14, 12, 10, '#0a0a1c');
    if (x % 36 === 8) p.rect(x + 1, 15, 10, 8, '#1a3a4a').rect(x + 2, 16, 3, 2, '#3a7a8a');
  }
  p.rect(0, 28, 120, 2, PAL.magentaDim);
  p.rect(10, 40, 10, 4, '#0a0a14').rect(100, 40, 10, 4, '#0a0a14');
  // Rust and claw gouges
  p.line(60, 12, 72, 30, '#0a0a1c', 2).line(66, 12, 78, 30, '#0a0a1c', 2);
  return p.outline(PAL.outline);
}

/** Rainmarket food stall: striped awning over a counter. Colour picks the awning. */
export function drawStall(awning: string, trim: string): PixelArt {
  const p = new PixelArt(48, 38);
  // Posts
  p.rect(3, 10, 2, 28, '#3a3e6a').rect(43, 10, 2, 28, '#3a3e6a');
  // Awning with stripes and a scalloped edge
  p.poly([[0, 12], [6, 2], [42, 2], [48, 12]], awning);
  for (let x = 6; x < 44; x += 8) p.poly([[x, 2], [x + 4, 2], [x + 4 + 2, 12], [x + 2, 12]], trim);
  for (let x = 0; x < 48; x += 6) p.rect(x, 12, 4, 2, awning);
  // Counter and goods
  p.rect(2, 24, 44, 14, '#2a1810').rect(2, 24, 44, 2, '#5a3a24');
  p.rect(8, 20, 6, 4, '#ffb03b').rect(18, 21, 5, 3, '#5cff9d').rect(30, 20, 7, 4, '#ff4fd8');
  p.rect(2, 36, 44, 2, '#1a1020');
  return p.outline(PAL.outline);
}

/** Overflowing bins and a crate stack, back-alley clutter. */
export function drawBins(): PixelArt {
  const p = new PixelArt(30, 22);
  p.rect(1, 6, 13, 16, '#2c4a3a').rect(1, 6, 13, 2, '#4a7a5a').rect(3, 10, 9, 1, '#1a2a20');
  p.rect(15, 9, 14, 13, '#4a3020').rect(15, 9, 14, 2, '#7a5030').line(15, 11, 29, 21, '#2a1810', 1);
  p.rect(2, 3, 5, 3, '#8a90c0').rect(8, 2, 4, 4, '#5cff9d');
  return p.outline(PAL.outline);
}

/** Augment Clinic front: a surgical bay window with a green cross (M10.4 placeholder). */
export function drawClinic(): PixelArt {
  const p = new PixelArt(44, 44);
  p.rect(2, 8, 40, 34, '#1a2a2c').rect(2, 8, 40, 2, '#3a6a6a');
  p.rect(6, 13, 32, 16, '#0a1a1c');
  p.rect(10, 17, 10, 1, PAL.lime).rect(10, 20, 16, 1, PAL.limeDim).rect(10, 23, 12, 1, PAL.limeDim);
  p.rect(29, 16, 6, 2, PAL.lime).rect(31, 14, 2, 6, PAL.lime);
  p.rect(4, 32, 36, 4, '#2c4448');
  p.rect(0, 0, 44, 8, '#13262a').rect(2, 3, 40, 3, PAL.limeDim).rect(2, 4, 40, 1, PAL.lime);
  return p.outline(PAL.outline);
}

/** Xenobiology Institute desk: a specimen tank on a lab bench (M10.4 placeholder). */
export function drawInstitute(): PixelArt {
  const p = new PixelArt(44, 48);
  p.rect(4, 4, 18, 30, '#0e1a2e').rect(4, 4, 18, 2, '#5a7aa8');
  p.ellipse(13, 20, 6, 10, { light: '#bff8ff', base: '#2aa8c0', dark: '#145a78' });
  p.ellipse(13, 21, 3, 4, PAL.magentaDim);
  p.rect(24, 14, 18, 14, '#0a1020').rect(26, 16, 14, 1, PAL.cyan).rect(26, 19, 10, 1, PAL.cyanDim).rect(26, 22, 12, 1, PAL.cyanDim);
  p.rect(0, 34, 44, 6, '#3a3e6a').rect(0, 34, 44, 1, '#6a70a0').rect(2, 40, 4, 8, '#20203e').rect(38, 40, 4, 8, '#20203e');
  return p.outline(PAL.outline);
}

/** Hunter Quarters door: a bunk-room hatch with a locker light (M10.4 placeholder). */
export function drawQuarters(): PixelArt {
  const p = new PixelArt(40, 44);
  p.rect(0, 0, 40, 44, '#1c1a30');
  p.rect(6, 8, 28, 36, '#0e0c1e');
  for (let y = 10; y < 44; y += 6) p.rect(8, y, 24, 1, '#24223e');
  p.rect(26, 24, 4, 2, PAL.amber);
  p.rect(0, 0, 40, 4, '#3a3456').rect(4, 4, 32, 2, PAL.amberDim);
  return p.outline(PAL.outline);
}
