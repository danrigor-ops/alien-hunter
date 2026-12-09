// M8.1 browser check: Twin Razors and Mono Blade play differently through the real hunt scene,
// using real key presses. Usage as smoke.mjs.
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

/** Equips a weapon, deploys HX-017 through the board, and parks the hunter facing the revealed alien. */
async function huntWith(weapon) {
  await page.evaluate((w) => {
    const G = window.__ALIEN_HUNTER_STATE__;
    G.update((s) => ({ ...s, equipped: { ...s.equipped, weapon: w } }));
    const game = window.__ALIEN_HUNTER__;
    game.scene.getScenes(true).forEach((s) => s.scene.stop());
    game.scene.start('Board');
  }, weapon);
  await wait(500);
  await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Board')['menu'].items[0].activate());
  await wait(2500);
  await page.evaluate(() => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien;
    a.reveal();
    a.rng = () => 0.99; // long cooldowns between its moves
  });
  await wait(1600);
}

async function park(dist) {
  await page.evaluate((d) => {
    const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
    const a = s.alien, h = s.hunter;
    h.sprite.body.reset(a.x - d, a.y);
    h.fx = 1; h.fy = 0;
    h.stamina = 100;
    a['faceTo'](-100); a['cooldownMs'] = 99999; a.ai = 'stagger'; a['aiMs'] = -1e9; // holds still: the test measures the hunter, not the chase
  }, dist);
}

const hunt = () => page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  return { cls: s.hunter.cls.id, state: s.hunter.state, hp: s.hunter.hp, stamina: s.hunter.stamina, ahp: s.alien.state.hp, hx: s.hunter.x };
});

// ---- Twin Razors ----
await huntWith('salvage_razors');
let st = await hunt();
check(st.cls === 'twin_razors', `razors equipped -> Twin Razors class (${st.cls})`);
await park(110);
let before = await hunt();
await page.keyboard.press('v');
await wait(60);
const during = await hunt();
await wait(500);
let after = await hunt();
check(during.state === 'skill', `V starts Predator Rush (${during.state})`);
check(after.hx - before.hx > 40, `rush carries the hunter in (${Math.round(after.hx - before.hx)} px)`);
check(after.ahp < before.ahp, `rush cuts the target (${before.ahp} -> ${after.ahp})`);
check(before.stamina - after.stamina >= 20, 'rush costs stamina');
await shot('w1-razors');

// Four-hit combo
await park(26);
before = await hunt();
for (let i = 0; i < 6; i++) { await page.keyboard.press('j'); await wait(110); }
await wait(400);
after = await hunt();
const hits = await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter['swingCounter']);
check(after.ahp < before.ahp, `razor combo lands (${before.ahp} -> ${after.ahp})`);

// Roll cancels a swing mid-windup
await park(26);
await page.keyboard.press('j');
await wait(20);
await page.keyboard.press('k');
await wait(40);
st = await hunt();
check(st.state === 'dodge', `razors: roll cancels a swing (${st.state})`);

// ---- Mono Blade ----
await page.evaluate(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s['ended'] = true; });
await huntWith('salvage_blade');
st = await hunt();
check(st.cls === 'mono_blade', `blade equipped -> Mono Blade class (${st.cls})`);
await park(30);
await page.keyboard.press('j');
await wait(20);
await page.keyboard.press('k');
await wait(40);
st = await hunt();
check(st.state === 'attack', `blade: roll does not cancel the windup (${st.state})`);
await wait(800);

// Phase Counter: raise guard, then the alien's real strike lands inside the window
await park(30);
before = await hunt();
await page.keyboard.press('l');
await wait(50);
const countered = await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  a['hitDone'] = false;
  a['strike'](s.hunter, 30, s.stats.defense, () => {});
  return { state: s.hunter.state, hp: s.hunter.hp };
});
await wait(80);
await shot('w2-counter');
await wait(500);
after = await hunt();
check(countered.hp === before.hp, `counter blocks the hit (hp ${before.hp} -> ${countered.hp})`);
check(countered.state === 'attack', `counter answers with a riposte (${countered.state})`);
check(after.ahp < before.ahp, `riposte damages the target (${before.ahp} -> ${after.ahp})`);

// A mistimed counter does not block
await park(30);
await wait(900);
await page.keyboard.press('l');
await wait(450); // past the 350 ms window
const late = await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const hp = s.hunter.hp;
  s.alien['hitDone'] = false;
  s.alien['strike'](s.hunter, 30, s.stats.defense, () => {});
  return { before: hp, after: s.hunter.hp };
});
check(late.after < late.before, `late counter does not block (${late.before} -> ${late.after})`);
await wait(1200);
await shot('w3-hud');

// ---- Impact Hammer ----
await page.evaluate(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s['ended'] = true; });
await huntWith('salvage_hammer');
st = await hunt();
check(st.cls === 'impact_hammer', `hammer equipped -> Impact Hammer class (${st.cls})`);
await park(34);
before = await hunt();
await page.keyboard.press('j');
await wait(1000);
after = await hunt();
const hammerHit = before.ahp - after.ahp;
check(hammerHit > 0, `hammer blow lands (${hammerHit})`);
await park(30);
before = await hunt();
await page.keyboard.press('v');
await wait(300);
const planted = await hunt();
await wait(400);
await shot('w6-slam');
after = await hunt();
check(planted.state === 'skill' && Math.abs(planted.hx - before.hx) < 2, 'Seismic Break plants the hunter during the windup');
check(after.ahp < before.ahp, `Seismic Break damages (${before.ahp} -> ${after.ahp})`);
await wait(600);
// Hits a part sitting behind the hunter too: put the alien's body region right on top of the hunter.
await park(-6);
before = await hunt();
await page.evaluate(() => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter; h.fx = -1; h.fy = 0; });
await page.keyboard.press('v');
await wait(800);
after = await hunt();
check(after.ahp < before.ahp, `slam hits all round, even behind (${before.ahp} -> ${after.ahp})`);
await wait(500);

// ---- Mag Lance ----
await page.evaluate(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s['ended'] = true; });
await huntWith('salvage_lance');
st = await hunt();
check(st.cls === 'mag_lance', `lance equipped -> Mag Lance class (${st.cls})`);
// Reach: a thrust lands from further away than the Mono Blade's furthest swing reaches.
await park(64);
before = await hunt();
await page.keyboard.press('j');
await wait(500);
after = await hunt();
check(after.ahp < before.ahp, `lance thrust lands from range (${before.ahp} -> ${after.ahp})`);
await shot('w7-lance');
await wait(500);
// Unblocked Magnetic Thrust
await park(70);
before = await hunt();
await page.keyboard.press('v');
await wait(900);
after = await hunt();
const plainThrust = before.ahp - after.ahp;
check(plainThrust > 0, `Magnetic Thrust lunges and hits (${plainThrust})`);
// Guarded: a frontal strike is blocked and the thrust comes out powered
await park(40);
before = await hunt();
await page.keyboard.press('v');
await wait(60);
const guarded = await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const hp = s.hunter.hp;
  s.alien['hitDone'] = false;
  s.alien['strike'](s.hunter, 30, s.stats.defense, () => {});
  return { before: hp, after: s.hunter.hp, boost: s.hunter['thrustBoost'] };
});
await wait(900);
after = await hunt();
const boosted = before.ahp - after.ahp;
check(guarded.after === guarded.before && guarded.boost, `guard blocks a frontal hit and charges the thrust (${JSON.stringify(guarded)})`);
check(boosted > plainThrust * 1.2, `powered thrust hits harder (${plainThrust} -> ${boosted})`);
// A hit from behind is not blocked
await park(40);
await wait(800);
await page.keyboard.press('v');
await wait(60);
const behind = await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const h = s.hunter;
  h.fx = -1; h.fy = 0;
  const hp = h.hp;
  s.alien['hitDone'] = false;
  s.alien['strike'](h, 30, s.stats.defense, () => {});
  return { before: hp, after: h.hp };
});
check(behind.after < behind.before, `guard does not cover the back (${behind.before} -> ${behind.after})`);
await wait(1200);

// ---- Great Sword ----
await page.evaluate(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s['ended'] = true; });
await huntWith('salvage_greatsword');
st = await hunt();
check(st.cls === 'great_sword', `greatblade equipped -> Great Sword class (${st.cls})`);
await park(38);
before = await hunt();
await page.keyboard.press('j');
await wait(900);
after = await hunt();
const sweep = before.ahp - after.ahp;
check(sweep > 0, `great sword sweep lands (${sweep})`);
await park(40);
before = await hunt();
await page.keyboard.press('v');
await wait(200);
const armored = await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const hp = s.hunter.hp;
  s.alien['hitDone'] = false;
  s.alien['strike'](s.hunter, 30, s.stats.defense, () => {});
  return { before: hp, after: s.hunter.hp, state: s.hunter.state };
});
await wait(560);
await shot('w8-cleave');
await wait(600);
after = await hunt();
const lost = armored.before - armored.after;
check(armored.state === 'skill' && lost > 0 && lost <= 16, `charging takes about half damage and keeps charging (lost ${lost}, ${armored.state})`);
const cleave = before.ahp - after.ahp;
check(cleave > sweep * 1.5, `Charged Cleave lands a big hit (${cleave} vs sweep ${sweep})`);
await wait(800);

// ---- Rail Rifle ----
const ammo = () => page.evaluate(() => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter; return { ammo: h.ammo, label: h.ammoLabel(), state: h.state }; });
await page.evaluate(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s['ended'] = true; });
await huntWith('salvage_rifle');
st = await hunt();
check(st.cls === 'rail_rifle', `rifle equipped -> Rail Rifle class (${st.cls})`);
await park(150);
before = await hunt();
await page.keyboard.press('j');
await wait(700);
after = await hunt();
check(after.ahp < before.ahp, `rifle shot hits from 150 px (${before.ahp} -> ${after.ahp})`);
// Soft lock: standing off-line, the shot still finds the target.
await park(140);
await page.evaluate(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); const h = s.hunter; h.sprite.body.reset(h.x, h.y - 40); h.fx = 1; h.fy = 0; });
before = await hunt();
await page.keyboard.press('j');
await wait(700);
after = await hunt();
check(after.ahp < before.ahp, `soft lock aims an off-line shot (${before.ahp} -> ${after.ahp})`);
// Empty the magazine: 6 rounds, then a reload that blocks firing
await page.evaluate(() => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hunt').hunter; h.ammo = 6; h.ammoMs = 0; });
for (let i = 0; i < 6; i++) { await page.keyboard.press('j'); await wait(830); }
let a = await ammo();
check(a.ammo === 0 && a.label.startsWith('RELOADING'), `magazine empties after six (${JSON.stringify(a)})`);
await page.keyboard.press('j');
await wait(60);
a = await ammo();
check(a.state !== 'attack', `cannot fire while reloading (${a.state})`);
await shot('w9-rifle-reload');
await wait(1500);
a = await ammo();
check(a.ammo === 6, `reload refills to six (${a.ammo})`);
// Core Piercer
await park(200);
before = await hunt();
await page.keyboard.press('v');
await wait(600);
const planted2 = await hunt();
await wait(900);
after = await hunt();
a = await ammo();
check(planted2.state === 'skill' && Math.abs(planted2.hx - before.hx) < 2, 'Core Piercer plants the hunter while charging');
check(before.ahp - after.ahp > 80, `Core Piercer hits hard at 200 px (${before.ahp - after.ahp})`);
check(a.ammo === 5, `Core Piercer uses a round (${a.ammo})`);
await wait(500);

// ---- Bio-Caster ----
await page.evaluate(() => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); s['ended'] = true; });
await huntWith('salvage_caster');
st = await hunt();
check(st.cls === 'bio_caster', `caster equipped -> Bio-Caster class (${st.cls})`);
await park(130);
before = await hunt();
await page.keyboard.press('j');
await wait(900);
after = await hunt();
const glob = before.ahp - after.ahp;
check(glob > 0, `bio-glob lands (${glob})`);
await wait(1500);
for (let i = 0; i < 3; i++) { await page.keyboard.press('j'); await wait(680); }
a = await ammo();
check(a.ammo <= 1, `three casts use up the charges (${JSON.stringify(a)})`);
await wait(2600);
a = await ammo();
check(a.ammo >= 2, `charges grow back (${a.ammo})`);
await park(60);
before = await hunt();
await page.keyboard.press('v');
await wait(1000);
await shot('w10-overload');
await wait(1600);
after = await hunt();
check(before.ahp - after.ahp > glob * 1.5, `Overload cloud keeps hitting (${before.ahp - after.ahp} vs one glob ${glob})`);
await wait(500);

// ---- Forge shows the class ----
await page.evaluate(() => {
  const game = window.__ALIEN_HUNTER__;
  game.scene.getScenes(true).forEach((s) => s.scene.stop());
  game.scene.start('Hub');
});
await wait(1200);
await page.evaluate(() => {
  window.__ALIEN_HUNTER__.scene.getScene('Hub')['open']('forge');
});
await wait(500);
await page.evaluate(() => {
  const f = window.__ALIEN_HUNTER__.scene.getScene('Forge');
  f['tab'] = 'equip'; f['build']();
  const b = f['menu'].items.find((x) => x.label.text.includes('Salvage Razors'));
  f['menu'].focus(b);
});
await wait(300);
await shot('w4-forge-razors');


check(errors.length === 0, `no console errors ${errors.length ? JSON.stringify(errors.slice(0, 3)) : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
