// M10.1 browser check: Neon Core hunts span six areas. Exits load the next area, the target keeps
// its state across area changes, follows an engaged hunter, and flees through exits when it retreats.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/areas.mjs [outDir]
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
const hs = () => page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  return {
    area: s.areaId, alienArea: s.alienArea, parked: a.parked, ai: a.ai, hp: a.state.hp, revealed: a.revealed,
    broken: a.def.parts.filter((p) => a.state.parts[p.id].broken).map((p) => p.id), objective: s.objective,
    hunter: { x: Math.round(s.hunter.x), y: Math.round(s.hunter.y) }, timer: s.elapsedMs,
  };
});

await page.goto('http://localhost:4173/');
await wait(1500);
await page.evaluate(() => {
  const G = window.__ALIEN_HUNTER_STATE__;
  G.newGame();
  G.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017'], clears: { 'HX-017': 3 } }));
});
await page.evaluate(() => {
  const game = window.__ALIEN_HUNTER__;
  game.scene.getScenes(true).forEach((s) => s.scene.stop());
  game.scene.start('Board');
});
await wait(500);
await page.evaluate(() => {
  const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
  const btn = b['menu'].items.find((x) => x.label.text.startsWith('RF-002'));
  b['menu'].focus(btn); btn.activate();
});
await wait(2500);
let st = await hs();
check(st.area === 'rainmarket_alley' && st.alienArea === 'power_junction' && st.parked, `RF-002 starts in Rainmarket Alley, target dens in Power Junction (${st.area}/${st.alienArea})`);
await shot('a1-rainmarket');

// Walk east through the exit with the real controls.
await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const e = s.map.exits.find((x) => x.id === 'east');
  s.hunter.sprite.body.reset(e.rect.x - 40, e.rect.y + e.rect.h / 2);
});
await page.keyboard.down('d'); await wait(900); await page.keyboard.up('d');
await wait(700);
st = await hs();
check(st.area === 'holo_plaza' && st.hunter.x < 100, `walking into the east exit loads Holo-Plaza at its west door (${JSON.stringify(st.hunter)})`);
await shot('a2-holo-plaza');

// Every area builds and renders.
for (const id of ['power_junction', 'rooftop_gardens', 'skybridge', 'corporate_observatory']) {
  await page.evaluate((id) => window.__ALIEN_HUNTER__.scene.getScene('Hunt')['loadArea'](id), id);
  await wait(600);
  check((await hs()).area === id, `${id} loads`);
  await shot(`a3-${id}`);
}

// Find the target in Power Junction, break a part, then leave while it is fighting: it follows.
await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt')['loadArea']('power_junction'));
await wait(300);
st = await hs();
check(!st.parked, 'target is out in Power Junction when the hunter arrives');
await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  s.hunter.sprite.body.reset(s.alien.x - 60, s.alien.y);
});
await wait(2200);
const before = await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  let swing = 9000;
  for (let i = 0; i < 40 && !a.state.parts.jaw.broken; i++) a.receiveHit(swing++, a.regions().find((r) => r.id === 'jaw'), 30, 1);
  return { hp: a.state.hp, jaw: a.state.parts.jaw.broken, ai: a.ai, revealed: a.revealed };
});
check(before.revealed && before.jaw, `target revealed and jaw broken (${JSON.stringify(before)})`);
await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  if (s.alien.ai === 'retreat' || s.alien.ai === 'rest') s.alien['setAI']('pursue');
  s['takeExit'](s.map.exits.find((x) => x.id === 'west'));
});
await wait(400);
st = await hs();
check(st.area === 'holo_plaza' && st.parked, 'hunter is in Holo-Plaza; target not there yet');
await wait(1700);
st = await hs();
check(st.alienArea === 'holo_plaza' && !st.parked && st.hp === before.hp && st.broken.includes('jaw'),
  `target followed into Holo-Plaza with the same HP and broken jaw (${JSON.stringify({ a: st.alienArea, hp: st.hp, before: before.hp, broken: st.broken })})`);
await shot('a4-followed');

// Retreat: next to an exit, it flees through it and dens in the next area.
await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  const west = s.map.exits.find((x) => x.id === 'west'), east = s.map.exits.find((x) => x.id === 'east');
  s.hunter.sprite.body.reset(west.entry.x + 30, west.entry.y);
  a.body.body.reset(east.entry.x - 40, east.entry.y - a.def.footprint.h / 2);
});
// One frame so the target sees where the hunter now stands, then it breaks off.
await wait(100);
await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien['startRetreat']());
await wait(2500);
st = await hs();
check(st.alienArea === 'power_junction' && st.parked && /Power Junction/.test(st.objective), `retreating target fled east into Power Junction ("${st.objective}")`);
await shot('a5-fled');
await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  s['takeExit'](s.map.exits.find((x) => x.id === 'east'));
});
await wait(800);
st = await hs();
check(st.area === 'power_junction' && !st.parked && st.ai === 'rest' && st.hp === before.hp, `following it finds it resting in its den, still hurt (${st.ai}, hp ${st.hp})`);
await shot('a6-den');

check(errors.length === 0, `no console errors ${errors.join(' | ')}`);
await browser.close();
process.exit(failed ? 1 : 0);
