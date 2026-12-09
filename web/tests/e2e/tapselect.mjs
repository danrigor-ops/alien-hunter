// Forge and board lists with a real mouse: a click only selects a row, CRAFT/DEPLOY act, and dragging scrolls.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/tapselect.mjs [outDir]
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
// UI coordinates (960x540) to page pixels.
const box = async () => page.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.x, y: r.y, s: r.width / 960 }; });
const at = async (x, y) => { const b = await box(); return [b.x + x * b.s, b.y + y * b.s]; };
const click = async (x, y) => { const [px, py] = await at(x, y); await page.mouse.click(px, py); await wait(150); };

await page.goto('http://localhost:4173/');
await wait(1500);
await page.evaluate(() => {
  const G = window.__ALIEN_HUNTER_STATE__;
  G.newGame();
  G.update((s) => {
    const inventory = { ...s.inventory };
    for (const k of 'glass_shard hex_chitin mirror_fin optical_membrane phase_membrane prism_fragment razor_talon reinforced_chitin rift_fang rift_hide rift_quill rift_sinew scythe_shard veil_silk'.split(' ')) inventory[k] = 50;
    return { ...s, credits: 9999, inventory, flags: [...s.flags, 'tutorial.hexstalker.completed'] };
  });
});

await open('forge');
const forge = () => page.evaluate(() => {
  const f = window.__ALIEN_HUNTER__.scene.getScene('Forge');
  const rows = f['menu'].items.filter((b) => b.listed);
  return { focus: f['menu'].items[f['menu'].index].label.text, armed: f['armed'], rows: rows.map((b) => ({ t: b.label.text, y: b.y, v: b.visible })), inv: JSON.stringify(window.__ALIEN_HUNTER_STATE__.save.inventory) };
});
let f0 = await forge();
const ready = f0.rows.find((r) => r.v && r.t.includes('READY') && r !== f0.rows[0]);
check(!!ready, `a READY recipe is on screen (${ready?.t})`);
await click(170, ready.y);
let f1 = await forge();
check(f1.focus === ready.t && f1.armed === null && f1.inv === f0.inv, 'clicking a row selects it and crafts nothing');
await shot('t1-selected');
await click(764, 430);
let f2 = await forge();
check(f2.armed !== null && f2.inv === f0.inv, 'first CRAFT press asks to confirm');
await click(764, 430);
let f3 = await forge();
check(f3.inv !== f0.inv, 'second CRAFT press crafts');

// Drag the list up: it scrolls and nothing is selected or crafted.
const before = await forge();
const [sx, sy] = await at(170, 380), [, ey] = await at(170, 130);
await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.move(sx, ey, { steps: 12 }); await page.mouse.up();
await wait(150);
const after = await forge();
const firstVisible = (st) => st.rows.findIndex((r) => r.v);
check(firstVisible(after) > firstVisible(before), `dragging scrolls the list (first row ${firstVisible(before)} -> ${firstVisible(after)})`);
check(after.focus === before.focus && after.inv === before.inv, 'a drag does not select or craft');
await shot('t2-dragged');

// Board: clicking a contract only selects it; DEPLOY is separate.
await open('board');
const board = () => page.evaluate(() => {
  const sc = window.__ALIEN_HUNTER__.scene.getScene('Board');
  return { focus: sc['menu'].items[sc['menu'].index].label.text, rows: sc['menu'].items.filter((b) => b.listed).map((b) => ({ t: b.label.text, y: b.y })), hunting: window.__ALIEN_HUNTER__.scene.isActive('Hunt') || window.__ALIEN_HUNTER__.scene.isActive('Loadout') };
});
const bd = await board();
const rf = bd.rows.find((r) => r.t.startsWith('RF-002'));
await click(166, rf.y);
const bd2 = await board();
check(bd2.focus.startsWith('RF-002') && !bd2.hunting && (await page.evaluate(() => window.__ALIEN_HUNTER__.scene.isActive('Board'))), 'clicking a contract selects it without deploying');
await shot('t3-board');

check(errors.length === 0, `no console errors ${errors.join(' | ')}`);
await browser.close();
process.exit(failed ? 1 : 0);
