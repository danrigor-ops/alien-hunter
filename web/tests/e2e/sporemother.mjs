// Ch2.3 browser check: SM-013 hunts a Sporemother in the Spore Nursery. Every move runs, spore
// clouds leave the hunter Spored (HUD shows it, stamina recovers slowly), mines drift and pop,
// Veil Step moves it to clear floor, parts break and the veil exposes the heart, and the
// Sporeveil Hood halves the status.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/sporemother.mjs [outDir]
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
const heal = () => G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s.hunter.hp = s.hunter.stats.maxHp; s.hunter.corrodedMs = 0; s.hunter.sporedMs = 0; s.hunter.iframeMs = 0; });
/** Runs one move through its real cycle with the hunter placed `dist` away; reports what happened. */
const runMove = (mv, dist) => G(async ([mv, dist]) => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  s.hunter.sprite.body.reset(a.x - dist, a.y);
  s.hunter.iframeMs = 0;
  a['setAI']('pursue');
  a['startMove'](a.def.moves[mv], s.hunter);
  const seen = new Set();
  const from = { x: Math.round(a.x), y: Math.round(a.y) };
  let spored = false, clouds = 0, mines = 0;
  for (let t = 0; t < 45; t++) {
    seen.add(a.ai);
    spored ||= s.hunter.spored;
    clouds = Math.max(clouds, a.sporeClouds.length);
    mines = Math.max(mines, a.sporeMines);
    // Keep the hunter planted so the move can land.
    if (s.hunter.state !== 'down') s.hunter.sprite.body.reset(a.x - dist, a.y);
    await new Promise((r) => setTimeout(r, 70));
  }
  const moved = Math.hypot(a.x - from.x, a.y - from.y);
  const m = s.map, T = 16;
  const clear = ![[a.x - 26, a.y], [a.x + 26, a.y], [a.x, a.y]].some(([x, y]) => [4, 5, 7, 8, 11, 12, 13].includes(m.tiles[Math.floor(y / T)]?.[Math.floor(x / T)]));
  return { states: [...seen], spored, clouds, mines, hp: s.hunter.hp, moved, clear };
}, [mv, dist]);

await page.goto('http://localhost:4173/');
await wait(1500);
await G(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017', 'story.chapter_1.completed'], clears: { 'HX-017': 1 } }));
});
let labels = await board();
check(labels.some((l) => l.startsWith('SM-013') && !l.includes('LOCKED')), `SM-013 open after Chapter 1 (${labels.find((l) => l.startsWith('SM-013'))})`);
await deploy('SM-013');
let st = await G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); return { id: s.alien?.def.id, area: s.areaId, lair: s.alienArea }; });
check(st.id === 'sporemother' && st.lair === 'spore_nursery', `SM-013: Sporemother, lair in the Spore Nursery (${JSON.stringify(st)})`);
await approach();
check(await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.revealed), 'it reveals as the hunter closes in');
await shot('s2-sighted');

for (const [mv, dist] of [['bite', 40], ['sweep', 50], ['roots', 120], ['burst', 50], ['mines', 140], ['veilStep', 200]]) {
  await heal();
  const r = await runMove(mv, dist);
  check(r.states.includes('telegraph') && r.states.includes('active'), `${mv}: telegraph then active (${r.states.join(',')})`);
  if (mv === 'burst') check(r.spored && r.clouds > 0, `burst spores the hunter and leaves a cloud (spored ${r.spored}, clouds ${r.clouds})`);
  if (mv === 'mines') check(r.mines > 0 && r.clouds > 0, `mines drift out and pop into clouds (mines ${r.mines}, clouds ${r.clouds})`);
  if (mv === 'veilStep') check(r.moved > 40 && r.clear, `veil step lands on clear floor ${Math.round(r.moved)}px away`);
  if (mv === 'burst' || mv === 'mines' || mv === 'roots') {
    await G(([mv, d]) => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); const a = s.alien; s.hunter.sprite.body.reset(a.x - d, a.y); a['setAI']('pursue'); a['startMove'](a.def.moves[mv], s.hunter); }, [mv, dist]);
    await wait(mv === 'burst' ? 1100 : mv === 'roots' ? 1050 : 1500);
    await shot(`s3-${mv}`);
    await wait(1200);
  }
}

// Spored: HUD shows it and stamina recovers slowly.
await heal();
const regen = await G(async () => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const h = s.hunter, a = s.alien;
  a.trap(20000);
  // No clouds left to re-spore the hunter mid-measurement.
  a['clouds'] = [];
  for (const m of a['mines']) m.img.destroy();
  a['mines'] = [];
  const rate = async (spored) => {
    h.sporedMs = spored ? 60000 : 0;
    h.stamina = 0; h.staminaDelay = 0;
    await new Promise((r) => setTimeout(r, 1000));
    return h.stamina;
  };
  const plain = await rate(false);
  const slow = await rate(true);
  return { plain, slow };
});
const hud = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hud')['status'].text);
check(regen.slow < regen.plain * 0.6, `spored stamina recovers slowly (${regen.plain.toFixed(1)} -> ${regen.slow.toFixed(1)} in 1 s)`);
check(hud.startsWith('SPORED'), `HUD shows spores ("${hud}")`);
await shot('s4-spored');

// Breaks.
const brk = await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  s.hunter.sporedMs = 0;
  a.state.hp = a.state.maxHp;
  let swing = 1000;
  for (const p of a.def.parts) {
    for (let i = 0; i < 60 && !a.state.parts[p.id].broken; i++) {
      const r = a.regions().find((x) => x.id === p.id);
      if (r) a.receiveHit(swing++, r, 30, 1);
    }
  }
  return { broken: a.def.parts.filter((p) => a.state.parts[p.id].broken).length, heart: a.regions().some((r) => r.id === 'heart'), disabled: [...a.disabledMoves].sort() };
});
check(brk.broken === 4, `all four parts broken (${brk.broken})`);
check(brk.heart, 'mycelial heart exposed after the veil tears');
check(brk.disabled.join() === 'burst,mines,sweep,veilStep', `breaks disarm burst, mines, sweep, veilStep (${brk.disabled})`);
await wait(1200);
await shot('s5-broken');

await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien; let swing = 5000;
  while (a.alive) a.receiveHit(swing++, a.regions().find((r) => r.id === 'body'), 60, 1);
  s['victory']();
});
await wait(4500);
check((await active()).includes('Results'), 'victory reaches results');
await shot('s6-results');

// Sporeveil Hood: the same spores last half as long.
await G(() => window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, inventory: { ...s.inventory, sporeveil_hood: 1 }, equipped: { ...s.equipped, head: 'sporeveil_hood' } })));
await board();
await deploy('SM-013');
const ms = await G(() => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter; h.spore(5000); h.corrode(6000); return { sp: h.sporedMs, co: h.corrodedMs }; });
check(ms.sp <= 2500 && ms.co <= 3000, `with the Sporeveil Hood statuses last half as long (spored ${Math.round(ms.sp)} ms, corroded ${Math.round(ms.co)} ms)`);

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
await browser.close();
process.exit(failed ? 1 : 0);
