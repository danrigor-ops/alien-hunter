// M11.4b browser check: the double threat runs two targets in their own lairs, one going down does not
// end the hunt, both following the hunter works, and results pay both. Usage as smoke.mjs.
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

await page.goto('http://localhost:4173/');
await wait(1500);
await page.evaluate(() => {
  const G = window.__ALIEN_HUNTER_STATE__;
  G.newGame();
  G.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017', 'cleared:RF-002', 'cleared:GW-004'],
    clears: { 'HX-017': 1, 'RF-002': 1, 'GW-004': 1 }, progression: { hrXp: 0, hunterRank: 4 } }));
  const game = window.__ALIEN_HUNTER__;
  game.scene.getScenes(true).forEach((s) => s.scene.stop());
  game.scene.start('Board');
});
await wait(1000);
const brief = await page.evaluate(() => {
  const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
  const btn = b['menu'].items.find((x) => x.label.text.startsWith('DT-501'));
  b['menu'].focus(btn);
  return b['detail'].list.map((o) => o.text ?? '').join(' | ');
});
check(/RIFTHOUND \+ GLASSWRAITH/.test(brief), 'board names both targets');
await shot('dt-01-board');
await page.evaluate(() => {
  const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
  b['detail'].list.find((o) => o.label?.text === 'DEPLOY').onClick();
});
await wait(2500);
const st = await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  return { active: s.scene.isActive(), q: s.quarries.map((q) => [q.a.def.id, q.area, q.a.parked]), obj: s.objective };
});
check(st.active && st.q.length === 2 && st.q[0][1] === 'power_junction' && st.q[1][1] === 'corporate_observatory',
  `two targets in their own lairs (${JSON.stringify(st.q)})`);
check(/Rifthound and the Glasswraith/.test(st.obj), `objective names both (${st.obj})`);

// Go to the Rifthound and kill it through the real hit path: the hunt goes on.
await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  s['loadArea']('power_junction');
  const a = s.quarries[0].a;
  s.hunter.sprite.body.reset(a.x - 50, a.y);
});
await wait(2200);
const one = await page.evaluate(async () => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const q = s.quarries[0];
  q.a.state.hp = 5;
  // Real swings through the hunt's hit loop.
  for (let i = 0; i < 60 && q.a.alive; i++) {
    s.hunter.sprite.body.reset(q.a.x - 22 * q.a.facing * -1, q.a.y);
    s.hunter.fx = Math.sign(q.a.x - s.hunter.x) || 1; s.hunter.fy = 0;
    s['pressed'].attack = true;
    await new Promise((r) => setTimeout(r, 120));
  }
  await new Promise((r) => setTimeout(r, 300));
  return { alive: q.a.alive, ended: q.ended, huntEnded: s.ended, focus: s.alien.def.id, obj: s.objective,
    hud: window.__ALIEN_HUNTER__.scene.getScene('Hud')['targetName'].text };
});
check(!one.alive && one.ended === 'elimination' && !one.huntEnded, `Rifthound down, hunt continues (${JSON.stringify(one)})`);
check(one.focus === 'glasswraith' && /Eliminate( or capture)? the Glasswraith/.test(one.obj), `focus and objective move to the Glasswraith (${one.obj})`);
await shot('dt-02-one-down');

// Bring the Glasswraith in, engaged, then walk out: it follows.
await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  s['loadArea']('corporate_observatory');
  const a = s.quarries[1].a;
  s.hunter.sprite.body.reset(a.x - 60, a.y);
});
await wait(2500);
const seen = await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  return { revealed: s.quarries[1].a.revealed, sighted: s.hunt.research.sightedSecond, hud: window.__ALIEN_HUNTER__.scene.getScene('Hud')['targetName'].text };
});
check(seen.revealed && seen.sighted, `Glasswraith sighted and recorded (${JSON.stringify(seen)})`);
await shot('dt-03-second');
const follow = await page.evaluate(async () => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const q = s.quarries[1];
  q.a['setAI']('pursue');
  const e = s.stage.openExits[0];
  s['takeExit'](e);
  await new Promise((r) => setTimeout(r, 2200));
  return { area: s.areaId, qArea: q.area, parked: q.a.parked, dest: e.to };
});
check(follow.area === follow.dest && follow.qArea === follow.dest && !follow.parked, `the engaged Glasswraith follows through the exit (${JSON.stringify(follow)})`);

// Finish it: results show both.
await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const q = s.quarries[1];
  let swing = 9000;
  for (let i = 0; i < 400 && q.a.alive; i++) q.a.receiveHit(swing++, q.a.regions().find((r) => r.id === 'body'), 60, 1);
  s['quarryDown'](q, 'elimination');
});
await wait(5000);
const res = await page.evaluate(() => {
  const p = window.__ALIEN_HUNTER_STATE__.save.pendingRewards;
  return { scenes: window.__ALIEN_HUNTER__.scene.getScenes(true).map((s) => s.scene.key), success: p?.success, o2: p?.secondOutcome,
    tables: p?.result.opportunities.map((o) => o.tableId), r1: p?.research?.species, r2: p?.research2?.species };
});
check(res.scenes.includes('Results') && res.success, `both down: contract complete (${res.scenes})`);
check(res.tables?.includes('rf_elimination') && res.tables?.includes('dt_gw_elimination') && res.tables?.includes('dt_completion'), `both carves paid (${res.tables})`);
check(res.r1 === 'rifthound' && res.r2 === 'glasswraith', `research for both species (${res.r1}, ${res.r2})`);
await shot('dt-04-results');

check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
