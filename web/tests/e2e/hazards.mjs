// M11.2 browser check: live hazards hit the target once per pulse with its species reaction,
// arc stuns and thermal scalds, and the results list hazard hits and part outcomes.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/hazards.mjs [outDir]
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

await page.goto('http://localhost:4173/');
await wait(1500);
await H(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017'], clears: { 'HX-017': 3 } }));
});

for (const [contract, area, kind] of [['RF-002', 'power_junction', 'arc'], ['GW-004', 'rooftop_gardens', 'steam']]) {
  await H(() => { const g = window.__ALIEN_HUNTER__; g.scene.getScenes(true).forEach((s) => s.scene.stop()); g.scene.start('Board'); });
  await wait(500);
  await H((c) => {
    const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
    const btn = b['menu'].items.find((x) => x.label.text.startsWith(c));
    b['menu'].focus(btn); btn.activate();
  }, contract);
  await wait(2200);
  // Move the hunt into the hazard area with the target, and reveal it.
  await H((area) => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    s.alienArea = area;
    s['alienSpot'] = { ...s.stage.map.spawn };
    s['loadArea'](area);
    const z = s.stage.map.hazards[0];
    const cx = z.rect.x + z.rect.w / 2, below = z.rect.y + z.rect.h;
    s.alien.unpark(cx, below + 30);
    s.hunter.sprite.body.reset(cx, below + 90);
    s.hunter.hp = 9999;
  }, area);
  await page.waitForFunction(() => { const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien; return a.revealed && a.ai !== 'reveal'; }, null, { timeout: 8000 });
  // Wait for a live pulse, then put the target in it.
  const z = await H(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); const z = s.stage.map.hazards[0]; return { kind: z.kind, ...z.rect }; });
  check(z.kind === kind, `${area} has a ${kind} hazard`);
  await page.waitForFunction(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const zz = s.stage.map.hazards[0], t = (s.elapsedMs + zz.offsetMs) % zz.periodMs;
    return t >= zz.periodMs - zz.activeMs && t < zz.periodMs - 400;
  }, null, { timeout: 12000, polling: 16 });
  const hp0 = await H((r) => {
    const a = window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien;
    const hp = a.state.hp;
    a.body.body.reset(r.x + r.w / 2, r.y + r.h / 2 - a.def.footprint.h / 2);
    return hp;
  }, z);
  await wait(250);
  const after = await H(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); return { hp: s.alien.state.hp, ai: s.alien.ai, env: s.hunt.env, scalded: s.alien.scalded }; });
  await shot(`env-${contract}-hit`);
  check(after.hp < hp0 && after.env?.[kind === 'arc' ? 'arc' : 'thermal'] === 1, `${contract}: one ${kind} pulse damages the target (${hp0} > ${after.hp}, ${JSON.stringify(after.env)})`);
  if (kind === 'arc') check(after.ai === 'stagger' && after.env.stuns === 1, `${contract}: arc stuns it (${after.ai})`);
  else check(after.scalded, `${contract}: thermal scalds it`);
  await wait(300);
  const again = await H(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunt.env);
  check(again.arc + again.thermal === 1, `${contract}: the same pulse does not hit twice`);
  // Let the next pulse finish it off: an environmental kill is an elimination.
  await H((r) => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'), a = s.alien;
    a.state.hp = 1;
    // Hold it in the hazard until the next pulse lands.
    const id = setInterval(() => { if (s.ended) clearInterval(id); else a.body.body.reset(r.x + r.w / 2, r.y + r.h / 2 - a.def.footprint.h / 2); }, 16);
  }, z);
  await page.waitForFunction(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').ended, null, { timeout: 12000, polling: 16 })
    .catch(() => {});
  // Keep it in the hazard until the pulse lands.
  const ended = await H(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunt.outcome);
  check(ended === 'elimination', `${contract}: a hazard kill ends the hunt as an elimination (${ended})`);
  await page.waitForFunction(() => window.__ALIEN_HUNTER__.scene.isActive('Results'), null, { timeout: 8000 });
  await wait(600);
  await shot(`env-${contract}-results`);
  const pr = await H(() => window.__ALIEN_HUNTER_STATE__.save.pendingRewards);
  check(pr.env && pr.partOutcomes && Object.keys(pr.partOutcomes).length === 3, `${contract}: results keep hazard hits and part outcomes (${JSON.stringify(pr.partOutcomes)})`);
}

check(errors.length === 0, `no console errors ${errors.join(' | ')}`);
await browser.close();
process.exit(failed ? 1 : 0);
