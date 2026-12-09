import Phaser from 'phaser';
import { weaponClass } from '../data/weapons';
import { flash } from '../entities/fx';
import { backdrop, Button, Menu, panel, ScrollList, text, UI_W } from '../ui/kit';
import { Controls } from '../input/controls';
import { Game } from '../state/game';
import { RECIPES, type Recipe } from '../data/recipes';
import { AUGMENT_CATEGORY_COLORS, AUGMENT_SLOTS, GEAR_SLOTS, ITEMS, itemName, RARITY_COLORS, SLOT_NAMES, type GearSlot, type ItemDef } from '../data/items';
import { checkRecipe, craft, equip, installAugment, isUniqueGear, removeAugment } from '../systems/crafting';
import { toggleWish } from '../systems/wishlist';
import { hunterStats } from '../systems/stats';
import { hunterPreview, icon, owned } from '../ui/itemView';
import { HEX, PAL } from '../gfx/palette';
import { play } from '../audio/sfx';

type Tab = 'craft' | 'equip' | 'augment';
const TABS: [Tab, string][] = [['craft', 'CRAFT'], ['equip', 'EQUIP'], ['augment', 'AUGMENT']];

function statLine(def: ItemDef): string {
  const s = def.stats ?? {};
  const parts: string[] = [];
  if (s.attack) parts.push(`ATK ${s.attack}`);
  if (s.defense) parts.push(`DEF +${s.defense}`);
  if (s.maxHp) parts.push(`HP +${s.maxHp}`);
  if (s.partDamageMult && s.partDamageMult !== 1) parts.push(`PART DMG x${s.partDamageMult}`);
  if (s.revealCloak) parts.push('SEES CLOAK');
  if (s.revealDecoys) parts.push('SEES DECOYS');
  const pct = (m: number) => `${m > 1 ? '+' : '-'}${Math.round(Math.abs(m - 1) * 100)}%`;
  if (s.moveSpeedMult) parts.push(`SPEED ${pct(s.moveSpeedMult)}`);
  if (s.dodgeCostMult) parts.push(`DODGE STA ${pct(s.dodgeCostMult)}`);
  if (s.dodgeIframeMs) parts.push(`DODGE +${s.dodgeIframeMs} MS`);
  if (s.skillCostMult) parts.push(`SKILL STA ${pct(s.skillCostMult)}`);
  if (s.staminaRegenMult) parts.push(`STA REGEN ${pct(s.staminaRegenMult)}`);
  if (s.healMult) parts.push(`MEDGEL ${pct(s.healMult)}`);
  return parts.join('   ');
}

/** Forge: craft gear from hunted materials, and swap equipment in the locker. */
export class ForgeScene extends Phaser.Scene {
  private controls!: Controls;
  private menu!: Menu;
  private tab: Tab = 'craft';
  private view!: Phaser.GameObjects.Container;
  private armed: string | null = null;
  private status!: Phaser.GameObjects.Text;
  private header!: Phaser.GameObjects.Text;

  constructor() { super('Forge'); }

  create(data: { tab?: Tab }): void {
    this.controls = new Controls(this);
    this.tab = data?.tab ?? 'craft';
    backdrop(this, 0.82);
    panel(this, 16, 16, 928, 508, '#ff6a2a');
    this.header = text(this, 34, 30, '', { head: true, size: 14, color: '#ff6a2a' });
    this.status = text(this, UI_W / 2 + 90, 490, '', { size: 22, color: PAL.amber, align: 'center', wrap: 560 });
    this.view = this.add.container(0, 0);
    this.menu = new Menu();
    this.build();
  }

  private build(focusIdx = 0) {
    this.menu.clear();
    this.view.removeAll(true);
    this.armed = null;
    this.header.setText(this.tab === 'craft' ? 'BIOFORGE // CRAFT' : this.tab === 'equip' ? 'HUNTER QUARTERS // LOCKER' : 'AUGMENT CLINIC // AUGMENT');
    TABS.forEach(([t, label], i) => {
      const b = this.menu.add(new Button(this, 500 + i * 150, 38, label, () => { this.tab = t; this.build(); }, { w: 130, h: 28, size: 11, color: this.tab === t ? '#ff6a2a' : PAL.steel }));
      b.onFocus = () => {};
    });
    this.view.add(text(this, 34, 50, `Credits: ${Game.save.credits}`, { size: 22, color: PAL.paper }));
    if (this.tab === 'craft') this.buildCraft(); else if (this.tab === 'equip') this.buildEquip(); else this.buildAugment();
    this.menu.add(new Button(this, 110, 486, 'BACK', () => this.close(), { w: 150, h: 32, size: 12 }));
    this.menu.onCancel = () => this.close();
    this.menu.onHorizontal = (d) => {
      const i = TABS.findIndex(([t]) => t === this.tab) + d;
      if (i >= 0 && i < TABS.length) { this.tab = TABS[i][0]; play('ui'); this.build(); }
      return true;
    };
    this.menu.focusIndex(Math.min(focusIdx, this.menu.items.length - 1));
  }

  // ---------- Craft tab ----------
  private detail?: Phaser.GameObjects.Container;

  private buildCraft() {
    const list = new ScrollList(this, 170, 102, 42, 8, this.view);
    RECIPES.forEach((r) => {
      const def = ITEMS[r.outputItemId];
      const chk = checkRecipe(Game.save, r);
      const wished = Game.save.wishlist?.includes(r.id);
      const tag = chk.reason === 'owned' ? '  OWNED' : chk.ok ? '  READY' : wished ? '  WISH' : '';
      const b = list.add(this.menu.add(new Button(this, 170, 0, `${r.label ?? def.name}${r.outputQty > 1 ? ` x${r.outputQty}` : ''}${tag}`, () => this.tryCraft(r), {
        w: 280, h: 34, head: false, size: 22, align: 'left', color: chk.ok ? PAL.lime : RARITY_COLORS[def.rarity],
      })));
      // A click or tap only selects; the CRAFT button on the right makes it.
      b.tapSelects = true;
      b.onFocus = () => this.showRecipe(r);
    });
    this.showRecipe(RECIPES[0]);
  }

  private showRecipe(r: Recipe) {
    this.wishTarget = r;
    if (this.armed !== r.id) this.armed = null;
    this.detail?.destroy();
    const c = this.add.container(0, 0);
    this.detail = c;
    this.view.add(c);
    const def = ITEMS[r.outputItemId];
    const chk = checkRecipe(Game.save, r);
    // Preview
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRect(330, 84, 250, 330);
    c.add(g);
    if (def.slot && def.slot !== 'weapon') {
      const looks = { ...hunterStats(Game.save).looks, [def.slot]: def.look! };
      c.add(hunterPreview(this, 455, 300, looks, 4));
    } else {
      c.add(icon(this, 455, 210, r.outputItemId, def.kind === 'gear' ? 5 : 6));
    }
    c.add(text(this, 455, 330, def.name, { head: true, size: 11, color: RARITY_COLORS[def.rarity], align: 'center', wrap: 240 }));
    c.add(text(this, 455, 352, statLine(def), { size: 20, align: 'center', wrap: 240 }));
    c.add(text(this, 455, 372, def.description, { size: 18, color: '#9aa0c8', align: 'center', wrap: 236 }));

    // Materials
    c.add(text(this, 604, 84, 'REQUIRED MATERIALS', { head: true, size: 10, color: PAL.cyan }));
    let y = 108;
    for (const [id, need] of Object.entries(r.materials)) {
      const have = owned(id);
      const ok = have >= need;
      c.add(icon(this, 618, y + 12, id, ITEMS[id].kind === 'gear' ? 1 : 2));
      c.add(text(this, 640, y, itemName(id), { size: 22, color: RARITY_COLORS[ITEMS[id].rarity] }));
      c.add(text(this, 860, y, `${have}/${need}`, { size: 22, color: ok ? PAL.lime : PAL.red, align: 'right' }));
      c.add(text(this, 924, y, ok ? 'OK' : `-${need - have}`, { size: 22, color: ok ? PAL.lime : PAL.red, align: 'right' }));
      y += 34;
    }
    const cOk = Game.save.credits >= r.credits;
    c.add(text(this, 640, y + 4, 'Credits', { size: 22 }));
    c.add(text(this, 924, y + 4, `${r.credits}`, { size: 22, color: cOk ? PAL.lime : PAL.red, align: 'right' }));
    c.add(text(this, 604, y + 40, `Source: ${r.source}`, { size: 20, color: '#7a80b0', wrap: 320 }));

    const label = chk.reason === 'owned' ? 'ALREADY OWNED' : chk.ok ? (this.armed === r.id ? 'CONFIRM CRAFT?' : 'CRAFT') : 'CANNOT CRAFT';
    const btn = new Button(this, 764, 430, label, () => this.tryCraft(r), { w: 300, h: 38, size: 12, color: chk.ok ? PAL.lime : PAL.steel });
    btn.setEnabled(chk.ok);
    c.add(btn);
    if (chk.reason !== 'owned') {
      const wished = Game.save.wishlist?.includes(r.id);
      c.add(new Button(this, 764, 386, wished ? 'ON WISHLIST  [Q]' : '+ WISHLIST  [Q]', () => this.toggleWish(r),
        { w: 300, h: 30, size: 10, color: wished ? PAL.amber : PAL.steel }));
    }
  }

  private wishTarget?: Recipe;

  /** Marks or unmarks the recipe on the craft wishlist; the board then shows where its parts drop. */
  private toggleWish(r: Recipe) {
    Game.update((s) => toggleWish(s, r.id));
    play('ui');
    const on = Game.save.wishlist.includes(r.id);
    this.build(this.menu.index);
    this.status.setText(on ? 'Added to your wishlist. The board marks where its parts drop.' : 'Removed from your wishlist.');
  }

  private tryCraft(r: Recipe) {
    const chk = checkRecipe(Game.save, r);
    if (!chk.ok) {
      play('denied');
      const msg = chk.reason === 'owned' ? 'You already own this.' : chk.reason === 'credits' ? `Need ${chk.creditsShort} more credits.` :
        `Missing: ${Object.entries(chk.missing).map(([id, n]) => `${itemName(id)} x${n}`).join(', ')}`;
      this.status.setText(msg);
      return;
    }
    if (this.armed !== r.id) {
      this.armed = r.id;
      const gear = Object.keys(r.materials).filter((id) => ITEMS[id]?.kind === 'gear').map(itemName);
      this.status.setText(gear.length
        ? `Press again to confirm. Materials and your ${gear.join(', ')} will be used up.`
        : 'Press again to confirm. Materials will be consumed.');
      this.showRecipe(r);
      this.armed = r.id;
      return;
    }
    const res = craft(Game.save, r);
    if (!res.crafted) { play('denied'); return; }
    const def = ITEMS[r.outputItemId];
    // Craft and equip land in one save write.
    // A new augment goes into a free slot if there is one.
    const after = def.kind === 'gear' ? equip(res.save, def.id) : def.kind === 'augment' ? installAugment(res.save, def.id) : res.save;
    // A unique piece leaves the wishlist once it is made.
    Game.update(() => (isUniqueGear(def.id) ? { ...after, wishlist: (after.wishlist ?? []).filter((id) => id !== r.id) } : after));
    play('craft');
    let msg = `Crafted ${def.name}${r.outputQty > 1 ? ` x${r.outputQty}` : ''}!`;
    if (def.kind === 'gear') msg += ' Equipped.';
    if (def.kind === 'augment') msg += after.augments.includes(def.id) ? ' Installed.' : ' Slots full: swap it in at AUGMENT.';
    this.status.setText(msg);
    flash(this, 200, 255, 140, 60);
    this.build(this.menu.index);
  }

  // ---------- Equip tab ----------
  private buildEquip() {
    // Grouped by slot, weapon first then head to toe, each under a heading.
    const gear = Object.keys(Game.save.inventory)
      .filter((id) => ITEMS[id]?.kind === 'gear' && owned(id) > 0)
      .sort((a, b) => GEAR_SLOTS.indexOf(ITEMS[a].slot!) - GEAR_SLOTS.indexOf(ITEMS[b].slot!));
    const list = new ScrollList(this, 170, 102, 36, 9, this.view);
    let slot: GearSlot | undefined;
    for (const id of gear) {
      const def = ITEMS[id];
      if (def.slot !== slot) {
        slot = def.slot!;
        list.add(text(this, 40, 0, SLOT_NAMES[slot].toUpperCase(), { head: true, size: 9, color: '#ff6a2a' }).setOrigin(0, 0.5));
      }
      const isEq = Game.save.equipped[def.slot!] === id;
      const b = list.add(this.menu.add(new Button(this, 170, 0, `${isEq ? '[E] ' : '    '}${def.name}`, () => {
        Game.update((s) => equip(s, id));
        play('craft');
        this.status.setText(`Equipped ${def.name}.`);
        this.build(this.menu.index);
      }, { w: 280, h: 30, head: false, size: 22, align: 'left', color: isEq ? PAL.cyan : RARITY_COLORS[def.rarity] })));
      b.onFocus = () => this.showGear(id);
    }
    this.showGear(gear[0]);
  }

  private showGear(id: string) {
    this.detail?.destroy();
    const c = this.add.container(0, 0);
    this.detail = c;
    this.view.add(c);
    const def = ITEMS[id];
    const cur = hunterStats(Game.save);
    const trial = hunterStats({ ...Game.save, equipped: { ...Game.save.equipped, [def.slot!]: id } });
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRect(330, 84, 250, 330);
    c.add(g);
    c.add(hunterPreview(this, 455, 330, trial.looks, 5));
    c.add(text(this, 604, 84, def.name.toUpperCase(), { head: true, size: 11, color: RARITY_COLORS[def.rarity], wrap: 320 }));
    c.add(text(this, 604, 108, `${SLOT_NAMES[def.slot!].toUpperCase()}   ${statLine(def)}`, { size: 22 }));
    c.add(text(this, 604, 134, def.description, { size: 20, color: '#9aa0c8', wrap: 320 }));
    const row = (label: string, a: number | string, b: number | string, y: number) => {
      const better = typeof a === 'number' && typeof b === 'number' ? (b > a ? PAL.lime : b < a ? PAL.red : PAL.paper) : PAL.paper;
      c.add(text(this, 604, y, label, { size: 22 }));
      c.add(text(this, 760, y, String(a), { size: 22, color: '#9aa0c8' }));
      c.add(text(this, 820, y, '>', { size: 22, color: '#5a5f80' }));
      c.add(text(this, 850, y, String(b), { size: 22, color: better }));
    };
    c.add(text(this, 604, 210, 'IF EQUIPPED', { head: true, size: 10, color: PAL.cyan }));
    row('Attack', cur.attack, trial.attack, 230);
    row('Defense', cur.defense, trial.defense, 254);
    row('Max HP', cur.maxHp, trial.maxHp, 278);
    row('Part damage', cur.partDamageMult, trial.partDamageMult, 302);
    row('Sees cloak', cur.revealCloak ? 'yes' : 'no', trial.revealCloak ? 'yes' : 'no', 326);
    row('Sees decoys', cur.revealDecoys ? 'yes' : 'no', trial.revealDecoys ? 'yes' : 'no', 350);
    if (def.slot === 'weapon') {
      const changes = cur.weaponClass !== trial.weaponClass;
      c.add(text(this, 604, 374, 'Class', { size: 22 }));
      c.add(text(this, 760, 374, weaponClass(trial.weaponClass).name, { size: 22, color: changes ? PAL.amber : PAL.paper }));
      c.add(text(this, 604, 402, weaponClass(def.weaponClass).blurb, { size: 18, color: '#9aa0c8', wrap: 330 }));
    }
  }

  // ---------- Augment tab ----------
  private buildAugment() {
    const augs = Object.keys(Game.save.inventory).filter((id) => ITEMS[id]?.kind === 'augment' && owned(id) > 0);
    // Installed slots, shown in the middle panel.
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRect(330, 84, 250, 330);
    this.view.add(g);
    this.view.add(text(this, 345, 96, `AUGMENT SLOTS`, { head: true, size: 10, color: PAL.cyan }));
    for (let i = 0; i < AUGMENT_SLOTS; i++) {
      const id = Game.save.augments?.[i] ?? null;
      const y = 140 + i * 70;
      g.lineStyle(2, HEX(id ? AUGMENT_CATEGORY_COLORS[ITEMS[id].category!] : PAL.steel), 0.9).strokeRect(345, y - 24, 220, 56);
      if (id) {
        this.view.add(icon(this, 375, y + 4, id, 2));
        this.view.add(text(this, 400, y - 14, ITEMS[id].name, { size: 20, wrap: 160 }));
        this.view.add(text(this, 400, y + 8, ITEMS[id].category!.toUpperCase(), { head: true, size: 8, color: AUGMENT_CATEGORY_COLORS[ITEMS[id].category!] }));
      } else {
        this.view.add(text(this, 455, y + 4, 'EMPTY', { head: true, size: 9, color: '#5a5f80', align: 'center' }).setOrigin(0.5));
      }
    }
    this.view.add(text(this, 455, 350, 'Any augment fits any slot.', { size: 18, color: '#9aa0c8', align: 'center', wrap: 230 }));
    if (augs.length === 0) {
      this.view.add(text(this, 40, 110, 'No augments yet.\nCraft them in the CRAFT tab from hunted parts.', { size: 22, color: '#9aa0c8', wrap: 260 }));
      return;
    }
    const list = new ScrollList(this, 170, 102, 40, 8, this.view);
    for (const id of augs) {
      const def = ITEMS[id];
      const isIn = Game.save.augments?.includes(id);
      const b = list.add(this.menu.add(new Button(this, 170, 0, `${isIn ? '[IN] ' : '     '}${def.name}`, () => {
        if (isIn) {
          Game.update((s) => removeAugment(s, id));
          this.status.setText(`Removed ${def.name}.`);
        } else {
          const next = installAugment(Game.save, id);
          if (next === Game.save) { play('denied'); this.status.setText('All slots are full. Remove one first.'); return; }
          Game.update(() => next);
          this.status.setText(`Installed ${def.name}.`);
        }
        play('craft');
        this.build(this.menu.index);
      }, { w: 280, h: 34, head: false, size: 22, align: 'left', color: isIn ? AUGMENT_CATEGORY_COLORS[def.category!] : RARITY_COLORS[def.rarity] })));
      b.onFocus = () => this.showAugment(id);
    }
    this.showAugment(augs[0]);
  }

  private showAugment(id: string) {
    this.detail?.destroy();
    const c = this.add.container(0, 0);
    this.detail = c;
    this.view.add(c);
    const def = ITEMS[id];
    const isIn = Game.save.augments?.includes(id);
    c.add(icon(this, 620, 96, id, 2).setOrigin(0, 0));
    c.add(text(this, 662, 98, def.name.toUpperCase(), { head: true, size: 11, color: RARITY_COLORS[def.rarity], wrap: 270 }));
    c.add(text(this, 662, 120, def.category!.toUpperCase(), { head: true, size: 9, color: AUGMENT_CATEGORY_COLORS[def.category!] }));
    c.add(text(this, 604, 150, statLine(def), { size: 22, wrap: 320 }));
    c.add(text(this, 604, 180, def.description, { size: 20, color: '#9aa0c8', wrap: 320 }));
    c.add(text(this, 604, 280, isIn ? 'Installed. Press to remove.' : 'Press to install.', { size: 22, color: isIn ? PAL.lime : PAL.paper }));
  }

  private close() {
    this.scene.stop();
    this.scene.resume('Hub');
  }

  update(): void {
    const f = this.controls.poll();
    if (f.item && this.tab === 'craft' && this.wishTarget && checkRecipe(Game.save, this.wishTarget).reason !== 'owned') this.toggleWish(this.wishTarget);
    else this.menu.handle(f);
  }
}
