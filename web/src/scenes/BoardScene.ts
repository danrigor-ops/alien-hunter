import Phaser from 'phaser';
import { backdrop, bar, Button, formatTime, Menu, panel, ScrollList, text } from '../ui/kit';
import { Controls } from '../input/controls';
import { Game, loadSupplies, MAX_MEDGELS } from '../state/game';
import { captureUnlocked, contractAllowsCapture, trapsToCarry } from '../systems/capture';
import { CAPTURE_LOCKED_TEXT, TRAPS } from '../data/capture';
import { ELEMENT_NAMES } from '../data/environment';
import { reactionLabel, reactionOf } from '../systems/environment';
import { CONTRACTS, type ContractDefinition } from '../data/contracts';
import { REWARD_TABLES_BY_ID } from '../data/rewards';
import { ALIENS, speciesKey } from '../data/aliens';
import { ITEMS, itemName, RARITY_COLORS } from '../data/items';
import { isContractUnlocked, modifierBonus, startHunt, storyMissionDone } from '../systems/hunt';
import { MODIFIERS, type ModifierId } from '../data/modifiers';
import { pendingPromotion } from '../systems/rank';
import { researchOf } from '../systems/research';
import { contractWishDrops, wishNeeds } from '../systems/wishlist';
import { MAX_RL, RESEARCH_NOTES, RL_THRESHOLDS, RLXP } from '../data/research';
import { variantFlag } from '../data/exchange';
import { hrThreshold, MAX_HR } from '../data/ranks';
import { hunterStats } from '../systems/stats';
import { PAL } from '../gfx/palette';
import { weaponClass } from '../data/weapons';
import { play } from '../audio/sfx';
import { REGIONS, regionExplorable } from '../data/regions';
import { nodeKey, nodeReady } from '../systems/gathering';
import { activeStep } from '../systems/story';


type Filter = 'all' | 'available' | 'wishlist' | 'promotion';
const FILTERS: [Filter, string][] = [['all', 'ALL'], ['available', 'AVAILABLE'], ['wishlist', 'WISHLIST'], ['promotion', 'PROMOTION']];
/** Kept between visits so the board opens the way the hunter left it. */
let boardFilter: Filter = 'all';
/** Mission modifiers picked per contract (M11.4). Kept while the game runs so a retry keeps the same setup. */
const chosenMods: Record<string, ModifierId[]> = {};
const modsFor = (c: ContractDefinition): ModifierId[] => (chosenMods[c.id] ?? []).filter((m) => (c.modifiers ?? []).includes(m));

/** Contract board: pick a contract, review it, check loadout, deploy. */
export class BoardScene extends Phaser.Scene {
  private controls!: Controls;
  private menu!: Menu;
  private detail!: Phaser.GameObjects.Container;
  private current!: ContractDefinition;
  /** Shows the target's field notes instead of the briefing. */
  private notesMode = false;
  private notesBtn!: Button;
  /** Shows the mission modifier picker instead of the briefing (M11.4). */
  private modsMode = false;
  private modsBtn!: Button;

  constructor() { super('Board'); }

  create(): void {
    this.controls = new Controls(this);
    backdrop(this, 0.8);
    panel(this, 16, 16, 300, 508, PAL.amber);
    text(this, 32, 32, 'CONTRACTS', { head: true, size: 14, color: PAL.amber });
    panel(this, 328, 16, 616, 508, PAL.cyan);
    this.detail = this.add.container(0, 0);

    this.menu = new Menu();
    const promoId = pendingPromotion(Game.save)?.assignment?.contractId;
    const trig = activeStep(Game.save)?.step.trigger;
    const storyId = trig?.kind === 'clear' ? trig.contractId : undefined;
    const shown = CONTRACTS.filter((c) => {
      if (storyMissionDone(Game.save, c)) return false;
      const open = isContractUnlocked(Game.save, c) && !c.comingSoon;
      if (boardFilter === 'available') return open;
      if (boardFilter === 'wishlist') return open && contractWishDrops(Game.save, c).length > 0;
      if (boardFilter === 'promotion') return c.id === promoId;
      return true;
    });
    const list = new ScrollList(this, 166, 84, 46, 4);
    for (const c of shown) {
      const unlocked = isContractUnlocked(Game.save, c);
      const tags = [c.id === storyId ? 'STORY' : '', c.id === promoId ? 'PROMO' : '', contractWishDrops(Game.save, c).length ? 'WISH' : ''].filter(Boolean).join(' ');
      const label = `${c.id}  ${unlocked && !c.comingSoon ? tags : c.comingSoon && unlocked ? '(SOON)' : '(LOCKED)'}`;
      const b = list.add(this.menu.add(new Button(this, 166, 0, label, () => this.choose(c), { w: 260, h: 36, size: 11, align: 'left', color: unlocked && !c.comingSoon ? PAL.amber : PAL.steel })));
      // A click or tap only selects; DEPLOY starts the hunt.
      b.tapSelects = true;
      b.onFocus = () => this.show(c);
    }
    if (shown.length === 0) {
      text(this, 40, 84, boardFilter === 'wishlist'
        ? (Object.keys(wishNeeds(Game.save)).length ? 'No open contract drops what your wishlist needs yet.' : 'Your wishlist is empty. Mark recipes at the Forge with Q.')
        : 'No contracts match this filter.', { size: 20, color: '#9aa0c8', wrap: 260 });
    }
    // Filter (M9.4): cycles through ALL, AVAILABLE, WISHLIST and PROMOTION.
    const fl = FILTERS.find(([f]) => f === boardFilter)!;
    this.menu.add(new Button(this, 236, 40, fl[1], () => {
      boardFilter = FILTERS[(FILTERS.indexOf(fl) + 1) % FILTERS.length][0];
      this.scene.restart();
    }, { w: 140, h: 26, size: 9, color: boardFilter === 'all' ? PAL.steel : PAL.amber }));
    this.notesMode = false;
    this.modsMode = false;
    this.notesBtn = this.menu.add(new Button(this, 100, 264, 'FIELD NOTES', () => {
      this.notesMode = !this.notesMode;
      this.modsMode = false;
      this.notesBtn.setText(this.notesMode ? 'BRIEFING' : 'FIELD NOTES');
      this.modsBtn.setText('MODIFIERS');
      this.show(this.current);
    }, { w: 128, h: 34, size: 9, color: PAL.cyan }));
    // Free roam (M10.2): explore an unlocked region with no contract.
    this.menu.add(new Button(this, 232, 264, 'FREE ROAM', () => this.showRoam(), { w: 128, h: 34, size: 9, color: PAL.lime }));
    // Hunter Rank and any promotion assignment holding it.
    const { hrXp, hunterRank: hr } = Game.save.progression;
    const promo = pendingPromotion(Game.save);
    text(this, 32, 300, `HUNTER RANK ${hr}`, { head: true, size: 11, color: PAL.cyan });
    text(this, 32, 318, hr < MAX_HR ? `${hrXp} / ${hrThreshold(hr + 1)} HRXP` : `${hrXp} HRXP`, { size: 20, color: '#9aa0c8' });
    if (promo) {
      text(this, 32, 346, promo.assignment ? `PROMOTION: ${promo.assignment.title.toUpperCase()}` : 'PROMOTION', { head: true, size: 9, color: PAL.amber });
      text(this, 32, 362, promo.assignment?.text ?? 'Your next promotion assignment arrives with later regions. XP keeps banking.', { size: 19, color: PAL.paper, wrap: 268 });
    }
    this.modsBtn = this.menu.add(new Button(this, 166, 438, 'MODIFIERS', () => {
      this.modsMode = !this.modsMode;
      this.notesMode = false;
      this.modsBtn.setText(this.modsMode ? 'BRIEFING' : 'MODIFIERS');
      this.notesBtn.setText('FIELD NOTES');
      this.show(this.current);
    }, { w: 260, h: 30, size: 9, color: PAL.magenta }));
    this.menu.add(new Button(this, 166, 480, 'BACK', () => this.close(), { w: 260, h: 34, size: 12 }));
    this.menu.onCancel = () => this.close();
    this.show(shown[0] ?? CONTRACTS[0]);
  }

  private choose(c: ContractDefinition) {
    this.show(c);
    if (!isContractUnlocked(Game.save, c) || c.comingSoon) { play('denied'); return; }
    this.deploy(c);
  }

  private show(c: ContractDefinition) {
    this.current = c;
    const d = this.detail;
    d.removeAll(true);
    if (this.notesMode && ALIENS[c.targetAlienId]) { this.showNotes(c); return; }
    if (this.modsMode) { this.showMods(c); return; }
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => { d.add(o); return o; };
    const x = 350;
    const unlocked = isContractUnlocked(Game.save, c);
    add(text(this, x, 34, `${c.id}: ${c.title.toUpperCase()}`, { head: true, size: 14, color: '#ffffff' }));
    const sub = add(text(this, x, 58, `${c.zoneName} // Threat ${'*'.repeat(c.threatTier)} // HR ${c.recommendedHr}+ // ${(ALIENS[c.targetAlienId]?.species ?? c.targetAlienId).toUpperCase()}${c.second ? ` + ${ALIENS[c.second.alienId].species.toUpperCase()}` : ''}`, { size: 22, color: PAL.amber, wrap: 580 }));
    const brief = add(text(this, x, sub.y + sub.height + 4, c.briefing, { size: 22, wrap: 570, color: PAL.paper }));
    let y = brief.y + brief.height + 14;

    if (!unlocked || c.comingSoon) {
      const why = !unlocked ? lockReason(c) : 'This contract is designed but not built yet (planned after the vertical slice).';
      add(text(this, x, y, why, { size: 24, color: PAL.red, wrap: 570 }));
      return;
    }

    add(text(this, x, y, 'OBJECTIVE', { head: true, size: 10, color: PAL.cyan }));
    add(text(this, x, y + 14, c.objective, { size: 22 }));
    const clears = Game.save.clears[c.id] ?? 0;
    const best = Game.save.bestHunts[c.id];
    add(text(this, x + 330, y, 'RECORD', { head: true, size: 10, color: PAL.cyan }));
    add(text(this, x + 330, y + 14, `Clears ${clears}  Best ${best !== undefined ? formatTime(best) : '--:--'}  RL ${researchOf(Game.save, speciesKey(ALIENS[c.targetAlienId])).rl}`, { size: 22 }));
    y += 44;
    add(text(this, x, y, 'BONUSES', { head: true, size: 10, color: PAL.cyan }));
    const bonuses = add(text(this, x, y + 14, c.bonuses.map((b) => b.label).join('  //  '), { size: 20, wrap: 570 }));
    y += 16 + bonuses.height;
    const mods = modsFor(c);
    if (mods.length) {
      const m = add(text(this, x, y, `MODIFIERS: ${mods.map((id) => MODIFIERS[id].name).join(', ')}  (+${Math.round(modifierBonus(mods) * 100)}% credits and HRXP)`,
        { size: 20, wrap: 570, color: PAL.magenta }));
      y += m.height + 4;
    }
    // Craft wishlist (M9.4): what you still need that this contract can drop.
    const wish = contractWishDrops(Game.save, c);
    if (wish.length) {
      const need = wishNeeds(Game.save);
      const w = add(text(this, x, y, `WISHLIST DROPS HERE: ${wish.map((id) => `${itemName(id)} (need ${need[id]})`).join(', ')}`, { size: 20, wrap: 570, color: PAL.amber }));
      y += w.height + 4;
    }

    // Hunter notebook: odds are revealed once the hunter has cleared the contract.
    add(text(this, x, y, 'HUNTER NOTEBOOK // DROP ODDS', { head: true, size: 10, color: PAL.cyan }));
    y += 16;
    if (clears > 0) {
      for (const id of c.rewardTableIds) {
        const t = REWARD_TABLES_BY_ID[id];
        const qty = (r: { quantityMin: number; quantityMax: number }) =>
          r.quantityMax <= 1 ? '' : r.quantityMin === r.quantityMax ? ` x${r.quantityMin}` : ` x${r.quantityMin}-${r.quantityMax}`;
        const drops = t.rolls.map((r) => r.chance >= 1
          ? `${itemName(r.itemId)}${qty(r)}`
          : `+${Math.round(r.chance * 100)}% ${itemName(r.itemId)}${qty(r)}`).join(', ');
        add(text(this, x, y, `${t.label}:`, { size: 18, color: PAL.amber }));
        const d = add(text(this, x + 170, y, drops, { size: 18, wrap: 410 }));
        y += d.height;
      }
    } else {
      add(text(this, x, y, 'Clear this contract once to record drop odds in your notebook.', { size: 20, color: '#7a80b0' }));
    }

    // Loadout
    const st = hunterStats(Game.save);
    const eq = Game.save.equipped;
    const med = Math.min(MAX_MEDGELS, Game.save.inventory.medgel ?? 0);
    add(text(this, x, 442, 'LOADOUT', { head: true, size: 10, color: PAL.cyan }));
    add(text(this, x, 456, `${itemName(eq.weapon!)} / ${itemName(eq.head!)} / ${itemName(eq.body!)}`, { size: 20, color: RARITY_COLORS[ITEMS[eq.weapon!].rarity] }));
    add(text(this, x + 90, 442, weaponClass(st.weaponClass).name.toUpperCase(), { head: true, size: 10, color: PAL.magenta }));
    const traps = Object.values(trapsToCarry(Game.save)).reduce((a, b) => a + b, 0);
    add(text(this, x, 476, `ATK ${st.attack}  DEF ${st.defense}  HP ${st.maxHp}${st.partDamageMult > 1 ? `  PARTS x${st.partDamageMult}` : ''}  Medgels ${med}/${MAX_MEDGELS}${traps ? `  Traps ${traps}` : ''}`, { size: 20 }));
    const dep = new Button(this, 840, 482, 'DEPLOY', () => this.deploy(c), { w: 170, h: 38, size: 14, color: PAL.lime });
    add(dep);
  }

  /** Species research (M9.2): level, tracking intel and the field notes it has opened. */
  private showNotes(c: ContractDefinition) {
    const d = this.detail;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => { d.add(o); return o; };
    const x = 350;
    const a = ALIENS[c.targetAlienId];
    const r = researchOf(Game.save, speciesKey(a));
    add(text(this, x, 34, `FIELD NOTES: ${a.species.toUpperCase()}`, { head: true, size: 14, color: '#ffffff' }));
    add(text(this, x, 58, `${a.faction}   //   Tier ${a.tier}   //   Target of ${c.id}`, { size: 22, color: PAL.amber }));
    add(text(this, x, 92, `RESEARCH LEVEL ${r.rl}`, { head: true, size: 12, color: PAL.cyan }));
    const g = add(this.add.graphics());
    if (r.rl < MAX_RL) {
      const lo = RL_THRESHOLDS[r.rl - 1], hi = RL_THRESHOLDS[r.rl];
      bar(g, x + 250, 94, 200, 8, (r.rlXp - lo) / (hi - lo), PAL.cyan);
      add(text(this, x + 466, 88, `${r.rlXp}/${hi}`, { size: 20, color: '#9aa0c8' }));
    } else add(text(this, x + 250, 88, `${r.rlXp} RLXP (max)`, { size: 20, color: PAL.lime }));
    add(text(this, x, 114, `Tracking starts at ${r.intel}%. Each track read adds 50%; at 100% the lair shows on your map.`, { size: 20, wrap: 570, color: PAL.paper }));
    let y = 170;
    add(text(this, x, y, 'NOTES', { head: true, size: 10, color: PAL.cyan }));
    y += 18;
    if (a.baseId) {
      // Variants (M11.3) share the base species' research; their own notes open once sighted.
      const seen = Game.save.flags.includes(variantFlag(a.id));
      const lines = seen ? (a.variantNotes ?? []) : [`Sight the ${a.species} once to record how it differs (+${RLXP.variantDiscovery} RLXP).`];
      lines.unshift(`Shares research with the ${ALIENS[a.baseId].species}. Base notes are on its standard contract.`);
      for (const n of lines) {
        const t = add(text(this, x, y, `- ${n}`, { size: 21, wrap: 570, color: PAL.paper }));
        y += t.height + 6;
      }
    } else for (const n of RESEARCH_NOTES[speciesKey(a)] ?? []) {
      const open = r.rl >= n.rl;
      const t = add(text(this, x, y, open ? `- ${n.text}` : `- Reach research level ${n.rl} to read this note.`, { size: 21, wrap: 570, color: open ? PAL.paper : '#5a5f80' }));
      y += t.height + 6;
    }
    y += 4;
    // Capture requirements (M11.1, Spec 03 research display).
    const held = a.captureTraps.map((k) => TRAPS[k].name).join(' or ');
    const cap = !captureUnlocked(Game.save) ? `CAPTURE: ${CAPTURE_LOCKED_TEXT}`
      : !contractAllowsCapture(c) ? 'CAPTURE: This client pays for elimination only.'
        : `CAPTURE: Held by a ${held}. Contain it at 25% health or less.`;
    const ct = add(text(this, x, y, cap, { size: 20, wrap: 570, color: PAL.cyan }));
    y += ct.height + 4;
    // Environmental reactions (M11.2) open at research level 2.
    const els = (['arc', 'thermal'] as const).map((el) => `${reactionLabel(reactionOf(a, el))} ${ELEMENT_NAMES[el]}`).join(', ');
    const et = add(text(this, x, y, r.rl >= 2 ? `HAZARDS: ${els[0].toUpperCase()}${els.slice(1)}. Lure it into live hazards to hurt it.`
      : 'HAZARDS: Reach research level 2 to learn how it reacts to hazards.', { size: 20, wrap: 570, color: r.rl >= 2 ? PAL.cyan : '#5a5f80' }));
    y += et.height + 8;
    add(text(this, x, y, 'Research XP: read tracks +15 each, first sighting +25, each part broken +20, elimination +60, capture +75, new variant +40.', { size: 18, wrap: 570, color: '#7a80b0' }));
  }

  /** Free roam panel: each region, whether it is open, and what is gathered there. */
  private showRoam() {
    const d = this.detail;
    d.removeAll(true);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => { d.add(o); return o; };
    const x = 350;
    add(text(this, x, 34, 'FREE ROAM', { head: true, size: 14, color: '#ffffff' }));
    const sub = add(text(this, x, 58, 'No contract, no target. Explore, gather, and bank at the Guild beacon.', { size: 22, color: PAL.amber, wrap: 570 }));
    let y = sub.y + sub.height + 14;
    for (const r of Object.values(REGIONS)) {
      if (!r.explore) continue;
      const open = regionExplorable(Game.save.flags, r);
      add(text(this, x, y, r.name.toUpperCase(), { head: true, size: 11, color: open ? PAL.cyan : PAL.steel }));
      // Each open region gets its own EXPLORE button beside its name.
      if (open) add(new Button(this, 860, y + 6, 'EXPLORE', () => this.explore(r.id), { w: 120, h: 26, size: 10, color: PAL.lime }));
      const blurb = add(text(this, x, y + 18, open ? r.explore.blurb : r.explore.locked, { size: 18, wrap: 470, color: open ? PAL.paper : PAL.red }));
      y += 22 + blurb.height;
      if (open) {
        const ready = Object.values(r.areas).flatMap((a) => a.build().nodes.map((n) => nodeKey(r.id, a.id, n.id))).filter((k) => nodeReady(Game.save, k)).length;
        const total = Object.values(r.areas).reduce((n, a) => n + a.build().nodes.length, 0);
        const nodes = add(text(this, x, y, `Gathering nodes ready: ${ready} / ${total}.`, { size: 18, wrap: 570, color: '#9aa0c8' }));
        y += nodes.height + 2;
      }
      y += 8;
    }
    add(text(this, x, y, 'A gathered node refills after two more hunts or trips. The Ghost Rail training sector (HX-017) stays contract-only.', { size: 17, wrap: 570, color: '#7a80b0' }));
  }

  private explore(regionId: string) {
    if (!regionExplorable(Game.save.flags, REGIONS[regionId])) { play('denied'); return; }
    Game.explore = { regionId };
    Game.hunt = null;
    play('craft');
    this.scene.stop('Hub');
    this.scene.start('Explore');
  }

  /** Mission modifiers (M11.4): opt-in toggles for the selected contract, then deploy. */
  private showMods(c: ContractDefinition) {
    const d = this.detail;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => { d.add(o); return o; };
    const x = 350;
    add(text(this, x, 34, `MISSION MODIFIERS: ${c.id}`, { head: true, size: 14, color: '#ffffff' }));
    const allowed = c.modifiers ?? [];
    if (!isContractUnlocked(Game.save, c) || c.comingSoon || allowed.length === 0) {
      add(text(this, x, 64, allowed.length === 0 ? 'This contract takes no modifiers.' : 'Unlock this contract first.', { size: 22, color: '#9aa0c8', wrap: 570 }));
      return;
    }
    add(text(this, x, 60, 'Opt in to make the hunt harder for more credits and HRXP on success. Item drops never change.', { size: 20, color: '#9aa0c8', wrap: 570 }));
    let y = 108;
    const chosen = modsFor(c);
    for (const id of allowed) {
      const m = MODIFIERS[id];
      const on = chosen.includes(id);
      add(new Button(this, x + 120, y + 14, `${on ? '[X]' : '[ ]'} ${m.name.toUpperCase()}`, () => {
        chosenMods[c.id] = on ? chosen.filter((v) => v !== id) : [...chosen, id];
        play('inspect');
        this.show(c);
      }, { w: 240, h: 32, size: 10, align: 'left', color: on ? PAL.magenta : PAL.steel }));
      add(text(this, x + 254, y + 2, `+${Math.round(m.bonus * 100)}%`, { head: true, size: 10, color: on ? PAL.magenta : '#7a80b0' }));
      add(text(this, x + 254, y + 18, m.text, { size: 19, wrap: 330, color: PAL.paper }));
      y += 66;
    }
    const total = modifierBonus(chosen);
    add(text(this, x, y + 6, total > 0 ? `TOTAL BONUS +${Math.round(total * 100)}% credits and HRXP` : 'No modifiers: a standard hunt.',
      { head: true, size: 10, color: total > 0 ? PAL.magenta : '#7a80b0' }));
    add(new Button(this, 840, 482, 'DEPLOY', () => this.deploy(c), { w: 170, h: 38, size: 14, color: PAL.lime }));
  }

  private deploy(c: ContractDefinition) {
    const nonce = Date.now().toString(36);
    let hunt;
    try {
      const r = startHunt(Game.save, c.id, nonce, modsFor(c));
      Game.update(() => r.save);
      hunt = r.hunt;
    } catch {
      play('denied');
      return;
    }
    Game.hunt = hunt;
    Game.supplies = loadSupplies(Game.save);
    play('craft');
    this.scene.stop('Hub');
    this.scene.start('Hunt');
  }

  private close() {
    this.scene.stop();
    this.scene.resume('Hub');
  }

  update(): void {
    this.menu.handle(this.controls.poll());
  }
}

/** Why a contract is still locked: missing flags first, then the variant gate (M11.3). */
function lockReason(c: ContractDefinition): string {
  const missing = c.unlockConditions.filter((f) => !Game.save.flags.includes(f));
  if (missing.length) return `Locked. Requires: ${missing.map((u) => u.replace('cleared:', 'clear ')).join(', ')}.`;
  const g = c.gate!;
  const a = ALIENS[c.targetAlienId];
  const base = ALIENS[speciesKey(a)].species;
  return `Locked. Guild clearance for ${a.species} hunts needs Hunter Rank ${g.hr} and ${base} research level ${g.rl}. ` +
    `You are HR ${Game.save.progression.hunterRank}, ${base} RL ${researchOf(Game.save, speciesKey(a)).rl}.`;
}
