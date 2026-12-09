import Phaser from 'phaser';
import { backdrop, Button, Menu, panel, ScrollList, text, UI_W } from '../ui/kit';
import { Controls } from '../input/controls';
import { Game } from '../state/game';
import { ITEMS, RARITY_COLORS } from '../data/items';
import { ALIENS } from '../data/aliens';
import { EXCHANGE, type ExchangeEntry } from '../data/exchange';
import { sell } from '../systems/crafting';
import { checkExchange, exchange, researchOf } from '../systems/research';
import { icon, owned } from '../ui/itemView';
import { PAL } from '../gfx/palette';
import { play } from '../audio/sfx';
import { CAPTURE_LOCKED_TEXT, MAX_TRAPS_PER_KIND, TRAPS, TRAP_KINDS, type TrapKind } from '../data/capture';
import { captureUnlocked } from '../systems/capture';

const TRAP_PRICES: Record<TrapKind, number> = { shock_trap: 150, gravity_snare: 180 };
const MEDGEL_PRICE = 30;

type Tab = 'supplies' | 'exchange';
const TABS: [Tab, string][] = [['supplies', 'SUPPLIES'], ['exchange', 'EXCHANGE']];

/** Supply kiosk: buy medgels, sell spare materials, and trade species SRC for parts. */
export class KioskScene extends Phaser.Scene {
  private controls!: Controls;
  private menu!: Menu;
  private status!: Phaser.GameObjects.Text;
  private header!: Phaser.GameObjects.Text;
  private view!: Phaser.GameObjects.Container;
  private tab: Tab = 'supplies';

  constructor() { super('Kiosk'); }

  create(data?: { tab?: Tab }): void {
    this.controls = new Controls(this);
    this.tab = data?.tab ?? 'supplies';
    backdrop(this, 0.82);
    panel(this, 16, 16, 928, 508, PAL.magenta);
    this.header = text(this, 34, 30, '', { head: true, size: 14, color: PAL.magenta });
    this.status = text(this, UI_W / 2 + 90, 490, '', { size: 20, color: '#9aa0c8', align: 'center', wrap: 600 });
    this.view = this.add.container(0, 0);
    this.menu = new Menu();
    this.build();
  }

  private build(focus = 0) {
    this.menu.clear();
    this.view.removeAll(true);
    this.header.setText(this.tab === 'supplies' ? 'SUPPLY MARKET // STASH' : 'XENOBIOLOGY INSTITUTE // SRC EXCHANGE');
    TABS.forEach(([t, label], i) => {
      this.menu.add(new Button(this, 650 + i * 150, 38, label, () => { this.tab = t; this.status.setText(''); this.build(); },
        { w: 130, h: 28, size: 11, color: this.tab === t ? PAL.magenta : PAL.steel }));
    });
    if (this.tab === 'supplies') this.buildSupplies(); else this.buildExchange();
    this.menu.add(new Button(this, 110, 486, 'BACK', () => this.close(), { w: 150, h: 32, size: 12 }));
    this.menu.onCancel = () => this.close();
    this.menu.onHorizontal = (d) => {
      const i = TABS.findIndex(([t]) => t === this.tab) + d;
      if (i >= 0 && i < TABS.length) { this.tab = TABS[i][0]; play('ui'); this.status.setText(''); this.build(); }
      return true;
    };
    this.menu.focusIndex(focus);
  }

  private buildSupplies() {
    const v = this.view;
    if (!this.status.text) this.status.setText('Sell spare materials for credits. Rare parts are worth more crafted.');
    v.add(text(this, 34, 54, `Credits: ${Game.save.credits}`, { size: 24 }));
    this.menu.add(new Button(this, 200, 110, `BUY MEDGEL  (${MEDGEL_PRICE} cr)`, () => {
      if (Game.save.credits < MEDGEL_PRICE) { play('denied'); this.status.setText('Not enough credits.'); return; }
      Game.update((s) => ({ ...s, credits: s.credits - MEDGEL_PRICE, inventory: { ...s.inventory, medgel: (s.inventory.medgel ?? 0) + 1 } }));
      play('craft');
      this.status.setText(`Bought a medgel. You have ${owned('medgel')}.`);
      this.build(this.menu.index);
    }, { w: 320, h: 36, size: 11, color: PAL.lime }));
    v.add(icon(this, 386, 110, 'medgel', 2));
    v.add(text(this, 34, 150, 'Medgels heal 45 HP. You carry up to 3 per hunt; used ones are spent.', { size: 20, color: '#9aa0c8', wrap: 400 }));
    // Capture traps (M11.1). Prices are proposals.
    TRAP_KINDS.forEach((k, i) => {
      const y = 218 + i * 46, price = TRAP_PRICES[k], name = TRAPS[k].name;
      this.menu.add(new Button(this, 200, y, `BUY ${name.toUpperCase()}  (${price} cr)`, () => {
        if (Game.save.credits < price) { play('denied'); this.status.setText('Not enough credits.'); return; }
        Game.update((s) => ({ ...s, credits: s.credits - price, inventory: { ...s.inventory, [k]: (s.inventory[k] ?? 0) + 1 } }));
        play('craft');
        this.status.setText(`Bought a ${name}. You have ${owned(k)}.`);
        this.build(this.menu.index);
      }, { w: 320, h: 36, size: 10, color: TRAPS[k].color }));
      v.add(icon(this, 386, y, k, 2));
    });
    v.add(text(this, 34, 304, captureUnlocked(Game.save)
      ? `Traps hold a weakened target for capture. Up to ${MAX_TRAPS_PER_KIND} of each kind go into a hunt; laid ones are spent.`
      : `Traps are for capture. ${CAPTURE_LOCKED_TEXT}`, { size: 20, color: '#9aa0c8', wrap: 400 }));

    v.add(text(this, 480, 74, 'MATERIALS  (select to sell one)', { head: true, size: 10, color: PAL.cyan }));
    // The list scrolls: there are more materials than fit on screen.
    const list = new ScrollList(this, 710, 128, 40, 8, v, 400);
    for (const d of Object.values(ITEMS).filter((x) => x.kind === 'material')) {
      const n = owned(d.id);
      const b = list.add(this.menu.add(new Button(this, 710, 0, `${d.name}  x${n}     ${d.value} cr`, () => {
        if (owned(d.id) < 1) { play('denied'); this.status.setText(`You have no ${d.name}.`); return; }
        Game.update((s) => sell(s, d.id, 1));
        play('ui');
        this.status.setText(`Sold 1 ${d.name} for ${d.value} credits.`);
        this.build(this.menu.index);
      }, { w: 380, h: 32, head: false, size: 22, align: 'left', color: n > 0 ? RARITY_COLORS[d.rarity] : PAL.steel })));
      b.setEnabled(n > 0);
      // The icon rides along with its row.
      const ic = icon(this, -208, 0, d.id, 2);
      b.add(ic);
    }
  }

  private buildExchange() {
    const v = this.view;
    if (!this.status.text) this.status.setText('Each species\' SRC buys only that species\' parts.');
    v.add(text(this, 34, 60, 'SRC: +1 per successful hunt (+2 for Alpha or Mutated), +1 more for breaking every part. Higher research opens more of the catalog. Rare organs need RL 5.',
      { size: 20, color: '#9aa0c8', wrap: 880 }));
    const list = new ScrollList(this, 330, 134, 38, 8, v, 540);
    let species = '';
    for (const e of EXCHANGE) {
      if (e.species !== species) {
        species = e.species;
        const r = researchOf(Game.save, species);
        list.add(text(this, 40, 0, `${ALIENS[species].species.toUpperCase()}   RL ${r.rl}   ${r.src} SRC`, { head: true, size: 10, color: PAL.cyan }).setOrigin(0, 0.5));
      }
      const def = ITEMS[e.itemId];
      const chk = checkExchange(Game.save, e);
      const label = `${def.name}   ${e.src} SRC${chk.ok || (chk.reason !== 'rl' && chk.reason !== 'variant') ? '' : `   (RL ${e.rl}${e.variant ? ', variant' : ''})`}`;
      const b = list.add(this.menu.add(new Button(this, 330, 0, label, () => this.trade(e), {
        w: 520, h: 32, head: false, size: 22, align: 'left', color: chk.ok ? RARITY_COLORS[def.rarity] : PAL.steel,
      })));
      b.add(icon(this, -278, 0, e.itemId, 2));
      b.add(text(this, 280, 0, `have ${owned(e.itemId)}`, { size: 20, color: '#7a80b0' }).setOrigin(0, 0.5));
    }
  }

  private trade(e: ExchangeEntry) {
    const chk = checkExchange(Game.save, e);
    const name = ITEMS[e.itemId].name;
    if (!chk.ok) {
      play('denied');
      const sp = ALIENS[e.species].species;
      this.status.setText(chk.reason === 'variant' ? `Needs the ${ALIENS[e.variant!].species} discovered first.`
        : chk.reason === 'rl' ? `Needs ${sp} research level ${e.rl}.` : `Needs ${e.src} ${sp} SRC.`);
      return;
    }
    Game.update((s) => exchange(s, e));
    play('craft');
    this.status.setText(`Exchanged ${e.src} SRC for 1 ${name}.`);
    this.build(this.menu.index);
  }

  private close() {
    this.scene.stop();
    this.scene.resume('Hub');
  }

  update(): void {
    this.menu.handle(this.controls.poll());
  }
}
