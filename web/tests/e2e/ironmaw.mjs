// Ch3.2 browser check: IM-015 opens after Chapter 2 and hunts an Ironmaw in the Magnet Crane
// Field. Every move runs; body hits glance off for half until the shell breaks; a charge into a
// wall dazes it; parts break and the shell opens the core; the Ironclad Carapace stops knockback.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/ironmaw.mjs [outDir]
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
  let curled = false;
  for (let t = 0; t < 60; t++) {
    seen.add(a.ai);
    curled ||= a.curled;
    if (s.hunter.state !== 'down' && a.ai === 'telegraph') s.hunter.sprite.body.reset(a.x - dist, a.y);
    await new Promise((r) => setTimeout(r, 70));
    if (a.ai === 'pursue' && seen.has('recover')) break;
  }
  return { states: [...seen], curled, hp: s.hunter.hp, visible: a.container.visible };
}, [mv, dist]);

await page.goto('http://localhost:4173/');
await wait(1500);
await G(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017', 'story.chapter_1.completed'], clears: { 'HX-017': 1 } }));
});
let labels = await board();
check(labels.some((l) => l.startsWith('IM-015') && l.includes('LOCKED')), 'IM-015 locked before Chapter 2 is complete');
await G(() => window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, flags: [...s.flags, 'story.chapter_2.completed'] })));
labels = await board();
check(labels.some((l) => l.startsWith('IM-015') && !l.includes('LOCKED')), 'IM-015 open once Chapter 2 is complete');
await deploy('IM-015');
let st = await G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); return { id: s.alien?.def.id, lair: s.alienArea }; });
check(st.id === 'ironmaw' && st.lair === 'magnet_crane_field', `IM-015: Ironmaw, lair in the crane field (${JSON.stringify(st)})`);
await approach();
check(await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.revealed), 'it reveals as the hunter closes in');
await shot('i1-sighted');

for (const [mv, dist] of [['crush', 50], ['stomp', 40], ['spit', 150], ['roll', 150], ['charge', 160]]) {
  await heal();
  await G(() => { window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien['chargeCd'] = 0; });
  const r = await runMove(mv, dist);
  check(r.states.includes('telegraph') && r.states.includes('active'), `${mv}: telegraph then active (${r.states.join(',')})`);
  if (mv === 'roll') check(r.curled && r.visible, `roll: curls into a ball, then uncurls (curled ${r.curled}, body visible ${r.visible})`);
  if (['spit', 'roll', 'charge'].includes(mv)) {
    await G(([mv, d]) => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); const a = s.alien; s.hunter.sprite.body.reset(a.x - d, a.y); a['chargeCd'] = 0; a['setAI']('pursue'); a['startMove'](a.def.moves[mv], s.hunter); }, [mv, dist]);
    await wait(mv === 'spit' ? 600 : 1100);
    await shot(`i2-${mv}`);
    await wait(2200);
  }
}

// Armor: a body hit does half while the shell holds.
await heal();
const armor = await G(() => {
  const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien;
  a['setAI']('pursue');
  a.state.hp = a.state.maxHp;
  const body = () => a.regions().find((r) => r.id === 'body');
  const h0 = a.state.hp;
  a.receiveHit(7001, body(), 100, 1);
  const armored = h0 - a.state.hp;
  let swing = 7100;
  for (let i = 0; i < 80 && !a.state.parts.shell.broken; i++) a.receiveHit(swing++, a.regions().find((r) => r.id === 'shell'), 30, 1);
  const h1 = a.state.hp;
  a.receiveHit(7900, body(), 100, 1);
  return { armored, bare: h1 - a.state.hp, flag: a.armored, core: a.regions().some((r) => r.id === 'core') };
});
check(armor.armored > 0 && Math.abs(armor.armored / armor.bare - 0.5) < 0.08, `body hits glance off for half until the shell cracks (${armor.armored} vs ${armor.bare})`);
check(!armor.flag && armor.core, 'cracking the shell drops the armor and exposes the core');

// Wall: a charge that ends in a wall stops it dead and dazes it.
await heal();
await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien, h = s.hunter, m = s.map;
  const y = 21 * 16 + 8;
  a['setAI']('pursue');
  a.body.body.reset((m.w - 16) * 16, y - a.def.footprint.h / 2);
  h.sprite.body.reset((m.w - 5) * 16, y);
  a['chargeCd'] = 0;
  a['startMove'](a.def.moves.charge, h);
});
const wall = await G(async () => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien, h = s.hunter;
  const before = a.wallImpacts;
  let dazed = false;
  for (let t = 0; t < 60; t++) {
    // Keep the hunter at the wall through the wind-up, then step clear of the line.
    if (a.ai === 'telegraph') h.sprite.body.reset((s.map.w - 5) * 16, 21 * 16 + 8);
    else h.sprite.body.reset(a.x - 120, a.y - 90);
    if (a.ai === 'stagger') { dazed = true; break; }
    await new Promise((r) => setTimeout(r, 50));
  }
  return { hits: a.wallImpacts - before, dazed };
});
check(wall.hits === 1 && wall.dazed, `a charge into a wall dazes it (impacts ${wall.hits}, dazed ${wall.dazed})`);
await shot('i3-dazed');
await wait(2000);

// Breaks.
const brk = await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  a['setAI']('pursue');
  a.state.hp = a.state.maxHp;
  let swing = 9000;
  for (const p of a.def.parts) {
    for (let i = 0; i < 80 && !a.state.parts[p.id].broken; i++) {
      const r = a.regions().find((x) => x.id === p.id);
      if (r) a.receiveHit(swing++, r, 30, 1);
    }
  }
  return { broken: a.def.parts.filter((p) => a.state.parts[p.id].broken).length, disabled: [...a.disabledMoves].sort() };
});
check(brk.broken === 4, `all four parts broken (${brk.broken})`);
check(brk.disabled.join() === 'charge,roll,spit,stomp', `breaks disarm charge, roll, spit, stomp (${brk.disabled})`);
await wait(1200);
await shot('i4-broken');

await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien; let swing = 15000;
  while (a.alive) a.receiveHit(swing++, a.regions().find((r) => r.id === 'body'), 60, 1);
  s['victory']();
});
await wait(4500);
check((await active()).includes('Results'), 'victory reaches results');

// Knockback without and with the Ironclad Carapace.
const knock = () => G(async () => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const h = s.hunter;
  h.sprite.body.reset(s.map.spawn.x, s.map.spawn.y);
  h.iframeMs = 0;
  const x0 = h.x;
  h.takeHit(10, h.x - 20, h.y);
  const state = h.state;
  await new Promise((r) => setTimeout(r, 300));
  return { state, moved: Math.round(Math.abs(h.x - x0)), hp: h.hp, max: h.stats.maxHp };
});
await board();
await deploy('IM-015');
await approach();
await heal();
await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.trap(15000));
const plain = await knock();
check(plain.state === 'hurt' && plain.moved > 4, `without heavy armor a hit knocks the hunter back (${plain.state}, ${plain.moved}px)`);
await G(() => window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, inventory: { ...s.inventory, ironclad_carapace: 1 }, equipped: { ...s.equipped, body: 'ironclad_carapace' } })));
await board();
await deploy('IM-015');
await approach();
await heal();
await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.trap(15000));
const heavy = await knock();
check(heavy.state !== 'hurt' && heavy.moved <= 2 && heavy.hp < heavy.max, `with the Ironclad Carapace the hit lands but no knockback (${heavy.state}, ${heavy.moved}px, hp ${heavy.hp}/${heavy.max})`);

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
await browser.close();
process.exit(failed ? 1 : 0);
