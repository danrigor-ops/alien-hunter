import Phaser from 'phaser';
import type { AlienMoveDef } from '../data/aliens';
import { BURN_MS } from '../data/environment';
import type { MapDef } from '../data/maps';
import { AC_GLANDS, AC_H, AC_ORIGIN, AC_TAIL, AC_VENTS, AC_W } from '../gfx/art/ashcrawler';
import { SOLID_TILES, TILE } from '../gfx/art/tiles';
import { HEX, PAL } from '../gfx/palette';
import { play } from '../audio/sfx';
import { AlienBase, type Motion } from './AlienBase';
import type { Hunter } from './Hunter';
import { burst, ring } from './fx';

const CLAW_R = 54;
const CLAW_HALF = 0.5;
const LASH_R = 56;
const DASH_LEN = 170;
const DASH_HALF_WIDTH = 14;
const CINDER_SPEED = 230;
const CINDER_LIFE_MS = 1100;
const CINDER_SPREAD = 0.28;
const CINDER_HIT_R = 10;
const TRAIL_EVERY = 14;
const TRAIL_R = 12;
export const TRAIL_MS = 3000;
const STEP_DIST = 80;

interface Cinder { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; ms: number }
interface Ember { x: number; y: number; ms: number; max: number }

/**
 * Ashcrawler (Ch3.3): quick and close. Ember Claw and Cinder Spit set the hunter Burning,
 * Ember Dash runs a short line and leaves a burning trail behind it, Ash Veil vanishes into
 * smoke and comes out on the hunter's flank, and Slag Lash spins the tail round it.
 */
export class Ashcrawler extends AlienBase {
  private bodyImg!: Phaser.GameObjects.Image;
  private glands!: Phaser.GameObjects.Image;
  private vents!: Phaser.GameObjects.Image;
  private tail!: Phaser.GameObjects.Image;
  private cinders: Cinder[] = [];
  private embers: Ember[] = [];
  private emberG: Phaser.GameObjects.Graphics | null = null;
  private lastDrop = { x: 0, y: 0 };
  private veilTo: { x: number; y: number } | null = null;
  private veilCd = 3000;
  private animMs = 0;

  protected revealDist = 100;
  protected revealMs = 1000;
  protected staggerMs = 900;
  protected enragedSpeedMul = 1.25;

  protected buildSprites() {
    this.bodyImg = this.scene.add.image(0, 0, 'ac-body-0').setOrigin(AC_ORIGIN.x / AC_W, AC_ORIGIN.y / AC_H);
    this.tail = this.scene.add.image(AC_TAIL.x, AC_TAIL.y, 'ac-tail-0');
    this.vents = this.scene.add.image(AC_VENTS.x, AC_VENTS.y, 'ac-vents-0');
    this.glands = this.scene.add.image(AC_GLANDS.x, AC_GLANDS.y, 'ac-glands-0');
    return [this.tail, this.bodyImg, this.vents, this.glands];
  }

  protected sprites() { return [this.tail, this.bodyImg, this.vents, this.glands]; }

  protected flashTargets(id: string) {
    if (id === 'glands') return [this.glands];
    if (id === 'vents' || id === 'ember') return [this.vents];
    if (id === 'tail') return [this.tail];
    return [];
  }

  protected warnAt() { return { x: this.x, y: this.y - 46 }; }

  /** Burning trail patches on the floor, for tests. */
  get trail() { return this.embers.map((e) => ({ ...e })); }
  /** Cinder bolts in flight, for tests. */
  get cindersInFlight() { return this.cinders.length; }

  protected moveOptions(dist: number): [AlienMoveDef, number][] {
    const m = this.def.moves;
    const out: [AlienMoveDef, number][] = [];
    if (dist < 64) out.push([m.claw, 4]);
    if (dist < 60) out.push([m.lash, 2]);
    if (dist > 70 && dist < 230) out.push([m.spit, this.enraged ? 4 : 3]);
    if (dist > 60 && dist < 200) out.push([m.dash, 3]);
    if (this.veilCd <= 0 && dist < 200) out.push([m.veil, 2]);
    return out;
  }

  /** A clear spot beside the hunter, off to one flank. */
  private pickFlank(hunter: Hunter): { x: number; y: number } | null {
    const map = (this.scene as unknown as { map?: MapDef }).map;
    const w = this.scene.physics.world.bounds;
    const base = Math.atan2(this.y - hunter.y, this.x - hunter.x) + Math.PI / 2 * (this.rng() < 0.5 ? 1 : -1);
    for (let i = 0; i < 10; i++) {
      const a = base + (i % 2 === 0 ? 1 : -1) * Math.floor((i + 1) / 2) * 0.45;
      const x = hunter.x + Math.cos(a) * STEP_DIST, y = hunter.y + Math.sin(a) * STEP_DIST * 0.7;
      if (x < w.x + 40 || x > w.right - 40 || y < w.y + 80 || y > w.bottom - 40) continue;
      const half = this.def.footprint.w / 2;
      const clear = !map || [[x - half, y], [x + half, y], [x, y], [x, y - this.def.footprint.h]].every(([px, py]) =>
        !SOLID_TILES.includes(map.tiles[Math.floor(py / TILE)]?.[Math.floor(px / TILE)] as never));
      if (clear) return { x, y };
    }
    return null;
  }

  private solidAt(x: number, y: number): boolean {
    const map = (this.scene as unknown as { map?: MapDef }).map;
    return !!map && SOLID_TILES.includes(map.tiles[Math.floor(y / TILE)]?.[Math.floor(x / TILE)] as never);
  }

  protected onTelegraphStart(mv: AlienMoveDef, hunter: Hunter) {
    if (mv.id === 'veil') this.veilTo = this.pickFlank(hunter);
  }

  protected drawTelegraph(mv: AlienMoveDef, k: number, hunter: Hunter) {
    const g = this.tele.clear();
    const red = HEX(PAL.red), amber = HEX(PAL.amber);
    const ox = this.x, oy = this.y;
    if (mv.id === 'claw') {
      this.aim = Math.atan2(hunter.y - oy, hunter.x - ox);
      this.wedgeTelegraph(CLAW_R, CLAW_HALF, k);
    } else if (mv.id === 'lash') {
      g.fillStyle(red, 0.08 + 0.2 * k).fillEllipse(ox, oy, LASH_R * 2 * k, LASH_R * 1.1 * k);
      g.lineStyle(1, amber, 0.9).strokeEllipse(ox, oy, LASH_R * 2, LASH_R * 1.1);
    } else if (mv.id === 'spit') {
      if (k < 0.75) this.aim = Math.atan2(hunter.y - oy, hunter.x - ox);
      const n = this.enraged ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const a = this.aim + (i - (n - 1) / 2) * CINDER_SPREAD;
        g.lineStyle(1, k < 0.75 ? amber : 0xffffff, 0.5 + 0.4 * k).lineBetween(ox, oy - 10, ox + Math.cos(a) * 120, oy - 10 + Math.sin(a) * 120);
      }
      if (!this.state.parts.glands.broken) this.glands.setTexture(`ac-glands-${this.enraged ? 'rage-' : ''}${Math.min(2, Math.floor(k * 3))}`);
    } else if (mv.id === 'dash') {
      if (k < 0.7) {
        const want = Math.atan2(hunter.y - oy, hunter.x - ox);
        this.aim += Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(want - this.aim), -0.05, 0.05);
      }
      const ex = ox + Math.cos(this.aim) * DASH_LEN, ey = oy + Math.sin(this.aim) * DASH_LEN;
      g.lineStyle(DASH_HALF_WIDTH * 2, red, 0.1 + 0.15 * k).lineBetween(ox, oy, ex, ey);
      g.lineStyle(1, k < 0.7 ? amber : 0xffffff, 0.9).lineBetween(ox, oy, ex, ey);
    } else if (mv.id === 'veil') {
      this.container.setAlpha(1 - 0.9 * k);
      if (Math.floor(this.aiMs / 80) % 2 === 0) burst(this.scene, this.x + Phaser.Math.Between(-16, 16), this.y - 12, '#6a666e', 2, 40);
    }
  }

  protected onActiveStart(mv: AlienMoveDef) {
    if (mv.id === 'claw') play('slash');
    if (mv.id === 'lash') play('slash');
    if (mv.id === 'dash') { play('dodge'); this.lastDrop = { x: this.x, y: this.y }; }
    if (mv.id === 'spit') {
      play('pulse');
      const n = this.enraged ? 5 : 3;
      const mx = this.x + AC_GLANDS.x * this.facing, my = this.y - 10;
      for (let i = 0; i < n; i++) {
        const a = this.aim + (i - (n - 1) / 2) * CINDER_SPREAD;
        const img = this.scene.add.image(mx, my, 'ac-cinder').setRotation(a).setDepth(my + 30);
        this.cinders.push({ img, x: mx, y: my, vx: Math.cos(a) * CINDER_SPEED, vy: Math.sin(a) * CINDER_SPEED, ms: 0 });
      }
    }
    if (mv.id === 'veil') {
      // A puff of ash where it stood, and it is somewhere else.
      burst(this.scene, this.x, this.y - 14, '#6a666e', 22, 110);
      ring(this.scene, this.x, this.y, '#6a666e', 30, 300);
      if (this.veilTo) {
        (this.body.body as Phaser.Physics.Arcade.Body).reset(this.veilTo.x, this.veilTo.y - this.def.footprint.h / 2);
        burst(this.scene, this.veilTo.x, this.veilTo.y - 14, '#6a666e', 14, 90);
      }
      this.veilCd = this.enraged ? 5000 : 7000;
    }
  }

  protected activeStep(mv: AlienMoveDef, k: number, hunter: Hunter): Motion {
    if (mv.id === 'claw') {
      if (k > 0.3 && !this.hitDone && this.inWedge(hunter, CLAW_R, CLAW_HALF)) {
        this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
        hunter.ignite(BURN_MS);
      }
      return { vx: Math.cos(this.aim) * 70 * (1 - k), vy: Math.sin(this.aim) * 70 * (1 - k), walking: false };
    }
    if (mv.id === 'lash') {
      this.tail.setRotation(Math.sin(k * Math.PI * 2) * 0.9);
      if (k > 0.3 && Math.hypot(hunter.x - this.x, (hunter.y - this.y) / 0.55) < LASH_R) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
    } else if (mv.id === 'dash') {
      if (!this.hitDone && Math.hypot(hunter.x - this.x, hunter.y - this.y) < DASH_HALF_WIDTH + 10) {
        this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
        hunter.ignite(BURN_MS);
      }
      // Burning footprints behind it.
      if (Math.hypot(this.x - this.lastDrop.x, this.y - this.lastDrop.y) >= TRAIL_EVERY) {
        this.lastDrop = { x: this.x, y: this.y };
        const max = this.enraged ? TRAIL_MS * 1.5 : TRAIL_MS;
        this.embers.push({ x: this.x, y: this.y, ms: max, max });
      }
      const v = DASH_LEN / (mv.activeMs / 1000);
      return { vx: Math.cos(this.aim) * v, vy: Math.sin(this.aim) * v, walking: true };
    } else if (mv.id === 'veil') {
      this.container.setAlpha(0.1 + 0.9 * k);
      this.faceTo(hunter.x - this.x);
    }
    return { vx: 0, vy: 0, walking: false };
  }

  protected onActiveEnd(mv: AlienMoveDef) {
    if (mv.id === 'lash') this.tail.setRotation(0);
    if (mv.id === 'veil') { this.container.setAlpha(1); this.veilTo = null; }
    if (mv.id === 'spit' && !this.state.parts.glands.broken) this.glands.setTexture(this.enraged ? 'ac-glands-rage-0' : 'ac-glands-0');
  }

  protected tick(ms: number, hunter: Hunter) {
    this.veilCd = Math.max(0, this.veilCd - ms);
    this.animMs += ms;
    // A veil cut short leaves it visible.
    if (this.move?.id !== 'veil' && this.container.alpha < 1 && !this.cloaked && this.ai !== 'hidden') this.container.setAlpha(1);

    this.cinders = this.cinders.filter((c) => {
      c.ms += ms;
      c.x += c.vx * ms / 1000;
      c.y += c.vy * ms / 1000;
      c.img.setPosition(c.x, c.y).setDepth(c.y + 30);
      const hit = Math.hypot(hunter.x - c.x, hunter.y - 12 - c.y) < CINDER_HIT_R + 6;
      if (hit && hunter.state !== 'down') {
        if (this.hurtBy(hunter, this.def.moves.spit.damage, c.x, c.y, this.hunterDefense, this.onHurt)) hunter.ignite(BURN_MS);
      }
      if (hit || c.ms > CINDER_LIFE_MS || this.solidAt(c.x, c.y + 10)) {
        burst(this.scene, c.x, c.y, PAL.amber, 5, 60);
        c.img.destroy();
        return false;
      }
      return true;
    });

    this.emberG ??= this.scene.add.graphics().setDepth(-5001);
    const g = this.emberG.clear();
    this.embers = this.embers.filter((e) => (e.ms -= ms) > 0);
    for (const e of this.embers) {
      const fade = Math.min(1, e.ms / 500);
      const flick = 0.75 + 0.25 * Math.sin((this.animMs + e.x) / 70);
      g.fillStyle(HEX(PAL.amber), 0.35 * fade * flick).fillEllipse(e.x, e.y, TRAIL_R * 2, TRAIL_R * 1.1);
      g.fillStyle(0xfff2c0, 0.4 * fade * flick).fillEllipse(e.x, e.y, TRAIL_R, TRAIL_R * 0.55);
      if (hunter.state !== 'down' && !hunter.isDodging && Math.hypot(hunter.x - e.x, (hunter.y - e.y) / 0.55) < TRAIL_R) hunter.ignite(BURN_MS);
    }
  }

  protected showPartBroken(id: string) {
    const part = this.def.parts.find((p) => p.id === id)!;
    burst(this.scene, this.x + part.region.x * this.facing, this.y + part.region.y, PAL.amber, 18, 140);
    if (id === 'glands') this.glands.setTexture('ac-glands-broken');
    if (id === 'vents') this.vents.setTexture('ac-vents-broken');
    if (id === 'tail') this.tail.setTexture('ac-tail-broken');
  }

  protected animate(walking: boolean) {
    const f = walking ? Math.floor(this.walkMs / 120) % 2 : 0;
    this.bodyImg.setTexture(`ac-body-${this.enraged ? 'rage-' : ''}${f}`);
    const puff = Math.floor(this.animMs / 400) % 2;
    if (!this.state.parts.vents.broken) this.vents.setTexture(`ac-vents-${puff}`);
    if (!this.state.parts.tail.broken && this.move?.id !== 'lash') this.tail.setTexture(`ac-tail-${f}`);
    const busy = this.ai === 'telegraph' && this.move?.id === 'spit';
    if (!this.state.parts.glands.broken && !busy) this.glands.setTexture(this.enraged ? 'ac-glands-rage-0' : 'ac-glands-0');
  }

  protected onPark(): void {
    this.container.setAlpha(1);
    this.veilTo = null;
    for (const c of this.cinders) c.img.destroy();
    this.cinders = [];
    this.embers = [];
    this.emberG?.clear();
  }

  destroy(): void {
    for (const c of this.cinders) c.img.destroy();
    this.emberG?.destroy();
    super.destroy();
  }
}
