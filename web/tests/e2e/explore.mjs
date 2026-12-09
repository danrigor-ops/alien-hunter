// M10.2 browser check: free roam from the board, gathering into the field pack, banking at the
// beacon, losing the pack when leaving without extracting or failing a hunt, and no node refill
// from leaving and re-entering an area.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/explore.mjs [outDir]
import { chromium } from 'playwright';

const out = process.argv[2] ?? '.';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e)); console.log('STACK', e.stack?.split('\n').slice(0, 6).join(' | ')); });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const wait = (ms) => page.waitForTimeout(ms);
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok' : 'FAIL'}: ${msg}`); if (!ok) failed++; };
const G = (fn, arg) => page.evaluate(fn, arg);
const toBoard = async () => {
  await G(() => window.__ALIEN_HUNTER__.scene.getScenes(true).forEach((s) => s.scene.stop()));
  await wait(100);
  await G(() => window.__ALIEN_HUNTER__.scene.start('Hub'));
  await wait(1000);
  await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hub')['open']('board'));
  await wait(400);
};
const press = (label) => G((l) => {
  const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
  const btn = [...b['menu'].items, ...b['detail'].list].find((x) => x.label?.text === l);
  btn.activate();
}, label);
const scene = (key) => G((k) => window.__ALIEN_HUNTER__.scene.isActive(k), key);
const st = (key = 'Explore') => G((k) => {
  const s = window.__ALIEN_HUNTER__.scene.getScene(k);
  const S = window.__ALIEN_HUNTER_STATE__;
  return { area: s.stage?.areaId, field: { ...S.field }, inv: { ...S.save.inventory }, gathered: { ...S.save.gathered }, exp: S.save.expeditions, prompt: s.prompt,
    nodes: s.stage?.nodes.map((n) => ({ key: n.key, ready: n.ready })) };
}, key);
const goNode = (id, key = 'Explore') => G(([id, k]) => {
  const s = window.__ALIEN_HUNTER__.scene.getScene(k);
  const n = s.stage.nodes.find((x) => x.key.endsWith('/' + id));
  s.hunter.sprite.body.reset(n.x, n.y + 10);
}, [id, key]);
const use = async () => { await wait(150); await page.keyboard.press('e'); await wait(300); };

await page.goto('http://localhost:4173/');
await wait(1500);
await G(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed'] }));
});

// Trip 1: gather, leave the area and come back (no refill), then quit without extracting.
await toBoard();
await press('FREE ROAM');
await wait(200);
await shot('e1-board-roam');
await press('EXPLORE');
await wait(1800);
let s = await st();
check(await scene('Explore') && await scene('Hud') && s.area === 'rainmarket_alley' && s.exp === 1, `EXPLORE starts free roam in Rainmarket Alley (expedition ${s.exp})`);
await goNode('g1');
await wait(150);
s = await st();
check(s.prompt.includes('GATHER SCRAP'), `prompt at a node: "${s.prompt}"`);
await use();
s = await st();
check((s.field.scrap_alloy ?? 0) >= 2 && !(s.inv.scrap_alloy > 0) && s.gathered['neon_core/rainmarket_alley/g1'] === 1, `gathering fills the pack, not the stash (${JSON.stringify(s.field)})`);
await shot('e2-gathered');
await G(() => { const x = window.__ALIEN_HUNTER__.scene.getScene('Explore'); x['takeExit'](x.stage.map.exits.find((e) => e.id === 'east')); });
await wait(600);
await G(() => { const x = window.__ALIEN_HUNTER__.scene.getScene('Explore'); x['takeExit'](x.stage.map.exits.find((e) => e.id === 'west')); });
await wait(600);
s = await st();
check(s.area === 'rainmarket_alley' && s.nodes.find((n) => n.key.endsWith('/g1')).ready === false, 'leaving and re-entering does not refill the node');
await goNode('g1');
await use();
check((await st()).field.scrap_alloy === s.field.scrap_alloy, 'the spent node gives nothing more');
// Quit through the pause menu: needs a confirm, and the pack is lost.
await page.keyboard.press('Escape');
await wait(300);
await G(() => { const p = window.__ALIEN_HUNTER__.scene.getScene('Pause'); p['menu'].items.find((b) => b.label.text === 'RETURN TO HUB').activate(); });
await G(() => { const p = window.__ALIEN_HUNTER__.scene.getScene('Pause'); p['menu'].items.find((b) => b.label.text.startsWith('CONFIRM')).activate(); });
await wait(1600);
s = await st('Hub');
check(await scene('Hub') && !(s.inv.scrap_alloy > 0), 'returning without extracting loses the pack');
await shot('e3-hub-lost');

// Trip 2: g1 is still spent; gather g2 and bank at the beacon.
await toBoard();
await press('FREE ROAM');
await press('EXPLORE');
await wait(1800);
s = await st();
check(s.exp === 2 && s.nodes.find((n) => n.key.endsWith('/g1')).ready === false, 'next trip: the node is still spent');
await goNode('g2');
await use();
s = await st();
const coolant = s.field.coolant_gel;
check(coolant >= 1, `gathered coolant (${coolant})`);
await G(() => { const x = window.__ALIEN_HUNTER__.scene.getScene('Explore'); const b = x.stage.beacon; x.hunter.sprite.body.reset(b.x, b.y + 8); });
await wait(200);
s = await st();
check(s.prompt.includes('BANK AND EXTRACT'), `beacon prompt: "${s.prompt}"`);
await use();
await wait(400);
await shot('e4-extract');
await wait(2600);
s = await st('Hub');
check(await scene('Hub') && s.inv.coolant_gel === coolant, `extracting banks the pack into the stash (${s.inv.coolant_gel})`);
await shot('e5-hub-banked');

// A hunt (expedition 3): g1 has refilled; gather it, then fail the hunt: the pack is lost.
await toBoard();
await G(() => { const b = window.__ALIEN_HUNTER__.scene.getScene('Board'); b['menu'].items.find((x) => x.label.text.startsWith('RF-002')).activate(); });
await wait(2500);
s = await st('Hunt');
check(s.exp === 3 && s.nodes.find((n) => n.key.endsWith('/g1')).ready === true, 'two expeditions later the node has refilled');
await goNode('g1', 'Hunt');
await use();
s = await st('Hunt');
check(s.field.scrap_alloy >= 2, 'nodes can be gathered during a hunt');
await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').failure('test'));
await wait(3200);
const res = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Results').children.list.filter((o) => o.type === 'Text').map((o) => o.text).find((t) => t.startsWith('UNBANKED')));
check(!!res && !((await st('Hub')).inv.scrap_alloy > 0), `a failed hunt loses unbanked gathering ("${res}")`);
await shot('e6-results-lost');

check(errors.length === 0, `no console errors ${errors.join(' | ')}`);
await browser.close();
process.exit(failed ? 1 : 0);
