// M11.1 browser check: traps need certification, the right trap is laid and holds the
// target, and containing a weakened, held target ends the hunt as a capture.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/capture.mjs [outDir]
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
const H = (fn, arg) => page.evaluate(fn, arg);

const setup = (hr) => H((hr) => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({
    ...s, flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017', ...(hr >= 3 ? ['license.capture'] : [])], clears: { 'HX-017': 3 },
    progression: { hrXp: 0, hunterRank: hr },
    inventory: { ...s.inventory, shock_trap: 2, gravity_snare: 2, medgel: 3 },
  }));
}, hr);

const deploy = async (contract) => {
  await H(() => { const g = window.__ALIEN_HUNTER__; g.scene.getScenes(true).forEach((s) => s.scene.stop()); g.scene.start('Board'); });
  await wait(500);
  await H((c) => {
    const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
    const btn = b['menu'].items.find((x) => x.label.text.startsWith(c));
    b['menu'].focus(btn); btn.activate();
  }, contract);
  await wait(2200);
  // Go to the target's area and stand next to it so it reveals.
  await H(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    if (s.alienArea !== s.areaId) s['loadArea'](s.alienArea);
    s.hunter.sprite.body.reset(s.alien.x - 70, s.alien.y);
  });
  await page.waitForFunction(() => {
    const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien;
    return a.revealed && a.ai !== 'reveal';
  }, null, { timeout: 8000 });
};

// 1. Uncertified (HR 1): no traps go into the hunt, T lays nothing.
await page.goto('http://localhost:4173/');
await wait(1500);
await setup(1);
await deploy('RF-002');
let st = await H(() => window.__ALIEN_HUNTER_STATE__.supplies.traps);
check(st.shock_trap === 0 && st.gravity_snare === 0, `uncertified hunters carry no traps (${JSON.stringify(st)})`);
await page.keyboard.press('t');
await wait(200);
check(await H(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt')['laid'] === null), 'T lays nothing without certification');

for (const [contract, kind] of [['RF-002', 'shock_trap'], ['GW-004', 'gravity_snare']]) {
  await setup(3);
  await deploy(contract);
  st = await H(() => window.__ALIEN_HUNTER_STATE__.supplies.traps);
  check(st.shock_trap === 2 && st.gravity_snare === 2, `${contract}: certified hunter carries 2 of each trap`);
  // Weaken it under the threshold and keep the hunter alive for the test.
  await H(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    s.alien.state.hp = Math.floor(s.alien.state.maxHp * 0.2);
    s.hunter.hp = 9999;
  });
  await wait(300);
  const weak = await H(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').quarries[0].weakHandled);
  check(weak, `${contract}: TARGET WEAKENED fires under 25%`);
  await page.keyboard.press('t');
  await wait(100);
  const laid = await H(() => { const t = window.__ALIEN_HUNTER__.scene.getScene('Hunt')['laid']; return t && { kind: t.kind, x: t.x, y: t.y }; });
  check(laid?.kind === kind, `${contract}: lays the compatible trap (${laid?.kind})`);
  await wait(700);
  // Put the target on the armed trap once it is free to be caught.
  await page.waitForFunction(() => ['pursue', 'telegraph', 'active', 'recover', 'stagger', 'rest'].includes(window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.ai), null, { timeout: 8000 });
  await H((t) => {
    const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien;
    a.body.body.reset(t.x, t.y - a.def.footprint.h / 2);
  }, laid);
  await wait(200);
  const held = await H(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); return { trapped: s.alien.trapped, sprung: s.hunt.trapsSprung }; });
  check(held.trapped && held.sprung === 1, `${contract}: the trap springs and holds it (${JSON.stringify(held)})`);
  await shot(`cap-${contract}-1-trapped`);
  // Contain it from beside it.
  await H(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s.hunter.sprite.body.reset(s.alien.x - 30, s.alien.y); });
  await wait(100);
  const prompt = await H(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').prompt);
  check(prompt.includes('CONTAIN'), `${contract}: prompt offers containment ("${prompt}")`);
  await page.keyboard.press('e');
  await wait(700);
  await shot(`cap-${contract}-2-containing`);
  await wait(1200);
  const end = await H(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); return { ended: s.ended, outcome: s.hunt.outcome, ai: s.alien.ai }; });
  check(end.ended && end.outcome === 'capture' && end.ai === 'captured', `${contract}: containment ends the hunt as a capture (${JSON.stringify(end)})`);
  await shot(`cap-${contract}-3-captured`);
  await page.waitForFunction(() => window.__ALIEN_HUNTER__.scene.isActive('Results'), null, { timeout: 8000 });
  await wait(600);
  await shot(`cap-${contract}-4-results`);
  const res = await H(() => {
    const s = window.__ALIEN_HUNTER_STATE__.save;
    return { outcome: s.pendingRewards.outcome, opps: s.pendingRewards.result.opportunities.map((o) => o.opportunity), traps: s.inventory };
  });
  check(res.outcome === 'capture' && res.opps.includes('capture') && !res.opps.includes('elimination'),
    `${contract}: rewards pay capture, not elimination (${res.opps.join(',')})`);
  check(res.traps[kind] === 1 && res.traps[kind === 'shock_trap' ? 'gravity_snare' : 'shock_trap'] === 2, `${contract}: only the laid trap was spent`);
}

check(errors.length === 0, `no console errors ${errors.join(' | ')}`);
await browser.close();
process.exit(failed ? 1 : 0);
