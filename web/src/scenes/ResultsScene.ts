import Phaser from 'phaser';
import { packLine } from './field';
import { playMusic } from '../audio/music';
import { Button, formatTime, Menu, panel, text, UI_W, UI_H } from '../ui/kit';
import { Controls } from '../input/controls';
import { Game, loadSupplies } from '../state/game';
import { CONTRACTS_BY_ID } from '../data/contracts';
import { ALIENS } from '../data/aliens';
import { ITEMS, itemName, RARITY_COLORS } from '../data/items';
import { claimPendingRewards, startHunt } from '../systems/hunt';
import { icon } from '../ui/itemView';
import { PAL } from '../gfx/palette';
import { play } from '../audio/sfx';
import { readyWishes } from '../systems/wishlist';
import { RECIPES_BY_ID } from '../data/recipes';

/**
 * Shows the stored (already rolled) result of the last hunt. Rewards are rolled
 * once when the hunt ends; leaving this screen claims them exactly once.
 */
export class ResultsScene extends Phaser.Scene {
  private controls!: Controls;
  private menu!: Menu;

  constructor() { super('Results'); }

  create(): void {
    this.controls = new Controls(this);
    playMusic('hub');
    this.registry.set('touchMode', 'menu');
    const pending = Game.save.pendingRewards;
    if (!pending) { this.scene.start('Hub'); return; }
    const contract = CONTRACTS_BY_ID[pending.contractId];
    const alien = ALIENS[contract.targetAlienId];
    // Double threat (M11.4b): a second target with its own outcome and research.
    const alien2 = contract.second ? ALIENS[contract.second.alienId] : undefined;
    const ended = (o?: string) => (o === 'capture' ? 'CAPTURED' : 'ELIMINATED');

    this.add.image(0, 0, 'title-bg').setOrigin(0).setScale(2).setAlpha(0.35);
    panel(this, 40, 24, 880, 492, pending.success ? PAL.lime : PAL.red);
    text(this, 70, 46, pending.success ? `CONTRACT COMPLETE   ${contract.id}` : `CONTRACT FAILED   ${contract.id}`,
      { head: true, size: 18, color: pending.success ? PAL.lime : PAL.red });
    text(this, 70, 78, !pending.success ? 'No completion or part rewards. Supplies used were spent.'
      : alien2 ? `${alien.species.toUpperCase()} ${ended(pending.outcome)}, ${alien2.species.toUpperCase()} ${ended(pending.secondOutcome)}`
        : `TARGET ${ended(pending.outcome)}: ${alien.species.toUpperCase()}`,
      { size: 26 });
    const best = Game.save.bestHunts[contract.id];
    text(this, 890, 50, `TIME ${formatTime(pending.elapsedMs)}${pending.success && best === pending.elapsedMs ? '  NEW BEST' : ''}`, { head: true, size: 10, color: PAL.amber, align: 'right' });
    text(this, 890, 70, `Incapacitations: ${pending.downs}`, { size: 22, align: 'right' });
    // Species research (M9.2).
    const rs = pending.research;
    if (rs) {
      const up = rs.after > rs.before;
      text(this, 890, 92, `+${rs.total} RLXP${rs.src ? `  +${rs.src} SRC` : ''}   ${alien.species.toUpperCase()} RL ${up ? `${rs.before} > ${rs.after}` : rs.after}`,
        { head: true, size: 9, color: up ? PAL.lime : '#9aa0c8', align: 'right' });
      const r2 = pending.research2;
      if (r2 && alien2) {
        const up2 = r2.after > r2.before;
        text(this, 890, 108, `+${r2.total} RLXP${r2.src ? `  +${r2.src} SRC` : ''}   ${alien2.species.toUpperCase()} RL ${up2 ? `${r2.before} > ${r2.after}` : r2.after}`,
          { head: true, size: 9, color: up2 ? PAL.lime : '#9aa0c8', align: 'right' });
      }
    }
    // Hunter Rank (M9.1). Older settled hunts carry no rank record.
    const rk = pending.rank;
    if (rk) {
      const up = rk.after > rk.before;
      const line = `+${rk.xp} HRXP   HR ${up ? `${rk.before} > ${rk.after}  RANK UP!` : rk.after}${rk.promotion ? `   PROMOTION CLEARED: ${rk.promotion.toUpperCase()}` : ''}`;
      const t = text(this, 70, 108, line, { head: true, size: 10, color: up || rk.promotion ? PAL.lime : PAL.cyan });
      if (up && !pending.claimed) this.tweens.add({ targets: t, alpha: 0.4, yoyo: true, repeat: 5, duration: 300 });
    }

    // Parts and eligible opportunities
    let y = rk ? 134 : 118;
    // Part outcomes (M11.2): how each part ended. Older results only know broken or not.
    const po = pending.partOutcomes;
    const OUT_COLOR: Record<string, string> = { intact: '#7a80b0', damaged: PAL.amber, critical: PAL.red, broken: PAL.lime, severed: PAL.lime };
    text(this, 70, y, 'PARTS', { head: true, size: 10, color: PAL.cyan });
    let px = 140;
    for (const p of [...alien.parts, ...(alien2?.parts ?? [])]) {
      const o = po?.[p.id] ?? (pending.brokenParts.includes(p.id) ? 'broken' : 'intact');
      const label = `${p.name.toUpperCase()}: ${o.toUpperCase()}`;
      // Two targets' parts wrap onto a second row.
      if (px + label.length * 9 > 890) { px = 140; y += 22; }
      const t = text(this, px, y - 4, label, { size: 20, color: OUT_COLOR[o] });
      px += t.width + 26;
    }
    y += 30;

    const res = pending.result;
    if (pending.success) {
      text(this, 70, y, 'REWARD OPPORTUNITIES EARNED', { head: true, size: 10, color: PAL.cyan });
      y += 20;
      for (const o of res.opportunities) {
        text(this, 70, y, `${o.label}`, { size: 22, color: PAL.amber });
        text(this, 300, y, `+${o.credits} cr`, { size: 22, color: '#9aa0c8' });
        const entries = Object.entries(o.items);
        let x = 390;
        if (entries.length === 0) text(this, x, y, o.tableId === 'modifiers' ? 'credit bonus' : 'no drop this time', { size: 22, color: '#6a70a0' });
        for (const [id, n] of entries) {
          icon(this, x + 10, y + 12, id, 1.5);
          const t = text(this, x + 24, y, `${itemName(id)} x${n}`, { size: 22, color: RARITY_COLORS[ITEMS[id].rarity] });
          x += 40 + t.width;
        }
        y += 30;
      }
      const missed = contract.bonuses.filter((b) => !res.opportunities.some((o) => o.opportunity === b.id));
      if (missed.length) {
        y += 4;
        const mt = text(this, 70, y, `Missed: ${missed.map((m) => m.label).join(', ')}`, { size: 20, color: '#6a70a0', wrap: 820 });
        y += mt.height + 6;
      }
      y += 8;
      text(this, 70, y, `TOTAL   +${res.credits} credits`, { head: true, size: 12, color: PAL.lime });
      if (Object.values(res.items).some((n) => n > 0)) {
        const rare = Object.keys(res.items).filter((id) => ['rare', 'very_rare'].includes(ITEMS[id].rarity));
        if (rare.length) {
          const t = text(this, 890, y, `RARE: ${rare.map(itemName).join(', ')}!`, { head: true, size: 12, color: PAL.magenta, align: 'right' });
          this.tweens.add({ targets: t, alpha: 0.4, yoyo: true, repeat: -1, duration: 400 });
        }
      }
    }
    // Environmental effects (M11.2)
    const env = pending.env;
    if (env && env.arc + env.thermal > 0) {
      const parts = [env.arc ? `Arc x${env.arc}` : '', env.thermal ? `Thermal x${env.thermal}` : ''].filter(Boolean).join(', ');
      text(this, UI_W / 2, 364, `HAZARDS HIT THE TARGET: ${parts}  //  ${env.damage} damage${env.stuns ? `, ${env.stuns} stun${env.stuns > 1 ? 's' : ''}` : ''}`,
        { size: 20, color: PAL.cyan, align: 'center' });
    }
    // Gathering (M10.2): banked with a successful hunt, lost with a failed one.
    const fr = Game.fieldResult;
    Game.fieldResult = { banked: {}, lost: {} };
    if (Object.keys(fr.banked).length) text(this, UI_W / 2, 388, `GATHERED, BANKED: ${packLine(fr.banked)}`, { size: 20, color: PAL.cyan, align: 'center' });
    else if (Object.keys(fr.lost).length) text(this, UI_W / 2, 388, `UNBANKED GATHERING LOST: ${packLine(fr.lost)}`, { size: 20, color: PAL.red, align: 'center' });
    text(this, UI_W / 2, 412, pending.claimed ? 'Rewards already claimed.' : 'Rewards are added to your stash when you leave this screen.', { size: 20, color: '#7a80b0', align: 'center' });
    // Craft wishlist (M9.4): recipes these rewards make craftable.
    if (!pending.claimed) {
      const was = new Set(readyWishes(Game.save));
      const now = readyWishes(claimPendingRewards(Game.save)).filter((id) => !was.has(id));
      if (now.length) {
        text(this, UI_W / 2, 432, `WISHLIST READY: ${now.map((id) => itemName(RECIPES_BY_ID[id].outputItemId)).join(', ')}. Craft at the Forge.`,
          { head: true, size: 9, color: PAL.amber, align: 'center' });
      }
    }

    this.menu = new Menu();
    // A cleared story mission (M12.2) does not replay; its Guild contract does.
    if (!(contract?.story && pending.success)) {
      this.menu.add(new Button(this, UI_W / 2 - 160, 466, pending.success ? 'REPLAY CONTRACT' : 'RETRY CONTRACT', () => this.replay(), { w: 290, h: 40, size: 12, color: PAL.amber }));
    }
    this.menu.add(new Button(this, UI_W / 2 + 160, 466, 'RETURN TO GUILD', () => this.leave(), { w: 290, h: 40, size: 12 }));
    this.menu.onHorizontal = (d) => { this.menu.move(d); return true; };
    this.cameras.main.fadeIn(400, 7, 6, 26);
    if (pending.success && !pending.claimed) play('win');
    void UI_H;
  }

  private claim() {
    Game.update((s) => claimPendingRewards(s));
  }

  private replay() {
    this.claim();
    const contractId = Game.save.pendingRewards!.contractId;
    const r = startHunt(Game.save, contractId, Date.now().toString(36));
    Game.update(() => r.save);
    Game.hunt = r.hunt;
    Game.supplies = loadSupplies(Game.save);
    this.scene.start('Hunt');
  }

  private leave() {
    this.claim();
    this.scene.start('Hub');
  }

  update(): void {
    this.menu.handle(this.controls.poll());
  }
}
