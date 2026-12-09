import Phaser from 'phaser';
import type { AlienMoveDef } from '../data/aliens';
import { VS_CAPACITOR, VS_CREST, VS_H, VS_ORIGIN, VS_TALONS, VS_W, VS_WINGS } from '../gfx/art/voltshrike';
import { HEX, PAL } from '../gfx/palette';
import { play } from '../audio/sfx';
import { AlienBase, type Motion } from './AlienBase';
import type { Hunter } from './Hunter';
import { burst, ring, shake } from './fx';

const DIVE_LEN = 170;
const DIVE_HALF_WIDTH = 14;
const DIVE_LIFT = 30;
const BOLT_LEN = 230;
const BOLT_HALF_WIDTH = 8;
const STRIKE_R = 22;
const OVERCHARGE_R = 95;

/**
 * Voltshrike (M12.2): holds the middle distance and throws lightning. Arc Bolt is a
 * tracking line that locks late, Lightning Call marks circles round the hunter, Storm
 * Dive rakes a straight corridor, and Overcharge discharges the tail capacitor in a
 * wide ring. Up close it hooks with its beak and rakes with its talons.
 */
export class Voltshrike extends AlienBase {
  private bodyImg!: Phaser.GameObjects.Image;
  private wings!: Phaser.GameObjects.Image;
  private crest!: Phaser.GameObjects.Image;
  private talons!: Phaser.GameObjects.Image;
  private cap!: Phaser.GameObjects.Image;
  private strikes: { x: number; y: number }[] = [];
  private flapMs = 0;

  protected revealDist = 110;
  protected revealMs = 1300;
  protected staggerMs = 1100;

  protected buildSprites() {
    this.wings = this.scene.add.image(VS_WINGS.x, VS_WINGS.y, 'vs-wings-0');
    this.cap = this.scene.add.image(VS_CAPACITOR.x, VS_CAPACITOR.y, 'vs-cap-0');
    this.bodyImg = this.scene.add.image(0, 0, 'vs-body-0').setOrigin(VS_ORIGIN.x / VS_W, VS_ORIGIN.y / VS_H);
    this.talons = this.scene.add.image(VS_TALONS.x, VS_TALONS.y, 'vs-talons');
    this.crest = this.scene.add.image(VS_CREST.x, VS_CREST.y, 'vs-crest');
    return [this.wings, this.cap, this.bodyImg, this.talons, this.crest];
  }

  protected sprites() { return [this.wings, this.cap, this.bodyImg, this.talons, this.crest]; }

  protected flashTargets(id: string) {
    if (id === 'crest') return [this.crest];
    if (id === 'wings') return [this.wings];
    if (id === 'talons') return [this.talons];
    if (id === 'capacitor' || id === 'core') return [this.cap];
    return [];
  }

  protected warnAt() { return { x: this.x, y: this.y - 86 - this.lift }; }

  protected moveOptions(dist: number): [AlienMoveDef, number][] {
    const m = this.def.moves;
    const out: [AlienMoveDef, number][] = [];
    if (dist < 52) out.push([m.peck, 3]);
    if (dist < 62) out.push([m.rake, 4]);
    if (dist < 110) out.push([m.overcharge, this.enraged ? 5 : 2]);
    if (dist > 50 && dist < 260) out.push([m.arcBolt, 4]);
    if (dist > 80 && dist < 230) out.push([m.dive, 3]);
    if (dist < 240) out.push([m.stormCall, this.enraged ? 4 : 3]);
    return out;
  }

  protected onTelegraphStart(mv: AlienMoveDef, hunter: Hunter) {
    if (mv.id === 'stormCall') {
      // One circle on the hunter, the rest scattered round them.
      const n = this.enraged ? 5 : 3;
      this.strikes = [{ x: hunter.x, y: hunter.y }];
      for (let i = 1; i < n; i++) {
        const a = this.rng() * Math.PI * 2, r = 36 + this.rng() * 44;
        this.strikes.push({ x: hunter.x + Math.cos(a) * r, y: hunter.y + Math.sin(a) * r * 0.7 });
      }
    }
  }

  protected drawTelegraph(mv: AlienMoveDef, k: number, hunter: Hunter) {
    const g = this.tele.clear();
    const red = HEX(PAL.red), amber = HEX(PAL.amber), cyan = HEX(PAL.cyan);
    const ox = this.x, oy = this.y;
    if (mv.id === 'peck' || mv.id === 'rake') {
      this.aim = Math.atan2(hunter.y - oy, hunter.x - ox);
      this.wedgeTelegraph(mv.id === 'rake' ? 58 : 48, mv.id === 'rake' ? 1.0 : 0.6, k);
    } else if (mv.id === 'arcBolt' || mv.id === 'dive') {
      // Tracks for the first 70%, then locks: dodge after the line turns white.
      if (k < 0.7) {
        const want = Math.atan2(hunter.y - oy, hunter.x - ox);
        this.aim += Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(want - this.aim), -0.03, 0.03);
      }
      const len = mv.id === 'dive' ? DIVE_LEN : BOLT_LEN;
      const half = mv.id === 'dive' ? DIVE_HALF_WIDTH : BOLT_HALF_WIDTH;
      const ex = ox + Math.cos(this.aim) * len, ey = oy + Math.sin(this.aim) * len;
      g.lineStyle(half * 2, red, 0.1 + 0.15 * k).lineBetween(ox, oy, ex, ey);
      g.lineStyle(1, k < 0.7 ? amber : 0xffffff, 0.9).lineBetween(ox, oy, ex, ey);
      if (mv.id === 'dive') this.lift = DIVE_LIFT * k;
      else if (Math.floor(this.aiMs / 70) % 2 === 0) burst(this.scene, this.x + 34 * this.facing, this.y - 66, '#e8fbff', 1, 30);
    } else if (mv.id === 'stormCall') {
      for (const s of this.strikes) {
        g.fillStyle(red, 0.08 + 0.22 * k).fillEllipse(s.x, s.y, STRIKE_R * 2 * k, STRIKE_R * 1.1 * k);
        g.lineStyle(1, amber, 0.9).strokeEllipse(s.x, s.y, STRIKE_R * 2, STRIKE_R * 1.1);
      }
      this.crest.setScale(1 + 0.25 * k);
    } else if (mv.id === 'overcharge') {
      g.fillStyle(red, 0.06 + 0.16 * k).fillEllipse(ox, oy, OVERCHARGE_R * 2 * k, OVERCHARGE_R * 1.1 * k);
      g.lineStyle(1, amber, 0.9).strokeEllipse(ox, oy, OVERCHARGE_R * 2, OVERCHARGE_R * 1.1);
      g.lineStyle(1, cyan, 0.6).strokeEllipse(ox, oy, OVERCHARGE_R * 2 * k, OVERCHARGE_R * 1.1 * k);
      this.cap.setTexture(`vs-cap-${this.enraged ? 'rage-' : ''}${Math.min(2, Math.floor(k * 3))}`);
    }
  }

  protected onActiveStart(mv: AlienMoveDef) {
    this.crest.setScale(1);
    if (mv.id === 'peck' || mv.id === 'rake') play('slash');
    if (mv.id === 'arcBolt' || mv.id === 'dive') play('pulse');
    if (mv.id === 'stormCall') {
      play('pulse');
      shake(this.scene, 160, 0.004);
      for (const s of this.strikes) { burst(this.scene, s.x, s.y - 6, '#e8fbff', 10, 110); ring(this.scene, s.x, s.y, PAL.cyan, STRIKE_R, 260); }
    }
    if (mv.id === 'overcharge') {
      play('roar');
      shake(this.scene, 300, 0.008);
      ring(this.scene, this.x, this.y, PAL.cyan, OVERCHARGE_R, 320);
    }
  }

  protected activeStep(mv: AlienMoveDef, k: number, hunter: Hunter): Motion {
    const g = this.tele;
    if (mv.id === 'peck' || mv.id === 'rake') {
      if (k > 0.3 && this.inWedge(hunter, mv.id === 'rake' ? 58 : 48, mv.id === 'rake' ? 1.0 : 0.6)) {
        this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      }
    } else if (mv.id === 'arcBolt') {
      const ex = this.x + Math.cos(this.aim) * BOLT_LEN, ey = this.y + Math.sin(this.aim) * BOLT_LEN;
      g.clear().lineStyle(3, 0xe8fbff, 1);
      // A jagged bolt along the locked line.
      let px = this.x + 34 * this.facing, py = this.y - 66;
      for (let i = 1; i <= 6; i++) {
        const t = i / 6;
        const nx = this.x + (ex - this.x) * t + (i < 6 ? (this.rng() - 0.5) * 12 : 0);
        const ny = this.y + (ey - this.y) * t + (i < 6 ? (this.rng() - 0.5) * 12 : 0);
        g.lineBetween(px, py, nx, ny);
        px = nx; py = ny;
      }
      g.lineStyle(1, HEX(PAL.cyan), 1).lineBetween(this.x, this.y, ex, ey);
      if (distToSegment(hunter.x, hunter.y - 10, this.x, this.y, ex, ey) < BOLT_HALF_WIDTH + 4) {
        this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      }
    } else if (mv.id === 'dive') {
      this.lift = DIVE_LIFT * (1 - k);
      if (Math.hypot(hunter.x - this.x, hunter.y - this.y) < DIVE_HALF_WIDTH + 10) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      if (Math.floor(this.aiMs / 50) % 2 === 0) burst(this.scene, this.x, this.y - 30, '#e8fbff', 2, 50);
      const v = DIVE_LEN / (mv.activeMs / 1000);
      return { vx: Math.cos(this.aim) * v, vy: Math.sin(this.aim) * v, walking: false };
    } else if (mv.id === 'stormCall') {
      g.clear();
      for (const s of this.strikes) {
        g.lineStyle(3, 0xe8fbff, 1 - k).lineBetween(s.x + (this.rng() - 0.5) * 6, s.y - 120, s.x, s.y);
        g.fillStyle(HEX(PAL.cyan), 0.4 * (1 - k)).fillEllipse(s.x, s.y, STRIKE_R * 2, STRIKE_R * 1.1);
        if (Math.hypot(hunter.x - s.x, (hunter.y - s.y) / 0.55) < STRIKE_R) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      }
    } else if (mv.id === 'overcharge') {
      const r = OVERCHARGE_R * (0.4 + 0.6 * k);
      g.clear().lineStyle(4, 0xe8fbff, 1 - k * 0.6).strokeEllipse(this.x, this.y, r * 2, r * 1.1);
      g.lineStyle(2, HEX(PAL.cyan), 1).strokeEllipse(this.x, this.y, r * 2 - 6, r * 1.1 - 4);
      if (Math.hypot(hunter.x - this.x, (hunter.y - this.y) / 0.55) < OVERCHARGE_R) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
    }
    return { vx: 0, vy: 0, walking: false };
  }

  protected onActiveEnd(mv: AlienMoveDef) {
    if (mv.id === 'dive') this.lift = 0;
    if (mv.id === 'overcharge' && !this.state.parts.capacitor.broken) this.cap.setTexture(this.enraged ? 'vs-cap-rage-0' : 'vs-cap-0');
  }

  protected tick(ms: number) {
    this.flapMs += ms;
    // A dive cut short (stagger, break, area change) lands it.
    const diving = this.move?.id === 'dive' && (this.ai === 'telegraph' || this.ai === 'active');
    if (!diving && this.lift > 0) this.lift = Math.max(0, this.lift - ms * 0.12);
  }

  protected showPartBroken(id: string) {
    const part = this.def.parts.find((p) => p.id === id)!;
    burst(this.scene, this.x + part.region.x * this.facing, this.y + part.region.y - this.lift, '#e8fbff', 22, 150);
    if (id === 'crest') this.crest.setTexture('vs-crest-broken').setScale(1);
    if (id === 'wings') this.wings.setTexture('vs-wings-broken');
    if (id === 'talons') this.talons.setTexture('vs-talons-broken');
    if (id === 'capacitor') this.cap.setTexture('vs-cap-broken');
  }

  protected animate(walking: boolean) {
    const f = Math.floor((walking ? this.walkMs : this.flapMs) / 260) % 2;
    this.bodyImg.setTexture(`vs-body-${this.enraged ? 'rage-' : ''}${f}`);
    if (!this.state.parts.wings.broken) this.wings.setTexture(`vs-wings-${Math.floor(this.flapMs / 400) % 2}`);
    if (!this.state.parts.crest.broken) this.crest.setTexture(this.enraged ? 'vs-crest-rage' : 'vs-crest');
    if (!this.state.parts.talons.broken) this.talons.setTexture(this.enraged ? 'vs-talons-rage' : 'vs-talons');
    if (!this.state.parts.capacitor.broken && this.ai !== 'telegraph') this.cap.setTexture(this.enraged ? 'vs-cap-rage-0' : 'vs-cap-0');
  }

  protected onPark(): void {
    this.lift = 0;
    this.strikes = [];
  }
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const t = Phaser.Math.Clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
