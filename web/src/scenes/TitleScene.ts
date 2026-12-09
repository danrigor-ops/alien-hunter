import Phaser from 'phaser';
import { playMusic } from '../audio/music';
import { Button, Menu, text, UI_W, UI_H, panel } from '../ui/kit';
import { Controls } from '../input/controls';
import { Game } from '../state/game';
import { PAL } from '../gfx/palette';
import titleArt from '../assets/title/title-bg.jpg?inline';
import titleLogo from '../assets/title/title-logo.png?inline';
import { play } from '../audio/sfx';

/** Menu column sits over the dark lower-left of the key art, clear of the hunter. */
const MENU_X = 230;

export class TitleScene extends Phaser.Scene {
  private controls!: Controls;
  private menu!: Menu;
  private started = false;
  private press!: Phaser.GameObjects.Text;
  private buttons: Button[] = [];
  private cars: { obj: Phaser.GameObjects.Rectangle; v: number }[] = [];
  private drops: Phaser.GameObjects.Graphics | null = null;
  private dropData: { x: number; y: number; s: number }[] = [];
  private confirm?: Phaser.GameObjects.Container;

  constructor() { super('Title'); }

  preload(): void {
    if (!this.textures.exists('title-art')) this.load.image('title-art', titleArt);
    if (!this.textures.exists('title-logo')) this.load.image('title-logo', titleLogo);
  }

  create(): void {
    this.started = false;
    playMusic('title');
    this.controls = new Controls(this);
    Game.hunt = null;
    this.registry.set('touchMode', 'menu');

    // Title key art and logo supplied by Dennis (final art, 2026-10-23).
    this.add.image(0, 0, 'title-art').setOrigin(0).setDisplaySize(UI_W, UI_H);
    this.cars = [];

    // Rain
    this.dropData = Array.from({ length: 140 }, () => ({ x: Math.random() * UI_W, y: Math.random() * UI_H, s: 0.5 + Math.random() }));
    this.drops = this.add.graphics();
    this.add.image(UI_W / 2, UI_H / 2, 'vignette').setDisplaySize(UI_W * 1.3, UI_H * 1.3).setAlpha(0.7);

    const logo = this.add.image(UI_W / 2, 84, 'title-logo').setScale(0.8);
    if (!Game.options.reduceFlash) this.tweens.add({ targets: logo, alpha: { from: 1, to: 0.86 }, duration: 90, yoyo: true, repeat: -1, repeatDelay: 2600 });

    this.press = text(this, MENU_X, 400, '> PRESS START <', { head: true, size: 16, color: '#ffffff', align: 'center', stroke: '#0b0a1c' });
    this.tweens.add({ targets: this.press, alpha: 0.2, duration: 600, yoyo: true, repeat: -1 });

    text(this, 12, UI_H - 26, 'v0.36.1 prototype  //  in-game art is placeholder', { size: 18, color: '#8a90c0', stroke: '#0b0a1c' });

    this.menu = new Menu();
    this.buttons = [];
    const hasSave = Game.hasSave();
    const mk = (label: string, y: number, fn: () => void) => {
      const b = this.menu.add(new Button(this, MENU_X, y, label, fn, { w: 260, h: 34, size: 13 }));
      b.setVisible(false);
      this.buttons.push(b);
      return b;
    };
    mk('NEW GAME', 360, () => this.newGame());
    const cont = mk('CONTINUE', 402, () => this.continueGame());
    cont.setEnabled(hasSave);
    mk('OPTIONS', 444, () => this.scene.launch('Options', { from: 'Title' }).pause());
    if (hasSave) this.menu.focusIndex(1);

    this.input.once('pointerup', () => this.showMenu());
    const onResume = () => { this.controls.poll(); };
    this.events.on('resume', onResume);
    this.events.once('shutdown', () => this.events.off('resume', onResume));
  }

  private showMenu() {
    if (this.started) return;
    this.started = true;
    play('ui');
    this.press.setVisible(false);
    for (const b of this.buttons) b.setVisible(true);
  }

  private newGame() {
    if (Game.hasSave()) {
      this.askConfirm('Start over? Your current hunter, gear and materials will be erased.', () => {
        Game.newGame();
        this.scene.start('Hub', { intro: true });
      });
      return;
    }
    Game.newGame();
    this.scene.start('Hub', { intro: true });
  }

  private continueGame() {
    if (Game.save.pendingRewards && !Game.save.pendingRewards.claimed) this.scene.start('Results');
    else this.scene.start('Hub');
  }

  private askConfirm(msg: string, onYes: () => void) {
    this.menu.active = false;
    const c = this.add.container(0, 0);
    const shade = this.add.rectangle(0, 0, UI_W, UI_H, 0x000000, 0.6).setOrigin(0).setInteractive();
    const pnl = panel(this, UI_W / 2 - 230, 200, 460, 150, PAL.red);
    const t = text(this, UI_W / 2, 222, msg, { size: 24, align: 'center', wrap: 420 });
    const m = new Menu();
    const close = () => { c.destroy(); m.clear(); this.menu.active = true; this.confirm = undefined; };
    const yes = m.add(new Button(this, UI_W / 2 - 100, 316, 'ERASE', () => { close(); onYes(); }, { w: 160, h: 32, size: 12, color: PAL.red }));
    const no = m.add(new Button(this, UI_W / 2 + 100, 316, 'CANCEL', close, { w: 160, h: 32, size: 12 }));
    m.focusIndex(1);
    m.onCancel = close;
    m.onHorizontal = (d) => { m.move(d); return true; };
    c.add([shade, pnl, t, yes, no]);
    this.confirm = c;
    (c as any).menu = m;
  }

  update(_t: number, dtMs: number): void {
    const dt = dtMs / 1000;
    const f = this.controls.poll();
    if (!this.started) {
      if (f.confirm || f.attack || f.pause || f.interact) this.showMenu();
    } else if (this.confirm) {
      ((this.confirm as any).menu as Menu).handle(f);
    } else {
      this.menu.handle(f);
    }
    for (const c of this.cars) {
      c.obj.x += c.v * dt;
      if (c.obj.x < -10) c.obj.x = UI_W + 10;
      if (c.obj.x > UI_W + 10) c.obj.x = -10;
    }
    const g = this.drops!;
    g.clear();
    for (const d of this.dropData) {
      d.y += 520 * d.s * dt; d.x -= 90 * d.s * dt;
      if (d.y > UI_H) { d.y = -10; d.x = Math.random() * (UI_W + 100); }
      g.fillStyle(0x9ab0ff, 0.25 * d.s).fillRect(Math.round(d.x / 2) * 2, Math.round(d.y / 2) * 2, 2, 8);
    }
  }
}
