// M10.4 browser check: the Nexus District hub opens each facility on the right screen and tab;
// Ghost Rail free roam is locked until full access, then all six areas load.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/nexus.mjs [outDir]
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
const toHub = async () => {
  await G(() => window.__ALIEN_HUNTER__.scene.getScenes(true).forEach((s) => s.scene.stop()));
  await wait(100);
  await G(() => window.__ALIEN_HUNTER__.scene.start('Hub'));
  await wait(1000);
};

await page.goto('http://localhost:4173/');
await wait(1500);
await G(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed'] }));
});
await toHub();
await shot('n1-hub');

// Walk to each facility spot and press E.
const expect = {
  board: ['Board', null], forge: ['Forge', 'BIOFORGE // CRAFT'], clinic: ['Forge', 'AUGMENT CLINIC // AUGMENT'],
  quarters: ['Forge', 'HUNTER QUARTERS // LOCKER'], kiosk: ['Kiosk', 'SUPPLY MARKET // STASH'],
  institute: ['Kiosk', 'XENOBIOLOGY INSTITUTE // SRC EXCHANGE'], gate: ['Board', null],
};
for (const [id, [scene, header]] of Object.entries(expect)) {
  await toHub();
  await G((id) => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hub'); const p = h['map'].points[id]; h.hunter.sprite.body.reset(p.x, p.y + 4); }, id);
  await wait(250);
  const label = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hub').focus?.label);
  await page.keyboard.press('e');
  await wait(500);
  const got = await G((k) => ({ active: window.__ALIEN_HUNTER__.scene.isActive(k), header: window.__ALIEN_HUNTER__.scene.getScene(k)['header']?.text }), scene);
  check(got.active && (!header || got.header === header), `${id} ("${label}") opens ${scene}${header ? ` on "${got.header}"` : ''}`);
  if (id === 'institute') await shot('n2-institute');
}

// Ghost Rail free roam: locked now.
await toHub();
await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hub')['open']('board'));
await wait(400);
await G(() => { const b = window.__ALIEN_HUNTER__.scene.getScene('Board'); b['menu'].items.find((x) => x.label.text === 'FREE ROAM').activate(); });
await wait(300);
const texts = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Board')['detail'].list.filter((o) => o.type === 'Text').map((o) => o.text));
check(texts.some((t) => t.startsWith('Locked. Full Ghost Rail access')), 'Ghost Rail free roam shows locked behind full access');
await shot('n3-roam-locked');

// With full access (as Chapter 4 will grant), every area loads.
await G(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.update((s) => ({ ...s, flags: [...s.flags, 'region.ghost_rail.full_access'] }));
  window.__ALIEN_HUNTER__.scene.getScenes(true).forEach((s) => s.scene.stop());
  S.explore = { regionId: 'ghost_rail_line' };
  window.__ALIEN_HUNTER__.scene.start('Explore');
});
await wait(1500);
for (const id of ['entry_station', 'platform_09', 'service_tunnel', 'train_graveyard', 'power_substation', 'alien_nest']) {
  await G((id) => window.__ALIEN_HUNTER__.scene.getScene('Explore')['loadArea'](id), id);
  await wait(500);
  const a = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Explore').stage.areaId);
  check(a === id, `Ghost Rail ${id} loads`);
  await shot(`n4-${id}`);
}

check(errors.length === 0, `no console errors ${errors.join(' | ')}`);
await browser.close();
process.exit(failed ? 1 : 0);
