import Phaser from 'phaser';
import type { AlienMoveDef } from '../data/aliens';
import { RF_H, RF_HAUNCH, RF_HEAD, RF_ORIGIN, RF_QUILLS, RF_W } from '../gfx/art/rifthound';
import { HEX, PAL } from '../gfx/palette';
import { play } from '../audio/sfx';
import { AlienBase, type Motion, type Region } from './AlienBase';
import type { Hunter } from './Hunter';
import { burst, ring, shake } from './fx';

interface Pup {
  img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image;
  x: number; y: number; hp: number; state: 'run' | 'wind' | 'bite' | 'rest'; ms: number; aim: number; walkMs: number;
}

interface Quill { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; lifeMs: number }

const QUILL_SPEED = 230;
const QUILL_SPREAD = 0.28;
const POUNCE_RADIUS = 24;
const POUNCE_HEIGHT = 34;
const PUP_REACH = 22;
const PUP_WIND_MS = 450;
const PUP_REST_MS = 900;

/**
 * Rifthound: closes fast, bites, rakes, leaps onto a marked landing circle, fires
 * a three-quill volley, and when enraged vanishes into shadow to pounce from behind.
 */
export class Rifthound extends AlienBase {
  private bodyImg!: Phaser.GameObjects.Image;
  private head!: Phaser.GameObjects.Image;
  private quillsImg!: Phaser.GameObjects.Image;
  private haunch!: Phaser.GameObjects.Image;
  private quills: Quill[] = [];
  private leapFrom = { x: 0, y: 0 };
  private leapTo = { x: 0, y: 0 };
  private ambushCd = 4000;
  private pups: Pup[] = [];
  private packTele: Phaser.GameObjects.Graphics | null = null;
  /** Alpha (M11.3): a pounce has already chained into a second one; set as the follow-up starts. */
  private chained = false;
  private chaining = false;

  protected buildSprites() {
    this.bodyImg = this.scene.add.image(0, 0, 'rf-body-0').setOrigin(RF_ORIGIN.x / RF_W, RF_ORIGIN.y / RF_H);
    this.haunch = this.scene.add.image(RF_HAUNCH.x, RF_HAUNCH.y, 'rf-haunch');
    this.quillsImg = this.scene.add.image(RF_QUILLS.x, RF_QUILLS.y, 'rf-quills');
    this.head = this.scene.add.image(RF_HEAD.x, RF_HEAD.y, 'rf-head');
    return [this.bodyImg, this.haunch, this.quillsImg, this.head];
  }

  protected sprites() { return [this.bodyImg, this.haunch, this.quillsImg, this.head]; }

  protected flashTargets(id: string) {
    return id === 'jaw' ? [this.head] : id === 'quills' ? [this.quillsImg] : id === 'haunches' ? [this.haunch] : [];
  }

  protected moveOptions(dist: number): [AlienMoveDef, number][] {
    const m = this.def.moves;
    const out: [AlienMoveDef, number][] = [];
    if (dist < 52) out.push(this.disabledMoves.has('bite') ? [m.claw, 5] : [m.bite, 5]);
    if (dist > 70 && dist < 200) out.push([m.pounce, 3]);
    if (dist > 60 && dist < 220) out.push([m.quillVolley, 2]);
    if (this.enraged && this.ambushCd <= 0 && dist > 80) out.push([m.ambush, 3]);
    return out;
  }

  protected onTelegraphStart(mv: AlienMoveDef, hunter: Hunter) {
    this.chained = this.chaining;
    this.chaining = false;
    if (mv.id === 'pounce') {
      this.leapFrom = { x: this.x, y: this.y };
      this.leapTo = { x: hunter.x, y: hunter.y };
    }
  }

  protected drawTelegraph(mv: AlienMoveDef, k: number, hunter: Hunter) {
    const g = this.tele.clear();
    const red = HEX(PAL.red), amber = HEX(PAL.amber);
    if (mv.id === 'bite' || mv.id === 'claw') {
      this.aim = Math.atan2(hunter.y - this.y, hunter.x - this.x);
      this.wedgeTelegraph(mv.id === 'bite' ? 46 : 38, mv.id === 'bite' ? 0.7 : 0.9, k);
      this.head.setRotation(-0.25 * k);
    } else if (mv.id === 'pounce') {
      // A landing circle that tightens: the leap lands where it was marked, not where the hunter is.
      const { x, y } = this.leapTo;
      g.fillStyle(red, 0.15 + 0.2 * k).fillEllipse(x, y, POUNCE_RADIUS * 2, POUNCE_RADIUS * 1.1);
      g.lineStyle(1, amber, 0.9).strokeEllipse(x, y, POUNCE_RADIUS * 2, POUNCE_RADIUS * 1.1);
      const r = POUNCE_RADIUS * (2.2 - 1.2 * k);
      g.lineStyle(1, amber, 0.6).strokeEllipse(x, y, r * 2, r * 1.1);
      this.container.setScale(this.facing, 1 - 0.12 * k);
    } else if (mv.id === 'quillVolley') {
      this.aim = Math.atan2(hunter.y - this.y, hunter.x - this.x);
      g.lineStyle(1, amber, 0.4 + 0.5 * k);
      for (const d of this.quillFan()) {
        const a = this.aim + d;
        g.lineBetween(this.x, this.y - 10, this.x + Math.cos(a) * 170, this.y - 10 + Math.sin(a) * 170);
      }
      this.quillsImg.setScale(1, 1 + 0.3 * k);
    } else if (mv.id === 'ambush') {
      this.container.setAlpha(1 - 0.9 * k);
    }
  }

  protected onActiveStart(mv: AlienMoveDef, hunter: Hunter) {
    this.container.setScale(this.facing, 1);
    this.quillsImg.setScale(1);
    if (mv.id === 'bite' || mv.id === 'claw') play('slash');
    if (mv.id === 'pounce') { play('roar'); this.faceTo(this.leapTo.x - this.x); }
    if (mv.id === 'quillVolley') {
      play('pulse');
      for (const d of this.quillFan()) {
        const a = this.aim + d;
        const img = this.scene.add.image(this.x, this.y - 10, 'rf-quill').setRotation(a).setDepth(this.y + 20);
        this.quills.push({ img, x: this.x, y: this.y - 10, vx: Math.cos(a) * QUILL_SPEED, vy: Math.sin(a) * QUILL_SPEED, lifeMs: 1100 });
      }
    }
    if (mv.id === 'ambush') {
      this.cloaked = true;
      this.applyHiddenVisual();
      // Circle round to the far side of the hunter.
      const side = hunter.x > this.x ? 1 : -1;
      this.leapTo = { x: hunter.x + side * 70, y: hunter.y - 12 + Math.floor(this.rng() * 25) };
    }
  }

  protected activeStep(mv: AlienMoveDef, k: number, hunter: Hunter): Motion {
    if (mv.id === 'bite' || mv.id === 'claw') {
      const v = 110 * (1 - k);
      if (k > 0.3 && this.inWedge(hunter, mv.id === 'bite' ? 46 : 38, mv.id === 'bite' ? 0.7 : 0.9)) {
        this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      }
      if (k >= 1) this.head.setRotation(0);
      return { vx: Math.cos(this.aim) * v, vy: Math.sin(this.aim) * v, walking: false };
    }
    if (mv.id === 'pounce') {
      this.lift = Math.sin(k * Math.PI) * POUNCE_HEIGHT;
      const T = mv.activeMs / 1000;
      if (k >= 1) {
        this.lift = 0;
        this.tele.clear();
        ring(this.scene, this.x, this.y, PAL.amber, POUNCE_RADIUS, 350);
        shake(this.scene, 160, 0.006);
        if (Math.hypot(hunter.x - this.leapTo.x, (hunter.y - this.leapTo.y) / 0.55) < POUNCE_RADIUS + 4) {
          this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
        }
        // Alpha Double Pounce: straight into a second, shorter-warning leap.
        if (this.isAlpha && !this.chained && hunter.state !== 'down' && !this.disabledMoves.has('pounce')) {
          this.chaining = true;
          this.startMove({ ...this.def.moves.pounce, telegraphMs: 480 }, hunter);
        }
        return { vx: 0, vy: 0, walking: false };
      }
      return { vx: (this.leapTo.x - this.leapFrom.x) / T, vy: (this.leapTo.y - this.leapFrom.y) / T, walking: false };
    }
    if (mv.id === 'ambush') {
      const tx = this.leapTo.x - this.x, ty = this.leapTo.y - this.y;
      const td = Math.hypot(tx, ty);
      if (td > 8 && k < 1) return { vx: (tx / td) * 170, vy: (ty / td) * 170, walking: true };
      // Burst out of the shadow straight into a short-warning pounce.
      this.cloaked = false;
      this.applyVisibleVisual();
      burst(this.scene, this.x, this.y - 14, PAL.amber, 12, 100);
      this.ambushCd = 9000;
      this.startMove({ ...this.def.moves.pounce, telegraphMs: 420 }, hunter);
      return { vx: 0, vy: 0, walking: false };
    }
    return { vx: 0, vy: 0, walking: false };
  }

  /** Quill angles: three for a Rifthound, a wider five-quill storm for the Alpha. */
  private quillFan(): number[] {
    if (!this.isAlpha) return [-QUILL_SPREAD, 0, QUILL_SPREAD];
    const s = QUILL_SPREAD * 0.8;
    return [-2 * s, -s, 0, s, 2 * s];
  }

  protected tick(ms: number, hunter: Hunter) {
    this.ambushCd = Math.max(0, this.ambushCd - ms);
    this.updatePups(ms, hunter);
    if (this.ai !== 'active' || this.move?.id !== 'pounce') this.lift = 0;
    const dt = ms / 1000;
    this.quills = this.quills.filter((q) => {
      q.x += q.vx * dt; q.y += q.vy * dt; q.lifeMs -= ms;
      q.img.setPosition(q.x, q.y).setDepth(q.y + 10);
      const hit = Math.hypot(hunter.x - q.x, hunter.y - 12 - q.y) < 9;
      if (hit && this.hurtBy(hunter, this.def.moves.quillVolley.damage, q.x, q.y, this.hunterDefense, this.onHurt)) {
        burst(this.scene, q.x, q.y, PAL.amber, 6, 60);
      }
      if (hit || q.lifeMs <= 0) { q.img.destroy(); return false; }
      return true;
    });
  }

  // ---------- pack ----------
  /** Calls the pack in from the edges of the hunter's view when it enrages. */
  protected onEnraged() {
    const pack = this.def.pack;
    if (!pack) return;
    const w = this.scene.physics.world.bounds;
    this.packTele ??= this.scene.add.graphics().setDepth(-4999);
    for (let i = 0; i < pack.count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = Phaser.Math.Clamp(this.lastHunter.x + side * 200, w.x + 30, w.right - 30);
      const y = Phaser.Math.Clamp(this.lastHunter.y - 30 + Math.floor(this.rng() * 61), w.y + 90, w.bottom - 40);
      const shadow = this.scene.add.image(x, y, 'shadow').setScale(1.1, 1).setAlpha(0.7);
      const img = this.scene.add.image(x, y, 'rf-pup-0').setOrigin(0.5, 1);
      this.pups.push({ img, shadow, x, y, hp: pack.maxHp, state: 'run', ms: 0, aim: 0, walkMs: 0 });
      ring(this.scene, x, y, PAL.amber, 14, 400);
    }
  }

  get packAlive(): number { return this.pups.length; }

  protected extraRegions(): Region[] {
    return this.pups.map((p, i) => ({ id: `pup:${i}`, x: p.x, y: p.y - 9, r: 10 }));
  }

  protected onExtraHit(region: Region, base: number) {
    const i = Number(region.id.split(':')[1]);
    const p = this.pups[i];
    if (!p) return 0;
    const dealt = Math.max(1, Math.round(base));
    p.hp -= dealt;
    p.img.setTintFill(0xffffff);
    this.scene.time.delayedCall(60, () => p.img.active && p.img.clearTint());
    if (p.hp <= 0) {
      play('break');
      burst(this.scene, p.x, p.y - 8, PAL.lime, 14, 110);
      this.removePup(p);
    } else if (p.state !== 'bite') {
      // Knocked out of its wind-up.
      p.state = 'rest'; p.ms = 0;
    }
    return dealt;
  }

  private removePup(p: Pup) {
    p.img.destroy(); p.shadow.destroy();
    this.pups = this.pups.filter((x) => x !== p);
  }

  private updatePups(ms: number, hunter: Hunter) {
    const pack = this.def.pack;
    if (!pack) return;
    // The pack scatters when the leader falls.
    if (!this.alive) {
      this.packTele?.clear();
      for (const p of [...this.pups]) { burst(this.scene, p.x, p.y - 8, PAL.amber, 6, 60); this.removePup(p); }
      return;
    }
    const dt = ms / 1000;
    const g = this.packTele?.clear();
    if (!g) return;
    for (const p of this.pups) {
      p.ms += ms;
      const dx = hunter.x - p.x, dy = hunter.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (p.state === 'run') {
        if (d < PUP_REACH && hunter.state !== 'down') { p.state = 'wind'; p.ms = 0; p.aim = Math.atan2(dy, dx); }
        else if (d > 14) {
          p.x += (dx / d) * pack.speed * dt; p.y += (dy / d) * pack.speed * dt;
          p.walkMs += ms;
        }
      } else if (p.state === 'wind') {
        const k = Math.min(1, p.ms / PUP_WIND_MS);
        g.fillStyle(HEX(PAL.red), 0.15 + 0.25 * k).fillCircle(p.x + Math.cos(p.aim) * 12, p.y + Math.sin(p.aim) * 8, 12);
        if (k >= 1) { p.state = 'bite'; p.ms = 0; play('slash'); }
      } else if (p.state === 'bite') {
        p.x += Math.cos(p.aim) * 90 * dt; p.y += Math.sin(p.aim) * 90 * dt;
        if (p.ms < 30 && Math.hypot(hunter.x - p.x, hunter.y - p.y) < PUP_REACH + 2) {
          this.hurtBy(hunter, pack.biteDamage, p.x, p.y, this.hunterDefense, this.onHurt);
        }
        if (p.ms >= 160) { p.state = 'rest'; p.ms = 0; }
      } else if (p.ms >= PUP_REST_MS) {
        p.state = 'run'; p.ms = 0;
      }
      const w = this.scene.physics.world.bounds;
      p.x = Phaser.Math.Clamp(p.x, w.x + 10, w.right - 10);
      p.y = Phaser.Math.Clamp(p.y, w.y + 70, w.bottom - 10);
      p.img.setPosition(p.x, p.y).setDepth(p.y).setFlipX(dx < 0)
        .setTexture(`rf-pup-${p.state === 'run' ? Math.floor(p.walkMs / 120) % 2 : 0}`);
      p.shadow.setPosition(p.x, p.y).setDepth(p.y - 60);
    }
  }

  protected showPartBroken(id: string) {
    const part = this.def.parts.find((p) => p.id === id)!;
    const bx = this.x + part.region.x * this.facing, by = this.y + part.region.y;
    burst(this.scene, bx, by, PAL.lime, 18, 130);
    if (id === 'jaw') this.head.setTexture(this.enraged ? 'rf-head-broken' : 'rf-head-broken');
    if (id === 'quills') this.quillsImg.setTexture('rf-quills-broken');
    if (id === 'haunches') this.haunch.setTexture('rf-haunch-broken');
  }

  protected animate(walking: boolean) {
    const f = walking ? [0, 1, 0, 2][Math.floor(this.walkMs / 110) % 4] : 0;
    this.bodyImg.setTexture(`rf-body-${this.enraged ? 'rage-' : ''}${f}`);
    if (!this.state.parts.jaw.broken) this.head.setTexture(this.enraged ? 'rf-head-rage' : 'rf-head');
  }

  protected onPark(): void {
    for (const q of this.quills) q.img.destroy();
    this.quills = [];
    // The pack does not follow between areas.
    for (const p of [...this.pups]) this.removePup(p);
    this.packTele?.clear();
  }

  destroy(): void {
    for (const q of this.quills) q.img.destroy();
    for (const p of this.pups) { p.img.destroy(); p.shadow.destroy(); }
    this.packTele?.destroy();
    super.destroy();
  }
}
