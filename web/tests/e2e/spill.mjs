// Ch3.1 browser check: The Spill free roam opens after Chapter 2, the board lists it as a third
// EXPLORE, every area loads and links up, the conveyor shortcut opens from the crane field side,
// and the Scrap Entrance beacon banks the pack.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/spill.mjs [outDir]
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
  await wait(1200);
  for (let i = 0; i < 8 && (await G(() => window.__ALIEN_HUNTER__.scene.isActive('Dialogue'))); i++) { await page.keyboard.press('Escape'); await wait(250); }
  await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hub')['open']('board'));
  await wait(400);
};
const press = (label) => G((l) => {
  const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
  [...b['menu'].items, ...b['detail'].list].find((x) => x.label?.text === l).activate();
}, label);
const exploreButtons = () => G(() => window.__ALIEN_HUNTER__.scene.getScene('Board')['detail'].list.filter((x) => x.label?.text === 'EXPLORE').map((b) => Math.round(b.y)));
const st = (key = 'Explore') => G((k) => {
  const s = window.__ALIEN_HUNTER__.scene.getScene(k);
  const S = window.__ALIEN_HUNTER_STATE__;
  return { region: S.explore?.regionId, area: s.stage?.areaId, prompt: s.prompt, field: { ...S.field }, inv: { ...S.save.inventory }, flags: S.save.flags };
}, key);
const takeExit = async (id) => { await G((id) => { const x = window.__ALIEN_HUNTER__.scene.getScene('Explore'); x['takeExit'](x.stage.map.exits.find((e) => e.id === id)); }, id); await wait(700); };
const toExitEntry = (id) => G((id) => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Explore');
  const e = s.stage.map.exits.find((x) => x.id === id);
  s.hunter.sprite.body.reset(e.entry.x, e.entry.y);
}, id);

await page.goto('http://localhost:4173/');
await wait(1500);
await G(() => { const S = window.__ALIEN_HUNTER_STATE__; S.newGame(); S.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed', 'story.chapter_1.completed'] })); });

// Before Chapter 2 is done: listed but locked, two EXPLORE (Neon Core, Rust Warrens).
await toBoard();
await press('FREE ROAM');
await wait(200);
check((await exploreButtons()).length === 2, 'before Chapter 2 only Neon Core and the Rust Warrens can be explored');
let texts = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Board')['detail'].list.filter((o) => o.type === 'Text').map((o) => o.text));
check(texts.includes('THE SPILL') && texts.some((t) => t.startsWith('Locked. The Spill opens')), 'The Spill shown as locked');
await shot('p1-locked');

// Chapter 2 done: three EXPLORE buttons, on separate rows.
await G(() => window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, flags: [...s.flags, 'story.chapter_2.completed'] })));
await toBoard();
await press('FREE ROAM');
await wait(200);
const ys = await exploreButtons();
check(ys.length === 3 && new Set(ys).size === 3 && Math.max(...ys) < 520, `one EXPLORE per open region, on separate rows, on screen (${ys})`);
await shot('p2-board');
await G(() => { const b = window.__ALIEN_HUNTER__.scene.getScene('Board'); b['detail'].list.filter((x) => x.label?.text === 'EXPLORE')[2].activate(); });
await wait(1800);
let s = await st();
check(s.region === 'the_spill' && s.area === 'scrap_entrance', `the third EXPLORE starts at the Scrap Entrance (${s.region}/${s.area})`);
await shot('p3-scrap-entrance');

// Walk the loop: entrance -> smelter -> refinery -> pit -> crane field -> reservoir -> entrance.
const route = [['east', 'smelter_yard'], ['east', 'refinery_interior'], ['south', 'gravemolt_pit'], ['west', 'magnet_crane_field'], ['west', 'toxic_reservoir'], ['north', 'scrap_entrance']];
for (const [exit, area] of route) {
  await takeExit(exit);
  s = await st();
  check(s.area === area, `${exit} exit leads to ${area} (${s.area})`);
  if (area !== 'scrap_entrance') await shot(`p4-${area}`);
}

// Conveyor: sealed from the smelter yard, opened from the crane field.
await takeExit('east');
await toExitEntry('conveyor');
await wait(250);
s = await st();
check(s.prompt.startsWith('SEALED'), `smelter side of the conveyor is sealed ("${s.prompt}")`);
await G(() => window.__ALIEN_HUNTER__.scene.getScene('Explore')['loadArea']('magnet_crane_field'));
await wait(300);
await toExitEntry('conveyor');
await wait(250);
s = await st();
check(s.prompt.includes('OPEN SHORTCUT'), `crane field side offers to open it ("${s.prompt}")`);
await page.keyboard.press('e');
await wait(400);
check((await st()).flags.includes('shortcut.sp_conveyor'), 'opening saves the shortcut flag');
await takeExit('conveyor');
check((await st()).area === 'smelter_yard', 'the open conveyor leads to the smelter yard');

// Gather at the entrance and bank at the beacon.
await G(() => window.__ALIEN_HUNTER__.scene.getScene('Explore')['loadArea']('scrap_entrance'));
await wait(300);
await G(() => { const x = window.__ALIEN_HUNTER__.scene.getScene('Explore'); const n = x.stage.nodes.find((n) => n.key.endsWith('/g1')); x.hunter.sprite.body.reset(n.x, n.y + 10); });
await wait(200);
await page.keyboard.press('e');
await wait(300);
s = await st();
const scrap = s.field.scrap_alloy ?? 0;
check(scrap >= 2, `gathered scrap at the Scrap Entrance (${scrap})`);
await G(() => { const x = window.__ALIEN_HUNTER__.scene.getScene('Explore'); const b = x.stage.beacon; x.hunter.sprite.body.reset(b.x, b.y + 8); });
await wait(250);
s = await st();
check(s.prompt.includes('BANK AND EXTRACT'), `Scrap Entrance beacon prompt ("${s.prompt}")`);
await page.keyboard.press('e');
await wait(3200);
check(await G(() => window.__ALIEN_HUNTER__.scene.isActive('Hub')) && (await G(() => window.__ALIEN_HUNTER_STATE__.save.inventory.scrap_alloy)) === scrap, 'extracting banks the pack');

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
await browser.close();
process.exit(failed ? 1 : 0);
