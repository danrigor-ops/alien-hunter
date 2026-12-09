// M9.4 browser check: mark a recipe with Q at the Forge, then the board marks and filters the contracts
// that drop its parts.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/wishlist.mjs [outDir]
import { chromium } from 'playwright';

const out = process.argv[2] ?? '.';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const wait = (ms) => page.waitForTimeout(ms);
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok' : 'FAIL'}: ${msg}`); if (!ok) failed++; };
const open = async (what) => {
  await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScenes(true).forEach((s) => s.scene.stop()));
  await wait(100);
  await page.evaluate(() => window.__ALIEN_HUNTER__.scene.start('Hub'));
  await wait(1200);
  await page.evaluate((w) => window.__ALIEN_HUNTER__.scene.getScene('Hub')['open'](w), what);
  await wait(400);
};

await page.goto('http://localhost:4173/');
await wait(1500);
await page.evaluate(() => {
  const G = window.__ALIEN_HUNTER_STATE__;
  G.newGame();
  G.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed'] }));
});

// Forge: focus Rift Bracers and press Q
await open('forge');
await page.evaluate(() => {
  const f = window.__ALIEN_HUNTER__.scene.getScene('Forge');
  f['menu'].focus(f['menu'].items.find((b) => b.label.text.startsWith('Rift Bracers')));
});
await page.keyboard.press('q');
await wait(200);
let s = await page.evaluate(() => ({ w: window.__ALIEN_HUNTER_STATE__.save.wishlist, label: (() => { const f = window.__ALIEN_HUNTER__.scene.getScene('Forge'); return f['menu'].items[f['menu'].index].label.text; })() }));
check(s.w.includes('rift_bracers') && s.label.includes('WISH'), `Q adds Rift Bracers to the wishlist (focus on "${s.label}")`);
await shot('w1-forge-wish');

// Board: RF-002 is tagged and lists the drops; the WISHLIST filter shows only it.
await open('board');
let b = await page.evaluate(() => {
  const sc = window.__ALIEN_HUNTER__.scene.getScene('Board');
  const rf = sc['menu'].items.find((x) => x.label.text.startsWith('RF-002'));
  sc['menu'].focus(rf);
  return { labels: sc['menu'].items.map((x) => x.label.text), detail: sc['detail'].list.filter((o) => o.type === 'Text').map((o) => o.text) };
});
check(b.labels.some((l) => l.startsWith('RF-002') && l.includes('WISH')) && !b.labels.some((l) => l.startsWith('HX-017') && l.includes('WISH')), 'RF-002 tagged WISH, HX-017 not');
check(b.detail.some((t) => t.startsWith('WISHLIST DROPS HERE') && t.includes('Rift Hide')), 'RF-002 lists the wishlist drops');
await shot('w2-board');
for (let i = 0; i < 2; i++) {
  await page.evaluate(() => {
    const sc = window.__ALIEN_HUNTER__.scene.getScene('Board');
    sc['menu'].items.find((x) => ['ALL', 'AVAILABLE', 'WISHLIST', 'PROMOTION'].includes(x.label.text)).activate();
  });
  await wait(300);
}
b = await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Board')['menu'].items.map((x) => x.label.text));
check(b.includes('WISHLIST') && b.filter((l) => /^[A-Z]{2}-\d{3}/.test(l)).length === 1 && b.some((l) => l.startsWith('RF-002')), `WISHLIST filter shows only RF-002 (${b.join(' | ')})`);
await shot('w3-board-filtered');
// Back to ALL for other checks
for (let i = 0; i < 2; i++) {
  await page.evaluate(() => {
    const sc = window.__ALIEN_HUNTER__.scene.getScene('Board');
    sc['menu'].items.find((x) => ['ALL', 'AVAILABLE', 'WISHLIST', 'PROMOTION'].includes(x.label.text)).activate();
  });
  await wait(300);
}

check(errors.length === 0, `no console errors ${errors.length ? JSON.stringify(errors.slice(0, 3)) : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
