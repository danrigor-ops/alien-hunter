// M8.4 browser check: a v6 save migrates to five armor slots, each set changes the hunter's look,
// and the Forge lists scroll so every recipe and every owned piece can be reached.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/armor.mjs [outDir]
import { chromium } from 'playwright';

const URL = process.env.GAME_URL ?? 'http://localhost:4173/';
const out = process.argv[2] ?? '.';
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
let failed = false;
const wait = (ms) => page.waitForTimeout(ms);
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const check = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); failed = true; } else console.log('ok:', msg); };

// ---- v6 save migrates ----
await page.goto(URL);
await wait(1500);
const v6 = {
  version: 6, credits: 900, contentVersion: '0.9.0',
  inventory: { salvage_blade: 1, salvage_razors: 1, salvage_hammer: 1, salvage_lance: 1, salvage_greatsword: 1, salvage_rifle: 1, salvage_caster: 1, stalker_visor: 1, cyan_visor: 1, street_jacket: 1, chitin_plate: 1, medgel: 3 },
  equipped: { weapon: 'salvage_blade', head: 'stalker_visor', body: 'chitin_plate' },
  unlockedContractIds: ['HX-017'], flags: [], bestHunts: {}, clears: {}, completedHuntIds: [], huntCounter: 0,
  progression: { hrXp: 0, hunterRank: 1 }, research: {}, ledger: [],
};
await page.evaluate((v) => localStorage.setItem('alien-hunter/save', JSON.stringify(v)), v6);
await page.reload();
await wait(2000);
const mig = await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER_STATE__.save;
  return { v: s.version, eq: s.equipped, inv: s.inventory, backup: !!localStorage.getItem('alien-hunter/save/backup-v6') };
});
check(mig.v >= 7, `save migrated to v7 or later (${mig.v})`);
check(mig.eq.arms === 'guild_gloves' && mig.eq.waist === 'guild_belt' && mig.eq.legs === 'guild_boots', 'Guild gloves, belt and boots are worn');
check(mig.eq.head === 'stalker_visor' && mig.eq.body === 'chitin_plate' && mig.inv.chitin_plate === 1, 'existing head and chest kept');
check(mig.backup, 'v6 backup kept');

// ---- Give every set piece and look at each set ----
const SETS = {
  hex: { head: 'stalker_visor', body: 'chitin_plate', arms: 'hex_gauntlets', waist: 'hex_belt', legs: 'hex_greaves' },
  rift: { head: 'riftfang_mask', body: 'riftfang_coat', arms: 'rift_bracers', waist: 'rift_belt', legs: 'rift_boots' },
  glass: { head: 'prism_visor', body: 'veil_mantle', arms: 'glass_gauntlets', waist: 'veil_sash', legs: 'glass_greaves' },
};
await page.evaluate((sets) => {
  const G = window.__ALIEN_HUNTER_STATE__;
  const inv = {};
  for (const set of Object.values(sets)) for (const id of Object.values(set)) inv[id] = 1;
  G.update((s) => ({ ...s, inventory: { ...s.inventory, ...inv } }));
}, SETS);

const pixels = [];
for (const [name, set] of Object.entries(SETS)) {
  await page.evaluate((set) => {
    const G = window.__ALIEN_HUNTER_STATE__;
    G.update((s) => ({ ...s, equipped: { ...s.equipped, ...set } }));
    const game = window.__ALIEN_HUNTER__;
    game.scene.getScenes(true).forEach((s) => s.scene.stop());
    game.scene.start('Hub');
  }, set);
  await wait(1000);
  const info = await page.evaluate(() => {
    const h = window.__ALIEN_HUNTER__.scene.getScene('Hub').hunter;
    const key = h.sprite.texture.key;
    // Sum the sheet's pixels to compare sets.
    const src = h.sprite.texture.getSourceImage();
    const d = src.getContext('2d').getImageData(0, 0, src.width, src.height).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum = (sum + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7) % 1e9;
    return { key, sum };
  });
  check(info.key.includes(name === 'hex' ? 'chitin' : name === 'rift' ? 'riftfang' : 'glass'), `${name} set texture ${info.key}`);
  pixels.push(info.sum);
  await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Hub')['open']('forge'));
  await wait(400);
  await page.evaluate(() => { const f = window.__ALIEN_HUNTER__.scene.getScene('Forge'); f['tab'] = 'equip'; f['build'](); });
  await wait(300);
  await shot(`a-${name}-set`);
}
check(new Set(pixels).size === 3, 'each set draws a different hunter');

// Mixing: only the legs change from the glass set.
const legsOnly = await page.evaluate(() => {
  const G = window.__ALIEN_HUNTER_STATE__;
  G.update((s) => ({ ...s, equipped: { ...s.equipped, legs: 'hex_greaves' } }));
  const f = window.__ALIEN_HUNTER__.scene.getScene('Forge');
  f['build']();
  // Since 0.36.0 the preview is Dennis's sprite; armour shows as the accent colour from the helmet or chest.
  return window.__ALIEN_HUNTER__.textures.getTextureKeys().filter((k) => k.startsWith('hunter-art-'));
});
check(legsOnly.length > 0, `a mixed set previews Dennis's sprite with a gear accent (${legsOnly})`);

// ---- Equip list: reach the last piece by keyboard, then back to the top ----
const equipList = await page.evaluate(() => {
  const f = window.__ALIEN_HUNTER__.scene.getScene('Forge');
  const listed = f['menu'].items.filter((b) => b.listed);
  return { n: listed.length, hidden: listed.filter((b) => !b.visible).length };
});
check(equipList.n >= 20 && equipList.hidden > 0, `equip list has ${equipList.n} pieces, ${equipList.hidden} scrolled out of view`);
for (let i = 0; i < equipList.n + 1; i++) { await page.keyboard.press('ArrowDown'); await wait(30); }
const lastSeen = await page.evaluate(() => {
  const f = window.__ALIEN_HUNTER__.scene.getScene('Forge');
  const b = f['menu'].items[f['menu'].index];
  return { label: b.label.text, visible: b.visible, y: b.y };
});
check(lastSeen.visible && lastSeen.y < 420, `keyboard focus keeps the focused piece on screen (${lastSeen.label.trim()} at y ${lastSeen.y})`);
await shot('a-equip-scrolled');

// ---- Craft list: the last recipe can be reached and shown ----
await page.evaluate(() => { const f = window.__ALIEN_HUNTER__.scene.getScene('Forge'); f['tab'] = 'craft'; f['build'](); });
await wait(200);
const craftInfo = await page.evaluate(() => {
  const f = window.__ALIEN_HUNTER__.scene.getScene('Forge');
  const listed = f['menu'].items.filter((b) => b.listed);
  const off = listed.filter((b) => b.visible && (b.y > 430 || b.y < 90)).length;
  return { n: listed.length, off };
});
check(craftInfo.off === 0, `no recipe row drawn outside the list (${craftInfo.n} recipes)`);
// Wheel scroll
await page.mouse.move(220, 250);
for (let i = 0; i < 30; i++) { await page.mouse.wheel(0, 120); await wait(30); }
await wait(200);
const wheel = await page.evaluate(() => {
  const f = window.__ALIEN_HUNTER__.scene.getScene('Forge');
  const listed = f['menu'].items.filter((b) => b.listed);
  return listed[listed.length - 1].visible;
});
check(wheel, 'mouse wheel scrolls to the last recipe');
await shot('a-craft-scrolled');
// Recipe preview for an arms piece shows the hunter wearing it.
await page.evaluate(() => {
  const f = window.__ALIEN_HUNTER__.scene.getScene('Forge');
  const b = f['menu'].items.find((x) => x.label.text.startsWith('Rift Bracers'));
  f['menu'].focus(b);
});
await wait(200);
await shot('a-craft-bracers');

check(errors.length === 0, `no console errors ${errors.length ? JSON.stringify(errors.slice(0, 3)) : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
