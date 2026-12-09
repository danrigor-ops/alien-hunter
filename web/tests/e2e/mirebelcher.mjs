// Ch2.2 browser check: MB-011 opens after Chapter 1 and hunts a Mirebelcher in the Rust Warrens.
// Every move runs, acid corrodes the hunter (HUD shows it, hits land harder), puddles form and
// fade, parts break and the shell exposes the gut, and Mire Waders stop corrosion.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/mirebelcher.mjs [outDir]
import { chromium } from 'playwright';

const out = process.argv[2] ?? '.';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e)); console.log('STACK', e.stack?.split('\n').slice(0, 8).join(' | ')); });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const wait = (ms) => page.waitForTimeout(ms);
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok' : 'FAIL'}: ${msg}`); if (!ok) failed++; };
const G = (fn, arg) => page.evaluate(fn, arg);
const active = () => G(() => window.__ALIEN_HUNTER__.scene.getScenes(true).map((s) => s.scene.key));
const board = async () => {
  await G(() => { const g = window.__ALIEN_HUNTER__; g.scene.getScenes(true).forEach((s) => s.scene.stop()); });
  await wait(100);
  await G(() => window.__ALIEN_HUNTER__.scene.start('Board'));
  await wait(1000);
  return G(() => window.__ALIEN_HUNTER__.scene.getScene('Board')['menu'].items.map((b) => b.label.text));
};
const deploy = async (id) => {
  await G((c) => {
    const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
    const btn = b['menu'].items.find((x) => x.label.text.startsWith(c));
    b['menu'].focus(btn); btn.activate();
  }, id);
  await wait(2500);
};
const approach = async () => {
  await G(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    if (s.alienArea !== s.areaId) s['loadArea'](s.alienArea);
    s.hunter.sprite.body.reset(s.alien.x - 70, s.alien.y);
  });
  await wait(1800);
};
const heal = () => G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s.hunter.hp = s.hunter.stats.maxHp; s.hunter.corrodedMs = 0; s.hunter.iframeMs = 0; });
/** Runs one move through its real cycle with the hunter placed `dist` away; reports what happened. */
const runMove = (mv, dist) => G(async ([mv, dist]) => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  s.hunter.sprite.body.reset(a.x - dist, a.y);
  s.hunter.iframeMs = 0;
  a['setAI']('pursue');
  a['startMove'](a.def.moves[mv], s.hunter);
  const seen = new Set();
  let corroded = false, puddles = 0, lift = null;
  for (let t = 0; t < 40; t++) {
    seen.add(a.ai);
    if (a.ai === 'recover' && lift === null) lift = a['lift'];
    corroded ||= s.hunter.corroded;
    puddles = Math.max(puddles, a.acidPuddles.length);
    // Keep the hunter planted so the move can land.
    if (s.hunter.state !== 'down') s.hunter.sprite.body.reset(a.x - dist, a.y);
    await new Promise((r) => setTimeout(r, 70));
  }
  return { states: [...seen], corroded, puddles, hp: s.hunter.hp, lift };
}, [mv, dist]);

await page.goto('http://localhost:4173/');
await wait(1500);
await G(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017'], clears: { 'HX-017': 1 } }));
});
let labels = await board();
check(labels.some((l) => l.startsWith('MB-011') && l.includes('LOCKED')), `MB-011 locked before Chapter 1 (${labels.find((l) => l.startsWith('MB-011'))})`);
await G(() => window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, flags: [...s.flags, 'story.chapter_1.completed'] })));
labels = await board();
check(labels.some((l) => l.startsWith('MB-011') && !l.includes('LOCKED')), 'MB-011 open after Chapter 1');
await shot('m1-board');
await deploy('MB-011');
let st = await G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); return { id: s.alien?.def.id, area: s.areaId, lair: s.alienArea }; });
check(st.id === 'mirebelcher' && st.area === 'lower_market' && st.lair === 'drainage_canal', `MB-011: Mirebelcher, start in Lower Market, lair in Drainage Canal (${JSON.stringify(st)})`);
await approach();
check(await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.revealed), 'it reveals as the hunter closes in');
await shot('m2-sighted');

// Moves. Spray and mortar corrode and leave puddles.
for (const [mv, dist] of [['lash', 50], ['flop', 24], ['spray', 60], ['mortar', 130], ['roll', 110]]) {
  await heal();
  const r = await runMove(mv, dist);
  check(r.states.includes('telegraph') && r.states.includes('active'), `${mv}: telegraph then active (${r.states.join(',')})`);
  if (mv === 'spray' || mv === 'mortar') check(r.corroded && r.puddles > 0, `${mv} corrodes the hunter and leaves acid puddles (corroded ${r.corroded}, puddles ${r.puddles})`);
  if (mv === 'flop') check(r.lift === 0, `flop has landed by its recovery (lift ${r.lift})`);
  if (mv === 'spray' || mv === 'mortar') {
    await G((mv) => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); const a = s.alien; s.hunter.sprite.body.reset(a.x - (mv === 'spray' ? 60 : 130), a.y); a['setAI']('pursue'); a['startMove'](a.def.moves[mv], s.hunter); }, mv);
    await wait(mv === 'spray' ? 750 : 950);
    await shot(`m3-${mv}`);
    await wait(1400);
  }
}

// Corrosion: HUD shows it, and the same hit lands harder.
await heal();
const dmg = await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const h = s.hunter;
  h.corrodedMs = 0; h.iframeMs = 0; h.hp = 100; h.takeHit(12, h.x + 20, h.y); const plain = 100 - h.hp;
  h.iframeMs = 0; h.hp = 100; h.corrode(6000); h.takeHit(12, h.x + 20, h.y); const corroded = 100 - h.hp;
  return { plain, corroded };
});
await wait(200);
const hud = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hud')['status'].text);
check(dmg.plain === 12 && dmg.corroded === 16, `corroded hits land harder (${dmg.plain} -> ${dmg.corroded})`);
check(hud.startsWith('CORRODED'), `HUD shows corrosion ("${hud}")`);
await shot('m4-corroded');
await wait(500);

// Puddles fade: hold it in a trap so it makes no new ones, then wait them out.
await heal();
const before = await G(() => {
  const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien;
  a['addPuddle'](a.x + 40, a.y + 30);
  a.trap(12000);
  return a.acidPuddles.length;
});
await wait(8000);
const after = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.acidPuddles.length);
check(before > 0 && after === 0, `puddles dry up (${before} -> ${after})`);

// Breaks.
const brk = await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  a.state.hp = a.state.maxHp;
  let swing = 1000;
  for (const p of a.def.parts) {
    for (let i = 0; i < 60 && !a.state.parts[p.id].broken; i++) {
      const r = a.regions().find((x) => x.id === p.id);
      if (r) a.receiveHit(swing++, r, 30, 1);
    }
  }
  return { broken: a.def.parts.filter((p) => a.state.parts[p.id].broken).length, gut: a.regions().some((r) => r.id === 'gut'), disabled: [...a.disabledMoves].sort() };
});
check(brk.broken === 3, `all three parts broken (${brk.broken})`);
check(brk.gut, 'soft gut exposed after the shell cracks');
check(brk.disabled.join() === 'mortar,roll,spray', `breaks disarm mortar, roll, spray (${brk.disabled})`);
await wait(1200);
await shot('m5-broken');

await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien; let swing = 5000;
  while (a.alive) a.receiveHit(swing++, a.regions().find((r) => r.id === 'body'), 60, 1);
  s['victory']();
});
await wait(4500);
check((await active()).includes('Results'), 'victory reaches results');
const resButtons = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Results')['menu'].items.map((b) => b.label.text));
check(resButtons.includes('REPLAY CONTRACT'), 'Guild contract can be replayed');
await shot('m6-results');

// Mire Waders: acid no longer corrodes.
await G(() => window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, inventory: { ...s.inventory, mire_waders: 1 }, equipped: { ...s.equipped, legs: 'mire_waders' } })));
await board();
await deploy('MB-011');
await approach();
await heal();
const r = await runMove('spray', 60);
const hp = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter.hp);
check(!r.corroded && hp < 100, `with Mire Waders the spray still hurts but does not corrode (corroded ${r.corroded}, hp ${hp})`);
await shot('m7-waders');

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
await browser.close();
process.exit(failed ? 1 : 0);
