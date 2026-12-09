// M12.1 browser check: story scenes play in the hub, can be skipped, stop at a choice,
// and the Chapter 1 cast and objectives follow the route.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/story.mjs [outDir]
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
const toHub = async () => {
  await G(() => window.__ALIEN_HUNTER__.scene.getScenes(true).forEach((s) => s.scene.stop()));
  await wait(100);
  await G(() => window.__ALIEN_HUNTER__.scene.start('Hub'));
  await wait(1400);
};
const clear = (ids) => G((ids) => window.__ALIEN_HUNTER_STATE__.update((s) => ({
  ...s, clears: { ...s.clears, ...Object.fromEntries(ids.map((i) => [i, 1])) }, flags: [...s.flags, ...ids.map((i) => `cleared:${i}`)],
})), ids);
const dlg = () => G(() => {
  const g = window.__ALIEN_HUNTER__;
  return g.scene.isActive('Dialogue') ? g.scene.getScene('Dialogue').state : null;
});
const story = () => G(() => window.__ALIEN_HUNTER_STATE__.save.story);
const objective = () => G(() => window.__ALIEN_HUNTER__.scene.getScene('HubHud')['objective'].text);
const talk = async (id) => {
  await G((id) => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hub'); const s = h['spots'].find((x) => x.id === id); h.hunter.sprite.body.reset(s.x, s.y + 2); }, id);
  await wait(250);
  await page.keyboard.press('e');
  await wait(400);
};

await page.goto('http://localhost:4173/');
await wait(1500);
await G(() => window.__ALIEN_HUNTER_STATE__.newGame());
await toHub();
check((await objective()).startsWith('CH0 NIGHT SHIFT'), `fresh save objective: "${await objective()}"`);
check((await dlg()) === null, 'no story scene before the training contract');
await shot('s1-hub-objective');

// Prologue clear plays its scene on arriving in the hub; Esc skips it.
await clear(['HX-017']);
await G(() => window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed'] })));
await toHub();
let d = await dlg();
check(d?.sceneId === 'prologue_done', `prologue scene plays on arrival (${d?.sceneId})`);
await shot('s2-dialogue');
await page.keyboard.press('Escape');
await wait(400);
check((await dlg()) === null && (await G(() => !window.__ALIEN_HUNTER__.scene.isPaused('Hub'))), 'Esc skips the scene and the hub resumes');
check((await story()).seen.includes('prologue_done'), 'skipped scene is recorded as seen');
check((await objective()).includes('Mara Voss'), `objective now points at Mara (${await objective()})`);
check(await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hub')['markers'].find((m) => m.npc === 'mara').g.visible), 'story marker shows over Mara');
await shot('s3-marker');

// Talking to Mara plays the briefing; stepping through every line with E ends it.
await talk('mara');
d = await dlg();
check(d?.sceneId === 'ch1_briefing', `talking to Mara plays the briefing (${d?.sceneId})`);
for (let i = 0; i < 20 && (await dlg()); i++) { await page.keyboard.press('e'); await wait(120); }
check((await dlg()) === null, 'E steps through every line to the end');
check((await story()).done.includes('ch1_briefing'), 'briefing step done');

// The board tags the story contract.
await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hub')['open']('board'));
await wait(900);
const labels = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Board')['menu'].items.map((b) => b.label.text));
check(labels.some((l) => l.startsWith('RF-002') && l.includes('STORY')), `RF-002 tagged STORY on the board (${labels.find((l) => l.startsWith('RF-002'))})`);
await shot('s4-board-story');

// Both Neon Core clears; Kade's and the Glasswraith scenes queue together.
await clear(['RF-002', 'GW-004']);
await toHub();
check((await dlg())?.sceneId === 'ch1_rifthound_done', 'Rifthound clear scene plays on arrival');
await page.keyboard.press('Escape');
await wait(300);
await talk('sera');
d = await dlg();
check(d?.sceneId === 'ch1_kade' && d.queue.includes('ch1_glasswraith_done'), `Kade's scene plays with the Glasswraith scene queued (${d?.sceneId}, ${d?.queue})`);
await shot('s5-kade');
await page.keyboard.press('Escape');
await wait(300);

// Nyx's scene ends in a choice: SKIP stops at the choice, not past it.
await talk('nyx');
check((await dlg())?.sceneId === 'ch1_nyx', 'Nyx scene plays');
await page.keyboard.press('Escape');
await wait(300);
d = await dlg();
check(d?.inChoice === true, 'skip stops at the choice');
await shot('s6-choice');
await page.keyboard.press('Escape');
await wait(200);
check((await dlg())?.inChoice === true, 'a second skip cannot dodge the choice');
await page.keyboard.press('ArrowDown');
await wait(100);
await page.keyboard.press('Enter');
await wait(300);
check((await story()).choices.ch1_relay === 'circuit', `choice recorded (${JSON.stringify((await story()).choices)})`);
for (let i = 0; i < 12 && (await dlg()); i++) { await page.keyboard.press('e'); await wait(120); }
check((await dlg()) === null, 'reply lines play, then the scene ends');
check((await objective()).includes('relay logs to Commander Mara Voss'), `objective points back to Voss for the finale (${await objective()})`);
await shot('s7-finale-pending');

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
await browser.close();
process.exit(failed ? 1 : 0);
