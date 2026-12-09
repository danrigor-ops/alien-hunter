// Ch2.4 browser check: GM-014 opens after the Chapter 2 finale (Ch2.5) and hunts a
// Guttermaw in its nest. Every move runs; underground it cannot be hit, chases a moving hunter
// and loses a still one, then erupts; its bellow stuns (HUD shows it, no moving); parts break and
// the jaw opens the gullet; the Maw Hauberk resists the stun.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/guttermaw.mjs [outDir]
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
const heal = () => G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s.hunter.hp = s.hunter.stats.maxHp; s.hunter.corrodedMs = 0; s.hunter.sporedMs = 0; s.hunter.stunnedMs = 0; s.hunter.iframeMs = 0; });
/** Runs one move through its real cycle with the hunter placed `dist` away; reports what happened. */
const runMove = (mv, dist) => G(async ([mv, dist]) => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  s.hunter.sprite.body.reset(a.x - dist, a.y);
  s.hunter.iframeMs = 0;
  a['setAI']('pursue');
  a['startMove'](a.def.moves[mv], s.hunter);
  const seen = new Set();
  let stunned = false, under = false;
  for (let t = 0; t < 60; t++) {
    seen.add(a.ai);
    stunned ||= s.hunter.stunned;
    under ||= a.underground;
    if (s.hunter.state !== 'down' && mv !== 'burrow') s.hunter.sprite.body.reset(a.x - dist, a.y);
    await new Promise((r) => setTimeout(r, 70));
    if (a.ai === 'pursue' && seen.has('recover')) break;
  }
  return { states: [...seen], stunned, under, hp: s.hunter.hp, visible: a.container.visible };
}, [mv, dist]);

await page.goto('http://localhost:4173/');
await wait(1500);
await G(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017', 'story.chapter_1.completed', 'cleared:MB-011'], clears: { 'HX-017': 1, 'MB-011': 1 } }));
});
let labels = await board();
check(labels.some((l) => l.startsWith('GM-014') && l.includes('LOCKED')), 'GM-014 locked before the Chapter 2 finale');
await G(() => window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, flags: [...s.flags, 'cleared:SM-013', 'story.chapter_2.completed'], clears: { ...s.clears, 'SM-013': 1 } })));
labels = await board();
check(labels.some((l) => l.startsWith('GM-014') && !l.includes('LOCKED')), 'GM-014 open once Chapter 2 is complete');
await shot('g1-board');
await deploy('GM-014');
let st = await G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); return { id: s.alien?.def.id, lair: s.alienArea }; });
check(st.id === 'guttermaw' && st.lair === 'guttermaw_nest', `GM-014: Guttermaw, lair in its nest (${JSON.stringify(st)})`);
await approach();
check(await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.revealed), 'it reveals as the hunter closes in');
await shot('g2-sighted');

for (const [mv, dist] of [['chomp', 50], ['slam', 40], ['roar', 80], ['charge', 140]]) {
  await heal();
  const r = await runMove(mv, dist);
  check(r.states.includes('telegraph') && r.states.includes('active'), `${mv}: telegraph then active (${r.states.join(',')})`);
  if (mv === 'roar') check(r.stunned, 'the bellow stuns the hunter');
  if (mv === 'roar' || mv === 'charge') {
    await G(([mv, d]) => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); const a = s.alien; s.hunter.sprite.body.reset(a.x - d, a.y); a['roarCd'] = 0; a['setAI']('pursue'); a['startMove'](a.def.moves[mv], s.hunter); }, [mv, dist]);
    await wait(mv === 'roar' ? 1150 : 900);
    await shot(`g3-${mv}`);
    await wait(1500);
  }
}

// Stunned: no moving, HUD says so. Stand on open floor at the area spawn first.
await heal();
const stun = await G(async () => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const h = s.hunter, a = s.alien;
  a.trap(15000);
  h.sprite.body.reset(s.map.spawn.x, s.map.spawn.y);
  h.stun(1200);
  return { x0: h.x, ok: h.stunned };
});
await page.keyboard.down('d'); await wait(500);
const mid = await G(() => ({ x: window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter.x, hud: window.__ALIEN_HUNTER__.scene.getScene('Hud')['status'].text }));
await wait(1100);
const after = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter.x);
await page.keyboard.up('d');
check(stun.ok && Math.abs(mid.x - stun.x0) < 2, `stunned: holding right does not move the hunter (${Math.round(stun.x0)} -> ${Math.round(mid.x)})`);
check(mid.hud.includes('STUNNED'), `HUD shows the stun ("${mid.hud}")`);
check(after > mid.x + 20, `once the stun wears off the hunter moves again (${Math.round(mid.x)} -> ${Math.round(after)})`);
await G(() => { const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien; a['trapMs'] = 0; });
await wait(600);

// Burrow: untouchable underground; it loses a still hunter and chases a moving one.
await heal();
const still = await G(async () => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien, h = s.hunter;
  const den = s.map.points.den;
  h.sprite.body.reset(den.x, den.y);
  a.body.body.reset(den.x - 150, den.y - a.def.footprint.h / 2);
  a['burrowCd'] = 0;
  a['setAI']('pursue');
  a['startMove'](a.def.moves.burrow, h);
  let under = false, hittable = true;
  const t0 = performance.now();
  while (performance.now() - t0 < 1700) {
    if (a.underground) { under = true; hittable &&= a.canBeHitBy(99999); }
    h.sprite.body.setVelocity(0, 0);
    await new Promise((r) => setTimeout(r, 50));
  }
  return { under, hittable, gap: Math.hypot(a.x - h.x, a.y - h.y), stillMoved: Math.hypot(a.x - (den.x - 150), a.y - den.y) };
});
check(still.under && !still.hittable, 'burrowed: underground and cannot be hit');
check(still.gap > 90, `a still hunter is lost: it barely closes in (${Math.round(still.gap)}px away, moved ${Math.round(still.stillMoved)}px)`);
await shot('g4-burrow');
await wait(2500);
await heal();
await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien, h = s.hunter;
  a['setAI']('pursue');
  // Open floor by the den: hunter there, the Guttermaw 150px to its left.
  const den = s.map.points.den;
  h.sprite.body.reset(den.x, den.y);
  a.body.body.reset(den.x - 150, den.y - a.def.footprint.h / 2);
  a['burrowCd'] = 0;
  a['startMove'](a.def.moves.burrow, h);
});
// Pace up and down on the spot so the floor shakes.
const t0 = Date.now();
for (let i = 0; Date.now() - t0 < 2300; i++) {
  const key = i % 2 ? 'w' : 's';
  await page.keyboard.down(key); await wait(250); await page.keyboard.up(key);
}
const moving = await G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); const a = s.alien, h = s.hunter; return { gap: Math.hypot(a.x - h.x, a.y - h.y), under: a.underground }; });
check(moving.under && moving.gap < 60, `a moving hunter is followed closely (${Math.round(moving.gap)}px away, underground ${moving.under})`);
await wait(1800);
const up = await G(() => { const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien; return { under: a.underground, visible: a.container.visible }; });
check(!up.under && up.visible, 'it erupts and is visible again');
await shot('g5-erupted');

// Breaks.
const brk = await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  if (a.underground) a['surface']();
  a['setAI']('pursue');
  a.state.hp = a.state.maxHp;
  let swing = 1000;
  for (const p of a.def.parts) {
    for (let i = 0; i < 80 && !a.state.parts[p.id].broken; i++) {
      const r = a.regions().find((x) => x.id === p.id);
      if (r) a.receiveHit(swing++, r, 30, 1);
    }
  }
  return { broken: a.def.parts.filter((p) => a.state.parts[p.id].broken).length, gullet: a.regions().some((r) => r.id === 'gullet'), disabled: [...a.disabledMoves].sort() };
});
check(brk.broken === 4, `all four parts broken (${brk.broken})`);
check(brk.gullet, 'gullet exposed after the jaw breaks');
check(brk.disabled.join() === 'burrow,charge,roar,slam', `breaks disarm burrow, charge, roar, slam (${brk.disabled})`);
await wait(1200);
await shot('g6-broken');

await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien; let swing = 5000;
  while (a.alive) a.receiveHit(swing++, a.regions().find((r) => r.id === 'body'), 60, 1);
  s['victory']();
});
await wait(4500);
check((await active()).includes('Results'), 'victory reaches results');

// Maw Hauberk: the bellow still hurts but cannot stun.
await G(() => window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, inventory: { ...s.inventory, maw_hauberk: 1 }, equipped: { ...s.equipped, body: 'maw_hauberk' } })));
await board();
await deploy('GM-014');
await approach();
await heal();
await G(() => { window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien['roarCd'] = 0; });
const r = await runMove('roar', 80);
const hp = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter.hp);
check(!r.stunned && hp < 120, `with the Maw Hauberk the bellow hurts but does not stun (stunned ${r.stunned}, hp ${hp})`);

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
await browser.close();
process.exit(failed ? 1 : 0);
