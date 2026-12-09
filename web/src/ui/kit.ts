import Phaser from 'phaser';
import { Game } from '../state/game';
import { PAL, HEX } from '../gfx/palette';
import { play } from '../audio/sfx';
import type { InputFrame } from '../input/controls';

/** UI is laid out on the full 960x540 canvas so text stays crisp. */
export const UI_W = 960;
export const UI_H = 540;
export const FONT_HEAD = '"Press Start 2P", monospace';
export const FONT_BODY = 'VT323, monospace';

export interface TextOpts {
  size?: number;
  color?: string;
  head?: boolean;
  align?: 'left' | 'center' | 'right';
  wrap?: number;
  stroke?: string;
  shadow?: string;
  lineSpacing?: number;
}

/** Scales reading text up when the Large text option is on. */
export function readSize(n: number): number {
  return Game.options.largeText ? Math.round(n * 1.25) : n;
}

export function text(scene: Phaser.Scene, x: number, y: number, str: string, o: TextOpts = {}): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, str, {
    fontFamily: o.head ? FONT_HEAD : FONT_BODY,
    fontSize: `${o.size ?? (o.head ? 16 : 22)}px`,
    color: o.color ?? PAL.paper,
    align: o.align ?? 'left',
    wordWrap: o.wrap ? { width: o.wrap, useAdvancedWrap: true } : undefined,
    stroke: o.stroke,
    strokeThickness: o.stroke ? 4 : 0,
    lineSpacing: o.lineSpacing ?? 0,
  });
  if (o.shadow) t.setShadow(3, 3, o.shadow, 0, false, true);
  if (o.align === 'center') t.setOrigin(0.5, 0);
  if (o.align === 'right') t.setOrigin(1, 0);
  return t;
}

/** Dark translucent panel with a neon border and corner ticks. */
export function panel(
  scene: Phaser.Scene, x: number, y: number, w: number, h: number,
  border: string = PAL.cyan, fillAlpha = 0.9,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(HEX(PAL.ink), fillAlpha).fillRect(x, y, w, h);
  g.lineStyle(2, HEX(border), 0.55).strokeRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle(HEX(border), 1);
  const c = 10;
  g.fillRect(x, y, c, 3).fillRect(x, y, 3, c);
  g.fillRect(x + w - c, y, c, 3).fillRect(x + w - 3, y, 3, c);
  g.fillRect(x, y + h - 3, c, 3).fillRect(x, y + h - c, 3, c);
  g.fillRect(x + w - c, y + h - 3, c, 3).fillRect(x + w - 3, y + h - c, 3, c);
  return g;
}

export function bar(
  g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number,
  frac: number, color: string, back = '#1a1830', ghost?: number,
): void {
  g.fillStyle(HEX(PAL.outline), 1).fillRect(x - 2, y - 2, w + 4, h + 4);
  g.fillStyle(HEX(back), 1).fillRect(x, y, w, h);
  if (ghost !== undefined && ghost > frac) g.fillStyle(0xffffff, 0.5).fillRect(x, y, Math.round(w * ghost), h);
  g.fillStyle(HEX(color), 1).fillRect(x, y, Math.round(w * Phaser.Math.Clamp(frac, 0, 1)), h);
  g.fillStyle(0xffffff, 0.25).fillRect(x, y, Math.round(w * Phaser.Math.Clamp(frac, 0, 1)), Math.max(1, Math.floor(h / 4)));
}

export interface ButtonOpts {
  w?: number;
  h?: number;
  color?: string;
  size?: number;
  head?: boolean;
  align?: 'left' | 'center';
}

export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  readonly label: Phaser.GameObjects.Text;
  focused = false;
  enabled = true;
  readonly w: number;
  readonly h: number;
  private color: string;
  onFocus?: () => void;
  /** Runs before onFocus; a scroll list uses it to bring the button into view. */
  onReveal?: () => void;
  /** Part of a scroll list: may be hidden off-window but still reachable by keys. */
  listed = false;
  /** A click or tap only selects the button; keys still activate it. */
  tapSelects = false;
  /** True while the pointer is dragging a scroll list, so the release is not a tap. */
  suppressTap?: () => boolean;

  constructor(scene: Phaser.Scene, x: number, y: number, str: string, public onClick: () => void, o: ButtonOpts = {}) {
    super(scene, x, y);
    this.w = o.w ?? 240;
    this.h = o.h ?? 40;
    this.color = o.color ?? PAL.cyan;
    this.bg = scene.add.graphics();
    const align = o.align ?? 'center';
    this.label = text(scene, align === 'center' ? 0 : -this.w / 2 + 14, 0, str, {
      head: o.head ?? true, size: o.size ?? 14, color: PAL.paper,
    }).setOrigin(align === 'center' ? 0.5 : 0, 0.5);
    this.add([this.bg, this.label]);
    this.setSize(this.w, this.h);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerover', () => { if (this.menu && !this.tapSelects) this.menu.focus(this); });
    this.on('pointerup', () => {
      if (this.suppressTap?.()) return;
      if (this.tapSelects) { if (this.visible) this.menu?.focus(this); return; }
      this.activate();
    });
    scene.add.existing(this);
    this.redraw();
  }

  menu?: Menu;

  setText(s: string): this { this.label.setText(s); return this; }

  setEnabled(v: boolean): this { this.enabled = v; this.redraw(); return this; }

  setFocused(v: boolean): this { this.focused = v; this.redraw(); return this; }

  setColor(c: string): this { this.color = c; this.redraw(); return this; }

  activate(): void {
    if (!this.visible) return;
    if (!this.enabled) { play('denied'); return; }
    play('ui');
    this.onClick();
  }

  redraw(): void {
    const g = this.bg;
    const { w, h } = this;
    const col = HEX(this.enabled ? this.color : PAL.steel);
    g.clear();
    g.fillStyle(this.focused ? col : HEX(PAL.ink), this.focused ? 0.28 : 0.85).fillRect(-w / 2, -h / 2, w, h);
    g.lineStyle(2, col, this.focused ? 1 : 0.5).strokeRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2);
    if (this.focused) {
      g.fillStyle(col, 1).fillTriangle(-w / 2 - 12, -6, -w / 2 - 12, 6, -w / 2 - 4, 0);
      g.fillTriangle(w / 2 + 12, -6, w / 2 + 12, 6, w / 2 + 4, 0);
    }
    this.label.setColor(this.enabled ? (this.focused ? '#ffffff' : PAL.paper) : '#5a5f80');
  }
}

/** Keyboard/gamepad focus list for a set of buttons. Mouse and touch click directly. */
export class Menu {
  items: Button[] = [];
  index = 0;
  onCancel?: () => void;
  /** Called on left/right; return true if handled. */
  onHorizontal?: (dir: -1 | 1) => boolean;
  active = true;

  constructor(items: Button[] = []) {
    for (const b of items) this.add(b);
  }

  add(b: Button): Button {
    b.menu = this;
    this.items.push(b);
    if (this.items.length === 1) b.setFocused(true);
    return b;
  }

  clear(): void {
    for (const b of this.items) b.destroy();
    this.items = [];
    this.index = 0;
  }

  focus(b: Button): void {
    const i = this.items.indexOf(b);
    if (i < 0 || i === this.index) return;
    this.items[this.index]?.setFocused(false);
    this.index = i;
    b.onReveal?.();
    b.setFocused(true);
    b.onFocus?.();
  }

  focusIndex(i: number): void {
    const b = this.items[Phaser.Math.Clamp(i, 0, this.items.length - 1)];
    if (b) this.focus(b);
  }

  move(d: number): void {
    if (this.items.length === 0) return;
    let i = this.index;
    for (let n = 0; n < this.items.length; n++) {
      i = (i + d + this.items.length) % this.items.length;
      if (this.items[i].visible || this.items[i].listed) break;
    }
    if (i !== this.index) play('ui');
    this.focusIndex(i);
  }

  handle(f: InputFrame): void {
    if (!this.active) return;
    if (f.up) this.move(-1);
    if (f.down) this.move(1);
    if (f.left && this.onHorizontal) this.onHorizontal(-1);
    if (f.right && this.onHorizontal) this.onHorizontal(1);
    if (f.confirm) this.items[this.index]?.activate();
    else if (f.cancel && this.onCancel) { play('uiBack'); this.onCancel(); }
  }
}

/**
 * A column of rows (buttons, or plain headings) that shows only `rows` at a time.
 * Focusing a button scrolls it into view; the arrows and the mouse wheel scroll too.
 */
export class ScrollList {
  private entries: (Button | Phaser.GameObjects.Text)[] = [];
  private top = 0;
  private upArrow: Phaser.GameObjects.Triangle;
  private downArrow: Phaser.GameObjects.Triangle;
  private bar: Phaser.GameObjects.Graphics;
  /** Drag state: where the press started and the row offset then. */
  private drag?: { y: number; top: number; moved: boolean };
  private dragged = false;

  constructor(
    private scene: Phaser.Scene, private x: number, private y: number, private step: number, private rows: number,
    private container?: Phaser.GameObjects.Container, private w = 300,
  ) {
    const arrow = (yy: number, d: number) => {
      const t = scene.add.triangle(x, yy, 0, d > 0 ? 0 : 14, 28, d > 0 ? 0 : 14, 14, d > 0 ? 14 : 0, HEX(PAL.cyan))
        .setInteractive({ useHandCursor: true, hitArea: new Phaser.Geom.Rectangle(-16, -10, 60, 34), hitAreaCallback: Phaser.Geom.Rectangle.Contains });
      t.on('pointerup', () => this.scroll(d * (rows - 1)));
      this.container?.add(t);
      return t;
    };
    this.upArrow = arrow(y - step / 2 - 8, -1);
    this.downArrow = arrow(y + rows * step - step / 2 + 8, 1);
    this.bar = scene.add.graphics();
    this.container?.add(this.bar);
    scene.input.on('wheel', this.onWheel, this);
    // Drag (or swipe) anywhere over the list to scroll it.
    scene.input.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    scene.events.once('shutdown', () => this.detach());
  }

  private detach() {
    this.scene.input.off('wheel', this.onWheel, this);
    this.scene.input.off('pointerdown', this.onDown, this);
    this.scene.input.off('pointermove', this.onMove, this);
    this.scene.input.off('pointerup', this.onUp, this);
  }

  private inside(p: Phaser.Input.Pointer): boolean {
    return Math.abs(p.x - this.x) <= this.w / 2 && p.y >= this.y - this.step / 2 && p.y <= this.y + this.rows * this.step - this.step / 2;
  }

  private onDown = (p: Phaser.Input.Pointer) => {
    if (!this.upArrow.active) { this.detach(); return; }
    this.dragged = false;
    this.drag = this.inside(p) ? { y: p.y, top: this.top, moved: false } : undefined;
  };

  private onMove = (p: Phaser.Input.Pointer) => {
    if (!this.drag || !p.isDown) return;
    const dy = p.y - this.drag.y;
    if (!this.drag.moved && Math.abs(dy) < 10) return;
    this.drag.moved = true;
    this.dragged = true;
    const top = Phaser.Math.Clamp(this.drag.top - Math.round(dy / this.step), 0, this.maxTop);
    if (top !== this.top) { this.top = top; this.layout(); }
  };

  // Buttons hear pointerup before the scene does, so the drag flag is cleared a tick later.
  private onUp = () => { this.drag = undefined; if (this.dragged) this.scene.time.delayedCall(0, () => { this.dragged = false; }); };

  private get maxTop(): number { return Math.max(0, this.entries.length - this.rows); }

  private onWheel = (_p: unknown, _o: unknown, _dx: number, dy: number) => {
    // A rebuilt screen destroys the old list; drop its listener then.
    if (!this.upArrow.active) { this.scene.input.off('wheel', this.onWheel, this); return; }
    this.scroll(Math.sign(dy) * 2);
  };

  add<T extends Button | Phaser.GameObjects.Text>(e: T): T {
    const i = this.entries.length;
    this.entries.push(e);
    // Headings live with the screen's other content; buttons belong to the menu.
    if (!(e instanceof Button)) this.container?.add(e);
    if (e instanceof Button) {
      e.listed = true;
      e.suppressTap = () => this.dragged;
      e.onReveal = () => {
        if (i < this.top) this.top = Math.max(0, i - (i > 0 && !(this.entries[i - 1] instanceof Button) ? 1 : 0));
        else if (i >= this.top + this.rows) this.top = i - this.rows + 1;
        this.layout();
      };
    }
    this.layout();
    return e;
  }

  scroll(d: number): void {
    this.top = Phaser.Math.Clamp(this.top + d, 0, this.maxTop);
    this.layout();
  }

  private layout(): void {
    this.entries.forEach((e, i) => {
      const r = i - this.top;
      e.setVisible(r >= 0 && r < this.rows);
      e.y = this.y + r * this.step;
    });
    this.upArrow.setVisible(this.top > 0);
    this.downArrow.setVisible(this.top + this.rows < this.entries.length);
    // A thin bar beside the list shows where the window sits.
    const g = this.bar.clear();
    const n = this.entries.length;
    if (n > this.rows) {
      const bx = this.x + this.w / 2 - 2, by = this.y - this.step / 2 + 4, bh = this.rows * this.step - 8;
      g.fillStyle(HEX(PAL.steel), 0.35).fillRect(bx, by, 4, bh);
      g.fillStyle(HEX(PAL.cyan), 0.9).fillRect(bx, by + bh * (this.top / n), 4, Math.max(12, bh * (this.rows / n)));
    }
  }
}

export function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A thin top-to-bottom gradient backdrop for menu screens. */
export function backdrop(scene: Phaser.Scene, alpha = 0.82): Phaser.GameObjects.Rectangle {
  return scene.add.rectangle(0, 0, UI_W, UI_H, HEX(PAL.void), alpha).setOrigin(0).setInteractive();
}
