import Phaser from 'phaser';
import { backdrop, Button, Menu, panel, text, UI_W } from '../ui/kit';
import { Controls } from '../input/controls';
import { Game } from '../state/game';
import { PAL } from '../gfx/palette';
import { play } from '../audio/sfx';

/** Settings overlay, opened from the title screen or the pause menu. */
export class OptionsScene extends Phaser.Scene {
  private controls!: Controls;
  private menu!: Menu;
  private from = 'Title';
  private eraseArmed = false;
  private note!: Phaser.GameObjects.Text;

  constructor() { super('Options'); }

  init(data: { from?: string }): void {
    this.from = data.from ?? 'Title';
    this.eraseArmed = false;
  }

  create(): void {
    this.controls = new Controls(this);
    backdrop(this, 0.85);
    panel(this, UI_W / 2 - 260, 34, 520, 492);
    text(this, UI_W / 2, 52, 'OPTIONS', { head: true, size: 20, color: PAL.cyan, align: 'center' });

    this.menu = new Menu();
    const o = Game.options;
    const rows: { label: () => string; act: (d: number) => void }[] = [
      { label: () => `VOLUME        ${'|'.repeat(o.volume)}${'.'.repeat(10 - o.volume)}`, act: (d) => { o.volume = Phaser.Math.Clamp(o.volume + (d || 1), 0, 10); if (!d && o.volume === 10) o.volume = 0; play('ui'); } },
      { label: () => `SCREEN SHAKE  ${o.screenShake ? 'ON' : 'OFF'}`, act: () => { o.screenShake = !o.screenShake; } },
      { label: () => `TOUCH PAD     ${o.touchControls.toUpperCase()}`, act: (d) => {
        const order: typeof o.touchControls[] = ['auto', 'on', 'off'];
        o.touchControls = order[(order.indexOf(o.touchControls) + (d < 0 ? 2 : 1)) % 3];
      } },
      { label: () => `HUNT TIPS     ${o.tips ? 'ON' : 'OFF'}`, act: () => { o.tips = !o.tips; } },
      { label: () => `FEWER FLASHES ${o.reduceFlash ? 'ON' : 'OFF'}`, act: () => { o.reduceFlash = !o.reduceFlash; } },
      { label: () => `LARGE TEXT    ${o.largeText ? 'ON' : 'OFF'}`, act: () => { o.largeText = !o.largeText; } },
      { label: () => `SHOW HITBOXES ${o.showHitboxes ? 'ON' : 'OFF'}`, act: () => { o.showHitboxes = !o.showHitboxes; } },
    ];
    let y = 104;
    for (const r of rows) {
      const b = this.menu.add(new Button(this, UI_W / 2, y, r.label(), () => { r.act(0); b.setText(r.label()); Game.saveOptions(); }, { w: 440, h: 34, size: 12, align: 'left' }));
      (b as any).row = r;
      y += 36;
    }
    this.menu.onHorizontal = (d) => {
      const b = this.menu.items[this.menu.index] as any;
      if (!b.row) return false;
      b.row.act(d); b.setText(b.row.label()); Game.saveOptions();
      return true;
    };

    y += 10;
    this.menu.add(new Button(this, UI_W / 2, y, 'DEV: GRANT TEST MATERIALS', () => this.grant(), { w: 440, h: 34, size: 12, color: PAL.amber, align: 'left' }));
    y += 44;
    const erase = this.menu.add(new Button(this, UI_W / 2, y, 'ERASE SAVE DATA', () => {
      if (!this.eraseArmed) { this.eraseArmed = true; erase.setText('PRESS AGAIN TO ERASE'); return; }
      Game.newGame();
      this.note.setText('Save erased. A fresh hunter awaits.');
      erase.setText('ERASE SAVE DATA');
      this.eraseArmed = false;
      if (this.from === 'Pause') this.scene.stop('Pause').stop('Hud').stop('Hunt').start('Title');
    }, { w: 440, h: 34, size: 12, color: PAL.red, align: 'left' }));
    erase.setVisible(this.from === 'Title');
    y += 54;
    this.menu.add(new Button(this, UI_W / 2, y, 'BACK', () => this.close(), { w: 200, h: 34, size: 12 }));
    this.menu.onCancel = () => this.close();

    this.note = text(this, UI_W / 2, 494, 'Left/right adjust.  Dev materials let you test crafting quickly.', { size: 18, color: '#7a80b0', align: 'center' });
  }

  private grant() {
    Game.update((s) => {
      const inv = { ...s.inventory };
      const add: Record<string, number> = { hex_chitin: 20, razor_talon: 8, scythe_shard: 6, optical_membrane: 5, phase_lens: 2, pristine_scythe: 2, neural_core: 1 };
      for (const [k, v] of Object.entries(add)) inv[k] = (inv[k] ?? 0) + v;
      return { ...s, inventory: inv, credits: s.credits + 3000 };
    });
    play('craft');
    this.note.setText('Added a stack of every material and 3000 credits.');
  }

  private close() {
    this.scene.stop();
    this.scene.resume(this.from);
  }

  update(): void {
    this.menu.handle(this.controls.poll());
  }
}
