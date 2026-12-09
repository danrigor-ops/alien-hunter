// Dumps every content module of the Phaser build to JSON for the Godot port.
// Run: npx vite-node port/dump-data.ts <outDir>   (from ~/work)
import { writeFileSync, mkdirSync } from 'node:fs';
import * as aliens from '../src/data/aliens';
import * as capture from '../src/data/capture';
import * as contracts from '../src/data/contracts';
import * as environment from '../src/data/environment';
import * as exchange from '../src/data/exchange';
import * as gathering from '../src/data/gathering';
import * as items from '../src/data/items';
import * as maps from '../src/data/maps';
import * as modifiers from '../src/data/modifiers';
import * as ranks from '../src/data/ranks';
import * as recipes from '../src/data/recipes';
import * as regions from '../src/data/regions';
import * as research from '../src/data/research';
import * as rewards from '../src/data/rewards';
import * as sidequests from '../src/data/sidequests';
import * as story from '../src/data/story';
import * as weapons from '../src/data/weapons';
import { T, SOLID_TILES, TILE } from '../src/gfx/art/tiles';

const out = process.argv[2];
mkdirSync(out, { recursive: true });

/** Plain exported values only; functions, and *_BY_ID duplicates, are dropped. */
function plain(mod: Record<string, unknown>): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(mod)) {
    if (typeof v === 'function') continue;
    if (k.endsWith('_BY_ID')) continue;
    o[k] = v;
  }
  return o;
}
const write = (name: string, v: unknown) => writeFileSync(`${out}/${name}.json`, JSON.stringify(v, null, 1));

const al = plain(aliens);
write('aliens', { ALIENS: aliens.ALIENS });
write('items', plain(items));
write('recipes', { RECIPES: recipes.RECIPES });
write('contracts', { CONTRACTS: contracts.CONTRACTS });
write('rewards', { REWARD_TABLES: rewards.REWARD_TABLES });
write('weapons', plain(weapons));
write('ranks', { ...plain(ranks), HR_THRESHOLDS: Array.from({ length: ranks.MAX_HR + 1 }, (_, r) => (r < 1 ? 0 : ranks.hrThreshold(r))) });
write('research', plain(research));
write('capture', plain(capture));
write('environment', plain(environment));
write('exchange', { ...plain(exchange) });
write('gathering', plain(gathering));
write('modifiers', plain(modifiers));
write('sidequests', { SIDE_QUESTS: sidequests.SIDE_QUESTS });
write('story', plain(story));

// Maps: tile grids are generated with seeded noise, so bake the results.
const regionOut: Record<string, unknown> = {};
for (const [id, r] of Object.entries(regions.REGIONS)) {
  const areas: Record<string, unknown> = {};
  for (const [aid, a] of Object.entries(r.areas)) areas[aid] = { id: a.id, name: a.name, map: a.build() };
  regionOut[id] = { ...r, areas };
}
writeFileSync(`${out}/regions.json`, JSON.stringify({ REGIONS: regionOut, HAZARD_WARN_MS: regions.HAZARD_WARN_MS }));
write('maps', { hub: maps.hubMap(), ghost_rail: maps.ghostRailMap(), TILE, T, SOLID_TILES });
void al;
console.log('ok');
