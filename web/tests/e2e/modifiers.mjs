// M11.4 browser check: pick mission modifiers on the board, deploy, and see each one change the hunt.
// Usage as smoke.mjs.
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
  G.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017'], clears: { 'HX-017': 3 },
    inventory: { ...s.inventory, medgel: 3 } }));
  const game = window.__ALIEN_HUNTER__;
  game.scene.getScenes(true).forEach((s) => s.scene.stop());
  game.scene.start('Board');
});
await wait(1000);

// Select RF-002, open MODIFIERS, toggle all four through the real buttons.
const picked = await page.evaluate(() => {
  const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
  const rf = b['menu'].items.find((x) => x.label.text.startsWith('RF-002'));
  b['menu'].focus(rf);
  b['menu'].items.find((x) => x.label.text === 'MODIFIERS').activate();
  for (const name of ['STORM GRID', 'FRENZIED TARGET', 'LEAN SUPPLIES', 'RUSH ORDER']) {
    const btn = b['detail'].list.find((o) => o.label?.text?.endsWith(name));
    btn.onClick();
  }
  return b['detail'].list.filter((o) => o.label?.text?.startsWith('[X]')).length;
});
check(picked === 4, `all four modifiers toggled on (${picked})`);
await shot('mods-01-picker');
const total = await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Board')['detail'].list.map((o) => o.text ?? '').find((t) => t.startsWith('TOTAL')));
check(/\+80%/.test(total ?? ''), `picker shows the total bonus (${total})`);
// Untoggle Rush to check toggling off works, then deploy from the picker.
await page.evaluate(() => {
  const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
  b['detail'].list.find((o) => o.label?.text?.endsWith('RUSH ORDER')).onClick();
  b['detail'].list.find((o) => o.label?.text?.endsWith('RUSH ORDER')).onClick();
  b['detail'].list.find((o) => o.label?.text === 'DEPLOY').onClick();
});
await wait(2500);
const hunt = await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  return { active: s.scene.isActive(), mods: s.hunt.modifiers, med: s.medgelsLeft, power: s.alien.power, limit: s.timeLimitMs,
    hz: s['hazardMs'] / Math.max(1, s.elapsedMs), hud: window.__ALIEN_HUNTER__.scene.getScene('Hud')['timer'].text };
});
check(hunt.active && JSON.stringify(hunt.mods) === JSON.stringify(['storm', 'frenzy', 'lean', 'rush']), `hunt carries the modifiers (${JSON.stringify(hunt.mods)})`);
check(hunt.med === 0, `Lean Supplies: no medgels carried (${hunt.med})`);
check(hunt.power.speed > 1 && hunt.power.damage > 1, `Frenzied Target: faster and harder-hitting (${JSON.stringify(hunt.power)})`);
check(Math.abs(hunt.hz - 1.4) < 0.01, `Storm Grid: hazard clock runs 1.4x (${hunt.hz.toFixed(2)})`);
check(hunt.limit === 480000 && /LEFT/.test(hunt.hud), `Rush Order: 8 minute countdown on the HUD (${hunt.hud})`);
await shot('mods-02-hunt');

// Rush Order fails the hunt at the limit.
await page.evaluate(() => { window.__ALIEN_HUNTER__.scene.getScene('Hunt').elapsedMs = 480000 - 500; });
await wait(4000);
const fail = await page.evaluate(() => ({ scenes: window.__ALIEN_HUNTER__.scene.getScenes(true).map((s) => s.scene.key), p: window.__ALIEN_HUNTER_STATE__.save.pendingRewards }));
check(fail.scenes.includes('Results') && fail.p && !fail.p.success, `running out of time fails the contract (${fail.scenes})`);
await shot('mods-03-out-of-time');

// A successful modified hunt shows the bonus line on results.
await page.evaluate(() => {
  const G = window.__ALIEN_HUNTER_STATE__;
  G.update((s) => ({ ...s, pendingRewards: null }));
  const game = window.__ALIEN_HUNTER__;
  game.scene.getScenes(true).forEach((s) => s.scene.stop());
  game.scene.start('Board');
});
await wait(1000);
await page.evaluate(() => {
  const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
  const rf = b['menu'].items.find((x) => x.label.text.startsWith('RF-002'));
  b['menu'].focus(rf);
  b['detail'].list.find((o) => o.label?.text === 'DEPLOY').onClick();
});
await wait(2500);
const kept = await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunt.modifiers);
check(JSON.stringify(kept) === JSON.stringify(['storm', 'frenzy', 'lean', 'rush']), `the board remembers the chosen modifiers for a retry (${JSON.stringify(kept)})`);
await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  if (s.alienArea !== s.areaId) s['loadArea'](s.alienArea);
  const a = s.alien;
  a.reveal();
  let swing = 5000;
  for (let i = 0; i < 400 && a.alive; i++) a.receiveHit(swing++, a.regions().find((r) => r.id === 'body'), 60, 1);
  s['victory']();
});
await wait(5000);
const res = await page.evaluate(() => {
  const p = window.__ALIEN_HUNTER_STATE__.save.pendingRewards;
  return { success: p?.success, line: p?.result.opportunities.find((o) => o.tableId === 'modifiers'), rank: p?.rank?.lines.map((l) => l.label) };
});
check(res.success && res.line?.label === 'Modifiers +80%' && res.line.credits > 0, `results pay the modifier bonus (${JSON.stringify(res.line)})`);
check(res.rank?.includes('Modifiers +80%'), `HRXP includes the modifier bonus (${res.rank})`);
await shot('mods-04-results');

check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
