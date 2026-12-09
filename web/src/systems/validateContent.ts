import { GEAR_SLOTS, ITEMS } from '../data/items';
import { REWARD_TABLES, REWARD_TABLES_BY_ID } from '../data/rewards';
import { RECIPES } from '../data/recipes';
import { CONTRACTS } from '../data/contracts';
import { TRAPS } from '../data/capture';
import { contractAllowsCapture } from './capture';
import { ALIENS, speciesKey } from '../data/aliens';
import { validateTables } from './loot';
import { WEAPON_CLASSES } from '../data/weapons';
import { PROMOTION_RANKS, PROMOTIONS } from '../data/ranks';
import { RESEARCH_NOTES } from '../data/research';
import { EXCHANGE } from '../data/exchange';
import { MODIFIERS } from '../data/modifiers';
import { REGIONS, validateRegion, type Site } from '../data/regions';
import { CHAPTERS, CUTSCENES, HUB_CAST, NPCS } from '../data/story';
import { SIDE_QUESTS } from '../data/sidequests';

/**
 * Checks that every ID in the content data points at something that exists.
 * Returns a list of problems; an empty list means the content is consistent.
 */
export function validateContent(): string[] {
  const errors: string[] = [];
  const item = (id: string, where: string) => { if (!ITEMS[id]) errors.push(`${where}: unknown item "${id}"`); };

  errors.push(...validateTables(REWARD_TABLES));
  const tableIds = new Set<string>();
  for (const t of REWARD_TABLES) {
    if (tableIds.has(t.id)) errors.push(`reward table "${t.id}" is defined twice`);
    tableIds.add(t.id);
    for (const r of t.rolls) item(r.itemId, `reward table ${t.id}`);
  }

  for (const it of Object.values(ITEMS)) {
    if (it.kind === 'gear' && (!it.slot || !GEAR_SLOTS.includes(it.slot))) errors.push(`gear ${it.id} has no valid slot`);
    if (it.kind === 'gear' && !it.look) errors.push(`gear ${it.id} has no look`);
    if (it.kind === 'augment' && !it.category) errors.push(`augment ${it.id} has no category`);
    if (it.slot !== 'weapon') continue;
    if (!it.weaponClass) errors.push(`weapon ${it.id} has no weapon class`);
    else if (!WEAPON_CLASSES[it.weaponClass]) errors.push(`weapon ${it.id}: class "${it.weaponClass}" is not built yet`);
  }

  const recipeIds = new Set<string>();
  for (const r of RECIPES) {
    if (recipeIds.has(r.id)) errors.push(`recipe "${r.id}" is defined twice`);
    recipeIds.add(r.id);
    item(r.outputItemId, `recipe ${r.id} output`);
    for (const id of Object.keys(r.materials)) item(id, `recipe ${r.id}`);
    for (const [id, n] of Object.entries(r.materials)) if (!(n > 0)) errors.push(`recipe ${r.id}: ${id} needs a positive amount`);
  }

  for (const a of Object.values(ALIENS)) {
    const partIds = new Set<string>();
    for (const p of a.parts) {
      if (partIds.has(p.id)) errors.push(`alien ${a.id}: part "${p.id}" is defined twice`);
      partIds.add(p.id);
      if (!REWARD_TABLES_BY_ID[p.rewardTableId]) errors.push(`alien ${a.id} part ${p.id}: unknown reward table "${p.rewardTableId}"`);
      for (const m of p.onBreakDisableMoves) if (!a.moves[m]) errors.push(`alien ${a.id} part ${p.id}: disables unknown move "${m}"`);
      if (!(p.maxHp > 0)) errors.push(`alien ${a.id} part ${p.id}: maxHp must be positive`);
    }
    if (a.baseId) {
      // Variants (M11.3): configurations of a standard species, never a chain of variants.
      const base = ALIENS[a.baseId];
      if (!base) errors.push(`alien ${a.id}: unknown base species "${a.baseId}"`);
      else if (base.baseId) errors.push(`alien ${a.id}: base "${a.baseId}" is itself a variant`);
      if (a.variant !== 'alpha' && a.variant !== 'mutated') errors.push(`alien ${a.id}: has a base but variant is "${a.variant}"`);
      if (!a.variantNotes?.length) errors.push(`alien ${a.id}: variant has no notes`);
    } else if (a.variant !== 'normal') errors.push(`alien ${a.id}: ${a.variant} variant has no base species`);
    for (const [key, m] of Object.entries(a.moves)) if (key !== m.id) errors.push(`alien ${a.id}: move key "${key}" does not match id "${m.id}"`);
  }

  for (const id of Object.keys(ALIENS)) if (!ALIENS[id].baseId && !RESEARCH_NOTES[id]?.length) errors.push(`alien ${id} has no research notes`);
  // Environmental reactions (M11.2) stay on the Spec 01 scale.
  for (const a of Object.values(ALIENS)) for (const [el, r] of Object.entries(a.elements ?? {}))
    if (![0, 0.5, 0.75, 1, 1.25, 1.5].includes(r as number)) errors.push(`alien ${a.id}: ${el} reaction ${r} is off the Spec 01 scale`);
  // Capture (M11.1): traps exist and are consumables; every contract pays exactly one pool per outcome.
  for (const a of Object.values(ALIENS)) for (const k of a.captureTraps) {
    if (!TRAPS[k]) errors.push(`alien ${a.id}: unknown trap "${k}"`);
    else if (ITEMS[k]?.kind !== 'consumable') errors.push(`trap ${k} is not a consumable item`);
  }
  for (const c of CONTRACTS) {
    if (c.comingSoon) continue;
    const pools = (o: string) => c.rewardTableIds.filter((id) => REWARD_TABLES_BY_ID[id]?.opportunity === o).length;
    if (pools('elimination') !== 1) errors.push(`contract ${c.id}: needs exactly one elimination table`);
    const capturable = contractAllowsCapture(c) && (ALIENS[c.targetAlienId]?.captureTraps.length ?? 0) > 0;
    if (pools('capture') !== (capturable ? 1 : 0)) errors.push(`contract ${c.id}: needs ${capturable ? 'exactly one' : 'no'} capture table`);
    // Double threat (M11.4b): the second target's own pools, and no shared part ids.
    const two = c.second ? ALIENS[c.second.alienId] : undefined;
    if (c.second && !two) errors.push(`contract ${c.id}: unknown second target "${c.second.alienId}"`);
    if (pools('elimination:second') !== (two ? 1 : 0)) errors.push(`contract ${c.id}: needs ${two ? 'exactly one' : 'no'} second-target elimination table`);
    const cap2 = !!two && contractAllowsCapture(c) && two.captureTraps.length > 0;
    if (pools('capture:second') !== (cap2 ? 1 : 0)) errors.push(`contract ${c.id}: needs ${cap2 ? 'exactly one' : 'no'} second-target capture table`);
    if (two) {
      const first = new Set(ALIENS[c.targetAlienId]?.parts.map((p) => p.id) ?? []);
      for (const p of two.parts) if (first.has(p.id)) errors.push(`contract ${c.id}: both targets have a part "${p.id}"`);
      for (const p of two.parts) if (!c.rewardTableIds.includes(p.rewardTableId)) errors.push(`contract ${c.id}: part ${p.id} reward table "${p.rewardTableId}" is not on the contract`);
    }
  }
  for (const id of Object.keys(RESEARCH_NOTES)) if (!ALIENS[id]) errors.push(`research notes for unknown alien "${id}"`);
  // SRC exchange: a species' SRC only buys parts that species actually drops; rare organs need RL 5.
  for (const e of EXCHANGE) {
    const where = `exchange ${e.species}/${e.itemId}`;
    if (!ALIENS[e.species]) { errors.push(`${where}: unknown species`); continue; }
    if (e.variant && ALIENS[e.variant]?.baseId !== e.species) errors.push(`${where}: variant "${e.variant}" is not a ${e.species} variant`);
    item(e.itemId, where);
    const drops = CONTRACTS.filter((c) => ALIENS[c.targetAlienId] && speciesKey(ALIENS[c.targetAlienId]) === e.species)
      .some((c) => c.rewardTableIds.some((t) => REWARD_TABLES_BY_ID[t]?.rolls.some((r) => r.itemId === e.itemId)));
    if (!drops) errors.push(`${where}: the species never drops this item`);
    if (e.organ && e.rl < 5) errors.push(`${where}: rare organs need RL 5`);
    if (ITEMS[e.itemId] && ['rare', 'very_rare'].includes(ITEMS[e.itemId].rarity) && e.rl < 4) errors.push(`${where}: rare parts need RL 4 or more`);
    if (!(e.src > 0)) errors.push(`${where}: cost must be positive`);
  }
  const contractIds = new Set(CONTRACTS.map((c) => c.id));
  for (const p of PROMOTIONS) {
    if (!contractIds.has(p.contractId)) errors.push(`promotion ${p.flag}: unknown contract "${p.contractId}"`);
    if (!(PROMOTION_RANKS as readonly number[]).includes(p.rank)) errors.push(`promotion ${p.flag}: rank ${p.rank} is not a promotion rank`);
  }
  for (const c of CONTRACTS) {
    for (const t of c.rewardTableIds) if (!REWARD_TABLES_BY_ID[t]) errors.push(`contract ${c.id}: unknown reward table "${t}"`);
    if (c.comingSoon) continue;
    // M10: every track and the lair sit on real points in the contract's region.
    const region = REGIONS[c.zoneId];
    const site = (st: Site, what: string) => {
      const area = region?.areas[st.area];
      if (!area) errors.push(`contract ${c.id}: ${what} in unknown area "${st.area}"`);
      else if (!area.build().points[st.point]) errors.push(`contract ${c.id}: ${what} point "${st.point}" missing in ${st.area}`);
    };
    if (!region) errors.push(`contract ${c.id}: zone "${c.zoneId}" has no region`);
    if (c.trackSites.length !== c.tracks.length) errors.push(`contract ${c.id}: ${c.tracks.length} track texts for ${c.trackSites.length} track sites`);
    c.trackSites.forEach((st, i) => site(st, `track ${i + 1}`));
    site(c.lairSite, 'lair');
    const alien = ALIENS[c.targetAlienId];
    if (!alien) { errors.push(`contract ${c.id}: unknown alien "${c.targetAlienId}"`); continue; }
    for (const p of alien.parts) {
      if (!c.rewardTableIds.includes(p.rewardTableId)) errors.push(`contract ${c.id}: part ${p.id} reward table "${p.rewardTableId}" is not on the contract`);
    }
    for (const m of c.modifiers ?? []) if (!MODIFIERS[m]) errors.push(`contract ${c.id}: unknown modifier "${m}"`);
    if (c.tutorialTracks && c.modifiers?.length) errors.push(`contract ${c.id}: the tutorial takes no modifiers`);
    if (c.cinematic && !CUTSCENES[c.cinematic]) errors.push(`contract ${c.id}: unknown cinematic "${c.cinematic}"`);
    if (c.story && c.repeatable) errors.push(`contract ${c.id}: a story mission is one-time`);
    if (!c.story && !c.repeatable) errors.push(`contract ${c.id}: Guild contracts are repeatable`);
    if (c.gate && !(c.gate.hr >= 1 && c.gate.rl >= 1 && c.gate.rl <= 5)) errors.push(`contract ${c.id}: gate out of range`);
    for (const f of c.unlockConditions) {
      const m = /^cleared:(.+)$/.exec(f);
      if (m && !contractIds.has(m[1])) errors.push(`contract ${c.id}: unlock needs unknown contract "${m[1]}"`);
      if (m && m[1] === c.id) errors.push(`contract ${c.id}: unlock depends on itself`);
    }
  }
  for (const r of Object.values(REGIONS)) errors.push(...validateRegion(r));
  errors.push(...validateStory());
  return errors;
}

/**
 * M12: story steps point at real contracts, cast and cutscenes, and each story
 * contract can be unlocked by the steps before it (no hard Hunter Rank gate).
 */
function validateStory(): string[] {
  const errors: string[] = [];
  const stepIds = new Set<string>();
  const cleared = new Set<string>();
  const inHub = new Set(HUB_CAST.map((c) => c.npc));
  for (const ch of CHAPTERS) {
    if (ch.blocked && ch.steps.length) errors.push(`chapter ${ch.n}: blocked chapters have no steps yet`);
    if (!ch.blocked && !ch.steps.length) errors.push(`chapter ${ch.n}: playable chapter has no steps`);
    for (const st of ch.steps) {
      if (stepIds.has(st.id)) errors.push(`story step ${st.id} defined twice`);
      stepIds.add(st.id);
      if (st.scene && !CUTSCENES[st.scene]) errors.push(`story step ${st.id}: unknown cutscene "${st.scene}"`);
      if (st.pending) continue;
      const t = st.trigger;
      if (t.kind === 'talk' && !inHub.has(t.npc)) errors.push(`story step ${st.id}: ${t.npc} is not in the hub`);
      if (t.kind === 'capture') {
        for (const id of t.contractIds) {
          const c = CONTRACTS.find((x) => x.id === id);
          if (!c) errors.push(`story step ${st.id}: unknown contract "${id}"`);
          else if (c.allowCapture === false) errors.push(`story step ${st.id}: ${id} does not allow capture`);
        }
      }
      if (t.kind === 'clear') {
        const c = CONTRACTS.find((x) => x.id === t.contractId);
        if (!c) { errors.push(`story step ${st.id}: unknown contract "${t.contractId}"`); continue; }
        if (c.gate) errors.push(`story step ${st.id}: story contract ${c.id} has a rank gate`);
        for (const f of c.unlockConditions) {
          const m = /^cleared:(.+)$/.exec(f);
          if (m && !cleared.has(m[1])) errors.push(`story step ${st.id}: ${c.id} needs ${m[1]}, which no earlier step clears`);
        }
        cleared.add(c.id);
      }
    }
  }
  for (const cut of Object.values(CUTSCENES)) {
    const lines = [...cut.lines, ...(cut.choice?.options.flatMap((o) => o.reply ?? []) ?? [])];
    for (const l of lines) if (l.who !== 'hunter' && !NPCS[l.who]) errors.push(`cutscene ${cut.id}: unknown speaker "${l.who}"`);
    for (const l of lines) {
      if (!l.if) continue;
      const ch = Object.values(CUTSCENES).find((c) => c.choice?.id === l.if!.choice)?.choice;
      if (!ch || !ch.options.some((o) => o.id === l.if!.option)) errors.push(`cutscene ${cut.id}: line depends on unknown choice ${l.if.choice}/${l.if.option}`);
    }
    if (cut.choice && cut.choice.options.length < 2) errors.push(`cutscene ${cut.id}: a choice needs two options`);
  }
  // M12.3 side quests: real givers in the hub, real species, parts and items, reachable unlocks.
  const questIds = new Set<string>();
  for (const q of SIDE_QUESTS) {
    if (questIds.has(q.id)) errors.push(`side quest ${q.id} defined twice`);
    questIds.add(q.id);
    if (!inHub.has(q.giver)) errors.push(`side quest ${q.id}: giver ${q.giver} is not in the hub`);
    for (const st of q.unlock.steps ?? []) if (!stepIds.has(st)) errors.push(`side quest ${q.id}: unknown story step "${st}"`);
    for (const id of Object.keys(q.reward.items ?? {})) if (!ITEMS[id]) errors.push(`side quest ${q.id}: unknown reward item "${id}"`);
    for (const o of q.objectives) {
      if (o.kind === 'deliver') { if (!ITEMS[o.itemId]) errors.push(`side quest ${q.id}: unknown item "${o.itemId}"`); continue; }
      const a = ALIENS[o.species];
      if (!a || a.variant !== 'normal') { errors.push(`side quest ${q.id}: unknown species "${o.species}"`); continue; }
      if (o.kind === 'break' && !a.parts.some((p) => p.id === o.partId)) errors.push(`side quest ${q.id}: ${o.species} has no part "${o.partId}"`);
      if (o.kind === 'hunt' && o.outcome === 'capture' && !a.captureTraps.length) errors.push(`side quest ${q.id}: ${o.species} cannot be captured`);
      if (!CONTRACTS.some((c) => c.repeatable && (c.targetAlienId === o.species || c.second?.alienId === o.species))) errors.push(`side quest ${q.id}: no repeatable contract for ${o.species}`);
    }
  }
  return errors;
}
