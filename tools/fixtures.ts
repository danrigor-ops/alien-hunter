// Golden values from the TypeScript build, checked by the Godot test runner (tests/run_tests.gd).
import { writeFileSync } from 'node:fs';
import { hashString, mulberry32 } from '../src/systems/rng';
import { rollOpportunities } from '../src/systems/loot';
import { REWARD_TABLES } from '../src/data/rewards';
import { CONTRACTS_BY_ID } from '../src/data/contracts';
import { ALIENS } from '../src/data/aliens';
import { applyHit, createAlienState } from '../src/systems/alienState';
import { hunterStats } from '../src/systems/stats';
import { defaultSave } from '../src/persistence/save';
import { RECIPES } from '../src/data/recipes';
import { craft } from '../src/systems/crafting';
import { startHunt, registerPartBreak, completeHunt, finalizeHunt, registerClue, registerSighting, registerDown, failHunt } from '../src/systems/hunt';
import { physicalRaw } from '../src/systems/combat';

const out: any = {};
out.hash = ['', 'a', 'HX-017#1-abc', 'hello world', '12345|completion'].map((s) => [s, hashString(s)]);
out.mulberry = [1, 42, 0xdeadbeef].map((seed) => { const r = mulberry32(seed); return [seed, Array.from({ length: 6 }, () => r())]; });
const hx = CONTRACTS_BY_ID['HX-017'];
const tables = REWARD_TABLES.filter((t) => hx.rewardTableIds.includes(t.id));
const oppSets = [
  ['completion', 'elimination'],
  ['partBreak:crest', 'completion', 'elimination', 'optional:noDowns'],
  ['partSever:scythe_l', 'partSever:scythe_r', 'partBreak:plating', 'partBreak:crest', 'completion', 'elimination', 'optional:noDowns'],
];
out.loot = [];
for (const seed of [7, 123456, hashString('HX-017#3-xyz')]) for (const o of oppSets) out.loot.push({ seed, opps: o, result: rollOpportunities(seed, o as any, tables) });

const def = ALIENS.hexstalker;
const st = createAlienState(def);
const hits: [string, number, number][] = [['crest', 33.7, 1], ['crest', 60, 1.25], ['body', 40.4, 1], ['plating', 120, 1], ['plating', 250, 1], ['neural', 50, 1], ['scythe_r', 80, 1], ['crest', 140, 1]];
out.hits = hits.map(([r, b, m]) => ({ region: r, base: b, mult: m, out: applyHit(def, st, r, b, m), hp: st.hp }));
out.raw = physicalRaw({ attack: 22, moveCoef: 1.6 * 0.97, zoneMult: 1, defense: 0 });

const s0 = defaultSave(0);
out.stats = [hunterStats(s0)];
const s1 = { ...s0, inventory: { ...s0.inventory, talon_edge: 1, chitin_plate: 1, stalker_visor: 1 }, equipped: { ...s0.equipped, weapon: 'talon_edge', body: 'chitin_plate', head: 'stalker_visor' } };
out.stats.push(hunterStats(s1 as any));
const s2 = { ...s0, equipped: { ...s0.equipped, weapon: 'salvage_hammer' } };
out.stats.push(hunterStats(s2 as any));

const rich = { ...s0, credits: 99999, inventory: { ...s0.inventory, hex_chitin: 30, razor_talon: 10, scythe_fragment: 10, optical_membrane: 5, phase_lens: 5 } };
out.craft = RECIPES.slice(0, 49).map((r) => { const res = craft(rich as any, r); return { id: r.id, crafted: res.crafted, credits: res.save.credits, inventory: res.save.inventory, equipped: res.save.equipped }; });

// One full settlement
let { save, hunt } = startHunt(s0, 'HX-017', 'fixture');
registerClue(hunt, 0); registerClue(hunt, 1); registerSighting(hunt);
registerPartBreak(hunt, 'crest'); registerPartBreak(hunt, 'scythe_r'); registerPartBreak(hunt, 'crest');
completeHunt(hunt, 123456, 'elimination');
const fin = finalizeHunt(save, hunt);
out.finalize = { huntId: hunt.huntId, seed: hunt.seed, pending: { ...fin.pendingRewards, }, flags: fin.flags, progression: fin.progression, research: fin.research, clears: fin.clears, bestHunts: fin.bestHunts };
let f2 = startHunt(s0, 'HX-017', 'fail');
registerDown(f2.hunt); registerPartBreak(f2.hunt, 'plating'); failHunt(f2.hunt, 5000);
const fin2 = finalizeHunt(f2.save, f2.hunt);
out.finalizeFail = { huntId: f2.hunt.huntId, pending: fin2.pendingRewards, progression: fin2.progression, research: fin2.research };
writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
console.log('fixtures ok');
