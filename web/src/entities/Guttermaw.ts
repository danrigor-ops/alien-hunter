import Phaser from 'phaser';
import type { AlienMoveDef } from '../data/aliens';
import { STUN_MS } from '../data/environment';
import { GM_CLAWS, GM_H, GM_HIDE, GM_JAW, GM_ORIGIN, GM_SAC, GM_W } from '../gfx/art/guttermaw';
import { HEX, PAL } from '../gfx/palette';
import { play } from '../audio/sfx';
import { AlienBase, type Motion } from './AlienBase';
import type { Hunter } from './Hunter';
import { burst, ring, shake } from './fx';

const CHOMP_R = 64;
const CHOMP_HALF = 0.6;
const SLAM_R = 66;
const ROAR_R = 125;
const CHARGE_LEN = 180;
const CHARGE_HALF_WIDTH = 18;
const ERUPT_R = 36;
/** Underground: fraction of the burrow spent travelling; the rest is the eruption warning. */
const DIG_SHARE = 0.7;
const DIG_FAST = 125;
const DIG_SLOW = 18;
/** Hunter speed (px/s) the Guttermaw can feel through the floor. */
const FEEL_SPEED = 15;

/**
 * Guttermaw (Ch2.4): a huge sewer maw that hunts by vibration. Burrow Strike takes it under
 * the floor, where it follows a moving hunter fast and a still one barely at all, then
 * erupts under a marked circle. Bellow is a ring that stuns, Gulp Charge a line that tracks
 * then locks, Body Slam a ring round it, and up close it chomps.
 */
export class Guttermaw extends AlienBase {
  private bodyImg!: Phaser.GameObjects.Image;
  private jaw!: Phaser.GameObjects.Image;
  private sac!: Phaser.GameObjects.Image;
  private claws!: Phaser.GameObjects.Image;
  private hide!: Phaser.GameObjects.Image;
  private mound: Phaser.GameObjects.Image | null = null;
  private burrowed = false;
  private burrowCd = 3000;
  private roarCd = 2000;
  private heaveMs = 0;
  /** The last hunter position it felt while underground. */
  private felt = { x: 0, y: 0 };

  protected revealDist = 120;
  protected revealMs = 1400;
  protected staggerMs = 1200;
  protected enragedSpeedMul = 1.2;

  protected buildSprites() {
    this.bodyImg = this.scene.add.image(0, 0, 'gm-body-0').setOrigin(GM_ORIGIN.x / GM_W, GM_ORIGIN.y / GM_H);
    this.hide = this.scene.add.image(GM_HIDE.x, GM_HIDE.y, 'gm-hide');
    this.sac = this.scene.add.image(GM_SAC.x, GM_SAC.y, 'gm-sac-0');
    this.claws = this.scene.add.image(GM_CLAWS.x, GM_CLAWS.y, 'gm-claws');
    this.jaw = this.scene.add.image(GM_JAW.x, GM_JAW.y, 'gm-jaw-0');
    return [this.bodyImg, this.hide, this.sac, this.claws, this.jaw];
  }

  protected sprites() { return [this.bodyImg, this.hide, this.sac, this.claws, this.jaw]; }

  protected flashTargets(id: string) {
    if (id === 'jaw' || id === 'gullet') return [this.jaw];
    if (id === 'sac') return [this.sac];
    if (id === 'claws') return [this.claws];
    if (id === 'hide') return [this.hide];
    return [];
  }

  protected warnAt() { return { x: this.x, y: this.y - 76 }; }

  /** Underground it cannot be hit, trapped or stunned. */
  canBeHitBy(swingId: number): boolean { return !this.burrowed && super.canBeHitBy(swingId); }
  trap(ms: number): boolean { return !this.burrowed && super.trap(ms); }
  envHit(damage: number, stunMs: number, scaldMs: number) {
    if (this.burrowed) return { dealt: 0, killed: false, stunned: false };
    return super.envHit(damage, stunMs, scaldMs);
  }

  /** True while it is under the floor (for tests and the HUD). */
  get underground() { return this.burrowed; }
  /** Where it last felt the hunter, for tests. */
  get lastFelt() { return { ...this.felt }; }

  protected moveOptions(dist: number): [AlienMoveDef, number][] {
    const m = this.def.moves;
    const out: [AlienMoveDef, number][] = [];
    if (dist < 70) out.push([m.chomp, 4]);
    if (dist < 64) out.push([m.slam, 2]);
    if (dist < 130 && this.roarCd <= 0) out.push([m.roar, this.enraged ? 3 : 2]);
    if (dist > 90 && dist < 260) out.push([m.charge, 3]);
    if (this.burrowCd <= 0) out.push([m.burrow, dist > 80 ? 3 : 1]);
    return out;
  }

  protected drawTelegraph(mv: AlienMoveDef, k: number, hunter: Hunter) {
    const g = this.tele.clear();
    const red = HEX(PAL.red), amber = HEX(PAL.amber);
    const ox = this.x, oy = this.y;
    if (mv.id === 'chomp') {
      this.aim = Math.atan2(hunter.y - oy, hunter.x - ox);
      this.wedgeTelegraph(CHOMP_R, CHOMP_HALF, k);
      if (!this.state.parts.jaw.broken) this.jaw.setTexture(`gm-jaw-${this.enraged ? 'rage-' : ''}${Math.min(2, Math.floor(k * 3))}`);
    } else if (mv.id === 'slam') {
      g.fillStyle(red, 0.08 + 0.2 * k).fillEllipse(ox, oy, SLAM_R * 2 * k, SLAM_R * 1.1 * k);
      g.lineStyle(1, amber, 0.9).strokeEllipse(ox, oy, SLAM_R * 2, SLAM_R * 1.1);
      this.lift = 10 * Math.sin(k * Math.PI / 2);
    } else if (mv.id === 'roar') {
      g.fillStyle(red, 0.05 + 0.12 * k).fillEllipse(ox, oy, ROAR_R * 2 * k, ROAR_R * 1.1 * k);
      g.lineStyle(1, amber, 0.9).strokeEllipse(ox, oy, ROAR_R * 2, ROAR_R * 1.1);
      if (!this.state.parts.sac.broken) this.sac.setTexture(`gm-sac-${Math.min(2, Math.floor(k * 3))}`);
    } else if (mv.id === 'charge') {
      if (k < 0.7) {
        const want = Math.atan2(hunter.y - oy, hunter.x - ox);
        this.aim += Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(want - this.aim), -0.035, 0.035);
      }
      const ex = ox + Math.cos(this.aim) * CHARGE_LEN, ey = oy + Math.sin(this.aim) * CHARGE_LEN;
      g.lineStyle(CHARGE_HALF_WIDTH * 2, red, 0.1 + 0.15 * k).lineBetween(ox, oy, ex, ey);
      g.lineStyle(1, k < 0.7 ? amber : 0xffffff, 0.9).lineBetween(ox, oy, ex, ey);
      if (!this.state.parts.jaw.broken) this.jaw.setTexture(`gm-jaw-${this.enraged ? 'rage-' : ''}${k > 0.5 ? 2 : 1}`);
    } else if (mv.id === 'burrow') {
      // Claws dig: the body sinks.
      this.container.setScale(this.facing, 1 - 0.5 * k);
      if (Math.floor(this.aiMs / 90) % 2 === 0) burst(this.scene, this.x + Phaser.Math.Between(-24, 24), this.y - 2, '#7a8090', 2, 50);
    }
  }

  protected onActiveStart(mv: AlienMoveDef, hunter: Hunter) {
    this.container.setScale(this.facing, 1);
    if (mv.id === 'chomp') play('slash');
    if (mv.id === 'charge') play('roar');
    if (mv.id === 'slam') { this.lift = 0; play('break'); shake(this.scene, 260, 0.008); ring(this.scene, this.x, this.y, PAL.amber, SLAM_R, 300); }
    if (mv.id === 'roar') { play('roar'); shake(this.scene, 500, 0.006); this.roarCd = 7000; }
    if (mv.id === 'burrow') {
      this.burrowed = true;
      this.felt = { x: hunter.x, y: hunter.y };
      this.container.setVisible(false);
      this.shadow.setVisible(false);
      this.aura?.setVisible(false);
      this.mound ??= this.scene.add.image(this.x, this.y, 'gm-mound-0').setOrigin(0.5, 1);
      this.mound.setVisible(true).setPosition(this.x, this.y + 4);
      play('break');
    }
  }

  protected activeStep(mv: AlienMoveDef, k: number, hunter: Hunter): Motion {
    const g = this.tele;
    if (mv.id === 'chomp') {
      if (k > 0.3 && this.inWedge(hunter, CHOMP_R, CHOMP_HALF)) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      if (k >= 1 && !this.state.parts.jaw.broken) this.jaw.setTexture(this.enraged ? 'gm-jaw-rage-0' : 'gm-jaw-0');
      return { vx: Math.cos(this.aim) * 60 * (1 - k), vy: Math.sin(this.aim) * 60 * (1 - k), walking: false };
    }
    if (mv.id === 'slam') {
      if (Math.hypot(hunter.x - this.x, (hunter.y - this.y) / 0.55) < SLAM_R) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
    } else if (mv.id === 'roar') {
      const r = ROAR_R * Math.min(1, 0.2 + k);
      g.clear().lineStyle(5, 0xfff2c0, 0.9 * (1 - k)).strokeEllipse(this.x, this.y, r * 2, r * 1.1);
      g.lineStyle(2, HEX(PAL.amber), 0.8 * (1 - k)).strokeEllipse(this.x, this.y, r * 1.6, r * 0.88);
      if (!this.hitDone && Math.hypot(hunter.x - this.x, (hunter.y - this.y) / 0.55) < r) {
        this.hitDone = true;
        if (this.hurtBy(hunter, mv.damage, this.x, this.y, this.hunterDefense, this.onHurt)) hunter.stun(STUN_MS);
      }
    } else if (mv.id === 'charge') {
      if (!this.hitDone && Math.hypot(hunter.x - this.x, hunter.y - this.y) < CHARGE_HALF_WIDTH + 12) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      if (Math.floor(this.aiMs / 60) % 2 === 0) burst(this.scene, this.x - Math.cos(this.aim) * 20, this.y - 2, '#7a8090', 2, 40);
      const v = CHARGE_LEN / (mv.activeMs / 1000);
      return { vx: Math.cos(this.aim) * v, vy: Math.sin(this.aim) * v, walking: true };
    } else if (mv.id === 'burrow') {
      g.clear();
      if (k < DIG_SHARE) {
        // It feels footsteps: a moving hunter is followed fast, a still one barely at all.
        const hb = hunter.sprite.body as Phaser.Physics.Arcade.Body;
        const moving = Math.hypot(hb.velocity.x, hb.velocity.y) > FEEL_SPEED || hunter.isDodging;
        if (moving) this.felt = { x: hunter.x, y: hunter.y };
        const dx = this.felt.x - this.x, dy = this.felt.y - this.y, d = Math.hypot(dx, dy);
        const sp = (moving ? DIG_FAST : DIG_SLOW) * (this.enraged ? 1.15 : 1);
        this.mound?.setPosition(this.x, this.y + 4).setDepth(this.y).setTexture(`gm-mound-${Math.floor(this.aiMs / 120) % 2}`);
        if (Math.floor(this.aiMs / 100) % 2 === 0) burst(this.scene, this.x, this.y - 4, '#7a8090', 1, 40);
        if (d > 6) return { vx: (dx / d) * sp, vy: (dy / d) * sp, walking: false };
        return { vx: 0, vy: 0, walking: false };
      }
      // Eruption warning, then it bursts up.
      const w = (k - DIG_SHARE) / (1 - DIG_SHARE);
      g.fillStyle(HEX(PAL.red), 0.1 + 0.25 * w).fillEllipse(this.x, this.y, ERUPT_R * 2, ERUPT_R * 1.1);
      g.lineStyle(1, HEX(PAL.amber), 0.9).strokeEllipse(this.x, this.y, ERUPT_R * 2, ERUPT_R * 1.1);
      g.lineStyle(1, HEX(PAL.amber), 0.6).strokeEllipse(this.x, this.y, ERUPT_R * 2 * (2 - w), ERUPT_R * 1.1 * (2 - w));
      if (w >= 0.97 && this.burrowed) {
        this.surface();
        shake(this.scene, 400, 0.01);
        ring(this.scene, this.x, this.y, PAL.amber, ERUPT_R + 10, 360);
        burst(this.scene, this.x, this.y - 10, '#7a8090', 24, 160);
        if (Math.hypot(hunter.x - this.x, (hunter.y - this.y) / 0.55) < ERUPT_R) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      }
    }
    return { vx: 0, vy: 0, walking: false };
  }

  private surface() {
    this.burrowed = false;
    this.container.setVisible(true).setScale(this.facing, 1);
    this.shadow.setVisible(true);
    this.aura?.setVisible(true);
    this.mound?.setVisible(false);
  }

  protected onActiveEnd(mv: AlienMoveDef) {
    if (mv.id === 'burrow') { if (this.burrowed) this.surface(); this.burrowCd = this.enraged ? 5000 : 7000; }
    if (mv.id === 'roar' && !this.state.parts.sac.broken) this.sac.setTexture('gm-sac-0');
    if ((mv.id === 'charge' || mv.id === 'chomp') && !this.state.parts.jaw.broken) this.jaw.setTexture(this.enraged ? 'gm-jaw-rage-0' : 'gm-jaw-0');
  }

  protected tick(ms: number) {
    this.burrowCd = Math.max(0, this.burrowCd - ms);
    this.roarCd = Math.max(0, this.roarCd - ms);
    this.heaveMs += ms;
    // A burrow cut short for any reason brings it back up.
    if (this.burrowed && !(this.ai === 'active' && this.move?.id === 'burrow')) this.surface();
    if (!(this.move?.id === 'slam' && this.ai === 'telegraph') && this.lift > 0) this.lift = Math.max(0, this.lift - ms * 0.1);
  }

  protected showPartBroken(id: string) {
    const part = this.def.parts.find((p) => p.id === id)!;
    burst(this.scene, this.x + part.region.x * this.facing, this.y + part.region.y, PAL.amber, 22, 150);
    if (id === 'jaw') this.jaw.setTexture('gm-jaw-broken');
    if (id === 'sac') this.sac.setTexture('gm-sac-broken');
    if (id === 'claws') this.claws.setTexture('gm-claws-broken');
    if (id === 'hide') this.hide.setTexture('gm-hide-broken');
  }

  protected animate(walking: boolean) {
    const f = Math.floor((walking ? this.walkMs : this.heaveMs) / (walking ? 200 : 600)) % 2;
    this.bodyImg.setTexture(`gm-body-${this.enraged ? 'rage-' : ''}${f}`);
    const busy = this.ai === 'telegraph' || this.ai === 'active';
    if (!this.state.parts.jaw.broken && !busy) this.jaw.setTexture(this.enraged ? 'gm-jaw-rage-0' : 'gm-jaw-0');
  }

  protected onPark(): void {
    if (this.burrowed) this.surface();
    this.lift = 0;
  }

  destroy(): void {
    this.mound?.destroy();
    super.destroy();
  }
}
