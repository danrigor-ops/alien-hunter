import Phaser from 'phaser';
import { backdrop, Button, Menu, panel, text, UI_W } from '../ui/kit';
import { Controls } from '../input/controls';
import { PAL } from '../gfx/palette';
import type { HuntScene } from './HuntScene';
import type { ExploreScene } from './ExploreScene';
import { Game } from '../state/game';
import { packCount } from '../systems/gathering';

const HELP = [
  'MOVE        WASD / Arrows / Left stick',
  'ATTACK      J / Space   (pad A)   3-hit combo',
  'DODGE       K / Shift   (pad B)   brief invulnerability',
  'INSPECT     E           (pad X)',
  'MEDGEL      Q           (pad Y)',
  'PAUSE       Esc / P     (pad Start)',
  '',
  'Aim at parts: the crest sits high on its head,',
  'the blade arm in front. Breaking them earns extra loot.',
];

export class PauseScene extends Phaser.Scene {
  private controls!: Controls;
  private menu!: Menu;
  private from = 'Hunt';
  private abandonArmed = false;

  constructor() { super('Pause'); }

  init(data: { from?: string }): void {
    this.from = data.from ?? 'Hunt';
    this.abandonArmed = false;
  }

  create(): void {
    this.controls = new Controls(this);
    backdrop(this, 0.75);
    panel(this, UI_W / 2 - 300, 50, 600, 440);
    text(this, UI_W / 2, 72, 'PAUSED', { head: true, size: 20, color: PAL.cyan, align: 'center' });
    text(this, UI_W / 2 - 270, 110, HELP.join('\n'), { size: 21, color: '#9aa0c8', lineSpacing: -2 });

    this.menu = new Menu();
    this.menu.add(new Button(this, UI_W / 2, 360, 'RESUME', () => this.resume(), { w: 300, h: 34, size: 12 }));
    this.menu.add(new Button(this, UI_W / 2, 402, 'OPTIONS', () => {
      this.scene.launch('Options', { from: 'Pause' });
      this.scene.pause();
    }, { w: 300, h: 34, size: 12 }));
    if (this.from === 'Hunt') {
      const ab = this.menu.add(new Button(this, UI_W / 2, 444, 'ABANDON CONTRACT', () => {
        if (!this.abandonArmed) { this.abandonArmed = true; ab.setText('CONFIRM: NO REWARDS'); return; }
        this.scene.stop();
        this.scene.resume('Hunt');
        (this.scene.get('Hunt') as HuntScene).failure('Contract abandoned. Used supplies are lost.');
      }, { w: 300, h: 34, size: 12, color: PAL.red }));
    } else if (this.from === 'Explore') {
      const lose = packCount(Game.field) > 0;
      const back = this.menu.add(new Button(this, UI_W / 2, 444, 'RETURN TO HUB', () => {
        if (lose && !this.abandonArmed) { this.abandonArmed = true; back.setText('CONFIRM: LOSE YOUR PACK'); return; }
        this.scene.stop();
        this.scene.resume('Explore');
        (this.scene.get('Explore') as ExploreScene).leave();
      }, { w: 300, h: 34, size: 12, color: lose ? PAL.red : PAL.amber }));
    } else {
      // Story journal (M12.3), from the hub.
      this.menu.add(new Button(this, UI_W / 2, 318, 'JOURNAL', () => {
        this.scene.launch('Journal', { from: 'Pause' });
        this.scene.pause();
      }, { w: 300, h: 34, size: 12, color: PAL.magenta }));
      this.menu.add(new Button(this, UI_W / 2, 444, 'QUIT TO TITLE', () => {
        this.scene.stop();
        this.scene.stop(this.from);
        this.scene.start('Title');
      }, { w: 300, h: 34, size: 12, color: PAL.amber }));
    }
    this.menu.onCancel = () => this.resume();
    const onResume = () => this.controls.poll();
    this.events.on('resume', onResume);
    this.events.once('shutdown', () => this.events.off('resume', onResume));
  }

  private resume() {
    this.scene.stop();
    this.scene.resume(this.from);
  }

  update(): void {
    const f = this.controls.poll();
    if (f.pause) { this.resume(); return; }
    this.menu.handle(f);
  }
}
