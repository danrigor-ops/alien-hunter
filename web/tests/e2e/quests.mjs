// M12.3 browser check: givers offer side quests in the hub, NOT NOW leaves the offer open,
// a finished quest is handed in for its reward, and the journal shows story and quests.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/quests.mjs [outDir]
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
const save = () => G(() => window.__ALIEN_HUNTER_STATE__.save);
const dlg = () => G(() => { const g = window.__ALIEN_HUNTER__; return g.scene.isActive('Dialogue') ? g.scene.getScene('Dialogue').state : null; });
const toHub = async () => {
  await G(() => window.__ALIEN_HUNTER__.scene.getScenes(true).forEach((s) => s.scene.stop()));
  await wait(100);
  await G(() => window.__ALIEN_HUNTER__.scene.start('Hub'));
  await wait(1400);
};
const talk = async (id) => {
  await G((id) => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hub'); const s = h['spots'].find((x) => x.id === id); h.hunter.sprite.body.reset(s.x, s.y + 2); }, id);
  await wait(250);
  await page.keyboard.press('e');
  await wait(400);
};
const pickChoice = async (down) => {
  await page.keyboard.press('Escape'); // skip to the choice
  await wait(300);
  if (down) { await page.keyboard.press('ArrowDown'); await wait(100); }
  await page.keyboard.press('Enter');
  await wait(300);
  for (let i = 0; i < 10 && (await dlg()); i++) { await page.keyboard.press('Escape'); await wait(200); }
};

await page.goto('http://localhost:4173/');
await wait(1500);
// Chapter 1 underway (story waiting on Kade), so Jax and Sera have quests and no story business.
await G(() => {
  const S = window.__ALIEN_HUNTER_STATE__;
  S.newGame();
  S.update((s) => ({
    ...s, credits: 1000,
    flags: [...s.flags, 'tutorial.hexstalker.completed', 'cleared:HX-017', 'cleared:RF-002', 'cleared:GW-004', 'story.chapter_0.completed'],
    clears: { 'HX-017': 1, 'RF-002': 1, 'GW-004': 1 },
    story: { done: ['prologue', 'ch1_briefing', 'ch1_rifthound'], seen: [], choices: {} },
  }));
});
await toHub();
const mk = await G(() => Object.fromEntries(window.__ALIEN_HUNTER__.scene.getScene('Hub')['markers'].map((m) => [m.npc, m.g.visible ? m.g.fillColor.toString(16) : null])));
check(mk.jax === '3ff0ff', `cyan quest marker over Jax (${JSON.stringify(mk)})`);
check(mk.sera === 'ffb03b', 'amber story marker over Sera: story comes first');
await shot('q1-markers');

// Jax offers Rooftop Pest Control; accept.
await talk('jax');
check((await dlg())?.sceneId === 'sq:sq_rooftop_pests:offer', 'Jax offers his side quest');
await page.keyboard.press('Escape');
await wait(300);
check((await dlg())?.inChoice, 'skip stops at ACCEPT / NOT NOW');
await shot('q2-offer');
await page.keyboard.press('Enter');
await wait(300);
for (let i = 0; i < 6 && (await dlg()); i++) { await page.keyboard.press('Escape'); await wait(200); }
check((await save()).sideQuests.sq_rooftop_pests?.state === 'active', 'ACCEPT starts the quest');

// Jax's second quest needs HR2, so he has nothing more to offer now.
check(!(await G(() => window.__ALIEN_HUNTER__.scene.getScene('Hub')['markers'].find((m) => m.npc === 'jax').g.visible)), 'no marker on Jax once his quest is taken');

// Story first: Sera's talk is the Chapter 1 step, not a quest.
await talk('sera');
check((await dlg())?.sceneId === 'ch1_kade', 'Sera plays her story scene first');
for (let i = 0; i < 6 && (await dlg()); i++) { await page.keyboard.press('Escape'); await wait(200); }
// Then her quest; NOT NOW leaves it on offer.
await talk('sera');
check((await dlg())?.sceneId === 'sq:sq_glass_samples:offer', 'then Sera offers Glass Samples');
await pickChoice(true);
check(!(await save()).sideQuests.sq_glass_samples, 'NOT NOW does not take the quest');
await talk('sera');
check((await dlg())?.sceneId === 'sq:sq_glass_samples:offer', 'the offer is still there next time');
await pickChoice(false);

// Finish the Rifthound quest (as two hunts would) and come back to the hub.
await G(() => window.__ALIEN_HUNTER_STATE__.update((s) => ({ ...s, sideQuests: { ...s.sideQuests, sq_rooftop_pests: { state: 'active', progress: [2] } } })));
await toHub();
const say = await G(() => window.__ALIEN_HUNTER__.scene.getScene('HubHud')['sayText'].text);
check(say.includes('Rooftop Pest Control'), `hub announces the finished quest ("${say}")`);
const before = (await save()).credits;
await talk('jax');
check((await dlg())?.sceneId === 'sq:sq_rooftop_pests:done', 'Jax plays the turn-in scene');
for (let i = 0; i < 6 && (await dlg()); i++) { await page.keyboard.press('Escape'); await wait(200); }
const after = await save();
check(after.credits === before + 600 && after.sideQuests.sq_rooftop_pests.state === 'done' && after.standing.guild === 1,
  `reward paid once: +${after.credits - before} credits, guild standing ${after.standing.guild}`);

// Journal from the pause menu.
await page.keyboard.press('Escape');
await wait(400);
await G(() => { const p = window.__ALIEN_HUNTER__.scene.getScene('Pause'); p['menu'].items.find((b) => b.label.text === 'JOURNAL').activate(); });
await wait(500);
const texts = await G(() => window.__ALIEN_HUNTER__.scene.getScene('Journal').children.list.filter((o) => o.type === 'Text').map((o) => o.text));
check(texts.includes('ROOFTOP PEST CONTROL') && texts.includes('GLASS SAMPLES'), 'journal lists side quests');
check(texts.some((t) => t.startsWith('CH1 CITY OF TEETH')) && texts.includes('IN PROGRESS'), 'journal lists chapters');
check(texts.some((t) => t.startsWith('[ ] Crack a Glasswraith heart prism  0/1')), 'journal shows objective progress');
await shot('q3-journal');
await page.keyboard.press('Escape');
await wait(300);
check(await G(() => window.__ALIEN_HUNTER__.scene.isActive('Pause') && !window.__ALIEN_HUNTER__.scene.isActive('Journal')), 'Esc closes the journal back to the pause menu');

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
await browser.close();
process.exit(failed ? 1 : 0);
