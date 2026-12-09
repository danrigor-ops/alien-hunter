import Phaser from 'phaser';
import type { AlienMoveDef } from '../data/aliens';
import { CORRODE_MS } from '../data/environment';
import { MB_H, MB_ORIGIN, MB_SACS, MB_SHELL, MB_THROAT, MB_W } from '../gfx/art/mirebelcher';
import { HEX, PAL } from '../gfx/palette';
import { play } from '../audio/sfx';
import { AlienBase, type Motion } from './AlienBase';
import type { Hunter } from './Hunter';
import { burst, ring, shake } from './fx';

const LASH_LEN = 72;
const LASH_HALF = 0.22;
const FLOP_R = 42;
const FLOP_HEIGHT = 22;
const SPRAY_LEN = 96;
const SPRAY_HALF = 0.45;
const GLOB_R = 20;
const GLOB_FLIGHT_MS = 520;
const ROLL_LEN = 160;
const ROLL_HALF_WIDTH = 16;
const PUDDLE_R = 20;
const PUDDLE_MS = 5000;
const PUDDLE_DAMAGE = 6;
const PUDDLE_HIT_EVERY_MS = 1100;

interface Glob { img: Phaser.GameObjects.Image; fx: number; fy: number; tx: number; ty: number; ms: number }
interface Puddle { x: number; y: number; r: number; ms: number }

/**
 * Mirebelcher (Ch2.2): squats at middle range. Acid Spray is a cone that corrodes,
 * Bile Mortar lobs globs onto marked circles that leave acid puddles, Shell Roll
 * barrels down a locked line, and up close it lashes its tongue or belly-flops.
 * Corroded hunters take more damage until it wears off (see CORRODE_MULT).
 */
export class Mirebelcher extends AlienBase {
  private bodyImg!: Phaser.GameObjects.Image;
  private sacs!: Phaser.GameObjects.Image;
  private throat!: Phaser.GameObjects.Image;
  private shell!: Phaser.GameObjects.Image;
  private marks: { x: number; y: number }[] = [];
  private globs: Glob[] = [];
  private puddles: Puddle[] = [];
  private puddleG: Phaser.GameObjects.Graphics | null = null;
  private puddleHitCd = 0;

  protected revealDist = 90;
  protected staggerMs = 1000;

  protected buildSprites() {
    this.bodyImg = this.scene.add.image(0, 0, 'mb-body-0').setOrigin(MB_ORIGIN.x / MB_W, MB_ORIGIN.y / MB_H);
    this.shell = this.scene.add.image(MB_SHELL.x, MB_SHELL.y, 'mb-shell');
    this.throat = this.scene.add.image(MB_THROAT.x, MB_THROAT.y, 'mb-throat-0');
    this.sacs = this.scene.add.image(MB_SACS.x, MB_SACS.y, 'mb-sacs-0');
    return [this.bodyImg, this.shell, this.throat, this.sacs];
  }

  protected sprites() { return [this.bodyImg, this.shell, this.throat, this.sacs]; }

  protected flashTargets(id: string) {
    if (id === 'sacs') return [this.sacs];
    if (id === 'throat') return [this.throat];
    if (id === 'shell' || id === 'gut') return [this.shell];
    return [];
  }

  protected warnAt() { return { x: this.x, y: this.y - 52 - this.lift }; }

  protected moveOptions(dist: number): [AlienMoveDef, number][] {
    const m = this.def.moves;
    const out: [AlienMoveDef, number][] = [];
    if (dist < 46) out.push([m.flop, 3]);
    if (dist < 80) out.push([m.lash, dist < 46 ? 2 : 4]);
    if (dist > 36 && dist < 110) out.push([m.spray, 4]);
    if (dist > 70 && dist < 240) out.push([m.mortar, this.enraged ? 4 : 3]);
    if (dist > 70 && dist < 200) out.push([m.roll, 2]);
    return out;
  }

  protected onTelegraphStart(mv: AlienMoveDef, hunter: Hunter) {
    if (mv.id === 'mortar') {
      // One glob on the hunter, the rest scattered round them.
      const n = this.enraged ? 5 : 3;
      this.marks = [{ x: hunter.x, y: hunter.y }];
      for (let i = 1; i < n; i++) {
        const a = this.rng() * Math.PI * 2, r = 34 + this.rng() * 40;
        this.marks.push({ x: hunter.x + Math.cos(a) * r, y: hunter.y + Math.sin(a) * r * 0.7 });
      }
    }
  }

  protected drawTelegraph(mv: AlienMoveDef, k: number, hunter: Hunter) {
    const g = this.tele.clear();
    const red = HEX(PAL.red), amber = HEX(PAL.amber);
    const ox = this.x, oy = this.y;
    if (mv.id === 'lash') {
      this.aim = Math.atan2(hunter.y - oy, hunter.x - ox);
      this.wedgeTelegraph(LASH_LEN, LASH_HALF, k);
    } else if (mv.id === 'flop') {
      this.lift = FLOP_HEIGHT * Math.sin(k * Math.PI / 2);
      g.fillStyle(red, 0.1 + 0.2 * k).fillEllipse(ox, oy, FLOP_R * 2 * k, FLOP_R * 1.1 * k);
      g.lineStyle(1, amber, 0.9).strokeEllipse(ox, oy, FLOP_R * 2, FLOP_R * 1.1);
    } else if (mv.id === 'spray') {
      // Aims through most of the wind-up, then holds.
      if (k < 0.75) this.aim = Math.atan2(hunter.y - oy, hunter.x - ox);
      this.wedgeTelegraph(SPRAY_LEN, SPRAY_HALF, k);
      if (!this.state.parts.sacs.broken) this.sacs.setTexture(`mb-sacs-${this.enraged ? 'rage-' : ''}${Math.min(2, Math.floor(k * 3))}`);
    } else if (mv.id === 'mortar') {
      for (const s of this.marks) {
        g.fillStyle(red, 0.08 + 0.22 * k).fillEllipse(s.x, s.y, GLOB_R * 2 * k, GLOB_R * 1.1 * k);
        g.lineStyle(1, amber, 0.9).strokeEllipse(s.x, s.y, GLOB_R * 2, GLOB_R * 1.1);
      }
      if (!this.state.parts.throat.broken) this.throat.setTexture(`mb-throat-${Math.min(2, Math.floor(k * 3))}`);
    } else if (mv.id === 'roll') {
      // Tracks for the first 70%, then locks: roll aside after the line turns white.
      if (k < 0.7) {
        const want = Math.atan2(hunter.y - oy, hunter.x - ox);
        this.aim += Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(want - this.aim), -0.04, 0.04);
      }
      const ex = ox + Math.cos(this.aim) * ROLL_LEN, ey = oy + Math.sin(this.aim) * ROLL_LEN;
      g.lineStyle(ROLL_HALF_WIDTH * 2, red, 0.1 + 0.15 * k).lineBetween(ox, oy, ex, ey);
      g.lineStyle(1, k < 0.7 ? amber : 0xffffff, 0.9).lineBetween(ox, oy, ex, ey);
      this.container.setScale(this.facing * (1 - 0.1 * k), 1 - 0.15 * k);
    }
  }

  protected onActiveStart(mv: AlienMoveDef) {
    this.container.setScale(this.facing, 1);
    if (mv.id === 'lash') play('slash');
    if (mv.id === 'spray') play('pulse');
    if (mv.id === 'flop') play('roar');
    if (mv.id === 'roll') play('dodge');
    if (mv.id === 'mortar') {
      play('pulse');
      const mx = this.x + MB_THROAT.x * this.facing, my = this.y - 20;
      for (const s of this.marks) {
        const img = this.scene.add.image(mx, my, 'mb-glob').setDepth(my + 30);
        this.globs.push({ img, fx: mx, fy: my, tx: s.x, ty: s.y, ms: 0 });
      }
      this.marks = [];
    }
  }

  protected activeStep(mv: AlienMoveDef, k: number, hunter: Hunter): Motion {
    const g = this.tele;
    if (mv.id === 'lash') {
      const reach = LASH_LEN * Math.min(1, k * 2);
      g.clear().lineStyle(3, 0xd87a8a, 1).lineBetween(this.x + 20 * this.facing, this.y - 16,
        this.x + Math.cos(this.aim) * reach, this.y + Math.sin(this.aim) * reach - 8);
      if (k > 0.3 && this.inWedge(hunter, LASH_LEN, LASH_HALF)) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
    } else if (mv.id === 'flop') {
      this.lift = FLOP_HEIGHT * (1 - Math.min(1, k * 2));
      if (k >= 0.5 && !this.hitDone) {
        ring(this.scene, this.x, this.y, PAL.lime, FLOP_R, 300);
        shake(this.scene, 180, 0.006);
        if (Math.hypot(hunter.x - this.x, (hunter.y - this.y) / 0.55) < FLOP_R) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
        this.hitDone = true;
      }
    } else if (mv.id === 'spray') {
      g.clear();
      // A spray of acid droplets through the cone.
      for (let i = 0; i < 6; i++) {
        const a = this.aim + (this.rng() - 0.5) * SPRAY_HALF * 2, r = this.rng() * SPRAY_LEN;
        g.fillStyle(HEX(this.enraged ? PAL.magenta : PAL.lime), 0.8).fillCircle(this.x + Math.cos(a) * r, this.y - 8 + Math.sin(a) * r, 2);
      }
      if (!this.hitDone && k > 0.15 && this.inWedge(hunter, SPRAY_LEN, SPRAY_HALF)) {
        this.hitDone = true;
        if (this.hurtBy(hunter, mv.damage, this.x, this.y, this.hunterDefense, this.onHurt)) hunter.corrode(CORRODE_MS);
      }
    } else if (mv.id === 'roll') {
      if (!this.hitDone && Math.hypot(hunter.x - this.x, hunter.y - this.y) < ROLL_HALF_WIDTH + 10) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      if (Math.floor(this.aiMs / 60) % 2 === 0) burst(this.scene, this.x, this.y - 4, '#9a4c22', 2, 40);
      const v = ROLL_LEN / (mv.activeMs / 1000);
      return { vx: Math.cos(this.aim) * v, vy: Math.sin(this.aim) * v, walking: true };
    }
    return { vx: 0, vy: 0, walking: false };
  }

  protected onActiveEnd(mv: AlienMoveDef) {
    if (mv.id === 'flop') this.lift = 0;
    if (mv.id === 'spray') {
      // The spray pools where it fell.
      this.addPuddle(this.x + Math.cos(this.aim) * SPRAY_LEN * 0.6, this.y + Math.sin(this.aim) * SPRAY_LEN * 0.6);
      if (!this.state.parts.sacs.broken) this.sacs.setTexture(this.enraged ? 'mb-sacs-rage-0' : 'mb-sacs-0');
    }
    if (mv.id === 'mortar' && !this.state.parts.throat.broken) this.throat.setTexture('mb-throat-0');
  }

  private addPuddle(x: number, y: number) {
    const w = this.scene.physics.world.bounds;
    x = Phaser.Math.Clamp(x, w.x + 20, w.right - 20);
    y = Phaser.Math.Clamp(y, w.y + 70, w.bottom - 20);
    this.puddles.push({ x, y, r: this.enraged ? PUDDLE_R * 1.3 : PUDDLE_R, ms: this.enraged ? PUDDLE_MS * 1.4 : PUDDLE_MS });
  }

  /** Acid puddles on the floor, for tests. */
  get acidPuddles() { return this.puddles.map((p) => ({ ...p })); }

  protected tick(ms: number, hunter: Hunter) {
    // A flop cut short (stagger, break, area change) lands it.
    if (!(this.move?.id === 'flop' && (this.ai === 'telegraph' || this.ai === 'active')) && this.lift > 0) this.lift = Math.max(0, this.lift - ms * 0.1);
    this.puddleHitCd = Math.max(0, this.puddleHitCd - ms);

    this.globs = this.globs.filter((b) => {
      b.ms += ms;
      const t = Math.min(1, b.ms / GLOB_FLIGHT_MS);
      const x = b.fx + (b.tx - b.fx) * t, y = b.fy + (b.ty - b.fy) * t - Math.sin(t * Math.PI) * 50;
      b.img.setPosition(x, y).setDepth(y + 30);
      if (t < 1) return true;
      b.img.destroy();
      burst(this.scene, b.tx, b.ty - 4, this.enraged ? PAL.magenta : PAL.lime, 10, 90);
      ring(this.scene, b.tx, b.ty, PAL.lime, GLOB_R, 240);
      if (Math.hypot(hunter.x - b.tx, (hunter.y - b.ty) / 0.55) < GLOB_R
        && this.hurtBy(hunter, this.def.moves.mortar.damage, b.tx, b.ty, this.hunterDefense, this.onHurt)) hunter.corrode(CORRODE_MS);
      this.addPuddle(b.tx, b.ty);
      return false;
    });

    this.puddleG ??= this.scene.add.graphics().setDepth(-5001);
    const g = this.puddleG.clear();
    this.puddles = this.puddles.filter((p) => (p.ms -= ms) > 0);
    for (const p of this.puddles) {
      const fade = Math.min(1, p.ms / 600);
      g.fillStyle(HEX(this.enraged ? PAL.magenta : PAL.lime), 0.28 * fade).fillEllipse(p.x, p.y, p.r * 2, p.r * 1.1);
      g.lineStyle(1, HEX(PAL.lime), 0.6 * fade).strokeEllipse(p.x, p.y, p.r * 2, p.r * 1.1);
      if (hunter.state !== 'down' && Math.hypot(hunter.x - p.x, (hunter.y - p.y) / 0.55) < p.r) {
        hunter.corrode(CORRODE_MS);
        if (this.puddleHitCd <= 0 && this.hurtBy(hunter, PUDDLE_DAMAGE, p.x, p.y, this.hunterDefense, this.onHurt)) this.puddleHitCd = PUDDLE_HIT_EVERY_MS;
      }
    }
  }

  protected showPartBroken(id: string) {
    const part = this.def.parts.find((p) => p.id === id)!;
    burst(this.scene, this.x + part.region.x * this.facing, this.y + part.region.y - this.lift, PAL.lime, 20, 140);
    if (id === 'sacs') {
      this.sacs.setTexture('mb-sacs-broken');
      // The burst sacs spill where it stands.
      this.addPuddle(this.x, this.y);
    }
    if (id === 'throat') this.throat.setTexture('mb-throat-broken');
    if (id === 'shell') this.shell.setTexture('mb-shell-broken');
  }

  protected animate(walking: boolean) {
    const f = walking ? Math.floor(this.walkMs / 180) % 2 : 0;
    this.bodyImg.setTexture(`mb-body-${this.enraged ? 'rage-' : ''}${f}`);
    if (!this.state.parts.sacs.broken && !(this.ai === 'telegraph' && this.move?.id === 'spray')) this.sacs.setTexture(this.enraged ? 'mb-sacs-rage-0' : 'mb-sacs-0');
  }

  protected onPark(): void {
    this.lift = 0;
    this.marks = [];
    for (const b of this.globs) b.img.destroy();
    this.globs = [];
    this.puddles = [];
    this.puddleG?.clear();
  }

  destroy(): void {
    for (const b of this.globs) b.img.destroy();
    this.puddleG?.destroy();
    super.destroy();
  }
}
