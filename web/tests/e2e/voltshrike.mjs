// M12.2 browser check: the Chapter 1 finale. The story mission plays its boss scene once,
// every Voltshrike move runs, parts break, the win completes Chapter 1, and the Guild
// contract then repeats without the scene.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/voltshrike.mjs [outDir]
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
const dlg = () => G(() => { const g = window.__ALIEN_HUNTER__; return g.scene.isActive('Dialogue') ? g.scene.getScene('Dialogue').state : null; });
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
    s.hunter.sprite.body.reset(s.alien.x - 90, s.alien.y);
  });
  await wait(1600);
};

await page.goto('http://localhost:4173/');
await wait(1500);
// Stand at the finale: Chapter 1 steps up to Voss's briefing done, the story mission open.
await G(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({
    ...s,
    flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017', 'cleared:RF-002', 'cleared:GW-004', 'story.chapter_0.completed', 'story.ch1.finale_open'],
    clears: { 'HX-017': 1, 'RF-002': 1, 'GW-004': 1 },
    story: { done: ['prologue', 'ch1_briefing', 'ch1_rifthound', 'ch1_kade', 'ch1_glasswraith', 'ch1_nyx', 'ch1_voss'], seen: [], choices: { ch1_relay: 'guild' } },
  }));
});

let labels = await board();
check(labels.some((l) => l.startsWith('ST-101') && l.includes('STORY')), `story mission ST-101 on the board, tagged STORY (${labels.find((l) => l.startsWith('ST-101'))})`);
check(labels.some((l) => l.startsWith('VS-006') && l.includes('LOCKED')), 'Guild contract VS-006 locked until Chapter 1 is done');
await shot('v1-board');
await deploy('ST-101');
check((await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien?.def.id)) === 'voltshrike', 'ST-101 starts a Voltshrike hunt');

// The boss scene plays on first sight, over the paused hunt; Esc skips it.
await approach();
let d = await dlg();
check(d?.sceneId === 'ch1_voltshrike_reveal', `boss scene plays on first sight (${d?.sceneId})`);
check(await G(() => window.__ALIEN_HUNTER__.scene.isPaused('Hunt')), 'hunt paused under the scene');
await shot('v2-cinematic');
await page.keyboard.press('Escape');
await wait(500);
check((await dlg()) === null && !(await G(() => window.__ALIEN_HUNTER__.scene.isPaused('Hunt'))), 'Esc skips; the hunt resumes');
await wait(1500);
await shot('v3-fight');

// Every move runs through the real telegraph and active cycle.
for (const mv of ['peck', 'rake', 'arcBolt', 'dive', 'stormCall', 'overcharge']) {
  const ran = await G(async (mv) => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    s.hunter.sprite.body.reset(a.x - (mv === 'peck' || mv === 'rake' ? 36 : 120), a.y);
    a['setAI']('pursue');
    a['startMove'](a.def.moves[mv], s.hunter);
    const seen = new Set();
    for (let t = 0; t < 40; t++) { seen.add(a.ai); await new Promise((r) => setTimeout(r, 70)); }
    return { states: [...seen], lift: a['lift'] };
  }, mv);
  check(ran.states.includes('telegraph') && ran.states.includes('active'), `${mv}: telegraph then active (${ran.states.join(',')})`);
  if (mv === 'dive') check(ran.lift === 0, `dive lands (lift ${ran.lift})`);
  if (mv === 'stormCall' || mv === 'overcharge' || mv === 'arcBolt') {
    await G((mv) => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); const a = s.alien; a['setAI']('pursue'); a['startMove'](a.def.moves[mv], s.hunter); }, mv);
    await wait(mv === 'stormCall' ? 800 : 700);
    await shot(`v4-${mv}`);
    await wait(1200);
  }
  await G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s.hunter.hp = s.hunter.stats.maxHp; });
}

// Break every part; the capacitor exposes the charge core.
const brk = await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  a.state.hp = a.state.maxHp;
  let swing = 1000;
  for (const p of a.def.parts) {
    for (let i = 0; i < 60 && !a.state.parts[p.id].broken; i++) {
      const r = a.regions().find((x) => x.id === p.id);
      if (r) a.receiveHit(swing++, r, 30, 1);
    }
  }
  return { broken: a.def.parts.filter((p) => a.state.parts[p.id].broken).length, core: a.regions().some((r) => r.id === 'core'), disabled: [...a.disabledMoves].sort() };
});
check(brk.broken === 4, `all four parts broken (${brk.broken})`);
check(brk.core, 'charge core exposed after the capacitor breaks');
check(brk.disabled.join() === 'dive,overcharge,rake,stormCall', `breaks disarm dive, overcharge, rake, stormCall (${brk.disabled})`);
await wait(1200);
await shot('v5-broken');

await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien; let swing = 5000;
  while (a.alive) a.receiveHit(swing++, a.regions().find((r) => r.id === 'body'), 60, 1);
  s['victory']();
});
await wait(4500);
check((await active()).includes('Results'), 'victory reaches results');
const resButtons = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Results')['menu'].items.map((b) => b.label.text));
check(!resButtons.includes('REPLAY CONTRACT'), `no replay for a cleared story mission (${resButtons})`);
await shot('v6-results');

// Back at the Guild the closing scene plays and Chapter 1 is done.
await G(() => window.__ALIEN_HUNTER__.scene.getScene('Results')['leave']());
await wait(1500);
d = await dlg();
check(d?.sceneId === 'ch1_finale_done', `closing scene plays in the hub (${d?.sceneId})`);
await shot('v7-closing');
await page.keyboard.press('Escape');
await wait(400);
const st = await G(() => ({ flags: window.__ALIEN_HUNTER_STATE__.save.flags, obj: window.__ALIEN_HUNTER__.scene.getScene('HubHud')['objective'].text }));
check(st.flags.includes('story.chapter_1.completed'), 'Chapter 1 completed');
check(st.obj.startsWith('CH2 BENEATH THE SKIN'), `objective moves on to Chapter 2 (${st.obj})`);
await shot('v8-chapter-done');

labels = await board();
check(!labels.some((l) => l.startsWith('ST-101')), 'story mission gone from the board');
check(labels.some((l) => l.startsWith('VS-006') && !l.includes('LOCKED')), 'Guild contract VS-006 open');
await deploy('VS-006');
await approach();
await wait(400);
check((await dlg()) === null && (await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.revealed)), 'Guild repeat: no boss scene');
await shot('v9-guild');

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
await browser.close();
process.exit(failed ? 1 : 0);
