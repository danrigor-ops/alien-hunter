// M11.3 browser check: each variant contract unlocks at its gate, deploys from the board, and its
// Alpha pattern or Mutated mechanic runs in the real hunt scene. Usage as smoke.mjs.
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
// HR 4 first: variant contracts must stay locked.
await page.evaluate(() => {
  const G = window.__ALIEN_HUNTER_STATE__;
  G.newGame();
  G.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017'], clears: { 'HX-017': 3 },
    progression: { hrXp: 0, hunterRank: 4 },
    research: { rifthound: { rlXp: 1100, src: 0 }, glasswraith: { rlXp: 1100, src: 0 }, hexstalker: { rlXp: 1100, src: 0 } } }));
});
const openBoard = async () => {
  await page.evaluate(() => {
    const game = window.__ALIEN_HUNTER__;
    game.scene.getScenes(true).forEach((s) => s.scene.stop());
    game.scene.start('Board');
  });
  await wait(1000);
};
await openBoard();
const locked = await page.evaluate(() => {
  const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
  const btn = b['menu'].items.find((x) => x.label.text.startsWith('RF-A11'));
  b['menu'].focus(btn); btn.activate();
  return { hunt: window.__ALIEN_HUNTER__.scene.getScene('Hunt').scene.isActive(), text: b['detail'].list.map((o) => o.text ?? '').join(' ') };
});
check(!locked.hunt && /Hunter Rank 5/.test(locked.text), `RF-A11 stays locked at HR 4 and says why (${locked.text.match(/Locked[^.]*\./)?.[0]})`);
await shot('variants-01-locked');
await page.evaluate(() => {
  window.__ALIEN_HUNTER__.scene.getScenes(true).forEach((s) => s.scene.stop());
  window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, progression: { hrXp: 0, hunterRank: 11 } }));
});
await wait(500);

const deploy = async (contract) => {
  await openBoard();
  await page.evaluate((c) => {
    const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
    const btn = b['menu'].items.find((x) => x.label.text.startsWith(c));
    b['menu'].focus(btn); btn.activate();
  }, contract);
  await wait(2500);
  await page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    if (s.alienArea !== s.areaId) s['loadArea'](s.alienArea);
    const a = s.alien;
    s.hunter.sprite.body.reset(a.x - 50, a.y);
  });
  await wait(2600);
  return page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    return { active: s.scene.isActive(), id: s.alien?.def.id, revealed: s.alien?.revealed, aura: !!s.alien?.aura };
  });
};

// Watches the alien's moves for a while, recording each move it starts.
const watchMoves = (ms) => page.evaluate((ms) => new Promise((done) => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  const seen = [];
  let last = null, lastAi = null;
  const t = setInterval(() => {
    if (a.ai === 'telegraph' && (a.move !== last || lastAi !== 'telegraph')) seen.push(`${a.move.id}:${Math.round(a.move.telegraphMs)}`);
    last = a.move; lastAi = a.ai;
    s.hunter.hp = s.hunter.maxHp ?? s.hunter.hp; // keep the hunter standing
  }, 16);
  setTimeout(() => { clearInterval(t); done(seen); }, ms);
}), ms);

// ---- Alpha Rifthound: double pounce, five-quill storm ----
{
  const info = await deploy('RF-A11');
  check(info.active && info.id === 'rifthound_alpha' && info.revealed && info.aura, `RF-A11 deploys an Alpha Rifthound with its aura (${JSON.stringify(info)})`);
  await page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    s.hunter.sprite.body.reset(a.x - 130, a.y);
    a['cooldownMs'] = 99999;
    a['setAI']('pursue');
    a['startMove'](a.def.moves.pounce, s.hunter);
  });
  const seq = await watchMoves(2600);
  check(seq[0]?.startsWith('pounce') && seq.some((m, i) => i > 0 && m === 'pounce:480'), `Alpha Rifthound chains a second pounce (${seq.join(', ')})`);
  await shot('variants-02-alpha-rifthound');
  const quills = await page.evaluate(async () => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    a['setAI']('pursue');
    a['startMove'](a.def.moves.quillVolley, s.hunter);
    await new Promise((r) => setTimeout(r, a.def.moves.quillVolley.telegraphMs + 120));
    return a['quills'].length;
  });
  check(quills === 5, `Alpha Rifthound fires a five-quill storm (${quills})`);
  const pack = await page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    let swing = 3000;
    while (!a.enraged && a.alive) a.receiveHit(swing++, a.regions().find((r) => r.id === 'body'), 40, 1);
    return a.packAlive;
  });
  check(pack === 3, `Alpha Rifthound calls three Riftlings (${pack})`);
}

// ---- Alpha Hexstalker: Twin Reap and chained lunge ----
{
  const info = await deploy('HX-A31');
  check(info.active && info.id === 'hexstalker_alpha' && info.revealed, `HX-A31 deploys an Alpha Hexstalker on the full Ghost Rail (${JSON.stringify(info)})`);
  await page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    s.hunter.sprite.body.reset(a.x + 50 * a.facing, a.y);
    a['cooldownMs'] = 99999;
    a['setAI']('pursue');
    a['startMove'](a.def.moves.slashR, s.hunter);
  });
  const reap = await watchMoves(1600);
  check(reap[0]?.startsWith('slashR') && reap.includes('slashL:320'), `Twin Reap: right sweep chains into the left chop (${reap.join(', ')})`);
  await shot('variants-03-alpha-hexstalker');
  await page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    s.hunter.sprite.body.reset(a.x - 150, a.y);
    a['setAI']('pursue');
    a['startMove'](a.def.moves.lunge, s.hunter);
  });
  const lunge = await watchMoves(2600);
  check(lunge.includes('lunge:450'), `Alpha Hexstalker chains a second lunge (${lunge.join(', ')})`);
  // Severing the left scythe breaks the chain.
  const noChain = await page.evaluate(async () => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    a.state.hp = a.state.maxHp;
    let swing = 5000;
    for (let i = 0; i < 60 && !a.state.parts.scythe_l.broken; i++) a.receiveHit(swing++, a.regions().find((r) => r.id === 'scythe_l'), 40, 1);
    a['setAI']('pursue');
    s.hunter.sprite.body.reset(a.x + 50 * a.facing, a.y);
    a['startMove'](a.def.moves.slashR, s.hunter);
    return a.state.parts.scythe_l.broken;
  });
  const after = await watchMoves(1500);
  check(noChain && !after.includes('slashL:320'), `with the left scythe severed, no Twin Reap (${after.join(', ')})`);
}

// ---- Mutated Glasswraith: crystal nodes shield and burst ----
{
  const info = await deploy('GW-M21');
  check(info.active && info.id === 'glasswraith_mutated' && info.revealed, `GW-M21 deploys a Mutated Glasswraith (${JSON.stringify(info)})`);
  const bloom = await page.evaluate(async () => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    a['cooldownMs'] = 99999;
    a['setAI']('pursue');
    a['startMove'](a.def.moves.bloom, s.hunter);
    await new Promise((r) => setTimeout(r, a.def.moves.bloom.telegraphMs + 200));
    const nodes = a.regions().filter((r) => r.id.startsWith('node')).length;
    const hp = a.state.hp;
    a.receiveHit(9100, a.regions().find((r) => r.id === 'body'), 100, 1);
    const shieldedHit = hp - a.state.hp;
    return { nodes, shieldedHit, shielded: a.shielded };
  });
  await wait(300);
  await shot('variants-04-mutated-glasswraith');
  const broke = await page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    let swing = 9200;
    for (let i = 0; i < 12 && a.regions().some((r) => r.id.startsWith('node')); i++) {
      a.receiveHit(swing++, a.regions().find((r) => r.id.startsWith('node')), 45, 1);
    }
    const hp = a.state.hp;
    a.receiveHit(swing++, a.regions().find((r) => r.id === 'body'), 100, 1);
    return { left: a.regions().filter((r) => r.id.startsWith('node')).length, openHit: hp - a.state.hp, shielded: a.shielded };
  });
  check(bloom.nodes === 3 && bloom.shielded, `Crystal Bloom grows three nodes and shields it (${JSON.stringify(bloom)})`);
  check(broke.left === 0 && !broke.shielded && broke.openHit >= bloom.shieldedHit * 1.8, `shattering the nodes drops the shield: ${bloom.shieldedHit} shielded vs ${broke.openHit} open`);
  // Nodes left alone burst on their own.
  const burst = await page.evaluate(async () => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    a['bloomCd'] = 0;
    a['setAI']('pursue');
    a['startMove'](a.def.moves.bloom, s.hunter);
    await new Promise((r) => setTimeout(r, a.def.moves.bloom.telegraphMs + 200));
    const n = a['nodes'].length;
    await new Promise((r) => setTimeout(r, 5200));
    return { n, after: a['nodes'].length };
  });
  check(burst.n === 3 && burst.after === 0, `untouched nodes burst after their fuse (${JSON.stringify(burst)})`);
}

// ---- Mutated Hexstalker: Neural Surge rings, ended by the plating ----
{
  const info = await deploy('HX-M41');
  check(info.active && info.id === 'hexstalker_mutated' && info.revealed, `HX-M41 deploys a Mutated Hexstalker (${JSON.stringify(info)})`);
  const surge = await page.evaluate(async () => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    a['cooldownMs'] = 99999;
    a['setAI']('pursue');
    s.hunter.sprite.body.reset(a.x - 90, a.y);
    const hp0 = s.hunter.hp;
    a['startMove'](a.def.moves.surge, s.hunter);
    await new Promise((r) => setTimeout(r, a.def.moves.surge.telegraphMs + 500));
    const rings = a['rings'].length;
    await new Promise((r) => setTimeout(r, 1200));
    return { rings, hurt: hp0 - s.hunter.hp };
  });
  await shot('variants-05-mutated-hexstalker');
  check(surge.rings === 3 && surge.hurt > 0, `Neural Surge rolls three rings and hurts a hunter who stands still (${JSON.stringify(surge)})`);
  const gone = await page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    a.state.hp = a.state.maxHp;
    let swing = 7000;
    for (let i = 0; i < 80 && !a.state.parts.plating.broken; i++) a.receiveHit(swing++, a.regions().find((r) => r.id === 'plating'), 40, 1);
    return { broken: a.state.parts.plating.broken, disabled: a.disabledMoves.has('surge') };
  });
  check(gone.broken && gone.disabled, `breaking the rear plating ends the surge (${JSON.stringify(gone)})`);
  // Finish it: results credit the base species, +2 SRC and the discovery.
  await page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    let swing = 8000;
    for (let i = 0; i < 400 && a.alive; i++) a.receiveHit(swing++, a.regions().find((r) => r.id === 'body'), 60, 1);
    s['victory']();
  });
  await wait(5000);
  const res = await page.evaluate(() => {
    const G = window.__ALIEN_HUNTER_STATE__;
    const p = G.save.pendingRewards;
    return { scenes: window.__ALIEN_HUNTER__.scene.getScenes(true).map((s) => s.scene.key), flags: G.save.flags.filter((f) => f.startsWith('variant')),
      src: G.save.research.hexstalker.src, research: p?.research };
  });
  check(res.scenes.includes('Results'), `variant hunt ends on the results screen (${res.scenes})`);
  check(res.flags.includes('variant.discovered.hexstalker_mutated'), `Mutated Hexstalker recorded as discovered (${res.flags})`);
  check(res.src >= 2, `variant SRC paid to the Hexstalker (${res.src})`);
  await shot('variants-06-results');
}

check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
