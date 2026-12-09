import { PixelArt, noise } from '../pixel';

/** 480x270 title backdrop: rain-soaked skyline and an original apex silhouette. */
export function drawTitleBackdrop(): PixelArt {
  const W = 480, H = 270;
  const p = new PixelArt(W, H);
  // Sky bands with ordered dithering between them
  const bands = ['#07061a', '#0b0824', '#120c32', '#1c1040', '#2a1450', '#3a1658'];
  for (let y = 0; y < H; y++) {
    const f = (y / 190) * (bands.length - 1);
    const i = Math.min(bands.length - 1, Math.floor(f));
    const frac = f - i;
    for (let x = 0; x < W; x++) {
      const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]][y % 4][x % 4] / 16;
      p.set(x, y, bands[Math.min(bands.length - 1, i + (frac > bayer ? 1 : 0))]);
    }
  }
  // Stars
  for (let i = 0; i < 70; i++) p.set(Math.floor(noise(i, 1, 3) * W), Math.floor(noise(i, 2, 3) * 90), noise(i, 3, 3) > 0.7 ? '#c9d1e8' : '#5a5f8a');

  // Apex silhouette: a hovering, many-limbed mass with a magenta heart (original design).
  const ax = 360, ay = 92;
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.05 + i * 0.11);
    let x = ax, y = ay + 10;
    for (let s = 0; s < 26; s++) {
      x += Math.cos(a + Math.sin(s / 4 + i) * 0.5) * 3.2 * (i % 2 ? 1 : -1);
      y += 2.4 + Math.sin(s / 3) * 0.6;
      p.ellipse(x, y, 3 - s / 13, 3 - s / 13, '#1a0f2e');
    }
  }
  p.ellipse(ax, ay, 46, 32, '#1e1236');
  p.ellipse(ax, ay - 12, 34, 22, '#241640');
  for (let i = 0; i < 6; i++) p.ellipse(ax - 30 + i * 12, ay - 26 - (i % 2) * 6, 5, 9, '#1e1236');
  p.ellipse(ax, ay + 4, 16, 12, '#5a1458');
  p.ellipse(ax, ay + 4, 11, 8, '#a02a8a');
  p.ellipse(ax, ay + 4, 6, 4, '#ff4fd8');
  p.ellipse(ax - 1, ay + 3, 2, 1.5, '#ffd6f6');
  for (const [ex, ey] of [[-20, -8], [18, -10], [-8, -18], [10, -20], [26, 0], [-28, 2]]) p.rect(ax + ex, ay + ey, 2, 2, '#ff4fd8');

  // Three skyline layers
  const layer = (seed: number, base: number, minH: number, maxH: number, col: string, winP: number, wins: string[]) => {
    let x = 0;
    while (x < W) {
      const bw = 10 + Math.floor(noise(x, seed, 1) * 22);
      const bh = minH + Math.floor(noise(x, seed, 2) * (maxH - minH));
      const top = base - bh;
      p.rect(x, top, bw, H - top, col);
      if (noise(x, seed, 7) > 0.7) p.rect(x + Math.floor(bw / 2), top - 8, 1, 8, col);
      for (let wy = top + 3; wy < base; wy += 4) for (let wx = x + 2; wx < x + bw - 2; wx += 3)
        if (noise(wx, wy, seed) < winP) p.set(wx, wy, wins[Math.floor(noise(wy, wx, seed) * wins.length)]);
      x += bw + (noise(x, seed, 4) > 0.6 ? 2 : 0);
    }
  };
  layer(11, 200, 60, 140, '#140f30', 0.08, ['#3a2a7a', '#1f6f86']);
  layer(12, 220, 40, 120, '#0e0a24', 0.12, ['#3ff0ff', '#ff4fd8', '#ffb03b', '#5a4a9a']);
  layer(13, 245, 30, 90, '#08061a', 0.1, ['#3ff0ff', '#ff4fd8', '#ffb03b']);

  // Vertical neon signs on the near layer
  for (const [x, y, h, c] of [[40, 120, 60, '#ff4fd8'], [96, 150, 40, '#3ff0ff'], [300, 140, 50, '#3ff0ff'], [430, 130, 70, '#ff4fd8']] as const) {
    p.rect(x, y, 10, h, '#0b0818');
    p.rect(x, y, 10, 1, c).rect(x, y + h - 1, 10, 1, c).rect(x, y, 1, h, c).rect(x + 9, y, 1, h, c);
    for (let yy = y + 4; yy < y + h - 4; yy += 8) p.rect(x + 3, yy, 4, 4, c + 'aa');
  }

  // Wet street with reflections
  p.rect(0, 245, W, 25, '#07061a');
  for (let y = 246; y < H; y++) for (let x = 0; x < W; x++) {
    const n = noise(x, y, 21);
    if (n > 0.985) p.set(x, y, '#ff4fd8');
    else if (n > 0.97) p.set(x, y, '#3ff0ff');
    else if (n > 0.955) p.set(x, y, '#2a1c4a');
  }
  p.rect(0, 245, W, 1, '#2a1c4a');
  return p;
}
