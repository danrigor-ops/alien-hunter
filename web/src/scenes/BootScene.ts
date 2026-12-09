import Phaser from 'phaser';
import { generateTextures } from '../gfx/textures';
import { Game } from '../state/game';
import { unlockAudio } from '../audio/sfx';
import { FONT_HEAD } from '../ui/kit';
import hexAtlas from '../assets/hexstalker/hexstalker-atlas.png?inline';
import hexAtlasData from '../assets/hexstalker/hexstalker-atlas.json';
import hexScythe from '../assets/hexstalker/hexstalker-scythe.png?inline';
import hunterSheet from '../assets/hunter/hunter-sheet.png?inline';
import { HUNTER_ART_CELL, HUNTER_ART_KEY } from '../gfx/art/hunterArt';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload(): void {
    // Dennis's Hexstalker and hunter frames (final art), inlined so the build stays one file.
    this.load.atlas('hx-art', hexAtlas, hexAtlasData);
    this.load.image('hx-scythe', hexScythe);
    this.load.spritesheet(HUNTER_ART_KEY, hunterSheet, { frameWidth: HUNTER_ART_CELL.w, frameHeight: HUNTER_ART_CELL.h });
  }

  create(): void {
    this.add.text(480, 270, 'LOADING...', { fontFamily: 'monospace', fontSize: '16px', color: '#3ff0ff' }).setOrigin(0.5);
    const fonts = Promise.all([
      document.fonts.load('16px "Press Start 2P"'),
      document.fonts.load('22px VT323'),
    ]).catch(() => undefined);
    const timeout = new Promise((r) => setTimeout(r, 2500));
    Promise.race([fonts, timeout]).then(() => this.ready());
  }

  private ready(): void {
    Game.init();
    generateTextures(this);
    const markTouch = () => { Game.touchDetected = true; };
    window.addEventListener('touchstart', markTouch, { once: true, passive: true });
    if (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches) Game.touchDetected = true;
    // Browsers only allow audio after a user gesture.
    this.input.on('pointerdown', unlockAudio);
    this.input.keyboard?.on('keydown', unlockAudio);
    // Warm up the heading font so the first menu doesn't flash a fallback.
    this.add.text(-100, -100, 'A', { fontFamily: FONT_HEAD }).destroy();
    this.scene.launch('Touch');
    this.scene.start('Title');
  }
}
