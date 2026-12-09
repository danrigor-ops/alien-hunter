// Ch3.3 browser check: AC-016 opens after Chapter 2 and hunts an Ashcrawler in the Smelter Yard.
// Every move runs; its fire sets the hunter Burning (HUD, damage over time, no knockback) and a
// roll puts it out; the dash leaves a burning trail; Ash Veil reappears on the hunter's flank;
// parts break and the vents bare the ember heart; the Ashweave Gauntlets stop fire catching.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/ashcrawler.mjs [outDir]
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
const heal = () => G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s.hunter.hp = s.hunter.stats.maxHp; s.hunter.corrodedMs = 0; s.hunter.sporedMs = 0; s.hunter.stunnedMs = 0; s.hunter.burningMs = 0; s.hunter.iframeMs = 0; });
/** Runs one move through its real cycle with the hunter placed `dist` away; reports what happened. */
const runMove = (mv, dist) => G(async ([mv, dist]) => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  s.hunter.sprite.body.reset(a.x - dist, a.y);
  s.hunter.iframeMs = 0;
  a['setAI']('pursue');
  a['startMove'](a.def.moves[mv], s.hunter);
  const seen = new Set();
  let burned = false;
  for (let t = 0; t < 60; t++) {
    seen.add(a.ai);
    burned ||= s.hunter.burning;
    if (s.hunter.state !== 'down' && a.ai === 'telegraph') s.hunter.sprite.body.reset(a.x - dist, a.y);
    await new Promise((r) => setTimeout(r, 70));
    if (a.ai === 'pursue' && seen.has('recover')) break;
  }
  return { states: [...seen], burned, hp: s.hunter.hp, trail: a.trail.length };
}, [mv, dist]);

await page.goto('http://localhost:4173/');
await wait(1500);
await G(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017', 'story.chapter_1.completed'], clears: { 'HX-017': 1 } }));
});
let labels = await board();
check(labels.some((l) => l.startsWith('AC-016') && l.includes('LOCKED')), 'AC-016 locked before Chapter 2 is complete');
await G(() => window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, flags: [...s.flags, 'story.chapter_2.completed'] })));
labels = await board();
check(labels.some((l) => l.startsWith('AC-016') && !l.includes('LOCKED')), 'AC-016 open once Chapter 2 is complete');
await deploy('AC-016');
let st = await G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); return { id: s.alien?.def.id, lair: s.alienArea }; });
check(st.id === 'ashcrawler' && st.lair === 'smelter_yard', `AC-016: Ashcrawler, lair in the smelter yard (${JSON.stringify(st)})`);
await approach();
check(await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.revealed), 'it reveals as the hunter closes in');
await shot('a1-sighted');

for (const [mv, dist] of [['claw', 40], ['lash', 36], ['spit', 120], ['dash', 110]]) {
  await heal();
  const r = await runMove(mv, dist);
  check(r.states.includes('telegraph') && r.states.includes('active'), `${mv}: telegraph then active (${r.states.join(',')})`);
  if (mv === 'claw' || mv === 'spit') check(r.burned, `${mv}: sets the hunter Burning`);
  if (mv === 'dash') check(r.trail > 3, `dash: leaves a burning trail (${r.trail} patches)`);
  if (mv === 'spit' || mv === 'dash') {
    await heal();
    await G(([mv, d]) => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); const a = s.alien; s.hunter.sprite.body.reset(a.x - d, a.y); a['setAI']('pursue'); a['startMove'](a.def.moves[mv], s.hunter); }, [mv, dist]);
    await wait(mv === 'spit' ? 800 : 1050);
    await shot(`a2-${mv}`);
    await wait(1500);
  }
}

// Ash Veil: fades, then reappears on the hunter's flank.
await heal();
const veil = await G(async () => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien, h = s.hunter, den = s.map.points.den;
  h.sprite.body.reset(den.x - 60, den.y);
  a.body.body.reset(den.x - 160, den.y - a.def.footprint.h / 2);
  a['veilCd'] = 0;
  a['setAI']('pursue');
  const from = { x: a.x, y: a.y };
  a['startMove'](a.def.moves.veil, h);
  let faded = 1;
  for (let t = 0; t < 40 && !(a.ai === 'recover' || a.ai === 'pursue'); t++) {
    faded = Math.min(faded, a.container.alpha);
    h.sprite.body.setVelocity(0, 0);
    await new Promise((r) => setTimeout(r, 50));
  }
  return { faded, moved: Math.round(Math.hypot(a.x - from.x, a.y - from.y)), near: Math.round(Math.hypot(a.x - h.x, a.y - h.y)) };
});
check(veil.faded < 0.4 && veil.moved > 60 && veil.near < 110, `Ash Veil: fades out and comes out beside the hunter (alpha ${veil.faded.toFixed(2)}, moved ${veil.moved}px, ${veil.near}px from the hunter)`);

// Burning: ticks down HP with no knockback, shows on the HUD, and a roll puts it out.
await heal();
const burn0 = await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const h = s.hunter;
  s.alien.trap(15000);
  h.sprite.body.reset(s.map.spawn.x, s.map.spawn.y);
  h.ignite(4000);
  return { hp: h.hp, x: h.x };
});
await wait(1800);
const burn1 = await G(() => {
  const h = window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter;
  return { hp: h.hp, state: h.state, burning: h.burning, x: h.x, hud: window.__ALIEN_HUNTER__.scene.getScene('Hud')['status'].text };
});
check(burn1.burning && burn0.hp - burn1.hp >= 6 && burn0.hp - burn1.hp <= 9, `burning ticks HP down (${burn0.hp} -> ${burn1.hp})`);
check(burn1.state !== 'hurt' && Math.abs(burn1.x - burn0.x) < 2, `burn ticks do not knock the hunter around (${burn1.state})`);
check(burn1.hud.includes('BURNING'), `HUD shows it ("${burn1.hud}")`);
await shot('a3-burning');
await page.keyboard.press('k');
await wait(300);
check(!(await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter.burning)), 'a roll puts the flames out');
await G(() => { window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien['trapMs'] = 0; });
await wait(600);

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
  return { broken: a.def.parts.filter((p) => a.state.parts[p.id].broken).length, ember: a.regions().some((r) => r.id === 'ember'), disabled: [...a.disabledMoves].sort() };
});
check(brk.broken === 3, `all three parts broken (${brk.broken})`);
check(brk.ember, 'ember heart bared after the vents break');
check(brk.disabled.join() === 'lash,spit,veil', `breaks disarm lash, spit, veil (${brk.disabled})`);
await wait(1200);
await shot('a4-broken');

await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien; let swing = 15000;
  while (a.alive) a.receiveHit(swing++, a.regions().find((r) => r.id === 'body'), 60, 1);
  s['victory']();
});
await wait(4500);
check((await active()).includes('Results'), 'victory reaches results');

// Ashweave Gauntlets: the claw still hurts, but fire does not catch.
await G(() => window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, inventory: { ...s.inventory, ashweave_gauntlets: 1 }, equipped: { ...s.equipped, arms: 'ashweave_gauntlets' } })));
await board();
await deploy('AC-016');
await approach();
await heal();
const r = await runMove('claw', 40);
const hp = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter.hp);
check(!r.burned && hp < 100, `with the Ashweave Gauntlets the claw hurts but nothing catches fire (burned ${r.burned}, hp ${hp})`);

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
await browser.close();
process.exit(failed ? 1 : 0);
