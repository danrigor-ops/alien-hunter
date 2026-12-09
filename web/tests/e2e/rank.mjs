// M9.1 browser check: an older save earns HR for past clears; the hub, board and results show rank,
// XP and the promotion assignment.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/rank.mjs [outDir]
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
const restart = async (key) => {
  // Stop first and start a frame later, so restarting a running scene is not undone by its own stop.
  await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScenes(true).forEach((s) => s.scene.stop()));
  await wait(100);
  await page.evaluate((k) => window.__ALIEN_HUNTER__.scene.start(k), key);
};

await page.goto('http://localhost:4173/');
await wait(1500);
// A v8 veteran: 10 Hexstalker, 4 Rifthound, 2 Glasswraith clears = 800 + 400 + 240 = 1440 HRXP -> HR 4.
const v8 = await page.evaluate(() => {
  const G = window.__ALIEN_HUNTER_STATE__;
  G.newGame();
  return { ...G.save, version: 8, clears: { 'HX-017': 10, 'RF-002': 4, 'GW-004': 2 }, flags: [...G.save.flags, 'tutorial.hexstalker.completed'] };
});
await page.evaluate((v) => localStorage.setItem('alien-hunter/save', JSON.stringify(v)), v8);
await page.reload();
await wait(2000);
const prog = await page.evaluate(() => window.__ALIEN_HUNTER_STATE__.save.progression);
check(prog.hrXp === 1440 && prog.hunterRank === 4, `v8 veteran migrates to HR ${prog.hunterRank} with ${prog.hrXp} HRXP`);

await restart('Hub');
await wait(1200);
const hud = await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('HubHud')['rank'].text);
check(hud.startsWith('HR 4'), `hub shows rank ("${hud}")`);
await shot('r1-hub');

await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Hub')['open']('board'));
await wait(500);
const board = await page.evaluate(() => {
  const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
  return { labels: b['menu'].items.map((x) => x.label.text), texts: b.children.list.filter((o) => o.type === 'Text').map((o) => o.text) };
});
check(board.texts.some((t) => t.includes('GLASS CEILING')), 'board shows the HR 4 promotion assignment');
check(board.labels.some((l) => l.startsWith('GW-004') && l.includes('PROMO')), 'promotion contract is marked');
await shot('r2-board');

// Results after the promotion hunt: settle a GW-004 hunt with two parts through the game's own systems.
await page.evaluate(() => {
  const G = window.__ALIEN_HUNTER_STATE__;
  G.update((s) => ({ ...s, progression: { hrXp: 1590, hunterRank: 4 } }));
});
await restart('Board');
await wait(500);
await page.evaluate(() => {
  const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
  b['menu'].items.find((x) => x.label.text.startsWith('GW-004')).activate();
});
await wait(2500);
// Break two parts and finish it through the alien's own hit path.
await page.evaluate(() => {
  const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien;
  a.reveal();
});
await wait(1500);
await page.evaluate(() => {
  const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien;
  let n = 9000;
  for (const p of ['prism', 'fins']) for (let i = 0; i < 20 && !a.state.parts[p]?.broken; i++) a.receiveHit(n++, { id: p, x: 0, y: 0, r: 1 }, 60, 1);
  for (let i = 0; i < 60 && a.alive; i++) a.receiveHit(n++, { id: 'body', x: 0, y: 0, r: 1 }, 200, 1);
  // The scene's hit loop calls victory on a kill; these hits came from outside it.
  if (!a.alive) window.__ALIEN_HUNTER__.scene.getScene('Hunt')['victory']();
});
await wait(4500);
const res = await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER_STATE__.save;
  return { active: window.__ALIEN_HUNTER__.scene.getScenes(true).map((x) => x.scene.key), rank: s.pendingRewards?.rank, prog: s.progression, flags: s.flags };
});
check(res.active.includes('Results'), `hunt ends on the results screen (${res.active})`);
check(res.rank?.promotion === 'Glass Ceiling' && res.flags.includes('promotion.hr4'), `promotion cleared (${JSON.stringify(res.rank)})`);
check(res.prog.hunterRank === 5, `banked XP counts at once: HR ${res.prog.hunterRank} with ${res.prog.hrXp} HRXP`);
await shot('r3-results');

check(errors.length === 0, `no console errors ${errors.length ? JSON.stringify(errors.slice(0, 3)) : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
