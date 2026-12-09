// Hexstalker final-art check: Dennis's frames load and the pose follows the fight: idle, the
// scythe raise and swing, the lunge, the crest screech, a part break, the trap, capture and death.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/hexart.mjs [outDir]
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
const G = (fn, arg) => page.evaluate(fn, arg);
const frame = () => G(() => Number(window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.art.frame.name));
const fresh = async () => {
  await G(() => { const g = window.__ALIEN_HUNTER__; g.scene.getScenes(true).forEach((s) => s.scene.stop()); });
  await wait(100);
  await G(() => window.__ALIEN_HUNTER__.scene.start('Board'));
  await wait(1000);
  await G(() => {
    const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
    const btn = b['menu'].items.find((x) => x.label.text.startsWith('HX-017'));
    b['menu'].focus(btn); btn.activate();
  });
  await wait(2500);
  await G(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    if (s.alienArea !== s.areaId) s['loadArea'](s.alienArea);
    s.hunter.sprite.body.reset(s.alien.x - 60, s.alien.y);
    s.hunter.hp = 9999;
  });
  await wait(1800);
};
/** Starts a move and samples the frame shown in its telegraph and active phases. */
const during = (mv) => G(async (mv) => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  s.hunter.hp = 9999;
  a['setAI']('pursue');
  a['startMove'](a.def.moves[mv], s.hunter);
  const seen = {};
  for (let t = 0; t < 50 && a.ai !== 'recover'; t++) {
    (seen[a.ai] ??= new Set()).add(Number(a.art.frame.name));
    await new Promise((r) => setTimeout(r, 40));
  }
  return Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, [...v]]));
}, mv);

await page.goto('http://localhost:4173/');
await wait(1500);
check(await G(() => window.__ALIEN_HUNTER__.textures.get('hx-art').frameTotal - 1 >= 75), 'all 75 Hexstalker frames load');
await G(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed'] }));
});
await fresh();
check(await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.def.id === 'hexstalker'), 'HX-017 hunts a Hexstalker');
check(await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.revealed), 'it reveals as the hunter closes in');
await G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s.alien.cooldownMs = 99999; s.hunter.sprite.body.reset(s.alien.x - 140, s.alien.y); });
await wait(600);
check((await frame()) >= 15 && (await frame()) <= 32, `idle or walk frame shows (${await frame()})`);
await shot('h1-idle');
const life = await G(async () => {
  const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien;
  const seen = new Set();
  let glow = false;
  for (let i = 0; i < 12; i++) {
    seen.add(a.art.scaleY.toFixed(4));
    glow ||= a.glow.visible && a.glow.alpha > 0;
    await new Promise((r) => setTimeout(r, 80));
  }
  return { poses: seen.size, glow };
});
check(life.poses > 4 && life.glow, `at rest it breathes and the crest glows (${JSON.stringify(life)})`);
let f = await during('slashR');
check(f.telegraph?.some((x) => x === 33 || x === 34) && f.active?.some((x) => x === 36 || x === 37), `right scythe sweep (${JSON.stringify(f)})`);
f = await during('slashL');
check(f.telegraph?.includes(35) && f.active?.some((x) => x === 38 || x === 39), `left scythe chop (${JSON.stringify(f)})`);
const ghosts = G(async () => {
  let most = 0;
  for (let i = 0; i < 40; i++) {
    most = Math.max(most, window.__ALIEN_HUNTER__.scene.getScene('Hunt').children.list.filter((c) => c.texture?.key === 'hx-art' && c.blendMode === 1).length);
    await new Promise((r) => setTimeout(r, 30));
  }
  return most;
});
f = await during('lunge');
const g = await ghosts;
check(g >= 2, `the lunge leaves afterimages (${g})`);
check(f.active?.some((x) => x >= 44 && x <= 46), `lunge frame (${JSON.stringify(f)})`);
f = await during('crestPulse');
check(f.telegraph?.some((x) => x === 40 || x === 41), `crest pulse uses the screech (${JSON.stringify(f)})`);
await G(() => { const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien; a['setAI']('pursue'); a['startMove'](a.def.moves.slashR, window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter); });
await wait(500);
await shot('h2-slash');
// Sever the right scythe: the reaction frame, then the one-armed stance stays.
await G(() => {
  const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien;
  a['setAI']('pursue'); a.state.hp = a.state.maxHp;
  let swing = 9000;
  for (let i = 0; i < 80 && !a.state.parts.scythe_r.broken; i++) a.receiveHit(swing++, a.regions().find((r) => r.id === 'scythe_r'), 30, 1);
});
await wait(1500);
const sev = await G(() => { const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien; a.cooldownMs = 99999; return a['baseFrame'](false); });
check(sev === 73, `after the sever it stands one-armed (${sev})`);
await shot('h3-severed');
await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.trap(15000));
await wait(300);
check(await frame() === 12, `trapped frame (${await frame()})`);
await shot('h4-trapped');
await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.capture());
await wait(800);
check(await frame() === 13, `captured frame (${await frame()})`);
await shot('h5-captured');
await fresh();
await G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); const a = s.alien; a.state.hp = 1; a.receiveHit(99999, a.regions()[0], 500, 1); });
await wait(1600);
check(await frame() === 64, `dead frame (${await frame()})`);
await shot('h6-dead');
check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
await browser.close();
process.exit(failed ? 1 : 0);
