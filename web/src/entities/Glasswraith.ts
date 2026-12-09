import Phaser from 'phaser';
import type { AlienMoveDef } from '../data/aliens';
import { GW_FINS, GW_H, GW_HOVER, GW_ORIGIN, GW_PRISM, GW_SHROUD, GW_W } from '../gfx/art/glasswraith';
import { HEX, PAL } from '../gfx/palette';
import { play } from '../audio/sfx';
import { AlienBase, type Motion, type Region } from './AlienBase';
import type { Hunter } from './Hunter';
import { burst, ring } from './fx';

interface Decoy { box: Phaser.GameObjects.Container; x: number; y: number; lifeMs: number }
/** Mutated (M11.3): a crystal node seeded by Crystal Bloom. Shields the wraith until it shatters or bursts. */
interface Node { x: number; y: number; hp: number; ms: number; fuseMs: number }

const NODE_HP = 40;
const NODE_RADIUS = 30;
const NODE_FUSE_MS = 4200;
/** Damage taken while any node stands. */
const NODE_SHIELD = 0.5;

const BEAM_LEN = 220;
const BEAM_HALF_WIDTH = 9;
const RING_MAX = 110;
const DECOY_MS = 9000;
const PAL_AMBER_HEX = HEX(PAL.amber);

/**
 * Glasswraith: hovers at range and burns with a refraction beam, throws a ring of
 * shards when crowded, blinks away from melee and hides among mirror decoys.
 * Decoys cast no shadow; the Prism Visor greys them out.
 */
export class Glasswraith extends AlienBase {
  private fins!: Phaser.GameObjects.Image;
  private bodyImg!: Phaser.GameObjects.Image;
  private prism!: Phaser.GameObjects.Image;
  private shroud!: Phaser.GameObjects.Image;
  private decoys: Decoy[] = [];
  private bobMs = 0;
  private nodes: Node[] = [];
  private nodeG: Phaser.GameObjects.Graphics | null = null;
  private bloomCd = 2500;

  protected buildSprites() {
    this.fins = this.scene.add.image(GW_FINS.x, GW_FINS.y, 'gw-fins');
    this.shroud = this.scene.add.image(GW_SHROUD.x, GW_SHROUD.y, 'gw-shroud-0');
    this.bodyImg = this.scene.add.image(0, 0, 'gw-body-0').setOrigin(GW_ORIGIN.x / GW_W, GW_ORIGIN.y / GW_H);
    this.prism = this.scene.add.image(GW_PRISM.x, GW_PRISM.y, 'gw-prism');
    return [this.fins, this.shroud, this.bodyImg, this.prism];
  }

  protected sprites() { return [this.fins, this.shroud, this.bodyImg, this.prism]; }

  protected flashTargets(id: string) {
    return id === 'prism' ? [this.prism] : id === 'fins' ? [this.fins] : id === 'shroud' ? [this.shroud] : [];
  }

  protected moveOptions(dist: number): [AlienMoveDef, number][] {
    const m = this.def.moves;
    const out: [AlienMoveDef, number][] = [];
    if (dist < 50) out.push([m.blink, 4], [m.lash, 3]);
    if (dist < 110) out.push([m.shardRing, 3]);
    if (dist > 50 && dist < 240) out.push([m.beam, 4]);
    if (this.decoys.length === 0 && dist < 220) out.push([m.decoys, this.enraged ? 4 : 2]);
    if (m.bloom && this.nodes.length === 0 && this.bloomCd <= 0 && dist < 220) out.push([m.bloom, this.enraged ? 5 : 3]);
    return out;
  }

  protected drawTelegraph(mv: AlienMoveDef, k: number, hunter: Hunter) {
    const g = this.tele.clear();
    const red = HEX(PAL.red), amber = HEX(PAL.amber), cyan = HEX(PAL.cyan);
    const ox = this.x, oy = this.y;
    if (mv.id === 'beam') {
      // Tracks the hunter slowly for the first 60%, then locks: dodge late, not early.
      if (k < 0.6) {
        const want = Math.atan2(hunter.y - oy, hunter.x - ox);
        this.aim += Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(want - this.aim), -0.02, 0.02);
      }
      const ex = ox + Math.cos(this.aim) * BEAM_LEN, ey = oy + Math.sin(this.aim) * BEAM_LEN;
      g.lineStyle(BEAM_HALF_WIDTH * 2, red, 0.1 + 0.15 * k).lineBetween(ox, oy, ex, ey);
      g.lineStyle(1, k < 0.6 ? amber : 0xffffff, 0.9).lineBetween(ox, oy, ex, ey);
      this.prism.setScale(1 + 0.3 * k);
    } else if (mv.id === 'shardRing') {
      g.lineStyle(1, cyan, 0.9);
      for (let i = 0; i < 20; i += 2) {
        const a0 = (i / 20) * Math.PI * 2 - this.aiMs / 500, a1 = ((i + 1) / 20) * Math.PI * 2 - this.aiMs / 500;
        g.lineBetween(ox + Math.cos(a0) * RING_MAX, oy + Math.sin(a0) * RING_MAX * 0.55, ox + Math.cos(a1) * RING_MAX, oy + Math.sin(a1) * RING_MAX * 0.55);
      }
      g.fillStyle(red, 0.08 + 0.15 * k).fillEllipse(ox, oy, RING_MAX * 2 * k, RING_MAX * 1.1 * k);
    } else if (mv.id === 'lash') {
      this.aim = Math.atan2(hunter.y - oy, hunter.x - ox);
      this.wedgeTelegraph(42, 0.9, k);
    } else if (mv.id === 'bloom') {
      // Pink motes gather round the hunter where the crystal will grow.
      const pink = HEX(PAL.magenta);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + this.aiMs / 300;
        g.fillStyle(pink, 0.3 + 0.5 * k).fillCircle(hunter.x + Math.cos(a) * 64 * (1.4 - 0.4 * k), hunter.y + Math.sin(a) * 40 * (1.4 - 0.4 * k), 2 + 3 * k);
      }
      this.prism.setScale(1 + 0.3 * k);
    } else if (mv.id === 'blink' || mv.id === 'decoys') {
      this.container.setAlpha(1 - 0.6 * k);
      if (Math.floor(this.aiMs / 80) % 2 === 0) burst(this.scene, ox, oy - 34, '#e8fbff', 1, 40);
    }
  }

  protected onActiveStart(mv: AlienMoveDef, hunter: Hunter) {
    this.prism.setScale(1);
    if (mv.id === 'beam') play('pulse');
    if (mv.id === 'shardRing') play('pulse');
    if (mv.id === 'lash') play('slash');
    if (mv.id === 'blink') this.blinkTo(this.pointNear(hunter, this.def.keepDistance));
    if (mv.id === 'bloom') {
      play('telegraph');
      this.bloomCd = this.enraged ? 6000 : 8500;
      const turn = this.rng() * Math.PI * 2;
      for (let i = 0; i < 3; i++) {
        const p = this.pointNear(hunter, 64, turn + (i / 3) * Math.PI * 2);
        this.nodes.push({ x: p.x, y: p.y, hp: NODE_HP, ms: 0, fuseMs: NODE_FUSE_MS * (this.enraged ? 0.8 : 1) });
        ring(this.scene, p.x, p.y, PAL.magenta, 12, 300);
      }
    }
    if (mv.id === 'decoys') {
      play('telegraph');
      // A new cast replaces any copies still standing, so there are never more than two.
      for (const d of this.decoys) d.box.destroy();
      this.decoys = [];
      // Two copies plus the real one, spread round the hunter. The real one moves too.
      const spots = [0, 1, 2].map((i) => this.pointNear(hunter, 80, (i / 3) * Math.PI * 2 + this.rng() * 0.6));
      this.blinkTo(spots[0]);
      for (const s of spots.slice(1)) this.spawnDecoy(s.x, s.y);
    }
  }

  protected activeStep(mv: AlienMoveDef, k: number, hunter: Hunter): Motion {
    const g = this.tele;
    if (mv.id === 'beam') {
      const ex = this.x + Math.cos(this.aim) * BEAM_LEN, ey = this.y + Math.sin(this.aim) * BEAM_LEN;
      g.clear().lineStyle(BEAM_HALF_WIDTH * 2 * (1 - k * 0.5), 0xe8fbff, 0.9).lineBetween(this.x, this.y - 20, ex, ey);
      g.lineStyle(3, HEX(PAL.cyan), 1).lineBetween(this.x, this.y - 20, ex, ey);
      if (distToSegment(hunter.x, hunter.y - 10, this.x, this.y, ex, ey) < BEAM_HALF_WIDTH + 4) {
        this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
      }
    } else if (mv.id === 'shardRing') {
      const r = RING_MAX * k;
      g.clear().lineStyle(3, HEX(PAL.cyan), 1 - k * 0.5).strokeEllipse(this.x, this.y, r * 2, r * 1.1);
      g.lineStyle(1, 0xffffff, 0.8).strokeEllipse(this.x, this.y, r * 2 - 4, r * 1.1 - 2);
      const hd = Math.hypot(hunter.x - this.x, (hunter.y - this.y) / 0.55);
      if (Math.abs(hd - r) < 12) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
    } else if (mv.id === 'lash') {
      if (k > 0.3 && this.inWedge(hunter, 42, 0.9)) this.strike(hunter, mv.damage, this.hunterDefense, this.onHurt);
    } else if (mv.id === 'blink' || mv.id === 'decoys') {
      this.container.setAlpha(Math.min(1, 0.4 + k));
    }
    return { vx: 0, vy: 0, walking: false };
  }

  /** A point at `radius` from the hunter, inside the arena. */
  private pointNear(hunter: Hunter, radius: number, angle = this.rng() * Math.PI * 2) {
    const w = this.scene.physics.world.bounds;
    return {
      x: Phaser.Math.Clamp(hunter.x + Math.cos(angle) * radius, w.x + 40, w.right - 40),
      y: Phaser.Math.Clamp(hunter.y + Math.sin(angle) * radius * 0.7, w.y + 90, w.bottom - 60),
    };
  }

  private blinkTo(p: { x: number; y: number }) {
    burst(this.scene, this.x, this.y - 30, '#e8fbff', 12, 90);
    (this.body.body as Phaser.Physics.Arcade.Body).reset(p.x, p.y - this.def.footprint.h / 2);
    burst(this.scene, p.x, p.y - 30, '#e8fbff', 12, 90);
    ring(this.scene, p.x, p.y, PAL.cyan, 16, 300);
  }

  private spawnDecoy(x: number, y: number) {
    const parts = [
      this.scene.add.image(GW_FINS.x, GW_FINS.y, this.fins.texture.key),
      this.scene.add.image(GW_SHROUD.x, GW_SHROUD.y, this.shroud.texture.key),
      this.scene.add.image(0, 0, 'gw-body-0').setOrigin(GW_ORIGIN.x / GW_W, GW_ORIGIN.y / GW_H),
      this.scene.add.image(GW_PRISM.x, GW_PRISM.y, this.prism.texture.key),
    ];
    // No shadow: that is the tell.
    const box = this.scene.add.container(x, y - GW_HOVER, parts).setScale(this.facing, 1);
    if (this.sight.revealDecoys) { for (const p of parts) p.setTint(0x6a6a80); box.setAlpha(0.55); }
    this.decoys.push({ box, x, y, lifeMs: DECOY_MS });
  }

  protected extraRegions(): Region[] {
    return [
      ...this.decoys.map((d, i) => ({ id: `decoy:${i}`, x: d.x, y: d.y - 34, r: 16 })),
      ...this.nodes.map((n, i) => ({ id: `node:${i}`, x: n.x, y: n.y - 8, r: 10 })),
    ];
  }

  protected damageScale() { return this.nodes.length > 0 ? NODE_SHIELD : 1; }

  /** True while crystal nodes shield it (Mutated). */
  get shielded() { return this.nodes.length > 0; }

  protected onExtraHit(region: Region, base: number) {
    if (region.id.startsWith('node:')) {
      const n = this.nodes[Number(region.id.split(':')[1])];
      if (!n) return 0;
      const dealt = Math.max(1, Math.round(base));
      n.hp -= dealt;
      if (n.hp <= 0) this.shatterNode(n);
      return dealt;
    }
    const i = Number(region.id.split(':')[1]);
    const d = this.decoys[i];
    if (!d) return 0;
    play('break');
    burst(this.scene, d.x, d.y - 30, '#e8fbff', 20, 140);
    d.box.destroy();
    this.decoys.splice(i, 1);
    return 0;
  }

  private shatterNode(n: Node) {
    play('break');
    burst(this.scene, n.x, n.y - 8, '#ffd0f0', 16, 120);
    this.nodes = this.nodes.filter((x) => x !== n);
    if (this.nodes.length === 0) this.nodeG?.clear();
  }

  private clearNodes() {
    for (const n of this.nodes) burst(this.scene, n.x, n.y - 8, '#ffd0f0', 6, 60);
    this.nodes = [];
    this.nodeG?.clear();
  }

  /** Crystal nodes grow, link to the wraith, and burst when their fuse runs out. */
  private updateNodes(ms: number, hunter: Hunter) {
    if (this.nodes.length === 0) return;
    if (!this.alive) { this.clearNodes(); return; }
    const g = (this.nodeG ??= this.scene.add.graphics().setDepth(-4990)).clear();
    const pink = HEX(PAL.magenta), red = HEX(PAL.red);
    for (const n of [...this.nodes]) {
      n.ms += ms;
      const k = Math.min(1, n.ms / n.fuseMs);
      g.lineStyle(1, pink, 0.35 + 0.2 * Math.sin(n.ms / 90)).lineBetween(n.x, n.y - 10, this.x, this.y - this.lift);
      g.fillStyle(red, 0.08 + 0.22 * k).fillEllipse(n.x, n.y, NODE_RADIUS * 2 * k, NODE_RADIUS * 1.1 * k);
      g.lineStyle(1, PAL_AMBER_HEX, 0.8).strokeEllipse(n.x, n.y, NODE_RADIUS * 2, NODE_RADIUS * 1.1);
      const h = 8 + 6 * k;
      g.fillStyle(pink, 0.95).fillPoints([{ x: n.x, y: n.y - h - 6 }, { x: n.x + 5, y: n.y - 6 }, { x: n.x, y: n.y }, { x: n.x - 5, y: n.y - 6 }], true);
      g.fillStyle(0xffffff, 0.8).fillRect(n.x - 1, n.y - h, 1, h - 4);
      if (k >= 1) {
        ring(this.scene, n.x, n.y, PAL.magenta, NODE_RADIUS, 300);
        burst(this.scene, n.x, n.y - 8, '#ffd0f0', 12, 110);
        if (Math.hypot(hunter.x - n.x, (hunter.y - n.y) / 0.55) < NODE_RADIUS + 4) {
          this.hurtBy(hunter, this.def.moves.bloom?.damage ?? 0, n.x, n.y, this.hunterDefense, this.onHurt);
        }
        this.nodes = this.nodes.filter((x) => x !== n);
      }
    }
    if (this.nodes.length === 0) g.clear();
  }

  protected tick(ms: number, hunter: Hunter) {
    this.bloomCd = Math.max(0, this.bloomCd - ms);
    this.updateNodes(ms, hunter);
    this.bobMs += ms;
    this.lift = GW_HOVER + Math.sin(this.bobMs / 400) * 2;
    for (const d of this.decoys) {
      d.lifeMs -= ms;
      d.box.setPosition(d.x, d.y - this.lift).setDepth(d.y);
      if (d.lifeMs < 600) d.box.setAlpha((d.lifeMs / 600) * (this.sight.revealDecoys ? 0.55 : 1));
    }
    this.decoys = this.decoys.filter((d) => { if (d.lifeMs > 0) return true; d.box.destroy(); return false; });
    // A decoy cannot outlive the real one, or survive it breaking its prism.
    if ((!this.alive || this.state.parts.prism.broken) && this.decoys.length) {
      for (const d of this.decoys) { burst(this.scene, d.x, d.y - 30, '#e8fbff', 10, 100); d.box.destroy(); }
      this.decoys = [];
    }
  }

  protected showPartBroken(id: string) {
    const part = this.def.parts.find((p) => p.id === id)!;
    burst(this.scene, this.x + part.region.x * this.facing, this.y + part.region.y - this.lift, '#e8fbff', 22, 150);
    if (id === 'prism') this.prism.setTexture('gw-prism-broken');
    if (id === 'fins') this.fins.setTexture('gw-fins-broken');
    if (id === 'shroud') this.shroud.setTexture('gw-shroud-broken');
  }

  protected animate() {
    const f = Math.floor(this.bobMs / 300) % 2;
    this.bodyImg.setTexture(`gw-body-${this.enraged ? 'rage-' : ''}${f}`);
    if (!this.state.parts.shroud.broken) this.shroud.setTexture(`gw-shroud-${f}`);
    if (!this.state.parts.prism.broken) this.prism.setTexture(this.enraged ? 'gw-prism-rage' : 'gw-prism');
  }

  destroy(): void {
    for (const d of this.decoys) d.box.destroy();
    this.nodeG?.destroy();
    super.destroy();
  }

  protected onPark(): void {
    for (const d of this.decoys) d.box.destroy();
    this.decoys = [];
    this.nodes = [];
    this.nodeG?.clear();
  }
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const t = Phaser.Math.Clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
