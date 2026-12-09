// M8.5 browser check: augments install at the Forge and change how the hunter moves, dodges and heals in a hunt.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/augments.mjs [outDir]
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

await page.goto('http://localhost:4173/');
await wait(1500);
await page.evaluate(() => window.__ALIEN_HUNTER_STATE__.newGame());
const save = () => page.evaluate(() => window.__ALIEN_HUNTER_STATE__.save);

// ---- Craft one at the Forge: it installs itself ----
await page.evaluate(() => {
  const G = window.__ALIEN_HUNTER_STATE__;
  G.update((s) => ({ ...s, credits: 9000, inventory: { ...s.inventory, rift_sinew: 2, rift_hide: 3, phase_optic: 1, talon_tendons: 1, pack_gland: 1, focus_core: 1 } }));
  const game = window.__ALIEN_HUNTER__;
  game.scene.getScenes(true).forEach((s) => s.scene.stop());
  game.scene.start('Hub');
});
await wait(1200);
await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Hub')['open']('forge'));
await wait(400);
await page.evaluate(() => {
  const f = window.__ALIEN_HUNTER__.scene.getScene('Forge');
  f['menu'].focus(f['menu'].items.find((b) => b.label.text.startsWith('Sinew Servos')));
});
await page.keyboard.press('Enter'); await wait(150);
await page.keyboard.press('Enter'); await wait(300);
let s = await save();
check(s.inventory.sinew_servos === 1 && s.augments.includes('sinew_servos'), `crafted Sinew Servos goes into a slot (${JSON.stringify(s.augments)})`);

// ---- Augment tab: install two more, the fourth is refused ----
await page.keyboard.press('ArrowRight'); await wait(150);
await page.keyboard.press('ArrowRight'); await wait(250);
const tab = await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Forge')['tab']);
check(tab === 'augment', `right arrow reaches the AUGMENT tab (${tab})`);
const press = (name) => page.evaluate((n) => {
  const f = window.__ALIEN_HUNTER__.scene.getScene('Forge');
  f['menu'].items.find((b) => b.label.text.trim().replace('[IN] ', '').startsWith(n)).activate();
}, name);
await press('Talon Tendons'); await wait(100);
await press('Phase Optic'); await wait(100);
await press('Pack Gland'); await wait(150);
s = await save();
const status = await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Forge')['status'].text);
check(s.augments.length === 3 && !s.augments.includes('pack_gland') && /full/i.test(status), `three slots, a fourth is refused ("${status}")`);
await shot('g1-augment-tab');
await press('Phase Optic'); await wait(100);
await press('Pack Gland'); await wait(150);
s = await save();
check(s.augments.includes('pack_gland') && !s.augments.includes('phase_optic'), 'removing one frees a slot for another');
await shot('g2-augment-swap');

// ---- In a hunt ----
async function hunt(augments) {
  await page.evaluate((a) => {
    const G = window.__ALIEN_HUNTER_STATE__;
    G.update((s) => ({ ...s, augments: a }));
    const game = window.__ALIEN_HUNTER__;
    game.scene.getScenes(true).forEach((x) => x.scene.stop());
    game.scene.start('Board');
  }, augments);
  await wait(500);
  await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Board')['menu'].items[0].activate());
  await wait(2500);
}
const measure = () => page.evaluate(async () => {
  const sc = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const h = sc.hunter;
  return { speed: h.speed, dodge: h.dodgeCost, skill: h.skillCost, maxHp: sc.stats.maxHp };
});
const walk = async () => {
  // Reads the body's speed mid-walk, so walls near the spawn cannot skew it.
  await page.keyboard.down('ArrowDown'); await wait(250);
  const v = await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter.sprite.body.velocity.y);
  await page.keyboard.up('ArrowDown'); await wait(100);
  return v;
};
const dodgeSpend = async () => {
  await page.evaluate(() => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter; h.stamina = 100; h['staminaDelay'] = 0; });
  await page.keyboard.press('k'); await wait(50);
  return page.evaluate(() => 100 - window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter.stamina);
};

await hunt([null, null, null]);
const plain = await measure();
const plainWalk = await walk();
const plainDodge = await dodgeSpend();
await hunt(['sinew_servos', 'talon_tendons', 'focus_core']);
const aug = await measure();
const augWalk = await walk();
const augDodge = await dodgeSpend();
check(Math.abs(aug.speed / plain.speed - 1.08) < 0.001, `Sinew Servos: speed ${plain.speed} -> ${aug.speed.toFixed(1)}`);
check(augWalk > plainWalk * 1.03, `walks faster (${plainWalk.toFixed(1)} -> ${augWalk.toFixed(1)} px/s)`);
check(plain.dodge === 25 && aug.dodge === 20 && augDodge < plainDodge, `Talon Tendons: dodge costs ${plainDodge.toFixed(0)} -> ${augDodge.toFixed(0)} stamina`);
check(plain.skill === 20 && aug.skill === 16, `Focus Core: Phase Counter ${plain.skill} -> ${aug.skill} stamina`);
const hud = await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Hud')['skill'].text);
check(hud.includes('16 STA'), `HUD shows the cheaper skill ("${hud}")`);
await shot('g3-hunt-augmented');

// Pack Gland: a medgel heals 45 * 1.3 = 59 (rounded).
await hunt(['pack_gland', null, null]);
await page.evaluate(() => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter; h.hp = 20; });
await page.keyboard.press('q'); await wait(1500);
const healed = await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter.hp);
check(healed - 20 === 59, `Pack Gland: medgel heals ${healed - 20}`);

check(errors.length === 0, `no console errors ${errors.length ? JSON.stringify(errors.slice(0, 3)) : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
