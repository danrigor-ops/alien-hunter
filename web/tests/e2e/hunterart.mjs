// Hunter final-art check: Dennis's frames load and each state shows its own animation: idle and walk
// in all three facings, melee strikes, the rifle shot, the roll, a hit and going down. Saves a zoomed
// crop of each pose.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/hunterart.mjs [outDir]
import { chromium } from 'playwright';

const out = process.argv[2] ?? '.';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const wait = (ms) => page.waitForTimeout(ms);
let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok' : 'FAIL'}: ${msg}`); if (!ok) failed++; };
const G = (fn, arg) => page.evaluate(fn, arg);
const H = () => G(() => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter; return { frame: Number(h.art.frame.name), flip: h.art.flipX, state: h.state, key: h.art.texture.key, vis: h.art.visible }; });
/** Crops the screen around the hunter. */
const snap = async (name) => {
  const box = await G(() => {
    window.__ALIEN_HUNTER__.loop.sleep();
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const cam = s.cameras.main, wv = cam.worldView, r = window.__ALIEN_HUNTER__.canvas.getBoundingClientRect();
    const h = s.hunter;
    return { x: r.left + (h.x - wv.x) / wv.width * r.width, y: r.top + (h.y - wv.y) / wv.height * r.height, k: r.width / wv.width };
  });
  await page.screenshot({ path: `${out}/${name}.png`, clip: { x: box.x - 40 * box.k, y: box.y - 56 * box.k, width: 80 * box.k, height: 64 * box.k } });
  await G(() => window.__ALIEN_HUNTER__.loop.wake());
};
async function huntWith(weapon) {
  await G((w) => {
    const S = window.__ALIEN_HUNTER_STATE__;
    S.update((s) => ({ ...s, equipped: { ...s.equipped, weapon: w } }));
    const game = window.__ALIEN_HUNTER__;
    game.scene.getScenes(true).forEach((s) => s.scene.stop());
    game.scene.start('Board');
  }, weapon);
  await wait(500);
  await G(() => window.__ALIEN_HUNTER__.scene.getScene('Board')['menu'].items[0].activate());
  await wait(2500);
  await G(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    s.alien.reveal();
    s.alien.rng = () => 0.99;
    s.alien['setAI']('rest');
    s.alien.body.body.reset(s.hunter.x + 400, s.hunter.y);
    s.hunter.hp = 9999;
  });
  await wait(800);
}
const hold = async (key, ms) => { await page.keyboard.down(key); await wait(ms); };

await page.goto('http://localhost:4173/');
await wait(1500);
await G(() => window.__ALIEN_HUNTER_STATE__.newGame());
check(await G(() => window.__ALIEN_HUNTER__.textures.get('hunter-art').frameTotal - 1 >= 117), 'all 117 hunter frames load');
await huntWith('salvage_blade');
let st = await H();
check(st.vis && st.key.startsWith('hunter-art'), `the hunter shows Dennis's sprite (${st.key})`);
const seen = new Set();
for (let i = 0; i < 8; i++) { seen.add((await H()).frame); await wait(70); }
check(seen.size >= 3, `the idle animates (${[...seen]})`);
await snap('u1-idle-front');
await hold('s', 350); st = await H(); await snap('u2-walk-front'); await page.keyboard.up('s');
check(st.frame >= 84 && st.frame <= 94, `walking down plays the front walk (${st.frame})`);
await hold('w', 350); st = await H(); await snap('u3-walk-back'); await page.keyboard.up('w');
check(st.frame >= 106 && st.frame <= 116, `walking up plays the back walk (${st.frame})`);
await wait(400); st = await H(); await snap('u4-idle-back');
check(st.frame >= 95 && st.frame <= 105, `standing facing up idles from behind (${st.frame})`);
await hold('d', 350); st = await H(); await snap('u5-run-side'); await page.keyboard.up('d');
check(st.frame >= 21 && st.frame <= 26 && !st.flip, `walking right runs side-on (${st.frame})`);
await hold('a', 350); st = await H(); await page.keyboard.up('a');
check(st.frame >= 21 && st.frame <= 26 && st.flip, `walking left runs flipped (${st.frame}, flip ${st.flip})`);
await hold('d', 120); await page.keyboard.up('d');
const swing = [];
await page.keyboard.press('j');
for (let i = 0; i < 6; i++) { const f = await H(); swing.push(`${f.state}:${f.frame}`); if (/attack:(49|51|52)/.test(swing.at(-1)) && !swing.snapped) { swing.snapped = true; await snap('u6-slash'); } await wait(40); }
check(swing.some((x) => /attack:(49|51|52)/.test(x)), `melee shows a strike frame (${swing})`);
await wait(500);
await page.keyboard.press('k');
await wait(110); st = await H(); await snap('u7-roll');
check(st.state === 'dodge' && st.frame >= 39 && st.frame <= 47, `the roll plays (${st.state} ${st.frame})`);
await wait(500);
await G(() => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter; h.iframeMs = 0; h.takeHit(5, h.x + 20, h.y); });
await wait(90); st = await H(); await snap('u8-hurt');
check(st.state === 'hurt' && [56, 57, 58].includes(st.frame), `a hit plays the hurt frames (${st.state} ${st.frame})`);
await wait(600);
await G(() => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter; h.iframeMs = 0; h.hp = 1; h.takeHit(50, h.x + 20, h.y); });
await wait(900); st = await H(); await snap('u9-down');
await page.screenshot({ path: `${out}/u9-full.png` });
check(st.state === 'down' && st.frame === 68, `going down ends lying on the ground (${st.state} ${st.frame})`);
await G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s['ended'] = true; });
await huntWith('salvage_rifle');
await hold('d', 100); await page.keyboard.up('d');
const shots = [];
await page.keyboard.press('j');
for (let i = 0; i < 8; i++) { const f = await H(); shots.push(`${f.state}:${f.frame}`); if (/attack:3[4-7]/.test(shots.at(-1)) && !shots.snapped) { shots.snapped = true; await snap('u10-shot'); } await wait(40); }
check(shots.some((x) => /attack:(34|35|36|37)/.test(x)), `the rifle plays the aim and fire frames (${shots})`);
// Gear accent: a crafted helmet recolours the glow.
await G(() => { const S = window.__ALIEN_HUNTER_STATE__; S.update((s) => ({ ...s, equipped: { ...s.equipped, head: 'stalker_visor' } })); });
await G(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s['ended'] = true; });
await huntWith('salvage_blade');
await wait(600);
st = await H();
check(st.key !== 'hunter-art' && st.key.startsWith('hunter-art-'), `a crafted helmet tints the glow (${st.key})`);
await snap('u11-accent');
check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
await browser.close();
process.exit(failed ? 1 : 0);
