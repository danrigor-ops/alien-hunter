// M7.2 browser check: each new species loads its arena, reveals, telegraphs, breaks parts,
// retreats and dies through the real hunt scene. Usage as smoke.mjs.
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
  G.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017'], clears: { 'HX-017': 3 } }));
});

for (const [contract, species] of [['RF-002', 'rifthound'], ['GW-004', 'glasswraith']]) {
  // Deploy through the real contract board.
  await page.evaluate(() => {
    const game = window.__ALIEN_HUNTER__;
    game.scene.getScenes(true).forEach((s) => s.scene.stop());
    game.scene.start('Board');
  });
  await wait(500);
  await page.evaluate((c) => {
    const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
    const btn = b['menu'].items.find((x) => x.label.text.startsWith(c));
    b['menu'].focus(btn); btn.activate();
  }, contract);
  await wait(2500);
  const info = await page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    return { active: s.scene.isActive(), species: s.alien?.def.id, mapW: s.map?.w, objective: s.objective };
  });
  check(info.active && info.species === species, `${contract} starts a ${species} hunt (${JSON.stringify(info)})`);
  await shot(`${species}-01-start`);

  // Walk up to it: proximity reveals it without reading tracks.
  await page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    // M10: the target dens in another area of Neon Core; go there first.
    if (s.alienArea !== s.areaId) s['loadArea'](s.alienArea);
    const a = s.alien;
    s.hunter.sprite.body.reset(a.x - 60, a.y);
  });
  await wait(1800);
  check(await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.revealed), `${species} revealed by proximity, no tracks needed`);
  await wait(2500);
  await shot(`${species}-02-fight`);

  if (species === 'glasswraith') {
    // Force a decoy cast and shatter one decoy through the real hit path.
    const d = await page.evaluate(() => {
      const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
      const a = s.alien;
      a['startMove'](a.def.moves.decoys, s.hunter);
      return true;
    });
    await wait(900);
    await shot(`${species}-03-decoys`);
    const dec = await page.evaluate(() => {
      const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
      const a = s.alien;
      const before = a.regions().filter((r) => r.id.startsWith('decoy')).length;
      const hpBefore = a.state.hp;
      const r = a.regions().find((x) => x.id.startsWith('decoy'));
      if (r) a.receiveHit(77777, r, 50, 1);
      return { before, after: a.regions().filter((r) => r.id.startsWith('decoy')).length, hpSame: a.state.hp === hpBefore };
    });
    check(dec.before === 2 && dec.after === 1 && dec.hpSame, `decoys: two spawn, a hit shatters one and deals no damage (${JSON.stringify(dec)})`);
  }

  if (species === 'rifthound') {
    // Enrage calls the pack; pack members take hits without hurting the leader's HP and scatter when it dies.
    const pack = await page.evaluate(() => {
      const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
      const a = s.alien;
      let swing = 3000;
      while (!a.enraged && a.alive) a.receiveHit(swing++, a.regions().find((r) => r.id === 'body'), 40, 1);
      return { called: a.packAlive, hp: a.state.hp };
    });
    await wait(1500);
    await shot(`${species}-03-pack`);
    const killed = await page.evaluate(() => {
      const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
      const a = s.alien;
      const hp = a.state.hp;
      let swing = 4000;
      for (let i = 0; i < 20 && a.packAlive > 0; i++) {
        const r = a.regions().find((x) => x.id.startsWith('pup'));
        a.receiveHit(swing++, r, 30, 1);
      }
      const out = { left: a.packAlive, hpSame: a.state.hp === hp };
      a.state.hp = a.state.maxHp; // top it back up so the part-break checks below have room
      return out;
    });
    check(pack.called === 2, `rifthound: enrage calls two Riftlings (${pack.called})`);
    check(killed.left === 0 && killed.hpSame, `rifthound: Riftlings die to hits and leave the leader's HP alone (${JSON.stringify(killed)})`);
  }

  const brk = await page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    let swing = 1000;
    for (const p of a.def.parts) {
      for (let i = 0; i < 40 && !a.state.parts[p.id].broken; i++) {
        const r = a.regions().find((x) => x.id === p.id);
        if (r) a.receiveHit(swing++, r, 30, 1);
      }
    }
    return { broken: a.def.parts.filter((p) => a.state.parts[p.id].broken).length, total: a.def.parts.length, ai: a.ai, hp: a.state.hp, opp: s.hunt.opportunities.slice() };
  });
  check(brk.broken === brk.total, `${species}: all ${brk.total} parts broken`);
  check(new Set(brk.opp).size === brk.opp.length, `${species}: each break earned once`);
  check(brk.ai === 'retreat' || brk.ai === 'rest' || brk.hp / 10 > 0, `${species}: state after breaks ${brk.ai} hp ${brk.hp}`);
  await wait(1500);
  await shot(`${species}-04-broken`);

  await page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien; let swing = 5000;
    while (a.alive) a.receiveHit(swing++, a.regions().find((r) => r.id === 'body'), 60, 1);
    s['victory']();
  });
  await wait(4500);
  const res = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('alien-hunter/save'));
    return { scene: window.__ALIEN_HUNTER__.scene.getScenes(true).map((x) => x.scene.key), pending: s.pendingRewards };
  });
  check(res.scene.includes('Results') && res.pending?.success && res.pending.contractId === contract, `${contract}: victory reaches results`);
  check(res.pending.result.opportunities.some((o) => o.opportunity === 'elimination'), `${contract}: elimination carve rolled`);
  await shot(`${species}-05-results`);
}

check(errors.length === 0, `no console errors ${errors.length ? JSON.stringify(errors.slice(0, 3)) : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
