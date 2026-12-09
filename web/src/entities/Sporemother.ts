import Phaser from 'phaser';
import type { AlienMoveDef } from '../data/aliens';
import { SPORED_MS } from '../data/environment';
import type { MapDef } from '../data/maps';
import { SOLID_TILES, TILE } from '../gfx/art/tiles';
import { SM_CROWN, SM_H, SM_ORIGIN, SM_PODS, SM_TENDRILS, SM_VEIL, SM_W } from '../gfx/art/sporemother';
import { HEX, PAL } from '../gfx/palette';
import { play } from '../audio/sfx';
import { AlienBase, type Motion } from './AlienBase';
import type { Hunter } from './Hunter';
import { burst, ring, shake } from './fx';

const BITE_R = 50;
const BITE_HALF = 0.55;
const SWEEP_R = 70;
const SWEEP_HALF = 1.15;
const ROOTS_LEN = 190;
const ROOTS_HALF_WIDTH = 12;
const BURST_R = 72;
const MINE_SPEED = 46;
const MINE_LIFE_MS = 4200;
const MINE_POP_R = 24;
const STEP_DIST = 110;
const CLOUD_MS = 4500;

interface Mine { img: Phaser.GameObjects.Image; x: number; y: number; ms: number }
interface Cloud { x: number; y: number; r: number; ms: number; max: number }

/**
 * Sporemother (Ch2.3): slow and rooted, it makes the floor the threat. Spore Burst and
 * Spore Mines leave clouds that keep the hunter Spored (stamina recovers slowly), Root
 * Spears erupt along a line that tracks then locks, Tendril Sweep covers a wide arc in
 * front, and Veil Step fades it out and back in somewhere else. Up close it bites.
 */
export class Sporemother extends AlienBase {
  private bodyImg!: Phaser.GameObjects.Image;
  private crown!: Phaser.GameObjects.Image;
  private pods!: Phaser.GameObjects.Image;
  private tendrils!: Phaser.GameObjects.Image;
  private veil!: Phaser.GameObjects.Image;
  private mines: Mine[] = [];
  private clouds: Cloud[] = [];
  private cloudG: Phaser.GameObjects.Graphics | null = null;
  private stepTo: { x: number; y: number } | null = null;
  private stepCd = 3000;
  private breatheMs = 0;

  protected revealDist = 110;
  protected revealMs = 1300;
  protected staggerMs = 1100;
  protected enragedSpeedMul = 1.15;

  protected buildSprites() {
    this.veil = this.scene.add.image(SM_VEIL.x, SM_VEIL.y, 'sm-veil-0');
    this.bodyImg = this.scene.add.image(0, 0, 'sm-body-0').setOrigin(SM_ORIGIN.x / SM_W, SM_ORIGIN.y / SM_H);
    this.pods = this.scene.add.image(SM_PODS.x, SM_PODS.y, 'sm-pods');
    this.tendrils = this.scene.add.image(SM_TENDRILS.x, SM_TENDRILS.y, 'sm-tendrils-0');
    this.crown = this.scene.add.image(SM_CROWN.x, SM_CROWN.y, 'sm-crown-0');
    return [this.veil, this.bodyImg, this.pods, this.tendrils, this.crown];
  }

  protected sprites() { return [this.veil, this.bodyImg, this.pods, this.tendrils, this.crown]; }

  protected flashTargets(id: string) {
    if (id === 'crown') return [this.crown];
    if (id === 'pods') return [this.pods];
    if (id === 'tendrils') return [this.tendrils];
    if (id === 'veil' || id === 'heart') return [this.veil];
    return [];
  }

  protected warnAt() { return { x: this.x, y: this.y - 84 }; }

  protected moveOptions(dist: number): [AlienMoveDef, number][] {
    const m = this.def.moves;
    const out: [AlienMoveDef, number][] = [];
    if (dist < 54) out.push([m.bite, 3]);
    if (dist < 74) out.push([m.sweep, 4]);
    if (dist < 100) out.push([m.burst, this.enraged ? 4 : 2]);
    if (dist > 60 && dist < 230) out.push([m.roots, 4]);
    if (dist > 70 && dist < 260) out.push([m.mines, 3]);
    if (this.stepCd <= 0 && (dist < 60 || dist > 180)) out.push([m.veilStep, 3]);
    return out;
  }

  protected onTelegraphStart(mv: AlienMoveDef, hunter: Hunter) {
    if (mv.id === 'veilStep') this.stepTo = this.pickStep(hunter);
  }

  /** A clear spot about STEP_DIST from the hunter, on the far side from where it stands now. */
  private pickStep(hunter: Hunter): { x: number; y: number } | null {
    const map = (this.scene as unknown as { map?: MapDef }).map;
    const w = this.scene.physics.world.bounds;
    const base = Math.atan2(this.y - hunter.y, this.x - hunter.x) + Math.PI;
    for (let i = 0; i < 10; i++) {
      const a = base + (i % 2 === 0 ? 1 : -1) * Math.floor((i + 1) / 2) * 0.5;
      const x = hunter.x + Math.cos(a) * STEP_DIST, y = hunter.y + Math.sin(a) * STEP_DIST * 0.7;
      if (x < w.x + 40 || x > w.right - 40 || y < w.y + 80 || y > w.bottom - 40) continue;
      const half = this.def.footprint.w / 2;
      const clear = !map || [[x - half, y], [x + half, y], [x, y], [x, y - this.def.footprint.h]].every(([px, py]) =>
        !SOLID_TILES.includes(map.tiles[Math.floor(py / TILE)]?.[Math.floor(px / TILE)] as never));
      if (clear) return { x, y };
    }
    return null;
  }

  protected drawTelegraph(mv: AlienMoveDef, k: number, hunter: Hunter) {
    const g = this.tele.clear();
    const red = HEX(PAL.red), amber = HEX(PAL.amber);
    const ox = this.x, oy = this.y;
    if (mv.id === 'bite' || mv.id === 'sweep') {
      this.aim = Math.atan2(hunter.y - oy, hunter.x - ox);
      this.wedgeTelegraph(mv.id === 'sweep' ? SWEEP_R : BITE_R, mv.id === 'sweep' ? SWEEP_HALF : BITE_HALF, k);
    } else if (mv.id === 'roots') {
      if (k < 0.7) {
        const want = Math.atan2(hunter.y - oy, hunter.x - ox);
        this.aim += Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(want - this.aim), -0.035, 0.035);
      }
      const ex = ox + Math.cos(this.aim) * ROOTS_LEN, ey = oy + Math.sin(this.aim) * ROOTS_LEN;
      g.lineStyle(ROOTS_HALF_WIDTH * 2, red, 0.1 + 0.15 * k).lineBetween(ox, oy, ex, ey);
      g.lineStyle(1, k < 0.7 ? amber : 0xffffff, 0.9).lineBetween(ox, oy, ex, ey);
    } else if (mv.id === 'burst') {
      g.fillStyle(red, 0.06 + 0.16 * k).fillEllipse(ox, oy, BURST_R * 2 * k, BURST_R * 1.1 * k);
      g.lineStyle(1, amber, 0.9).strokeEllipse(ox, oy, BURST_R * 2, BURST_R * 1.1);
      if (!this.state.parts.crown.broken) this.crown.setTexture(`sm-crown-${this.enraged ? 'rage-' : ''}${Math.min(2, Math.floor(k * 3))}`);
    } else if (mv.id === 'mines') {
      this.pods.setScale(1 + 0.15 * k);
    } else if (mv.id === 'veilStep') {
      this.container.setAlpha(1 - 0.85 * k);
      if (this.stepTo) {
        g.lineStyle(1, HEX(PAL.violet), 0.4 + 0.5 * k).strokeEllipse(this.stepTo.x, this.stepTo.y, 50 * k, 20 * k);
      }
    }
  }

  protected onActiveStart(mv: AlienMoveDef, hunter: Hunter) {
    this.pods.setScale(1);
    if (mv.id === 'bite' || mv.id === 'sweep') play('slash');
    if (mv.id === 'roots') { play('break'); shake(this.scene, 160, 0.005); }
    if (mv.id === 'burst') {
      play('roar');
      shake(this.scene, 260, 0.006);
      ring(this.scene, this.x, this.y, PAL.violet, BURST_R, 320);
      this.addCloud(this.x, this.y, BURST_R * 0.8);
    }
    if (mv.id === 'mines') {
      play('pulse');
      const n = this.enraged ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const a = Math.atan2(hunter.y - this.y, hunter.x - this.x) + (i - (n - 1) / 2) * 0.6;
        const x = this.x + SM_PODS.x * this.facing + Math.cos(a) * 14, y = this.y - 6 + Math.sin(a) * 10;
        this.mines.push({ img: this.scene.add.image(x, y - 14, 'sm-mine-0').setDepth(y + 20), x, y, ms: 0 });
      }
    }
    if (mv.id === 'veilStep') {
      burst(this.scene, this.x, this.y - 28, PAL.violet, 16, 120);
      if (this.stepTo) {
        (this.body.body as Phaser.Physics.Arcade.Body).reset(this.stepTo.x, this.stepTo.y - this.def.footprint.h / 2);
        burst(this.scene, this.stepTo.x, this.stepTo.y - 28, PAL.violet, 16, 120);
      }
      this.stepCd = 7000;
    }
  }

  protected activeStep(mv: AlienMoveDef, k: number, hunter: Hunter): Motion {
    const g = this.tele;
    if (mv.id === 'bite' || mv.id === 'sweep') {
      const r = mv.id === 'sweep' ? SWEEP_R : BITE_R, half = mv.id === 'sweep' ? SWEEP_HALF : BITE_HALF;
      if (mv.id === 'sweep') this.tendrils.setRotation(-0.8 + 1.6 * k);
      if (k > 0.25 && this.inWedge(hunter, r, half)) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
    } else if (mv.id === 'roots') {
      // Spears burst up along the line, nearest first.
      g.clear();
      const n = 8;
      for (let i = 1; i <= Math.ceil(n * Math.min(1, k * 1.6)); i++) {
        const t = i / n, x = this.x + Math.cos(this.aim) * ROOTS_LEN * t, y = this.y + Math.sin(this.aim) * ROOTS_LEN * t;
        g.fillStyle(HEX('#6a4a30'), 1).fillTriangle(x - 4, y, x + 4, y, x, y - 14);
        g.fillStyle(HEX('#e8c8a0'), 1).fillTriangle(x - 1, y - 8, x + 1, y - 8, x, y - 14);
      }
      const ex = this.x + Math.cos(this.aim) * ROOTS_LEN, ey = this.y + Math.sin(this.aim) * ROOTS_LEN;
      if (distToSegment(hunter.x, hunter.y, this.x, this.y, ex, ey) < ROOTS_HALF_WIDTH + 4) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
    } else if (mv.id === 'burst') {
      const r = BURST_R * (0.4 + 0.6 * k);
      g.clear().lineStyle(4, HEX('#d8c8ff'), 1 - k * 0.6).strokeEllipse(this.x, this.y, r * 2, r * 1.1);
      if (Math.hypot(hunter.x - this.x, (hunter.y - this.y) / 0.55) < BURST_R) {
        if (!this.hitDone) hunter.spore(SPORED_MS);
        this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      }
    } else if (mv.id === 'veilStep') {
      this.container.setAlpha(0.15 + 0.85 * k);
      this.faceTo(hunter.x - this.x);
    }
    return { vx: 0, vy: 0, walking: false };
  }

  protected onActiveEnd(mv: AlienMoveDef) {
    if (mv.id === 'sweep') this.tendrils.setRotation(0);
    if (mv.id === 'veilStep') { this.container.setAlpha(1); this.stepTo = null; }
    if (mv.id === 'burst' && !this.state.parts.crown.broken) this.crown.setTexture(this.enraged ? 'sm-crown-rage-0' : 'sm-crown-0');
  }

  private addCloud(x: number, y: number, r: number) {
    const ms = this.enraged ? CLOUD_MS * 1.4 : CLOUD_MS;
    this.clouds.push({ x, y, r, ms, max: ms });
  }

  /** Spore clouds on the floor, for tests. */
  get sporeClouds() { return this.clouds.map((c) => ({ ...c })); }
  get sporeMines() { return this.mines.length; }

  protected tick(ms: number, hunter: Hunter) {
    this.stepCd = Math.max(0, this.stepCd - ms);
    this.breatheMs += ms;
    const dt = ms / 1000;

    this.mines = this.mines.filter((m) => {
      m.ms += ms;
      const dx = hunter.x - m.x, dy = hunter.y - m.y, d = Math.hypot(dx, dy) || 1;
      m.x += (dx / d) * MINE_SPEED * dt; m.y += (dy / d) * MINE_SPEED * dt;
      m.img.setPosition(m.x, m.y - 14 - Math.sin(m.ms / 200) * 3).setDepth(m.y + 20).setTexture(`sm-mine-${Math.floor(m.ms / 300) % 2}`);
      if (d > 16 && m.ms < MINE_LIFE_MS) return true;
      // Pops: a puff of spores and a lingering cloud.
      m.img.destroy();
      burst(this.scene, m.x, m.y - 10, PAL.violet, 10, 90);
      ring(this.scene, m.x, m.y, PAL.violet, MINE_POP_R, 240);
      if (Math.hypot(hunter.x - m.x, (hunter.y - m.y) / 0.55) < MINE_POP_R
        && this.hurtBy(hunter, this.def.moves.mines.damage, m.x, m.y, this.hunterDefense, this.onHurt)) hunter.spore(SPORED_MS);
      this.addCloud(m.x, m.y, MINE_POP_R);
      return false;
    });

    this.cloudG ??= this.scene.add.graphics().setDepth(-5001);
    const g = this.cloudG.clear();
    this.clouds = this.clouds.filter((c) => (c.ms -= ms) > 0);
    const col = HEX(this.enraged ? PAL.magenta : PAL.violet);
    for (const c of this.clouds) {
      const fade = Math.min(1, c.ms / 700, (c.max - c.ms) / 300);
      const wob = Math.sin((this.breatheMs + c.x) / 300) * 2;
      g.fillStyle(col, 0.22 * fade).fillEllipse(c.x, c.y, c.r * 2 + wob, c.r * 1.1 + wob);
      g.fillStyle(col, 0.14 * fade).fillEllipse(c.x - c.r * 0.3, c.y - 4, c.r * 1.2, c.r * 0.7);
      if (hunter.state !== 'down' && Math.hypot(hunter.x - c.x, (hunter.y - c.y) / 0.55) < c.r) hunter.spore(SPORED_MS);
    }
  }

  protected showPartBroken(id: string) {
    const part = this.def.parts.find((p) => p.id === id)!;
    burst(this.scene, this.x + part.region.x * this.facing, this.y + part.region.y, PAL.violet, 22, 150);
    if (id === 'crown') this.crown.setTexture('sm-crown-broken');
    if (id === 'pods') { this.pods.setTexture('sm-pods-broken'); this.addCloud(this.x + SM_PODS.x * this.facing, this.y, 30); }
    if (id === 'tendrils') this.tendrils.setTexture('sm-tendrils-broken').setRotation(0);
    if (id === 'veil') this.veil.setTexture('sm-veil-broken');
  }

  protected animate(walking: boolean) {
    const f = Math.floor((walking ? this.walkMs : this.breatheMs) / (walking ? 220 : 500)) % 2;
    this.bodyImg.setTexture(`sm-body-${this.enraged ? 'rage-' : ''}${f}`);
    if (!this.state.parts.tendrils.broken) this.tendrils.setTexture(`sm-tendrils-${f}`);
    if (!this.state.parts.veil.broken) this.veil.setTexture(`sm-veil-${f}`);
    if (!this.state.parts.pods.broken) this.pods.setTexture(this.enraged ? 'sm-pods-rage' : 'sm-pods');
    if (!this.state.parts.crown.broken && !(this.ai === 'telegraph' && this.move?.id === 'burst')) this.crown.setTexture(this.enraged ? 'sm-crown-rage-0' : 'sm-crown-0');
  }

  protected onPark(): void {
    for (const m of this.mines) m.img.destroy();
    this.mines = [];
    this.clouds = [];
    this.cloudG?.clear();
    this.container.setAlpha(1);
    this.stepTo = null;
  }

  destroy(): void {
    for (const m of this.mines) m.img.destroy();
    this.cloudG?.destroy();
    super.destroy();
  }
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const t = Phaser.Math.Clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
