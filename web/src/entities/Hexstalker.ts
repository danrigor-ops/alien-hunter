import Phaser from 'phaser';
import type { AlienMoveDef } from '../data/aliens';
import {
  BLADE_PIVOT, BLADE_TEX_PIVOT, BODY_H, BODY_ORIGIN, BODY_W, CREST_ANCHOR, FAR_BLADE_REST, PLATING_ANCHOR,
  HX_ANIM_MS, HX_ANIMS, HX_ART_FRAME, HX_ART_ORIGIN, HX_ART_SCALE, HX_FRAMES,
} from '../gfx/art/hexstalker';
import { HEX, PAL } from '../gfx/palette';
import { AlienBase, type Motion } from './AlienBase';
import type { Hunter } from './Hunter';
import { burst, ring } from './fx';
import { play } from '../audio/sfx';

const CLOAK_ALPHA = 0.06;
/** Neural Surge (Mutated Hexstalker): ring speed, reach and the gap between the three rings. */
const SURGE_SPEED = 150;
const SURGE_MAX = 190;
const SURGE_GAP_MS = 380;
/** How long a reaction frame (a part breaking, the enrage screech) holds before the pose resumes. */
const REACT_MS = 650;
/** Crest glow centre in feet-origin space (facing right), matched to the idle frame. */
const CREST_GLOW = { x: 34, y: -98 };
/** Life on top of the frames: breathing, step bounce, wind-up shudder, strike stretch, hit flinch. */
const BREATHE_MS = 620;
const FLINCH_MS = 140;
const TRAIL_EVERY_MS = 45;

/**
 * Hexstalker: the Ghost Rail mantis. Two scythes with their own attacks, a crest
 * pulse, a long lunge, and a cloak it uses to ambush once enraged. Shared
 * hit, break, enrage, retreat and death handling lives in AlienBase.
 */
export class Hexstalker extends AlienBase {
  private bodyImg!: Phaser.GameObjects.Image;
  private crest!: Phaser.GameObjects.Image;
  private blade!: Phaser.GameObjects.Image;
  private farBlade!: Phaser.GameObjects.Image;
  private plating!: Phaser.GameObjects.Image;
  /** Dennis's final art: one frame at a time. The code-drawn parts above stay hidden. */
  private art!: Phaser.GameObjects.Image;
  private reactFrame = -1;
  private reactMs = 0;
  private capturedShown = false;
  private glow!: Phaser.GameObjects.Image;
  private lifeMs = 0;
  private flinchMs = 0;
  private trailMs = 0;
  private cloakCooldown = 6000;
  private rippleMs = 0;
  private cloakTarget = { x: 0, y: 0 };
  /** Alpha (M11.3): the current attack has already chained once; set as a chained follow-up starts. */
  private chained = false;
  private chaining = false;
  /** Mutated (M11.3): Neural Surge shock rings still rolling outward. */
  private rings: { cx: number; cy: number; delay: number; r: number; hit: boolean }[] = [];
  private ringG: Phaser.GameObjects.Graphics | null = null;
  private surgeCd = 3000;

  protected revealDist = 70;
  protected revealMs = 1300;
  protected staggerMs = 1100;
  protected enragedSpeedMul = 1.3;
  protected enragedTeleMul = 0.8;
  protected retreatSpeedMul = 2.2;
  protected backsOff = false;
  protected approachSlack = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, def: AlienBase['def']) {
    super(scene, x, y, def);
    this.shadow.setScale(2.8, 2.2);
  }

  protected buildSprites() {
    this.farBlade = this.scene.add.image(BLADE_PIVOT.x - 5, BLADE_PIVOT.y - 3, 'hx-blade-far')
      .setOrigin(BLADE_TEX_PIVOT.x / 62, BLADE_TEX_PIVOT.y / 46).setRotation(FAR_BLADE_REST);
    this.bodyImg = this.scene.add.image(0, 0, 'hx-body-0').setOrigin(BODY_ORIGIN.x / BODY_W, BODY_ORIGIN.y / BODY_H);
    this.plating = this.scene.add.image(PLATING_ANCHOR.x, PLATING_ANCHOR.y, 'hx-plating');
    this.crest = this.scene.add.image(CREST_ANCHOR.x, CREST_ANCHOR.y + 2, 'hx-crest').setOrigin(0.5, 1);
    this.blade = this.scene.add.image(BLADE_PIVOT.x, BLADE_PIVOT.y, 'hx-blade')
      .setOrigin(BLADE_TEX_PIVOT.x / 62, BLADE_TEX_PIVOT.y / 46);
    this.art = this.scene.add.image(0, 0, 'hx-art', HX_FRAMES.idle)
      .setOrigin(HX_ART_ORIGIN.x / HX_ART_FRAME.w, HX_ART_ORIGIN.y / HX_ART_FRAME.h).setScale(HX_ART_SCALE);
    for (const i of [this.farBlade, this.bodyImg, this.plating, this.crest, this.blade]) i.setVisible(false);
    this.glow = this.scene.add.image(CREST_GLOW.x, CREST_GLOW.y, 'glow').setBlendMode(Phaser.BlendModes.ADD)
      .setTint(HEX(PAL.violet)).setScale(0.5).setAlpha(0);
    return [this.farBlade, this.bodyImg, this.plating, this.crest, this.blade, this.art, this.glow];
  }

  protected sprites() { return [this.art]; }

  protected flashTargets(id: string) {
    const of: Record<string, Phaser.GameObjects.Image[]> = {
      crest: [this.crest], scythe_r: [this.blade], scythe_l: [this.farBlade], plating: [this.plating], neural: [this.plating],
    };
    this.flinchMs = FLINCH_MS;
    return of[id] ? [this.art] : [];
  }

  /** Holds a reaction frame for a moment before the pose logic takes over again. */
  private react(frame: number) {
    this.reactFrame = frame;
    this.reactMs = REACT_MS;
    this.art.setFrame(frame);
  }

  /** The standing pose: a severed scythe or broken plating shows from then on; otherwise idle or a walk step. */
  private baseFrame(walking: boolean, step = 0): number {
    const p = this.state.parts;
    const A = HX_ANIMS;
    if (p.scythe_r?.broken && p.scythe_l?.broken) return A.bothSevered[Math.floor(this.lifeMs / HX_ANIM_MS.stumps) % A.bothSevered.length];
    if (p.scythe_r?.broken || p.scythe_l?.broken) return A.oneSevered[0];
    if (p.plating?.broken) return HX_FRAMES.platingBroken;
    if (!walking) return A.idle[Math.floor(this.lifeMs / HX_ANIM_MS.idle) % A.idle.length];
    return A.walk[step % A.walk.length];
  }

  /** The frame for the move in hand, or null to use the standing pose. */
  private moveFrame(): number | null {
    const mv = this.move;
    if (!mv || (this.ai !== 'telegraph' && this.ai !== 'active')) return null;
    const A = HX_ANIMS;
    const tele = this.ai === 'telegraph';
    const k = Math.min(0.999, this.aiMs / Math.max(1, tele ? mv.telegraphMs : mv.activeMs));
    const at = (list: readonly number[]) => list[Math.floor(k * list.length)];
    if (mv.id === 'slashL') return at(tele ? A.chopWindup : A.chop);
    if (mv.id === 'slashR') return at(tele ? A.sweepWindup : A.sweep);
    if (mv.id === 'weakSlash') return tele ? A.sweepWindup[0] : A.spin[0];
    if (mv.id === 'lunge') return tele ? A.sweepWindup[0] : at(A.lunge);
    if (mv.id === 'crestPulse' || mv.id === 'surge') return at(A.pulse);
    if (mv.id === 'cloak') return HX_FRAMES.cloak;
    return null;
  }

  // ---------- look ----------
  protected applyHiddenVisual() {
    const reveal = this.sight.revealCloak;
    this.container.setAlpha(reveal ? 0.4 : CLOAK_ALPHA);
    if (reveal) for (const i of this.sprites()) i.setTintFill(HEX(PAL.magenta));
    this.shadow.setAlpha(reveal ? 0.4 : 0.15);
  }

  protected applyVisibleVisual() {
    this.container.setAlpha(1);
    this.restoreTint();
    this.shadow.setAlpha(0.8);
  }

  protected decloakFx() { burst(this.scene, this.x, this.y - 40, PAL.cyan, 16, 120); }
  protected warnAt() { return { x: this.x + 20 * this.facing, y: this.y - 98 }; }
  protected placeShadow() { this.shadow.setPosition(this.x - 8 * this.facing, this.y); }
  protected hunterBehind(h: Hunter) {
    return h.y < this.y - 4 && h.y > this.y - 100 && Math.abs(h.x - (this.x - 10 * this.facing)) < 70;
  }

  protected showPartBroken(id: string) {
    if (id === 'crest') {
      this.crest.setTexture('hx-crest-broken');
      burst(this.scene, this.x + 22 * this.facing, this.y - 80, '#7ff8ea', 24, 160);
    } else if (id === 'scythe_r' || id === 'scythe_l') {
      const far = id === 'scythe_l';
      const img = far ? this.farBlade : this.blade;
      img.setTexture(far ? 'hx-blade-stump-far' : 'hx-blade-stump').setRotation(0);
      const part = this.def.parts.find((p) => p.id === id)!;
      const bx = this.x + part.region.x * this.facing, by = this.y + part.region.y;
      burst(this.scene, bx, by, PAL.lime, 24, 160);
      const dropX = bx + 30 * this.facing, dropY = this.y + (far ? 8 : 14);
      const sev = this.scene.add.image(bx, by, 'hx-scythe').setScale(0.55).setDepth(by).setFlipX(this.facing < 0);
      this.scene.tweens.add({ targets: sev, x: dropX, duration: 550, ease: 'Linear' });
      this.scene.tweens.add({
        targets: sev, y: dropY, angle: 360 * this.facing, duration: 550, ease: 'Bounce.easeOut',
        onComplete: () => sev.setDepth(dropY - 4).setAngle(0),
      });
    } else if (id === 'plating') {
      this.plating.setTexture('hx-plating-broken');
      burst(this.scene, this.x + PLATING_ANCHOR.x * this.facing, this.y + PLATING_ANCHOR.y, '#7fb8bc', 20, 150);
      burst(this.scene, this.x + PLATING_ANCHOR.x * this.facing, this.y + PLATING_ANCHOR.y, PAL.magenta, 10, 90);
    }
    this.crest.setScale(1);
    const react: Record<string, number> = {
      crest: HX_ANIMS.crestReact[0], scythe_r: HX_ANIMS.severReact[0], scythe_l: HX_ANIMS.severReact[0], plating: HX_FRAMES.platingBroken,
    };
    if (react[id] !== undefined) this.react(react[id]);
  }

  protected onEnraged() {
    this.react(HX_ANIMS.pulse[0]);
    this.cloakCooldown = 1500;
    if (!this.state.parts.crest.broken) this.crest.setTexture('hx-crest-rage');
    this.crest.setScale(1);
  }

  protected onRetreatStart() { this.crest.setScale(1); }

  protected onDeath() {
    // The base squashes the container as it falls; the lying frame is already flat, so undo that for the art.
    // Staggers, collapses, then lies where it fell.
    this.art.setFrame(HX_ANIMS.fall[0]).setPosition(0, 0).setRotation(0).setScale(HX_ART_SCALE);
    HX_ANIMS.fall.forEach((f, i) => { if (i) this.scene.time.delayedCall(i * 260, () => this.art.setFrame(f)); });
    this.glow.setVisible(false);
    this.scene.tweens.add({ targets: this.art, scaleY: HX_ART_SCALE / 0.6, duration: 1000, ease: 'Quad.easeIn' });
    this.scene.tweens.add({ targets: [this.blade, this.farBlade], rotation: 1.4, duration: 900, ease: 'Bounce.easeOut' });
  }

  // ---------- moves ----------
  protected moveOptions(dist: number): [AlienMoveDef, number][] {
    const m = this.def.moves;
    const opts: [AlienMoveDef, number][] = [];
    if (dist < 78) opts.push(...this.slashOptions());
    if (m.surge && this.surgeCd <= 0 && this.rings.length === 0 && dist < 170) opts.push([m.surge, this.enraged ? 4 : 2]);
    if (dist < 70 && this.enraged) opts.push([m.crestPulse, 3]);
    if (dist < 55) opts.push([m.crestPulse, 1]);
    if (dist > 85 && dist < 210) opts.push([m.lunge, 3]);
    if (this.enraged && this.cloakCooldown <= 0 && dist > 50) opts.push([m.cloak, 2]);
    return opts;
  }

  /** Scythe attacks still available: each severed scythe removes its own; both gone leaves the stump swipe. */
  private slashOptions(): [AlienMoveDef, number][] {
    const m = this.def.moves;
    const out: [AlienMoveDef, number][] = [];
    if (!this.disabledMoves.has('slashR')) out.push([m.slashR, 5]);
    if (!this.disabledMoves.has('slashL')) out.push([m.slashL, 4]);
    if (out.length === 0) out.push([m.weakSlash, 5]);
    return out;
  }

  /** The scythe image a slash move swings, if any. */
  private slashArm(id: string): Phaser.GameObjects.Image | null {
    if (id === 'slashR') return this.blade;
    if (id === 'slashL') return this.farBlade;
    if (id === 'weakSlash') return this.state.parts.scythe_r?.broken ? this.blade : this.farBlade;
    return null;
  }

  private armRest(img: Phaser.GameObjects.Image): number {
    return img === this.farBlade && !this.state.parts.scythe_l?.broken ? FAR_BLADE_REST : 0;
  }

  /** Reach and half-angle of each scythe attack's wedge. The left chop is longer and narrower. */
  private wedge(id: string): { r: number; half: number } {
    if (id === 'slashL') return { r: 76, half: 0.55 };
    if (id === 'weakSlash') return { r: 60, half: 0.95 };
    return { r: 82, half: 0.95 };
  }

  /** Slashes are limited to the side the mantis is facing. */
  protected aimFor(mv: AlienMoveDef, hunter: Hunter): number {
    const a = Math.atan2(hunter.y - this.y, hunter.x - this.x);
    if (mv.id === 'lunge') return a;
    const base = this.facing > 0 ? 0 : Math.PI;
    return base + Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(a - base), -1.1, 1.1);
  }

  protected drawTelegraph(mv: AlienMoveDef, k: number) {
    const g = this.tele.clear();
    const red = HEX(PAL.red), amber = HEX(PAL.amber);
    const arm = this.slashArm(mv.id);
    if (arm) {
      arm.setRotation(this.armRest(arm) - (mv.id === 'slashL' ? 0.8 : 1.0) * k);
      const { r: R, half } = this.wedge(mv.id);
      const cx = this.x + Math.cos(this.aim) * 6, cy = this.y + Math.sin(this.aim) * 6;
      g.fillStyle(red, 0.12).slice(cx, cy, R, this.aim - half, this.aim + half, false).fillPath();
      g.fillStyle(red, 0.22 + 0.2 * k).slice(cx, cy, R * k, this.aim - half, this.aim + half, false).fillPath();
      g.lineStyle(1, amber, 0.9).slice(cx, cy, R, this.aim - half, this.aim + half, false).strokePath();
      if (mv.id === 'slashL') {
        // The chop gets a centre line so it reads differently from the wide sweep.
        g.lineStyle(2, amber, 0.5 + 0.5 * k).lineBetween(cx, cy, cx + Math.cos(this.aim) * R, cy + Math.sin(this.aim) * R);
      }
    } else if (mv.id === 'lunge') {
      this.container.setScale(this.facing, 1 - 0.08 * k);
      const L = 170, W = 30;
      const ux = Math.cos(this.aim), uy = Math.sin(this.aim);
      const nx = -uy * W / 2, ny = ux * W / 2;
      const quad = (len: number) => [
        { x: this.x + nx, y: this.y + ny }, { x: this.x + ux * len + nx, y: this.y + uy * len + ny },
        { x: this.x + ux * len - nx, y: this.y + uy * len - ny }, { x: this.x - nx, y: this.y - ny },
      ];
      g.fillStyle(red, 0.12).fillPoints(quad(L), true);
      g.fillStyle(red, 0.25 + 0.15 * k).fillPoints(quad(L * k), true);
      g.lineStyle(1, amber, 0.9).strokePoints(quad(L), true);
      // Chevrons point the way
      g.lineStyle(2, amber, 0.8);
      for (let i = 1; i <= 4; i++) {
        const d = ((i * 40 + this.aiMs * 0.12) % L);
        const px = this.x + ux * d, py = this.y + uy * d;
        g.beginPath();
        g.moveTo(px + nx * 0.6 - ux * 6, py + ny * 0.6 - uy * 6);
        g.lineTo(px, py);
        g.lineTo(px - nx * 0.6 - ux * 6, py - ny * 0.6 - uy * 6);
        g.strokePath();
      }
    } else if (mv.id === 'crestPulse') {
      this.crest.setScale(1 + 0.25 * k);
      // Concentric dashed rings converge: a different shape and rhythm from the slashes.
      const mag = HEX(PAL.magenta);
      g.lineStyle(1, mag, 0.9);
      for (let i = 0; i < 24; i += 2) {
        const a0 = (i / 24) * Math.PI * 2 + this.aiMs / 400, a1 = ((i + 1) / 24) * Math.PI * 2 + this.aiMs / 400;
        g.beginPath();
        g.moveTo(this.x + Math.cos(a0) * 96, this.y + Math.sin(a0) * 53);
        g.lineTo(this.x + Math.cos(a1) * 96, this.y + Math.sin(a1) * 53);
        g.strokePath();
      }
      g.fillStyle(mag, 0.1 + 0.2 * k).fillEllipse(this.x, this.y, 192 * k, 106 * k);
    } else if (mv.id === 'cloak') {
      this.container.setAlpha(1 - k * (1 - CLOAK_ALPHA));
    } else if (mv.id === 'surge') {
      // Rings ripple out from its feet and the crest flares: three waves are coming.
      this.crest.setScale(1 + 0.3 * k);
      const vio = HEX(PAL.violet);
      for (let i = 0; i < 3; i++) {
        const r = ((this.aiMs / 6 + i * 22) % 66) + 10;
        g.lineStyle(2, vio, 0.8 * (1 - r / 76)).strokeEllipse(this.x, this.y, r * 2, r * 1.1);
      }
      g.fillStyle(HEX(PAL.magenta), 0.1 + 0.25 * k).fillEllipse(this.x, this.y, 40 * k, 22 * k);
    }
  }

  protected onTelegraphStart() {
    this.chained = this.chaining;
    this.chaining = false;
  }

  protected onActiveStart(mv: AlienMoveDef, hunter: Hunter) {
    if (mv.id === 'crestPulse') play('pulse');
    if (this.slashArm(mv.id)) play('slash');
    if (mv.id === 'lunge') play('roar');
    if (mv.id === 'surge') {
      play('pulse');
      this.crest.setScale(1);
      this.surgeCd = this.enraged ? 5000 : 7000;
      for (let i = 0; i < 3; i++) this.rings.push({ cx: this.x, cy: this.y, delay: i * SURGE_GAP_MS, r: 0, hit: false });
    }
    if (mv.id === 'cloak') {
      this.cloaked = true;
      this.applyHiddenVisual();
      const side = hunter.x > this.x ? 1 : -1;
      this.cloakTarget = { x: hunter.x + side * 60, y: hunter.y - 20 + Math.floor(this.rng() * 41) };
    }
  }

  protected activeStep(mv: AlienMoveDef, k: number, hunter: Hunter): Motion {
    const arm = this.slashArm(mv.id);
    if (arm) {
      const rest = this.armRest(arm);
      const lift = mv.id === 'slashL' ? 0.8 : 1.0;
      arm.setRotation(rest - lift + (lift + 1.2) * Phaser.Math.Easing.Cubic.Out(k));
      this.drawSlashArc(mv, k);
      const w = this.wedge(mv.id);
      if (k > 0.3 && this.inWedge(hunter, w.r, w.half)) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      // Alpha Twin Reap: the right sweep flows into the left chop while both scythes are on.
      if (k >= 1 && mv.id === 'slashR' && this.isAlpha && !this.chained && !this.disabledMoves.has('slashL') && hunter.state !== 'down') {
        this.chaining = true;
        this.startMove({ ...this.def.moves.slashL, telegraphMs: 320 }, hunter);
      }
    } else if (mv.id === 'lunge') {
      this.container.setScale(this.facing, 1);
      this.blade.setRotation(0.5);
      this.tele.clear();
      if (Math.hypot(hunter.x - this.x, hunter.y - this.y) < 30) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      // Alpha: a second lunge from where the first one stopped.
      if (k >= 1 && this.isAlpha && !this.chained && hunter.state !== 'down') {
        this.chaining = true;
        this.startMove({ ...this.def.moves.lunge, telegraphMs: 450 }, hunter);
        return { vx: 0, vy: 0, walking: false };
      }
      return { vx: Math.cos(this.aim) * 310, vy: Math.sin(this.aim) * 310, walking: false };
    } else if (mv.id === 'crestPulse') {
      const r = 96 * k;
      this.tele.clear().lineStyle(3, HEX(PAL.magenta), 1 - k * 0.5).strokeEllipse(this.x, this.y, r * 2, r * 1.1);
      this.tele.lineStyle(1, 0xffffff, 0.8).strokeEllipse(this.x, this.y, r * 2 - 4, r * 1.1 - 2);
      const hd = Math.hypot((hunter.x - this.x), (hunter.y - this.y) / 0.55);
      if (Math.abs(hd - r) < 12) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
    } else if (mv.id === 'cloak') {
      const tx = this.cloakTarget.x - this.x, ty = this.cloakTarget.y - this.y;
      const td = Math.hypot(tx, ty);
      this.faceTo(hunter.x - this.x);
      if (td <= 8 || this.aiMs >= mv.activeMs) {
        // Ambush from cloak with a quick slash.
        this.decloak();
        const slash = this.slashOptions()[0][0];
        this.startMove({ ...slash, telegraphMs: 420 }, hunter);
        this.cloakCooldown = 7000;
        return { vx: 0, vy: 0, walking: false };
      }
      return { vx: (tx / td) * 130, vy: (ty / td) * 130, walking: true };
    }
    return { vx: 0, vy: 0, walking: false };
  }

  protected onActiveEnd() { this.crest.setScale(1); }

  private drawSlashArc(mv: AlienMoveDef, k: number) {
    const g = this.tele.clear();
    const { r: R, half } = this.wedge(mv.id);
    const cx = this.x + Math.cos(this.aim) * 6, cy = this.y + Math.sin(this.aim) * 6;
    const a0 = this.aim - half * this.facing, sweep = 2 * half * k * this.facing;
    g.lineStyle(4, 0xe8f4f6, 0.9 * (1 - k * 0.6));
    g.beginPath();
    g.arc(cx, cy, R * 0.85, Math.min(a0, a0 + sweep), Math.max(a0, a0 + sweep), false);
    g.strokePath();
  }

  /** The mantis wedge starts a little in front of it and catches a hunter tucked right against it. */
  protected inWedge(h: Hunter, radius: number, half: number): boolean {
    const cx = this.x + Math.cos(this.aim) * 6, cy = this.y + Math.sin(this.aim) * 6;
    const d = Math.hypot(h.x - cx, h.y - cy);
    if (d > radius) return false;
    const diff = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(h.y - cy, h.x - cx) - this.aim));
    return diff <= half || d < 20;
  }

  // ---------- per step ----------
  protected tick(ms: number, hunter: Hunter) {
    this.cloakCooldown = Math.max(0, this.cloakCooldown - ms);
    this.surgeCd = Math.max(0, this.surgeCd - ms);
    this.updateRings(ms, hunter);
    if (this.ai === 'trapped' || this.ai === 'captured') {
      this.glow.setVisible(false);
      if (!this.capturedShown) this.art.setPosition(0, 0).setRotation(0).setScale(HX_ART_SCALE);
    }
    if (this.ai === 'trapped') this.art.setFrame(HX_FRAMES.shocked);
    else if (this.ai === 'captured' && !this.capturedShown) {
      this.capturedShown = true;
      this.art.setFrame(HX_FRAMES.captured);
      this.scene.tweens.add({ targets: this.art, scaleY: HX_ART_SCALE / 0.85, duration: 600, ease: 'Quad.easeOut' });
    }
    // Heat-shimmer flicker while cloaked.
    if (this.cloaked && this.alive && !this.sight.revealCloak) {
      this.container.setAlpha(CLOAK_ALPHA + (Math.random() < 0.06 ? 0.12 : 0));
    }
  }

  /** Neural Surge rings (Mutated): each rolls outward once and hits a hunter it crosses, unless they roll through. */
  private updateRings(ms: number, hunter: Hunter) {
    if (this.rings.length === 0) return;
    if (!this.alive) { this.clearRings(); return; }
    const g = (this.ringG ??= this.scene.add.graphics().setDepth(-4990)).clear();
    const dmg = this.def.moves.surge?.damage ?? 0;
    for (const r of this.rings) {
      if (r.delay > 0) { r.delay -= ms; continue; }
      r.r += SURGE_SPEED * ms / 1000;
      const fade = 1 - r.r / SURGE_MAX;
      g.lineStyle(4, HEX(PAL.violet), 0.9 * fade).strokeEllipse(r.cx, r.cy, r.r * 2, r.r * 1.1);
      g.lineStyle(1, 0xffffff, 0.9 * fade).strokeEllipse(r.cx, r.cy, r.r * 2 - 4, r.r * 1.1 - 2);
      const hd = Math.hypot(hunter.x - r.cx, (hunter.y - r.cy) / 0.55);
      if (!r.hit && Math.abs(hd - r.r) < 8 && this.hurtBy(hunter, dmg, r.cx, r.cy, this.hunterDefense, this.onHurt)) r.hit = true;
    }
    this.rings = this.rings.filter((r) => r.r < SURGE_MAX);
    if (this.rings.length === 0) g.clear();
  }

  private clearRings() {
    this.rings = [];
    this.ringG?.clear();
  }

  protected onPark() { this.clearRings(); }

  destroy(): void {
    this.ringG?.destroy();
    super.destroy();
  }

  protected animate(walking: boolean, ms: number) {
    if (this.ai === 'reveal') this.blade.setRotation(-0.9 * Math.sin(Math.min(1, this.aiMs / 400) * Math.PI));
    if (this.ai === 'pursue') {
      this.blade.setRotation(this.armRest(this.blade) + Math.sin(this.aiMs / 300) * 0.06);
      this.farBlade.setRotation(this.armRest(this.farBlade) + Math.sin(this.aiMs / 340 + 1) * 0.05);
    }
    if (this.ai === 'recover') {
      for (const arm of [this.blade, this.farBlade]) arm.setRotation(Phaser.Math.Linear(arm.rotation, this.armRest(arm), 0.08));
    }
    const rage = this.enraged ? 'rage-' : '';
    if (this.reactMs > 0) this.reactMs -= ms;
    const shown = this.reactMs > 0 ? this.reactFrame
      : this.moveFrame() ?? (this.cloaked ? HX_FRAMES.cloak
        : this.ai === 'stagger' ? HX_ANIMS.stagger[Math.floor(this.aiMs / 160) % HX_ANIMS.stagger.length]
          : this.baseFrame(walking, Math.floor(this.walkMs / HX_ANIM_MS.walk)));
    this.art.setFrame(shown);
    this.bringToLife(shown, walking, ms);
    if (walking) {
      const f = Math.floor(this.walkMs / 140) % 4;
      this.bodyImg.setTexture(`hx-body-${rage}${[0, 1, 0, 2][f]}`);
      this.rippleMs -= ms;
      if (this.cloaked && this.rippleMs <= 0) {
        this.rippleMs = 260;
        ring(this.scene, this.x + Phaser.Math.Between(-30, 30), this.y, PAL.cyan, 10, 500);
      }
    } else {
      this.bodyImg.setTexture(`hx-body-${rage}0`);
    }
  }

  /**
   * Motion layered over the current frame so a single drawing still feels alive: it breathes and sways
   * at rest, bounces and leans as it walks, shudders and rears back in a wind-up, stretches into a strike,
   * flinches when hit, and leaves afterimages on the lunge. The crest glow pulses with it.
   */
  private bringToLife(frame: number, walking: boolean, ms: number) {
    this.lifeMs += ms;
    this.flinchMs = Math.max(0, this.flinchMs - ms);
    const t = this.lifeMs, S = HX_ART_SCALE;
    const breathe = Math.sin((t / BREATHE_MS) * Math.PI);
    let x = 0, y = 0, rot = 0.012 * Math.sin(t / 1300), sx = 1 - 0.008 * breathe, sy = 1 + 0.02 * breathe;
    if (walking && this.ai !== 'telegraph' && this.ai !== 'active') {
      const step = Math.abs(Math.sin((this.walkMs / 150) * Math.PI / 2));
      y = -2 * step;
      rot = 0.035 + 0.01 * Math.sin(this.walkMs / 150);
      sy = 1 + 0.015 * step;
    }
    const mv = this.move;
    if (mv && this.ai === 'telegraph') {
      const k = Math.min(1, this.aiMs / Math.max(1, mv.telegraphMs));
      // Rears back and trembles as it winds up; faster tremble the closer it is to striking.
      x = -4 * k + Math.sin(t / (22 - 10 * k)) * (0.4 + 0.8 * k);
      rot = -0.05 * k;
      sx = 1 - 0.04 * k;
      sy = 1 + 0.03 * k;
    } else if (mv && this.ai === 'active') {
      const k = Math.min(1, this.aiMs / 140);
      // Snaps forward and stretches, then settles.
      x = 5 * (1 - k * 0.6);
      rot = 0.04 * (1 - k);
      sx = 1.08 - 0.08 * k;
      sy = 0.95 + 0.05 * k;
      if (mv.id === 'lunge') this.afterimage(frame, ms);
    } else if (this.ai === 'recover') {
      x = Phaser.Math.Linear(this.art.x, 0, 0.15);
    }
    if (this.flinchMs > 0) {
      const f = this.flinchMs / FLINCH_MS;
      x -= 3 * f;
      sx *= 1 - 0.05 * f;
      sy *= 1 + 0.04 * f;
    }
    this.art.setPosition(x, y).setRotation(rot).setScale(S * sx, S * sy);
    // Crest glow: a slow pulse, brighter while it charges a crest move or is enraged.
    const charging = mv && (mv.id === 'crestPulse' || mv.id === 'surge') && (this.ai === 'telegraph' || this.ai === 'active');
    const crestUp = !this.state.parts.crest?.broken && ((HX_ANIMS.idle as readonly number[]).includes(frame)
      || (HX_ANIMS.walk as readonly number[]).includes(frame) || (HX_ANIMS.pulse as readonly number[]).includes(frame));
    const base = this.enraged ? 0.45 : 0.28;
    this.glow.setVisible(crestUp && !this.cloaked)
      .setPosition(CREST_GLOW.x + x, CREST_GLOW.y + y)
      .setAlpha(charging ? 0.55 + 0.35 * Math.sin(t / 60) : base + 0.15 * Math.sin(t / 380))
      .setScale(charging ? 0.7 : 0.45 + 0.05 * breathe);
  }

  /** A fading violet copy of the current frame left behind on the lunge. */
  private afterimage(frame: number, ms: number) {
    this.trailMs -= ms;
    if (this.trailMs > 0) return;
    this.trailMs = TRAIL_EVERY_MS;
    const ghost = this.scene.add.image(this.x, this.y, 'hx-art', frame)
      .setOrigin(this.art.originX, this.art.originY).setScale(HX_ART_SCALE * this.facing, HX_ART_SCALE)
      .setTintFill(HEX(PAL.violet)).setAlpha(0.35).setDepth(this.y - 1).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({ targets: ghost, alpha: 0, duration: 260, onComplete: () => ghost.destroy() });
  }
}
