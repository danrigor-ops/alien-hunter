// M9.3 browser check: the kiosk's EXCHANGE tab trades species SRC for parts, gated by research level,
// and the SUPPLIES list scrolls.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/exchange.mjs [outDir]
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

await page.goto('http://localhost:4173/');
await wait(1500);
await page.evaluate(() => {
  const G = window.__ALIEN_HUNTER_STATE__;
  G.newGame();
  G.update((s) => ({ ...s, research: { hexstalker: { rlXp: 700, src: 12 }, rifthound: { rlXp: 120, src: 9 } } }));
  const game = window.__ALIEN_HUNTER__;
  game.scene.getScenes(true).forEach((x) => x.scene.stop());
  game.scene.start('Hub');
});
await wait(1200);
await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Hub')['open']('kiosk'));
await wait(400);

// SUPPLIES: reach the last material by keyboard
const supplies = await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Kiosk')['menu'].items.filter((b) => b.listed).length);
for (let i = 0; i < supplies + 2; i++) { await page.keyboard.press('ArrowDown'); await wait(25); }
const last = await page.evaluate(() => { const m = window.__ALIEN_HUNTER__.scene.getScene('Kiosk')['menu']; const b = m.items[m.index]; return { y: b.y, v: b.visible, t: b.label.text }; });
check(last.v && last.y < 430, `supplies list scrolls (${last.t.trim()} at y ${last.y})`);
await shot('x1-supplies');

await page.keyboard.press('ArrowRight');
await wait(250);
const tab = await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Kiosk')['tab']);
check(tab === 'exchange', 'right arrow opens EXCHANGE');
const press = (name) => page.evaluate((n) => {
  const k = window.__ALIEN_HUNTER__.scene.getScene('Kiosk');
  const b = k['menu'].items.find((x) => x.label.text.startsWith(n));
  k['menu'].focus(b); // scrolls it into view, as the keys would
  b.activate();
  return k['status'].text;
}, name);
let msg = await press('Razor Talon');
let s = await page.evaluate(() => window.__ALIEN_HUNTER_STATE__.save);
check(s.inventory.razor_talon === 1 && s.research.hexstalker.src === 9, `RL 4 Hexstalker: Razor Talon for 3 SRC ("${msg}")`);
msg = await press('Phase Lens');
check(/research level 5/.test(msg), `rare organ refused before RL 5 ("${msg}")`);
msg = await press('Rift Fang');
s = await page.evaluate(() => window.__ALIEN_HUNTER_STATE__.save);
check(/research level 3/.test(msg) && !s.inventory.rift_fang, `RL 2 Rifthound: Rift Fang refused ("${msg}")`);
await shot('x2-exchange');

check(errors.length === 0, `no console errors ${errors.length ? JSON.stringify(errors.slice(0, 3)) : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
