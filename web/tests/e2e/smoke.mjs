// Browser smoke test: boots the built game, walks through title -> hub -> board -> hunt,
// fights the Hexstalker through the game's own systems, and checks results and crafting.
// Usage: npm run build && npx vite preview --port 4173 & node tests/e2e/smoke.mjs [outDir]
import { chromium } from 'playwright';

const URL = process.env.GAME_URL ?? 'http://localhost:4173/';
const out = process.argv[2] ?? '.';
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

const wait = (ms) => page.waitForTimeout(ms);
const active = () => page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScenes(true).map((s) => s.scene.key));
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const check = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok:', msg); };

await page.goto(URL);
await wait(2500);
check((await active()).includes('Title'), 'title screen boots');
await shot('01-title');
await page.keyboard.press('Enter');
await wait(300);
await shot('02-title-menu');
await page.keyboard.press('Enter'); // NEW GAME
await wait(1200);
check((await active()).includes('Hub'), 'new game loads the guild hub');
await shot('03-hub');

// Walk left and up toward the contract board
await page.keyboard.down('ArrowLeft'); await wait(1300); await page.keyboard.up('ArrowLeft');
await page.keyboard.down('ArrowUp'); await wait(900); await page.keyboard.up('ArrowUp');
await shot('04-hub-walk');
const pos = await page.evaluate(() => { const h = window.__ALIEN_HUNTER__.scene.getScene('Hub').hunter; return [h.x, h.y]; });
check(pos[0] < 300, `hunter moved (x=${pos[0].toFixed(0)}, y=${pos[1].toFixed(0)})`);

// Open the board directly and deploy
await page.evaluate(() => { const hub = window.__ALIEN_HUNTER__.scene.getScene('Hub'); hub['open']('board'); });
await wait(400);
await shot('05-board');
await page.keyboard.press('Enter'); // deploy HX-017
await wait(1500);
check((await active()).includes('Hunt'), 'deploying starts the hunt');
await shot('06-hunt-start');

// Inspect both tracks by teleporting next to them
for (const i of [0, 1]) {
  await page.evaluate((i) => { const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt'); const t = s.tracks[i]; s.hunter.sprite.setPosition(t.x + 6, t.y + 4); }, i);
  await wait(200);
  await page.keyboard.press('e');
  await wait(400);
}
await wait(2600);
check(await page.evaluate(() => window.__ALIEN_HUNTER__.scene.getScene('Hunt').alien.revealed), 'tracks reveal the Hexstalker');
await shot('07-hexstalker-revealed');

// Let it attack once so we can see a telegraph
await wait(1800);
await shot('08-combat');

// Break all four parts by hitting their regions through the real hit path
const PARTS = ['crest', 'scythe_r', 'scythe_l', 'plating'];
const brk = await page.evaluate((PARTS) => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien;
  let swing = 1000;
  for (const part of PARTS) {
    for (let i = 0; i < 40 && !a.state.parts[part].broken; i++) {
      const r = a.regions().find((x) => x.id === part);
      a.receiveHit(swing++, r, 30, 1);
    }
  }
  return {
    broken: PARTS.filter((p) => a.state.parts[p].broken),
    neural: a.regions().some((r) => r.id === 'neural'),
    ai: a.ai,
    hp: a.state.hp,
    opp: s.hunt.opportunities.slice(),
  };
}, PARTS);
check(brk.broken.length === 4, `all four parts broken (${brk.broken.join(', ')})`);
check(brk.opp.filter((o) => o === 'partBreak:crest').length === 1, 'exactly one crest opportunity');
check(brk.neural, 'neural cluster exposed after plating break');
check(brk.ai === 'retreat' || brk.ai === 'rest', `wounded below 40% it retreats (${brk.ai}, hp ${brk.hp})`);
await wait(1500);
await shot('09-parts-broken');

// Finish it
await page.evaluate(() => {
  const s = window.__ALIEN_HUNTER__.scene.getScene('Hunt');
  const a = s.alien; let swing = 5000;
  while (a.alive) a.receiveHit(swing++, a.regions().find((r) => r.id === 'body'), 60, 1);
  s['victory']();
});
await wait(1200);
await shot('10-victory');
await wait(3500);
check((await active()).includes('Results'), 'results screen after victory');
await shot('11-results');
const before = await page.evaluate(() => JSON.parse(localStorage.getItem('alien-hunter/save')));
check(before.pendingRewards && !before.pendingRewards.claimed && before.pendingRewards.success, 'unclaimed success rewards stored before leaving results');

// Reload on results: same rewards, not rerolled
await page.reload(); await wait(2500);
await page.keyboard.press('Enter'); await wait(300);
await page.keyboard.press('Enter'); // CONTINUE (focused when a save exists)
await wait(1200);
const again = await page.evaluate(() => JSON.parse(localStorage.getItem('alien-hunter/save')));
check(JSON.stringify(again.pendingRewards.result) === JSON.stringify(before.pendingRewards.result), 'reload does not reroll rewards');
check((await active()).includes('Results'), 'continue returns to unclaimed results');

// Return to guild (claims)
await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
await wait(1200);
const after = await page.evaluate(() => JSON.parse(localStorage.getItem('alien-hunter/save')));
check(after.pendingRewards.claimed === true, 'rewards claimed on leaving');
check((after.inventory.hex_chitin ?? 0) >= 2, `hex chitin added (${after.inventory.hex_chitin})`);
check(after.clears['HX-017'] === 1, 'clear recorded');

// Forge: grant materials, craft the Phase Blade through the forge UI, check it equips and persists
await page.evaluate(() => {
  const G = window.__ALIEN_HUNTER_STATE__;
  G.update((s) => ({ ...s, credits: 6000, inventory: { ...s.inventory, talon_edge: 1, hex_chitin: 8, razor_talon: 3, scythe_shard: 2, phase_lens: 1 }, equipped: { ...s.equipped, weapon: 'talon_edge' } }));
  window.__ALIEN_HUNTER__.scene.getScene('Hub')['open']('forge');
});
await wait(500);
await page.evaluate(() => {
  const forge = window.__ALIEN_HUNTER__.scene.getScene('Forge');
  const btn = forge['menu'].items.find((b) => b.label.text.startsWith('Hexstalker Phase Blade'));
  forge['menu'].focus(btn);
});
await page.keyboard.press('Enter'); await wait(150);
await shot('12-forge-confirm');
await page.keyboard.press('Enter'); await wait(400);
await shot('13-forge-crafted');
const crafted = await page.evaluate(() => JSON.parse(localStorage.getItem('alien-hunter/save')));
check(crafted.inventory.hex_phase_blade === 1 && crafted.inventory.talon_edge === 0 && crafted.inventory.phase_lens === 0 && crafted.inventory.razor_talon === 0 && crafted.credits === 0, 'T3 phase blade crafted with exact materials, MK-II blade used up');
check(crafted.equipped.weapon === 'hex_phase_blade', 'crafted blade is equipped');
await page.evaluate(() => { const f = window.__ALIEN_HUNTER__.scene.getScene('Forge'); f['tab'] = 'equip'; f['build'](); });
await wait(300);
await shot('14-locker');
await page.keyboard.press('Escape'); await wait(400);
await shot('15-hub-new-gear');

await page.reload(); await wait(2500);
const reloaded = await page.evaluate(() => JSON.parse(localStorage.getItem('alien-hunter/save')));
check(reloaded.equipped.weapon === 'hex_phase_blade' && reloaded.unlockedContractIds.includes('HX-017'), 'gear and contracts persist after reload');

await browser.close();
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors');
if (errors.length) process.exitCode = 1;
