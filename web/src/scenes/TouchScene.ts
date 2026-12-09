import Phaser from 'phaser';
import { TouchInput, type TouchButton } from '../input/controls';
import { Game } from '../state/game';
import { HEX, PAL } from '../gfx/palette';
import { FONT_HEAD, UI_H, UI_W } from '../ui/kit';

interface Btn { id: TouchButton; x: number; y: number; r: number; label: string; color: string; huntOnly: boolean; show?: () => boolean }

/**
 * Always-on overlay that draws a virtual stick (lower-left) and action buttons
 * (lower-right) when touch controls are enabled and a world scene is active.
 */
export class TouchScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private labels: Phaser.GameObjects.Text[] = [];
  private stick = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };
  private btnPointers = new Map<number, TouchButton>();
  private buttons: Btn[] = [
    { id: 'attack', x: UI_W - 92, y: UI_H - 96, r: 54, label: 'ATK', color: PAL.cyan, huntOnly: true },
    { id: 'dodge', x: UI_W - 210, y: UI_H - 62, r: 40, label: 'DGE', color: PAL.lime, huntOnly: true },
    { id: 'interact', x: UI_W - 196, y: UI_H - 170, r: 36, label: 'USE', color: PAL.amber, huntOnly: false },
    { id: 'item', x: UI_W - 74, y: UI_H - 210, r: 32, label: 'MED', color: '#5cff9d', huntOnly: true },
    { id: 'skill', x: UI_W - 300, y: UI_H - 112, r: 34, label: 'SKL', color: PAL.magenta, huntOnly: true },
    // Only on a hunt with traps carried (M11.1).
    { id: 'trap', x: UI_W - 300, y: UI_H - 206, r: 30, label: 'TRP', color: PAL.violet, huntOnly: true,
      show: () => this.scene.isActive('Hunt') && Object.values(Game.supplies.traps).some((n) => n > 0) },
    { id: 'pause', x: UI_W - 40, y: 300, r: 24, label: 'II', color: PAL.paper, huntOnly: false },
  ];

  constructor() { super({ key: 'Touch', active: false }); }

  create(): void {
    this.g = this.add.graphics();
    this.input.addPointer(3);
    for (const b of this.buttons) {
      this.labels.push(this.add.text(b.x, b.y, b.label, { fontFamily: FONT_HEAD, fontSize: '12px', color: b.color }).setOrigin(0.5));
    }
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.down(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.moveP(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.up(p));
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.up(p));
  }

  private active(): boolean {
    return Game.touchEnabled() && this.registry.get('touchMode') === 'play';
  }

  private huntMode(): boolean {
    return this.scene.isActive('Hunt') || this.scene.isActive('Explore');
  }

  private visibleButtons(): Btn[] {
    const hunt = this.huntMode();
    return this.buttons.filter((b) => (hunt || !b.huntOnly) && (!b.show || b.show()));
  }

  private down(p: Phaser.Input.Pointer) {
    if (!this.active()) return;
    for (const b of this.visibleButtons()) {
      if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 8) {
        this.btnPointers.set(p.id, b.id);
        TouchInput.held[b.id] = true;
        TouchInput.pressed[b.id] = true;
        return;
      }
    }
    if (p.x < UI_W * 0.45 && this.stick.id < 0) {
      this.stick = { id: p.id, ox: p.x, oy: p.y, x: p.x, y: p.y };
    }
  }

  private moveP(p: Phaser.Input.Pointer) {
    if (p.id !== this.stick.id) return;
    this.stick.x = p.x; this.stick.y = p.y;
    const dx = p.x - this.stick.ox, dy = p.y - this.stick.oy;
    const len = Math.hypot(dx, dy);
    const max = 56;
    if (len < 8) { TouchInput.moveX = 0; TouchInput.moveY = 0; return; }
    const k = Math.min(1, len / max);
    TouchInput.moveX = (dx / len) * k;
    TouchInput.moveY = (dy / len) * k;
  }

  private up(p: Phaser.Input.Pointer) {
    const b = this.btnPointers.get(p.id);
    if (b) { TouchInput.held[b] = false; this.btnPointers.delete(p.id); }
    if (p.id === this.stick.id) {
      this.stick.id = -1;
      TouchInput.moveX = 0; TouchInput.moveY = 0;
    }
  }

  update(): void {
    this.scene.bringToTop();
    const g = this.g.clear();
    const on = this.active();
    const vis = new Set(this.visibleButtons().map((b) => b.id));
    this.labels.forEach((l, i) => l.setVisible(on && vis.has(this.buttons[i].id)));
    if (!on) {
      if (this.stick.id >= 0) { this.stick.id = -1; TouchInput.moveX = TouchInput.moveY = 0; }
      return;
    }
    // Stick
    const sx = this.stick.id >= 0 ? this.stick.ox : 130, sy = this.stick.id >= 0 ? this.stick.oy : UI_H - 120;
    g.fillStyle(0x000000, 0.25).fillCircle(sx, sy, 64);
    g.lineStyle(2, HEX(PAL.cyan), 0.4).strokeCircle(sx, sy, 64);
    const kx = sx + TouchInput.moveX * 56, ky = sy + TouchInput.moveY * 56;
    g.fillStyle(HEX(PAL.cyan), 0.35).fillCircle(kx, ky, 26);
    // Buttons
    for (const b of this.buttons) {
      if (!vis.has(b.id)) continue;
      const held = TouchInput.held[b.id];
      g.fillStyle(HEX(b.color), held ? 0.4 : 0.12).fillCircle(b.x, b.y, b.r);
      g.lineStyle(2, HEX(b.color), held ? 1 : 0.6).strokeCircle(b.x, b.y, b.r);
    }
  }
}
