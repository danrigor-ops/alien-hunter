import Phaser from 'phaser';

/** Shared state written by the on-screen touch controls. */
export const TouchInput = {
  moveX: 0,
  moveY: 0,
  held: { attack: false, dodge: false, interact: false, item: false, pause: false, skill: false, trap: false },
  /** Presses not yet consumed by gameplay. */
  pressed: { attack: false, dodge: false, interact: false, item: false, pause: false, skill: false, trap: false },
};
export type TouchButton = keyof typeof TouchInput.held;

export interface InputFrame {
  moveX: number;
  moveY: number;
  attack: boolean;
  dodge: boolean;
  /** Weapon class skill. */
  skill: boolean;
  interact: boolean;
  item: boolean;
  /** Lay a capture trap (M11.1). */
  trap: boolean;
  pause: boolean;
  // Menu navigation
  up: boolean; down: boolean; left: boolean; right: boolean;
  confirm: boolean; cancel: boolean;
  tabNext: boolean; tabPrev: boolean;
}

const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

/** Merges keyboard, gamepad and touch into one per-frame snapshot. */
export class Controls {
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private prevPad: boolean[] = [];
  private prevStick = { x: 0, y: 0 };

  constructor(private scene: Phaser.Scene) {
    const kb = scene.input.keyboard;
    if (kb) {
      const names = ['W', 'A', 'S', 'D', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'J', 'K', 'L', 'E', 'Q', 'F', 'SPACE',
        'SHIFT', 'ENTER', 'ESC', 'P', 'TAB', 'BACKSPACE', 'X', 'Z', 'C', 'V', 'T', 'R'];
      for (const n of names) this.keys[n] = kb.addKey(n, true, false);
    }
  }

  private jd(...names: string[]): boolean {
    return names.some((n) => this.keys[n] && Phaser.Input.Keyboard.JustDown(this.keys[n]));
  }
  private down(...names: string[]): boolean {
    return names.some((n) => this.keys[n]?.isDown);
  }

  poll(): InputFrame {
    let mx = (this.down('D', 'RIGHT') ? 1 : 0) - (this.down('A', 'LEFT') ? 1 : 0);
    let my = (this.down('S', 'DOWN') ? 1 : 0) - (this.down('W', 'UP') ? 1 : 0);
    const f: InputFrame = {
      moveX: 0, moveY: 0,
      attack: this.jd('J', 'SPACE', 'Z'),
      dodge: this.jd('K', 'SHIFT', 'X'),
      skill: this.jd('L', 'V'),
      interact: this.jd('E', 'F'),
      item: this.jd('Q', 'C'),
      trap: this.jd('T', 'R'),
      pause: this.jd('ESC', 'P'),
      up: this.jd('W', 'UP'), down: this.jd('S', 'DOWN'), left: this.jd('A', 'LEFT'), right: this.jd('D', 'RIGHT'),
      confirm: this.jd('ENTER', 'SPACE', 'J', 'E'), cancel: this.jd('ESC', 'BACKSPACE', 'K'),
      tabNext: this.jd('TAB', 'L'), tabPrev: false,
    };

    // Gamepad
    const pad = this.scene.input.gamepad?.pad1;
    if (pad) {
      const b = pad.buttons.map((x) => x.pressed);
      const jp = (i: number) => !!b[i] && !this.prevPad[i];
      const sx = Math.abs(pad.leftStick.x) > 0.25 ? pad.leftStick.x : 0;
      const sy = Math.abs(pad.leftStick.y) > 0.25 ? pad.leftStick.y : 0;
      if (sx || sy) { mx = sx; my = sy; }
      if (b[PAD.LEFT]) mx = -1; if (b[PAD.RIGHT]) mx = 1; if (b[PAD.UP]) my = -1; if (b[PAD.DOWN]) my = 1;
      f.attack ||= jp(PAD.A);
      f.dodge ||= jp(PAD.B);
      f.skill ||= jp(PAD.RB);
      f.interact ||= jp(PAD.X);
      f.item ||= jp(PAD.Y);
      f.trap ||= jp(PAD.LB);
      f.pause ||= jp(PAD.START);
      f.confirm ||= jp(PAD.A);
      f.cancel ||= jp(PAD.B);
      f.tabNext ||= jp(PAD.RB);
      f.tabPrev ||= jp(PAD.LB);
      const stickUp = sy < -0.6 && this.prevStick.y >= -0.6, stickDown = sy > 0.6 && this.prevStick.y <= 0.6;
      const stickL = sx < -0.6 && this.prevStick.x >= -0.6, stickR = sx > 0.6 && this.prevStick.x <= 0.6;
      f.up ||= jp(PAD.UP) || stickUp; f.down ||= jp(PAD.DOWN) || stickDown;
      f.left ||= jp(PAD.LEFT) || stickL; f.right ||= jp(PAD.RIGHT) || stickR;
      this.prevPad = b;
      this.prevStick = { x: sx, y: sy };
    }

    // Touch
    if (TouchInput.moveX || TouchInput.moveY) { mx = TouchInput.moveX; my = TouchInput.moveY; }
    const p = TouchInput.pressed;
    f.attack ||= p.attack; f.dodge ||= p.dodge; f.interact ||= p.interact; f.item ||= p.item; f.pause ||= p.pause;
    f.skill ||= p.skill; f.trap ||= p.trap;
    p.attack = p.dodge = p.interact = p.item = p.pause = p.skill = p.trap = false;

    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    f.moveX = mx; f.moveY = my;
    return f;
  }
}
