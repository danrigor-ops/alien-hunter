import Phaser from 'phaser';
import type { AlienMoveDef } from '../data/aliens';
import { IM_H, IM_LEGS, IM_MANDIBLES, IM_ORIGIN, IM_RAM, IM_SHELL, IM_W } from '../gfx/art/ironmaw';
import { HEX, PAL } from '../gfx/palette';
import { play } from '../audio/sfx';
import type { HitOutcome } from '../systems/alienState';
import { AlienBase, type Motion, type Region } from './AlienBase';
import type { Hunter } from './Hunter';
import { burst, ring, shake } from './fx';

const CRUSH_R = 62;
const CRUSH_HALF = 0.55;
const STOMP_R = 72;
const CHARGE_LEN = 220;
const CHARGE_HALF_WIDTH = 20;
const ROLL_SPEED = 150;
const ROLL_TURN = 1.6;
const ROLL_HIT_R = 24;
const SCRAP_R = 20;
const SCRAP_FLIGHT_MS = 560;
/** Body hits while the Siege Shell holds. */
export const IRON_ARMOR_MULT = 0.5;
/** A charge into a wall stuns it this long. */
export const IRON_DAZE_MS = 1800;

interface Scrap { img: Phaser.GameObjects.Image; fx: number; fy: number; tx: number; ty: number; ms: number }

/**
 * Ironmaw (Ch3.2): a siege organism. Its body is armored (half damage) until the Siege Shell
 * breaks. Siege Charge runs a long line that tracks then locks, and a charge that ends in a wall
 * leaves it dazed. Shell Roll curls it up and homes on the hunter, Quake Stomp is a ring round it,
 * Scrap Spit lobs scrap onto marked circles, and up close it crushes with its mandibles.
 */
export class Ironmaw extends AlienBase {
  private bodyImg!: Phaser.GameObjects.Image;
  private mandibles!: Phaser.GameObjects.Image;
  private ram!: Phaser.GameObjects.Image;
  private legs!: Phaser.GameObjects.Image;
  private shell!: Phaser.GameObjects.Image;
  private ball: Phaser.GameObjects.Image | null = null;
  private scraps: Scrap[] = [];
  private marks: { x: number; y: number }[] = [];
  private rolling = false;
  private chargeCd = 2500;
  /** Set when the last charge ended in a wall (for tests). */
  private wallHits = 0;

  protected revealDist = 110;
  protected revealMs = 1300;
  protected staggerMs = 1200;
  protected enragedSpeedMul = 1.2;

  protected buildSprites() {
    this.bodyImg = this.scene.add.image(0, 0, 'im-body-0').setOrigin(IM_ORIGIN.x / IM_W, IM_ORIGIN.y / IM_H);
    this.legs = this.scene.add.image(IM_LEGS.x, IM_LEGS.y, 'im-legs');
    this.shell = this.scene.add.image(IM_SHELL.x, IM_SHELL.y, 'im-shell');
    this.ram = this.scene.add.image(IM_RAM.x, IM_RAM.y, 'im-ram');
    this.mandibles = this.scene.add.image(IM_MANDIBLES.x, IM_MANDIBLES.y, 'im-mandibles-0');
    return [this.bodyImg, this.legs, this.shell, this.ram, this.mandibles];
  }

  protected sprites() { return [this.bodyImg, this.legs, this.shell, this.ram, this.mandibles]; }

  protected flashTargets(id: string) {
    if (id === 'mandibles') return [this.mandibles];
    if (id === 'ram') return [this.ram];
    if (id === 'legs') return [this.legs];
    if (id === 'shell' || id === 'core') return [this.shell];
    return [];
  }

  protected warnAt() { return { x: this.x, y: this.y - 74 }; }

  /** True while the Siege Shell holds and body hits glance off. */
  get armored() { return !this.state.parts.shell.broken; }
  /** Curled up and rolling (for tests). */
  get curled() { return this.rolling; }
  /** How many charges have ended in a wall (for tests). */
  get wallImpacts() { return this.wallHits; }

  receiveHit(swingId: number, region: Region, base: number, partMult: number): HitOutcome {
    // Armored: body hits glance off for half while the shell holds; curled up, it is all shell.
    if (region.id === 'body' && this.armored) base *= this.rolling ? IRON_ARMOR_MULT * 0.5 : IRON_ARMOR_MULT;
    return super.receiveHit(swingId, region, base, partMult);
  }

  protected moveOptions(dist: number): [AlienMoveDef, number][] {
    const m = this.def.moves;
    const out: [AlienMoveDef, number][] = [];
    if (dist < 72) out.push([m.crush, 4]);
    if (dist < 70) out.push([m.stomp, 2]);
    if (dist > 100 && dist < 300 && this.chargeCd <= 0) out.push([m.charge, this.enraged ? 4 : 3]);
    if (dist > 80 && dist < 240) out.push([m.roll, 2]);
    if (dist > 80 && dist < 260) out.push([m.spit, 3]);
    return out;
  }

  protected onTelegraphStart(mv: AlienMoveDef, hunter: Hunter) {
    if (mv.id === 'spit') {
      const n = this.enraged ? 5 : 3;
      this.marks = [{ x: hunter.x, y: hunter.y }];
      for (let i = 1; i < n; i++) {
        const a = this.rng() * Math.PI * 2, r = 36 + this.rng() * 44;
        this.marks.push({ x: hunter.x + Math.cos(a) * r, y: hunter.y + Math.sin(a) * r * 0.7 });
      }
    }
  }

  protected drawTelegraph(mv: AlienMoveDef, k: number, hunter: Hunter) {
    const g = this.tele.clear();
    const red = HEX(PAL.red), amber = HEX(PAL.amber);
    const ox = this.x, oy = this.y;
    if (mv.id === 'crush') {
      this.aim = Math.atan2(hunter.y - oy, hunter.x - ox);
      this.wedgeTelegraph(CRUSH_R, CRUSH_HALF, k);
      if (!this.state.parts.mandibles.broken) this.mandibles.setTexture(`im-mandibles-${Math.min(2, Math.floor(k * 3))}`);
    } else if (mv.id === 'stomp') {
      g.fillStyle(red, 0.08 + 0.2 * k).fillEllipse(ox, oy, STOMP_R * 2 * k, STOMP_R * 1.1 * k);
      g.lineStyle(1, amber, 0.9).strokeEllipse(ox, oy, STOMP_R * 2, STOMP_R * 1.1);
      this.lift = 8 * Math.sin(k * Math.PI / 2);
    } else if (mv.id === 'charge') {
      if (k < 0.7) {
        const want = Math.atan2(hunter.y - oy, hunter.x - ox);
        this.aim += Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(want - this.aim), -0.035, 0.035);
      }
      const len = this.chargeLen();
      const ex = ox + Math.cos(this.aim) * len, ey = oy + Math.sin(this.aim) * len;
      g.lineStyle(CHARGE_HALF_WIDTH * 2, red, 0.1 + 0.15 * k).lineBetween(ox, oy, ex, ey);
      g.lineStyle(1, k < 0.7 ? amber : 0xffffff, 0.9).lineBetween(ox, oy, ex, ey);
      // Pawing the ground.
      if (Math.floor(this.aiMs / 120) % 2 === 0) burst(this.scene, this.x - 20 * this.facing, this.y - 2, '#7a6050', 2, 40);
    } else if (mv.id === 'roll') {
      this.container.setScale(this.facing * (1 - 0.2 * k), 1 - 0.3 * k);
      g.lineStyle(1, amber, 0.5 + 0.4 * k).strokeEllipse(ox, oy, ROLL_HIT_R * 2.4, ROLL_HIT_R * 1.3);
    } else if (mv.id === 'spit') {
      for (const s of this.marks) {
        g.fillStyle(red, 0.08 + 0.22 * k).fillEllipse(s.x, s.y, SCRAP_R * 2 * k, SCRAP_R * 1.1 * k);
        g.lineStyle(1, amber, 0.9).strokeEllipse(s.x, s.y, SCRAP_R * 2, SCRAP_R * 1.1);
      }
      if (!this.state.parts.mandibles.broken) this.mandibles.setTexture(`im-mandibles-${Math.min(2, Math.floor(k * 3))}`);
    }
  }

  private chargeLen() { return CHARGE_LEN * (this.enraged ? 1.2 : 1); }

  protected onActiveStart(mv: AlienMoveDef, hunter: Hunter) {
    this.container.setScale(this.facing, 1);
    if (mv.id === 'crush') play('slash');
    if (mv.id === 'charge') { play('roar'); this.chargeCd = this.enraged ? 4000 : 6000; }
    if (mv.id === 'stomp') { this.lift = 0; play('break'); shake(this.scene, 300, 0.009); ring(this.scene, this.x, this.y, PAL.amber, STOMP_R, 320); }
    if (mv.id === 'roll') {
      play('dodge');
      this.rolling = true;
      this.tele.clear();
      this.aim = Math.atan2(hunter.y - this.y, hunter.x - this.x);
      this.ball ??= this.scene.add.image(this.x, this.y, 'im-ball-0').setOrigin(0.5, 1);
      this.ball.setVisible(true).setPosition(this.x, this.y + 2);
      for (const sp of this.sprites()) sp.setVisible(false);
    }
    if (mv.id === 'spit') {
      play('pulse');
      const mx = this.x + IM_MANDIBLES.x * this.facing, my = this.y - 16;
      for (const s of this.marks) {
        const img = this.scene.add.image(mx, my, 'im-scrap').setDepth(my + 30);
        this.scraps.push({ img, fx: mx, fy: my, tx: s.x, ty: s.y, ms: 0 });
      }
      this.marks = [];
    }
  }

  protected activeStep(mv: AlienMoveDef, k: number, hunter: Hunter, ms: number): Motion {
    const pb = this.body.body as Phaser.Physics.Arcade.Body;
    if (mv.id === 'crush') {
      if (k > 0.3 && this.inWedge(hunter, CRUSH_R, CRUSH_HALF)) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      return { vx: Math.cos(this.aim) * 50 * (1 - k), vy: Math.sin(this.aim) * 50 * (1 - k), walking: false };
    }
    if (mv.id === 'stomp') {
      if (Math.hypot(hunter.x - this.x, (hunter.y - this.y) / 0.55) < STOMP_R) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
    } else if (mv.id === 'charge') {
      // A charge that runs into a wall stops dead and leaves it dazed.
      if (k > 0.12 && (pb.blocked.left || pb.blocked.right || pb.blocked.up || pb.blocked.down)) {
        this.wallHits++;
        play('break');
        shake(this.scene, 450, 0.012);
        burst(this.scene, this.x + Math.cos(this.aim) * 30, this.y - 16, '#c8ccd8', 22, 150);
        this.onActiveEnd(mv);
        this.daze(IRON_DAZE_MS);
        return { vx: 0, vy: 0, walking: false };
      }
      if (!this.hitDone && Math.hypot(hunter.x - this.x, hunter.y - this.y) < CHARGE_HALF_WIDTH + 14) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      if (Math.floor(this.aiMs / 60) % 2 === 0) burst(this.scene, this.x - Math.cos(this.aim) * 24, this.y - 2, '#7a6050', 2, 40);
      const v = this.chargeLen() / (mv.activeMs / 1000);
      return { vx: Math.cos(this.aim) * v, vy: Math.sin(this.aim) * v, walking: true };
    } else if (mv.id === 'roll') {
      // Homes on the hunter with a limited turn, so a late sidestep beats it.
      const want = Math.atan2(hunter.y - this.y, hunter.x - this.x);
      this.aim += Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(want - this.aim), -ROLL_TURN * ms / 1000, ROLL_TURN * ms / 1000);
      const f = Math.floor(this.aiMs / 70) % 4;
      this.ball?.setPosition(this.x, this.y + 2).setDepth(this.y).setTexture(`im-ball-${this.enraged ? 'rage-' : ''}${f}`);
      if (!this.hitDone && Math.hypot(hunter.x - this.x, hunter.y - this.y) < ROLL_HIT_R + 10) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      if (Math.floor(this.aiMs / 80) % 2 === 0) burst(this.scene, this.x, this.y - 2, '#7a6050', 1, 40);
      const sp = ROLL_SPEED * (this.enraged ? 1.15 : 1);
      return { vx: Math.cos(this.aim) * sp, vy: Math.sin(this.aim) * sp, walking: false };
    }
    return { vx: 0, vy: 0, walking: false };
  }

  private uncurl() {
    this.rolling = false;
    this.ball?.setVisible(false);
    for (const sp of this.sprites()) sp.setVisible(true);
    this.container.setScale(this.facing, 1);
  }

  protected onActiveEnd(mv: AlienMoveDef) {
    if (mv.id === 'roll') this.uncurl();
    if (mv.id === 'stomp') this.lift = 0;
    if ((mv.id === 'crush' || mv.id === 'spit') && !this.state.parts.mandibles.broken) this.mandibles.setTexture('im-mandibles-0');
  }

  protected tick(ms: number, hunter: Hunter) {
    this.chargeCd = Math.max(0, this.chargeCd - ms);
    // A roll cut short (stagger, trap, area change) uncurls it.
    if (this.rolling && !(this.ai === 'active' && this.move?.id === 'roll')) this.uncurl();
    if (!(this.move?.id === 'stomp' && this.ai === 'telegraph') && this.lift > 0) this.lift = Math.max(0, this.lift - ms * 0.1);

    this.scraps = this.scraps.filter((b) => {
      b.ms += ms;
      const t = Math.min(1, b.ms / SCRAP_FLIGHT_MS);
      const x = b.fx + (b.tx - b.fx) * t, y = b.fy + (b.ty - b.fy) * t - Math.sin(t * Math.PI) * 54;
      b.img.setPosition(x, y).setDepth(y + 30).setRotation(t * 6);
      if (t < 1) return true;
      b.img.destroy();
      burst(this.scene, b.tx, b.ty - 4, '#c8ccd8', 10, 90);
      ring(this.scene, b.tx, b.ty, PAL.amber, SCRAP_R, 240);
      if (Math.hypot(hunter.x - b.tx, (hunter.y - b.ty) / 0.55) < SCRAP_R)
        this.hurtBy(hunter, this.def.moves.spit.damage, b.tx, b.ty, this.hunterDefense, this.onHurt);
      return false;
    });
  }

  protected showPartBroken(id: string) {
    const part = this.def.parts.find((p) => p.id === id)!;
    burst(this.scene, this.x + part.region.x * this.facing, this.y + part.region.y - this.lift, '#c8ccd8', 22, 150);
    if (id === 'mandibles') this.mandibles.setTexture('im-mandibles-broken');
    if (id === 'ram') this.ram.setTexture('im-ram-broken');
    if (id === 'legs') this.legs.setTexture('im-legs-broken');
    if (id === 'shell') {
      this.shell.setTexture(this.enraged ? 'im-shell-broken-rage' : 'im-shell-broken');
      shake(this.scene, 300, 0.008);
    }
  }

  protected onEnraged() {
    this.shell.setTexture(this.state.parts.shell.broken ? 'im-shell-broken-rage' : 'im-shell');
  }

  protected animate(walking: boolean) {
    const f = walking ? Math.floor(this.walkMs / 220) % 2 : 0;
    this.bodyImg.setTexture(`im-body-${this.enraged ? 'rage-' : ''}${f}`);
    const busy = this.ai === 'telegraph' || this.ai === 'active';
    if (!this.state.parts.mandibles.broken && !busy) this.mandibles.setTexture('im-mandibles-0');
  }

  protected onPark(): void {
    if (this.rolling) this.uncurl();
    this.lift = 0;
    this.marks = [];
    for (const b of this.scraps) b.img.destroy();
    this.scraps = [];
  }

  destroy(): void {
    for (const b of this.scraps) b.img.destroy();
    this.ball?.destroy();
    super.destroy();
  }
}
