// Ch2.5 browser check: the Chapter 2 story plays in the hub from the Chapter 1 ending through the
// tag, the capture licence, the Site Kappa choice, the ST-201 Guttermaw story mission and the
// Guild contract it opens.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/ch2story.mjs [outDir]
import { chromium } from 'playwright';

const out = process.argv[2] ?? '.';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e)); console.log('STACK', e.stack?.split('\n').slice(0, 6).join(' | ')); });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const wait = (ms) => page.waitForTimeout(ms);
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok' : 'FAIL'}: ${msg}`); if (!ok) failed++; };
const G = (fn, arg) => page.evaluate(fn, arg);
const stopAll = () => G(() => window.__ALIEN_HUNTER__.scene.getScenes(true).forEach((s) => s.scene.stop()));
const toHub = async () => { await stopAll(); await wait(100); await G(() => window.__ALIEN_HUNTER__.scene.start('Hub')); await wait(1400); };
const board = async () => {
  await stopAll(); await wait(100);
  await G(() => window.__ALIEN_HUNTER__.scene.start('Board'));
  await wait(1000);
  return G(() => window.__ALIEN_HUNTER__.scene.getScene('Board')['menu'].items.map((b) => b.label.text));
};
const flag = (fs) => G((fs) => window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, flags: [...s.flags, ...fs] })), fs);
const clear = (ids) => G((ids) => window.__ALIEN_HUNTER_STATE__.update((s) => ({
  ...s, clears: { ...s.clears, ...Object.fromEntries(ids.map((i) => [i, 1])) }, flags: [...s.flags, ...ids.map((i) => `cleared:${i}`)],
})), ids);
const dlg = () => G(() => { const g = window.__ALIEN_HUNTER__; return g.scene.isActive('Dialogue') ? g.scene.getScene('Dialogue').state : null; });
const save = () => G(() => window.__ALIEN_HUNTER_STATE__.save);
const objective = () => G(() => window.__ALIEN_HUNTER__.scene.getScene('HubHud')['objective'].text);
const talk = async (id) => {
  await G((id) => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hub'); const s = h['spots'].find((x) => x.id === id); h.hunter.sprite.body.reset(s.x, s.y + 2); }, id);
  await wait(250);
  await page.keyboard.press('e');
  await wait(400);
};
const skip = async () => { await page.keyboard.press('Escape'); await wait(350); };
const playOut = async () => { for (let i = 0; i < 30 && (await dlg()); i++) { await page.keyboard.press('e'); await wait(120); } };

await page.goto('http://localhost:4173/');
await wait(1500);
// Chapter 1 done, Hunter Rank 4: under the old rules capture would already be open.
await G(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({
    ...s,
    flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017', 'cleared:RF-002', 'cleared:GW-004', 'cleared:ST-101',
      'story.chapter_0.completed', 'story.ch1.finale_open', 'story.chapter_1.completed'],
    clears: { 'HX-017': 1, 'RF-002': 1, 'GW-004': 1, 'ST-101': 1 },
    progression: { hrXp: 1000, hunterRank: 4 },
    inventory: { ...s.inventory, shock_trap: 2, gravity_snare: 2 },
    story: { done: ['prologue', 'ch1_briefing', 'ch1_rifthound', 'ch1_kade', 'ch1_glasswraith', 'ch1_nyx', 'ch1_voss', 'ch1_finale'],
      seen: ['ch1_finale_done'], choices: { ch1_relay: 'guild' } },
  }));
});
await toHub();
check((await objective()).startsWith('CH2 BENEATH THE SKIN'), `Chapter 2 objective after Chapter 1 (${await objective()})`);
check(await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hub')['markers'].find((m) => m.npc === 'mara').g.visible), 'story marker over Mara');
check(!(await save()).flags.includes('license.capture'), 'no capture licence at HR 4 before the story grants it');
let labels = await board();
check(labels.some((l) => l.startsWith('GM-014') && l.includes('LOCKED')), `GM-014 locked until the chapter ends (${labels.find((l) => l.startsWith('GM-014'))})`);
check(labels.some((l) => l.startsWith('ST-201') && l.includes('LOCKED')), `ST-201 locked until Voss opens it (${labels.find((l) => l.startsWith('ST-201'))})`);

await toHub();
await talk('mara');
check((await dlg())?.sceneId === 'ch2_briefing', `Mara's Chapter 2 briefing (${(await dlg())?.sceneId})`);
await shot('c1-briefing');
await skip();
check((await save()).story.done.includes('ch2_briefing'), 'briefing done');
labels = await board();
check(labels.some((l) => l.startsWith('MB-011') && l.includes('STORY')), `MB-011 tagged STORY (${labels.find((l) => l.startsWith('MB-011'))})`);
await toHub();

await clear(['MB-011']);
await toHub();
check((await dlg())?.sceneId === 'ch2_mirebelcher_done', 'Mirebelcher clear plays the tag scene');
await skip();
await talk('sera');
check((await dlg())?.sceneId === 'ch2_kade', 'Kade scene plays');
await shot('c2-kade');
await skip();
check((await save()).flags.includes('license.capture'), 'Kade gets the hunter certified for capture');
check((await objective()).includes('Capture a Rust Warrens alien'), `objective asks for a capture (${await objective()})`);

// An elimination does not count; a capture does.
await clear(['SM-013']);
await toHub();
check((await dlg()) === null, 'an elimination of SM-013 plays nothing');
await flag(['captured:SM-013']);
await toHub();
check((await dlg())?.sceneId === 'ch2_capture_done', 'a capture plays the signal scene');
await skip();

await talk('nyx');
check((await dlg())?.sceneId === 'ch2_nyx', 'Nyx scene plays');
await skip();
check((await dlg())?.inChoice === true, 'skip stops at the Site Kappa choice');
await shot('c3-choice');
await page.keyboard.press('ArrowDown');
await wait(100);
await page.keyboard.press('Enter');
await wait(300);
check((await save()).story.choices.ch2_site === 'circuit', 'choice recorded (circuit)');
check((await save()).standing.circuit === 1 && (await save()).standing.aegis === -1, `standing moves (${JSON.stringify((await save()).standing)})`);
await playOut();

await talk('mara');
let d = await dlg();
check(d?.sceneId === 'ch2_finale_brief', 'finale briefing plays');
await page.keyboard.press('e');
await wait(250);
await shot('c4-strake');
await playOut();
check((await save()).flags.includes('story.ch2.finale_open'), 'finale opened');

labels = await board();
check(labels.some((l) => l.startsWith('ST-201') && l.includes('STORY')), `ST-201 on the board, tagged STORY (${labels.find((l) => l.startsWith('ST-201'))})`);
await G(() => {
  const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
  const btn = b['menu'].items.find((x) => x.label.text.startsWith('ST-201'));
  b['menu'].focus(btn); btn.activate();
});
await wait(2500);
check((await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien?.def.id)) === 'guttermaw', 'ST-201 starts a Guttermaw hunt');
await G(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  if (s.alienArea !== s.areaId) s['loadArea'](s.alienArea);
  s.hunter.sprite.body.reset(s.alien.x - 90, s.alien.y);
});
await page.waitForFunction(() => window.__ALIEN_HUNTER__.scene.isActive('Dialogue'), null, { timeout: 8000 }).catch(() => {});
d = await dlg();
check(d?.sceneId === 'ch2_guttermaw_reveal', `boss scene plays on first sight (${d?.sceneId})`);
await shot('c5-cinematic');
await skip();

await clear(['ST-201']);
await toHub();
check((await dlg())?.sceneId === 'ch2_finale_done', 'finale scene plays after ST-201');
await shot('c6-finale');
await playOut();
const s = await save();
check(s.flags.includes('story.chapter_2.completed'), 'Chapter 2 complete');
check((await objective()).startsWith('CH3'), `objective moves to Chapter 3 (${await objective()})`);
labels = await board();
check(!labels.some((l) => l.startsWith('ST-201')), 'ST-201 gone from the board');
check(labels.some((l) => l.startsWith('GM-014') && !l.includes('LOCKED')), `GM-014 open (${labels.find((l) => l.startsWith('GM-014'))})`);

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
await browser.close();
process.exit(failed ? 1 : 0);
