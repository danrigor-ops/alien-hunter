// M9.2 browser check: research level sets starting tracking, tracks fill it, a full meter locks the
// target, and the board shows field notes.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/research.mjs [outDir]
import { chromium } from 'playwright';

const out = process.argv[2] ?? '.';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const wait = (ms) => page.waitForTimeout(ms);
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok' : 'FAIL'}: ${msg}`); if (!ok) failed++; };
const restart = async (key) => {
  await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScenes(true).forEach((s) => s.scene.stop()));
  await wait(100);
  await page.evaluate((k) => window.__ALIEN_HUNTER__.scene.start(k), key);
};
const hs = () => page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  return { tracking: s.tracking, locked: s.signatureLocked, revealed: s.alien.revealed, objective: s.objective, clues: s.hunt.research.clues };
});
const readTrack = async (i) => {
  await page.evaluate((i) => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    // M10: tracks can lie in different areas; go to the one holding track i.
    const site = s.contract.trackSites[i];
    if (site.area !== s.areaId) s['loadArea'](site.area);
    const t = s.tracks.find((x) => x.i === i);
    s.hunter.sprite.body.reset(t.x + 4, t.y + 4);
  }, i);
  await wait(150);
  await page.keyboard.press('e');
  await wait(300);
};
const deploy = async (id) => {
  await restart('Board');
  await wait(500);
  await page.evaluate((id) => window.__ALIEN_HUNTER__.scene.getScene('Board')['menu'].items.find((x) => x.label.text.startsWith(id)).activate(), id);
  await wait(2500);
};

await page.goto('http://localhost:4173/');
await wait(1500);
await page.evaluate(() => {
  const G = window.__ALIEN_HUNTER_STATE__;
  G.newGame();
  G.update((s) => ({ ...s, flags: [...s.flags, 'tutorial.hexstalker.completed'], research: { hexstalker: { rlXp: 700, src: 0 } } }));
});

// Hexstalker at RL 4: tracking starts at 55%, one track locks it and it drops in.
await deploy('HX-017');
let st = await hs();
check(st.tracking === 55 && st.objective.includes('55%'), `RL 4 starts tracking at 55% ("${st.objective}")`);
await readTrack(0);
await wait(1600);
st = await hs();
check(st.tracking === 100 && st.locked && st.revealed, `one track locks and reveals the Hexstalker (${JSON.stringify(st)})`);
await shot('s1-hx-locked');

// Rifthound at RL 1: 0%, two tracks to lock, then its lair shows on the minimap while it stays hidden.
await deploy('RF-002');
st = await hs();
check(st.tracking === 0 && !st.revealed, `RL 1 starts at 0% ("${st.objective}")`);
await readTrack(0);
st = await hs();
check(st.tracking === 50 && !st.locked, 'first track: 50%, not locked');
await readTrack(1);
st = await hs();
check(st.tracking === 100 && st.locked && !st.revealed && st.clues.length === 2, `second track locks the signature, target still hidden ("${st.objective}")`);
await shot('s2-rf-locked');

// Board field notes
await restart('Board');
await wait(500);
await page.evaluate(() => {
  const b = window.__ALIEN_HUNTER__.scene.getScene('Board');
  b['menu'].items.find((x) => x.label.text === 'FIELD NOTES').activate();
});
await wait(200);
const notes = await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Board')['detail'].list.filter((o) => o.type === 'Text').map((o) => o.text));
check(notes.some((t) => t.includes('RESEARCH LEVEL 4')) && notes.filter((t) => t.startsWith('- Reach research level')).length === 1, 'field notes: RL 4, one note still locked');
await shot('s3-notes');

check(errors.length === 0, `no console errors ${errors.length ? JSON.stringify(errors.slice(0, 3)) : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
