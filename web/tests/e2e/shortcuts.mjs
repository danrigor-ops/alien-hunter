// M10.3 browser check: a sealed shortcut blocks from the near side, opens from the far side, stays
// open on later trips; hazards warn, then hurt (never downing you in free roam).
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/shortcuts.mjs [outDir]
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
const explore = async () => {
  await G(() => window.__ALIEN_HUNTER__.scene.getScenes(true).forEach((s) => s.scene.stop()));
  await wait(100);
  await G(() => { window.__ALIEN_HUNTER_STATE__.explore = { regionId: 'neon_core' }; window.__ALIEN_HUNTER__.scene.start('Explore'); });
  await wait(1500);
};
const st = () => G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Explore');
  return { area: s.stage.areaId, prompt: s.prompt, hp: s.hunter.hp, x: Math.round(s.hunter.x), flags: window.__ALIEN_HUNTER_STATE__.save.flags };
});
const toExitEntry = (id) => G((id) => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Explore');
  const e = s.stage.map.exits.find((x) => x.id === id);
  s.hunter.sprite.body.reset(e.entry.x, e.entry.y);
}, id);
const load = (id) => G((id) => window.__ALIEN_HUNTER__.scene.getScene('Explore')['loadArea'](id), id);

await page.goto('http://localhost:4173/');
await wait(1500);
await G(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed'] }));
});
await explore();

// Near side: sealed, cannot be opened, cannot be walked through.
await toExitEntry('hatch');
await wait(200);
let s = await st();
check(s.prompt.startsWith('SEALED'), `Rainmarket side of the hatch is sealed ("${s.prompt}")`);
await page.keyboard.down('a'); await wait(1200); await page.keyboard.up('a');
await wait(300);
s = await st();
check(s.area === 'rainmarket_alley' && s.x >= 20, `walking into the sealed hatch goes nowhere (x=${s.x})`);
await shot('s1-sealed');

// Far side: open it.
await load('power_junction');
await wait(300);
await toExitEntry('hatch');
await wait(200);
s = await st();
check(s.prompt.includes('OPEN SHORTCUT'), `Power Junction side offers to open it ("${s.prompt}")`);
await page.keyboard.press('e');
await wait(400);
s = await st();
check(s.flags.includes('shortcut.nc_hatch'), 'opening saves the shortcut flag');
await shot('s2-opened');
await page.keyboard.down('d'); await wait(1200); await page.keyboard.up('d');
await wait(700);
s = await st();
check(s.area === 'rainmarket_alley', `walking through the open hatch arrives in Rainmarket Alley (${s.area})`);

// Next trip: still open from the near side.
await explore();
await toExitEntry('hatch');
await wait(200);
s = await st();
check(!s.prompt.startsWith('SEALED'), 'on a later trip the hatch is still open');
await page.keyboard.down('a'); await wait(1000); await page.keyboard.up('a');
await wait(700);
check((await st()).area === 'power_junction', 'and leads straight to Power Junction');

// Hazard: stand in a live cable trench.
await load('power_junction');
await wait(200);
await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Explore');
  const z = s.stage.map.hazards.find((h) => h.id === 'arc_w');
  s.hunter.sprite.body.reset(z.rect.x + z.rect.w / 2, z.rect.y + z.rect.h / 2);
  s.hunter.hp = 30;
});
let hpMin = 30, sawLive = false;
for (let i = 0; i < 24; i++) {
  await wait(250);
  const r = await G(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Explore');
    const z = s.stage.map.hazards.find((h) => h.id === 'arc_w');
    const t = (s.elapsedMs + z.offsetMs) % z.periodMs;
    // Hold the hunter in the zone.
    s.hunter.sprite.body.reset(z.rect.x + z.rect.w / 2, z.rect.y + z.rect.h / 2);
    return { hp: s.hunter.hp, live: t >= z.periodMs - z.activeMs };
  });
  hpMin = Math.min(hpMin, r.hp);
  if (r.live && !sawLive) { sawLive = true; await shot('s3-hazard-live'); }
}
check(sawLive && hpMin < 30 && hpMin >= 1, `a live trench hurts, but free roam never downs you (hp ${hpMin})`);

check(errors.length === 0, `no console errors ${errors.join(' | ')}`);
await browser.close();
process.exit(failed ? 1 : 0);
