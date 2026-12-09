import Phaser from 'phaser';
import type { AlienDefinition, AlienMoveDef } from '../data/aliens';
import { applyHit, createAlienState, isZoneExposed, shouldRetreat, type AlienState, type HitOutcome } from '../systems/alienState';
import { incomingDamage } from '../systems/combat';
import { HEX, PAL } from '../gfx/palette';
import type { Hunter } from './Hunter';
import { burst, shake } from './fx';
import { play } from '../audio/sfx';
import { SCALD_SPEED } from '../data/environment';

export type AIState = 'hidden' | 'reveal' | 'pursue' | 'telegraph' | 'active' | 'recover' | 'stagger' | 'cloak'
  | 'retreat' | 'rest' | 'trapped' | 'dying' | 'dead' | 'captured';

export interface Region { id: string; x: number; y: number; r: number }

/** What the hunt scene and HUD need from any alien, whatever its species. */
export interface HuntTarget {
  readonly def: AlienDefinition;
  readonly state: AlienState;
  body: Phaser.GameObjects.Rectangle;
  ai: AIState;
  facing: 1 | -1;
  enraged: boolean;
  cloaked: boolean;
  rng: () => number;
  retreatPoints: { x: number; y: number }[];
  onBreak?: (partId: string) => void;
  onEnrage?: () => void;
  onRetreat?: () => void;
  onReturn?: () => void;
  readonly x: number;
  readonly y: number;
  readonly alive: boolean;
  readonly revealed: boolean;
  readonly hpFrac: number;
  regions(): Region[];
  /** `realOnly` skips decoys and pack members (piercing shots). */
  resolveHit(hx: number, hy: number, hr: number, realOnly?: boolean): Region | null;
  canBeHitBy(swingId: number): boolean;
  receiveHit(swingId: number, region: Region, base: number, partMult: number): HitOutcome;
  reveal(): void;
  /** Held by a trap (M11.1). */
  readonly trapped: boolean;
  /** Pins it for `ms`. False when it cannot be trapped right now (hidden, fleeing, down). */
  trap(ms: number): boolean;
  /** Ends the hunt with it contained, alive. */
  capture(): void;
  /** A hazard pulse hits it (M11.2). */
  envHit(damage: number, stunMs: number, scaldMs: number): { dealt: number; killed: boolean; stunned: boolean };
  readonly scalded: boolean;
  /** Frenzied Target (M11.4): multipliers on speed and the damage it deals. */
  power: { speed: number; damage: number };
  /** Mutated Glasswraith (M11.3): crystal nodes are halving damage. */
  readonly shielded?: boolean;
  /** Off in another area (M10): hidden and inert until the hunter arrives. */
  readonly parked: boolean;
  park(): void;
  unpark(x: number, y: number): void;
  /** Gear perks that change what the hunter can see (cloaks, decoys). */
  setSight(sight: { revealCloak: boolean; revealDecoys: boolean }): void;
  update(dt: number, hunter: Hunter, hunterDefense: number, onHurt: (dmg: number) => void): void;
  destroy(): void;
}

/** States in which a trap can spring on it. Hidden, revealing, fleeing and downed targets slip past. */
export const TRAPPABLE_AI: AIState[] = ['pursue', 'telegraph', 'active', 'recover', 'stagger', 'rest'];

/** Longest a retreat may run before it stops where it is, and longest it rests before returning. */
export const RETREAT_MAX_MS = 7000;
export const REST_MAX_MS = 20000;
const REST_WAKE_DIST = 120;
const HIDDEN_ALPHA = 0.08;

/** Movement a species asks for this step. */
export interface Motion { vx: number; vy: number; walking: boolean }
const still = (): Motion => ({ vx: 0, vy: 0, walking: false });

/**
 * Shared alien behaviour from Spec 01: hit regions, part breaks, enrage, one
 * damage path, limited retreat and rest, death. The combat states run a common
 * cycle (pursue, telegraph, active, recover); a species fills in which moves it
 * picks, how they telegraph and what they do while active, and how it looks.
 */
export abstract class AlienBase implements HuntTarget {
  readonly state: AlienState;
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Rectangle;
  protected shadow: Phaser.GameObjects.Image;
  protected tele: Phaser.GameObjects.Graphics;
  protected warn: Phaser.GameObjects.Text;

  ai: AIState = 'hidden';
  protected aiMs = 0;
  facing: 1 | -1 = -1;
  enraged = false;
  cloaked = true;
  protected move: AlienMoveDef | null = null;
  protected aim = 0;
  protected hitDone = false;
  protected cooldownMs = 0;
  protected walkMs = 0;
  rng: () => number = Math.random;
  power = { speed: 1, damage: 1 };
  private lastHitSwing = -1;
  disabledMoves = new Set<string>();
  protected sight = { revealCloak: false, revealDecoys: false };
  retreatPoints: { x: number; y: number }[] = [];
  private retreatsUsed = 0;
  private retreatTarget = { x: 0, y: 0 };
  protected lastHunter = { x: 0, y: 0 };
  /** Height of the sprite above its shadow (leaps, hovering). */
  protected lift = 0;
  onBreak?: (partId: string) => void;
  onEnrage?: () => void;
  onRetreat?: () => void;
  onReturn?: () => void;

  // Species tuning; defaults suit a mid-sized target.
  protected revealDist = 80;
  protected revealMs = 1100;
  protected staggerMs = 1000;
  protected enragedSpeedMul = 1.25;
  protected enragedTeleMul = 0.85;
  protected retreatSpeedMul = 2;
  /** Steps back when the hunter is well inside keepDistance. */
  protected backsOff = true;
  /** Stops this far outside keepDistance when closing in. */
  protected approachSlack = 6;

  constructor(protected scene: Phaser.Scene, x: number, y: number, readonly def: AlienDefinition) {
    this.state = createAlienState(def);
    this.shadow = scene.add.image(x, y, 'shadow').setScale(def.footprint.w / 22, def.footprint.h / 7);
    this.tele = scene.add.graphics().setDepth(-5000);
    this.container = scene.add.container(x, y, this.buildSprites());
    this.container.setScale(this.facing, 1);
    this.warn = scene.add.text(x, y, '!', {
      fontFamily: '"Press Start 2P", monospace', fontSize: '16px', color: PAL.amber, stroke: '#070812', strokeThickness: 3,
    }).setOrigin(0.5, 1).setVisible(false);
    this.body = scene.add.rectangle(x, y - def.footprint.h / 2, def.footprint.w, def.footprint.h).setVisible(false);
    // Variant placeholder look (M11.3): a tint and a pulsing aura until real variant art arrives.
    if (def.look) {
      this.aura = scene.add.image(x, y, 'glow').setTint(HEX(def.look.aura)).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(def.footprint.w * 2.4 / 64, def.footprint.w * 1.8 / 64).setAlpha(0);
      this.restoreTint();
    }
    scene.physics.add.existing(this.body);
    (this.body.body as Phaser.Physics.Arcade.Body).setImmovable(true).setCollideWorldBounds(true);
    this.applyHiddenVisual();
  }

  // ---------- species hooks ----------
  /** Sprites inside the container, drawn facing right with the origin at the feet. */
  protected abstract buildSprites(): Phaser.GameObjects.GameObject[];
  /** All tintable sprites, for hit flashes and death. */
  protected abstract sprites(): Phaser.GameObjects.Image[];
  /** Sprites to flash for a hit on a region; empty means the whole body. */
  protected flashTargets(_regionId: string): Phaser.GameObjects.Image[] { return []; }
  /** Moves usable now at this distance, with weights. Disabled moves are already filtered out. */
  protected abstract moveOptions(dist: number): [AlienMoveDef, number][];
  protected abstract drawTelegraph(mv: AlienMoveDef, k: number, hunter: Hunter): void;
  /** Runs while a move is active. Call this.strike(...) to deal damage, at most once per move. */
  protected abstract activeStep(mv: AlienMoveDef, k: number, hunter: Hunter, ms: number): Motion;
  protected onTelegraphStart(_mv: AlienMoveDef, _hunter: Hunter): void { /* optional */ }
  protected onActiveStart(_mv: AlienMoveDef, _hunter: Hunter): void { /* optional */ }
  protected abstract showPartBroken(partId: string): void;
  protected animate(_walking: boolean, _ms: number): void { /* optional */ }
  /** Extra hit regions (decoys, pack members). Hitting one calls onExtraHit and deals no damage to this alien. */
  protected extraRegions(): Region[] { return []; }
  /** Returns the damage dealt to the extra target, for the damage number. */
  protected onExtraHit(_region: Region, _base: number): number { return 0; }
  /** Per-step upkeep that runs in every state (projectiles, decoys). */
  protected tick(_ms: number, _hunter: Hunter, _hunterDefense: number, _onHurt: (dmg: number) => void): void { /* optional */ }
  /** Direction a move is aimed when it starts. */
  protected aimFor(_mv: AlienMoveDef, hunter: Hunter): number { return Math.atan2(hunter.y - this.y, hunter.x - this.x); }
  /** Where the "!" warning floats during a telegraph. */
  protected warnAt(): { x: number; y: number } { return { x: this.x, y: this.y - 60 }; }
  protected placeShadow(): void { this.shadow.setPosition(this.x, this.y); }
  /** True when the hunter stands behind the sprite and it should fade a little. */
  protected hunterBehind(h: Hunter): boolean { return h.y < this.y - 2 && h.y > this.y - 60 && Math.abs(h.x - this.x) < 40; }
  protected decloakFx(): void { burst(this.scene, this.x, this.y - 20, PAL.cyan, 14, 110); }
  protected onEnraged(): void { /* optional */ }
  protected onRetreatStart(): void { /* optional */ }
  /** Clears projectiles, decoys and helpers when the alien leaves the hunter's area. */
  protected onPark(): void { /* optional */ }
  protected onDeath(): void { /* optional */ }
  /** Runs when a move's active window ends normally. */
  protected onActiveEnd(_mv: AlienMoveDef): void { /* optional */ }
  /** Multiplier on incoming hit damage (shields). */
  protected damageScale(): number { return 1; }

  protected aura?: Phaser.GameObjects.Image;
  get isAlpha() { return this.def.variant === 'alpha'; }
  get isMutated() { return this.def.variant === 'mutated'; }

  /** Back to the resting colour after a flash: the variant tint, or none. */
  protected restoreTint() {
    for (const p of this.sprites()) { if (this.def.look) p.setTint(this.def.look.tint); else p.clearTint(); }
  }

  // ---------- shared ----------
  get x() { return this.body.x; }
  get y() { return this.body.y + this.def.footprint.h / 2; }
  get alive() { return this.state.hp > 0; }
  get revealed() { return this.ai !== 'hidden'; }
  get hpFrac() { return this.state.hp / this.state.maxHp; }

  setSight(sight: { revealCloak: boolean; revealDecoys: boolean }): void {
    this.sight = { ...sight };
    if (this.cloaked) this.applyHiddenVisual();
  }

  regions(): Region[] {
    const out: Region[] = [];
    const at = (id: string, r: { x: number; y: number; r: number }) =>
      out.push({ id, x: this.x + r.x * this.facing, y: this.y + r.y - this.lift, r: r.r });
    for (const p of this.def.parts) if (!this.state.parts[p.id].broken) at(p.id, p.region);
    for (const z of this.def.weakZones) if (isZoneExposed(this.def, this.state, z.id)) at(z.id, z.region);
    at('body', this.def.bodyRegion);
    return [...out, ...this.extraRegions()];
  }

  /** Parts first when overlapping, nearest centre wins. */
  resolveHit(hx: number, hy: number, hr: number, realOnly = false): Region | null {
    let best: Region | null = null;
    let bestScore = Infinity;
    const extra = new Set(realOnly ? this.extraRegions().map((r) => r.id) : []);
    for (const r of this.regions()) {
      if (extra.has(r.id)) continue;
      const d = Math.hypot(hx - r.x, hy - r.y);
      if (d > hr + r.r) continue;
      const score = d / r.r - (r.id === 'body' ? 0 : 0.5);
      if (score < bestScore) { bestScore = score; best = r; }
    }
    return best;
  }

  canBeHitBy(swingId: number): boolean {
    return this.alive && this.ai !== 'hidden' && this.ai !== 'reveal' && swingId !== this.lastHitSwing;
  }

  receiveHit(swingId: number, region: Region, base: number, partMult: number): HitOutcome {
    this.lastHitSwing = swingId;
    if (!this.def.parts.some((p) => p.id === region.id) && region.id !== 'body' && !this.def.weakZones.some((z) => z.id === region.id)) {
      const dealt = this.onExtraHit(region, base);
      return { mainDamage: dealt, partDamage: 0, killed: false };
    }
    const out = applyHit(this.def, this.state, region.id, base * this.damageScale(), partMult);
    const targets = this.flashTargets(region.id);
    for (const p of targets.length ? targets : this.sprites()) p.setTintFill(0xffffff);
    this.scene.time.delayedCall(60, () => {
      this.restoreTint();
      if (this.cloaked) this.applyHiddenVisual();
    });
    if (out.brokePart) this.breakPart(out.brokePart);
    this.afterDamage(out.killed);
    return out;
  }

  /** Death, enrage and retreat checks after any HP loss. */
  private afterDamage(killed: boolean) {
    if (killed) { this.die(); return; }
    if (!this.enraged && this.hpFrac <= this.def.phaseTwoAt) this.enrage();
    // A held target cannot break off; it may once the trap lets go.
    if (this.ai !== 'trapped' && shouldRetreat(this.def, this.retreatsUsed, this.hpFrac)) this.startRetreat();
  }

  /** Slowed by a thermal scald (M11.2) until this runs out. */
  private slowMs = 0;
  /** Length of the current stagger when it is not the species default (environmental stun). */
  private staggerFor = 0;

  /**
   * A hazard pulse (M11.2): body damage rounded once, no part damage, plus its status.
   * A stun interrupts what it was doing unless it is fleeing, held or down.
   */
  envHit(damage: number, stunMs: number, scaldMs: number): { dealt: number; killed: boolean; stunned: boolean } {
    if (!this.alive || this.parked || this.ai === 'hidden' || this.ai === 'reveal') return { dealt: 0, killed: false, stunned: false };
    const dealt = Math.min(this.state.hp, damage);
    this.state.hp -= dealt;
    for (const p of this.sprites()) p.setTintFill(0xffffff);
    this.scene.time.delayedCall(60, () => { this.restoreTint(); if (this.cloaked) this.applyHiddenVisual(); });
    if (scaldMs > 0) this.slowMs = Math.max(this.slowMs, scaldMs);
    let stunned = false;
    if (stunMs > 0 && ['pursue', 'telegraph', 'active', 'recover', 'stagger', 'cloak'].includes(this.ai) && this.state.hp > 0) {
      this.move = null;
      this.tele.clear();
      this.warn.setVisible(false);
      if (this.cloaked) this.decloak();
      this.setAI('stagger');
      this.staggerFor = stunMs;
      stunned = true;
    }
    this.afterDamage(this.state.hp <= 0);
    return { dealt, killed: this.state.hp <= 0, stunned };
  }

  /** Stuns itself for a while (a charge into a wall): drops the move and staggers. */
  protected daze(ms: number): void {
    this.move = null;
    this.tele.clear();
    this.warn.setVisible(false);
    this.setAI('stagger');
    this.staggerFor = ms;
  }

  get scalded() { return this.slowMs > 0; }

  get trapped() { return this.ai === 'trapped'; }
  private trapMs = 0;

  trap(ms: number): boolean {
    if (ms <= 0 || !this.alive || this.parked || !TRAPPABLE_AI.includes(this.ai)) return false;
    this.move = null;
    this.tele.clear();
    this.warn.setVisible(false);
    if (this.cloaked) this.decloak();
    this.lift = 0;
    this.trapMs = ms;
    this.setAI('trapped');
    play('break');
    return true;
  }

  capture(): void {
    if (!this.alive || this.ai === 'captured') return;
    this.setAI('captured');
    this.move = null;
    this.tele.clear();
    this.warn.setVisible(false);
    (this.body.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0).enable = false;
    this.onPark();
    play('break');
    shake(this.scene, 300, 0.005);
    for (const i of this.sprites()) i.setTint(0x8fd3e8);
    this.scene.tweens.add({ targets: this.container, scaleY: 0.85, duration: 600, ease: 'Quad.easeOut' });
    this.scene.time.addEvent({
      delay: 140, repeat: 6,
      callback: () => burst(this.scene, this.x + Phaser.Math.Between(-18, 18), this.y - Phaser.Math.Between(4, 28), PAL.cyan, 5, 60),
    });
  }

  parked = false;

  park(): void {
    this.parked = true;
    this.move = null;
    this.tele.clear();
    this.warn.setVisible(false);
    this.onPark();
    this.container.setVisible(false);
    this.shadow.setVisible(false);
    this.aura?.setVisible(false);
    const pb = this.body.body as Phaser.Physics.Arcade.Body;
    pb.setVelocity(0, 0);
    pb.enable = false;
  }

  unpark(x: number, y: number): void {
    this.parked = false;
    const pb = this.body.body as Phaser.Physics.Arcade.Body;
    pb.enable = true;
    pb.reset(x, y - this.def.footprint.h / 2);
    this.container.setPosition(x, y - this.lift).setVisible(true).setDepth(y);
    this.shadow.setVisible(true);
    this.aura?.setVisible(true);
    this.placeShadow();
    // A move cut off by the area change does not carry over.
    if (this.ai === 'telegraph' || this.ai === 'active' || this.ai === 'recover' || this.ai === 'trapped') {
      this.tele.clear();
      this.setAI('pursue');
      this.cooldownMs = 900;
    }
  }

  reveal(): void {
    if (this.ai !== 'hidden') return;
    this.setAI('reveal');
    this.decloak();
    play('roar');
    shake(this.scene, 400, 0.005);
  }

  protected decloak() {
    this.cloaked = false;
    this.applyVisibleVisual();
    this.decloakFx();
  }

  protected setAI(s: AIState) {
    this.ai = s;
    this.aiMs = 0;
    this.staggerFor = 0;
  }

  protected applyHiddenVisual() {
    this.container.setAlpha(this.sight.revealCloak ? 0.4 : HIDDEN_ALPHA);
    this.shadow.setAlpha(this.sight.revealCloak ? 0.4 : 0.15);
  }

  protected applyVisibleVisual() {
    this.container.setAlpha(1);
    this.shadow.setAlpha(0.8);
  }

  protected faceTo(dx: number) {
    if (Math.abs(dx) < 6) return;
    const f = dx > 0 ? 1 : -1;
    if (f !== this.facing) {
      this.facing = f as 1 | -1;
      this.container.setScale(this.facing, this.container.scaleY);
    }
  }

  private breakPart(id: string) {
    play('break');
    shake(this.scene, 220, 0.007);
    for (const m of this.def.parts.find((p) => p.id === id)?.onBreakDisableMoves ?? []) this.disabledMoves.add(m);
    this.showPartBroken(id);
    if (this.ai !== 'retreat' && this.ai !== 'rest' && this.ai !== 'trapped') {
      this.setAI('stagger');
      this.move = null;
      this.tele.clear();
      this.warn.setVisible(false);
    }
    this.onBreak?.(id);
  }

  private enrage() {
    this.enraged = true;
    if (this.ai !== 'retreat' && this.ai !== 'rest' && this.ai !== 'trapped') {
      this.setAI('stagger');
      this.move = null;
      this.tele.clear();
    }
    this.onEnraged();
    play('roar');
    shake(this.scene, 500, 0.007);
    this.onEnrage?.();
  }

  /** Breaks off toward the cover point farthest from the hunter; time-capped both ways. */
  private startRetreat() {
    this.retreatsUsed++;
    if (this.retreatPoints.length === 0) return;
    let best = this.retreatPoints[0], bd = -1;
    for (const p of this.retreatPoints) {
      const d = Math.hypot(p.x - this.lastHunter.x, p.y - this.lastHunter.y);
      if (d > bd) { bd = d; best = p; }
    }
    this.retreatTarget = { ...best };
    this.move = null;
    this.tele.clear();
    this.warn.setVisible(false);
    this.container.setScale(this.facing, 1);
    if (this.cloaked) this.decloak();
    this.onRetreatStart();
    this.setAI('retreat');
    play('roar');
    this.onRetreat?.();
  }

  private die() {
    this.setAI('dying');
    this.move = null;
    this.tele.clear();
    this.warn.setVisible(false);
    (this.body.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0).enable = false;
    play('roar');
    shake(this.scene, 700, 0.009);
    this.onDeath();
    this.scene.tweens.add({ targets: this.container, scaleY: 0.6, duration: 1000, ease: 'Quad.easeIn' });
    this.scene.time.addEvent({
      delay: 120, repeat: 8,
      callback: () => burst(this.scene, this.x + Phaser.Math.Between(-20, 20), this.y - Phaser.Math.Between(6, 30), PAL.lime, 5, 70),
    });
    this.scene.time.delayedCall(1200, () => {
      this.setAI('dead');
      for (const i of this.sprites()) i.setTint(0x5a6a80);
    });
  }

  private pickMove(dist: number): AlienMoveDef | null {
    const opts = this.moveOptions(dist).filter(([mv]) => !this.disabledMoves.has(mv.id));
    if (opts.length === 0) return null;
    let r = this.rng() * opts.reduce((s, o) => s + o[1], 0);
    for (const [mv, w] of opts) { if ((r -= w) <= 0) return mv; }
    return opts[0][0];
  }

  protected startMove(mv: AlienMoveDef, hunter: Hunter) {
    this.move = mv;
    this.faceTo(hunter.x - this.x);
    this.aim = this.aimFor(mv, hunter);
    this.setAI('telegraph');
    this.onTelegraphStart(mv, hunter);
    if (mv.damage > 0) play('telegraph');
  }

  /** Deals a move's damage to the hunter once per move. */
  protected strike(h: Hunter, damage: number, hunterDefense: number, onHurt: (dmg: number) => void) {
    if (this.hitDone) return;
    this.hitDone = true;
    const dmg = incomingDamage(damage * (this.enraged ? 1.15 : 1) * this.power.damage, hunterDefense);
    if (h.takeHit(dmg, this.x, this.y)) onHurt(dmg);
  }

  /** Damage from things that are not the current move (projectiles), not limited to once. */
  protected hurtBy(h: Hunter, damage: number, fromX: number, fromY: number, hunterDefense: number, onHurt: (dmg: number) => void): boolean {
    const dmg = incomingDamage(damage * (this.enraged ? 1.15 : 1) * this.power.damage, hunterDefense);
    if (h.takeHit(dmg, fromX, fromY)) { onHurt(dmg); return true; }
    return false;
  }

  /** Set by update for species to use during activeStep. */
  protected hunterDefense = 0;
  protected onHurt: (dmg: number) => void = () => {};

  update(dt: number, hunter: Hunter, hunterDefense: number, onHurt: (dmg: number) => void): void {
    const ms = dt * 1000;
    this.hunterDefense = hunterDefense;
    this.onHurt = onHurt;
    this.lastHunter = { x: hunter.x, y: hunter.y };
    this.aiMs += ms;
    this.cooldownMs = Math.max(0, this.cooldownMs - ms);
    this.slowMs = Math.max(0, this.slowMs - ms);
    const pb = this.body.body as Phaser.Physics.Arcade.Body;
    const dx = hunter.x - this.x, dy = hunter.y - this.y;
    const dist = Math.hypot(dx, dy);
    const speedMul = (this.enraged ? this.enragedSpeedMul : 1) * (this.slowMs > 0 ? SCALD_SPEED : 1) * this.power.speed;
    const teleMul = this.enraged ? this.enragedTeleMul : 1;
    let m = still();

    switch (this.ai) {
      case 'hidden':
        if (dist < this.revealDist) this.reveal();
        break;
      case 'reveal':
        this.faceTo(dx);
        if (this.aiMs > this.revealMs) this.setAI('pursue');
        break;
      case 'pursue': {
        this.faceTo(dx);
        if (this.cooldownMs <= 0 && hunter.state !== 'down') {
          const mv = this.pickMove(dist);
          if (mv) { this.startMove(mv, hunter); break; }
        }
        if (hunter.state !== 'down') {
          const want = this.def.keepDistance;
          if (dist > want + this.approachSlack) m = { vx: (dx / dist) * this.def.speed * speedMul, vy: (dy / dist) * this.def.speed * speedMul, walking: true };
          else if (this.backsOff && dist < want - 24) m = { vx: (-dx / dist) * this.def.speed * 0.8, vy: (-dy / dist) * this.def.speed * 0.8, walking: true };
        }
        break;
      }
      case 'telegraph': {
        const mv = this.move!;
        const T = mv.telegraphMs * teleMul;
        const k = Math.min(1, this.aiMs / T);
        this.drawTelegraph(mv, k, hunter);
        if (mv.damage > 0) this.warn.setVisible(Math.floor(this.aiMs / 90) % 2 === 0).setPosition(this.warnAt().x, this.warnAt().y);
        if (this.aiMs >= T) {
          this.warn.setVisible(false);
          this.hitDone = false;
          this.setAI('active');
          this.onActiveStart(mv, hunter);
        }
        break;
      }
      case 'active': {
        const mv = this.move!;
        const k = Math.min(1, this.aiMs / mv.activeMs);
        m = this.activeStep(mv, k, hunter, ms);
        // A species may start a follow-up move from activeStep; only finish if it did not.
        if (this.ai === 'active' && this.move === mv && this.aiMs >= mv.activeMs) {
          this.tele.clear();
          this.onActiveEnd(mv);
          this.setAI('recover');
        }
        break;
      }
      case 'recover': {
        const mv = this.move!;
        if (this.aiMs >= mv.recoverMs * (this.enraged ? 0.75 : 1)) {
          this.setAI('pursue');
          this.cooldownMs = (250 + Math.floor(this.rng() * 451)) * (this.enraged ? 0.6 : 1);
          this.move = null;
        }
        break;
      }
      case 'stagger':
        this.container.x = this.x + Math.sin(this.aiMs / 30) * 1.5;
        if (this.aiMs >= (this.staggerFor || this.staggerMs)) { this.setAI('pursue'); this.cooldownMs = 300; }
        break;
      case 'retreat': {
        const tx = this.retreatTarget.x - this.x, ty = this.retreatTarget.y - this.y;
        const td = Math.hypot(tx, ty);
        this.faceTo(tx);
        if (td > 10 && this.aiMs < RETREAT_MAX_MS) {
          const sp = this.def.speed * this.retreatSpeedMul * (this.slowMs > 0 ? SCALD_SPEED : 1);
          m = { vx: (tx / td) * sp, vy: (ty / td) * sp, walking: true };
        } else this.setAI('rest');
        break;
      }
      case 'rest':
        this.faceTo(dx);
        if (dist < REST_WAKE_DIST || this.aiMs >= REST_MAX_MS) {
          play('roar');
          shake(this.scene, 300, 0.005);
          this.setAI('pursue');
          this.cooldownMs = 500;
          this.onReturn?.();
        }
        break;
      case 'trapped': {
        // Pinned in the trap field: shudders in place and cannot act.
        this.container.x = this.x + Math.sin(this.aiMs / 25) * 1.2;
        const g = this.tele.clear();
        const r = this.def.footprint.w * 0.75;
        g.lineStyle(2, HEX(PAL.cyan), 0.5 + 0.4 * Math.sin(this.aiMs / 70)).strokeEllipse(this.x, this.y, r * 2, r * 0.8);
        if (this.aiMs >= this.trapMs) {
          this.tele.clear();
          this.setAI('pursue');
          this.cooldownMs = 400;
          if (shouldRetreat(this.def, this.retreatsUsed, this.hpFrac)) this.startRetreat();
        }
        break;
      }
      case 'cloak':
      case 'dying':
      case 'dead':
      case 'captured':
        break;
    }

    this.tick(ms, hunter, hunterDefense, onHurt);
    pb.setVelocity(m.vx, m.vy);
    if (m.walking) this.walkMs += ms;
    if (this.ai !== 'dying' && this.ai !== 'dead' && this.ai !== 'captured' && this.ai !== 'trapped') this.animate(m.walking, ms);

    if (this.ai !== 'stagger' && this.ai !== 'trapped') this.container.x = this.x;
    this.container.y = this.y - this.lift;
    this.container.setDepth(this.y);
    this.placeShadow();
    this.shadow.setDepth(this.y - 60);
    if (!this.cloaked) {
      // Let the hunter stay visible when standing behind it.
      const target = this.hunterBehind(hunter) ? 0.6 : 1;
      this.container.setAlpha(this.container.alpha + (target - this.container.alpha) * 0.2);
    }
    if (this.aura) {
      const on = this.ai !== 'dead' && this.ai !== 'dying' && this.ai !== 'captured';
      this.aura.setPosition(this.x, this.y - this.lift - this.def.footprint.w * 0.4).setDepth(this.y - 1)
        .setAlpha(on ? this.container.alpha * (0.3 + 0.12 * Math.sin(this.aiMs / 180)) : 0);
    }
  }

  /** Red wedge from the alien toward `aim`, with an amber outline. */
  protected wedgeTelegraph(radius: number, half: number, k: number) {
    const g = this.tele.clear();
    const red = HEX(PAL.red), amber = HEX(PAL.amber);
    g.fillStyle(red, 0.12).slice(this.x, this.y, radius, this.aim - half, this.aim + half, false).fillPath();
    g.fillStyle(red, 0.22 + 0.2 * k).slice(this.x, this.y, radius * k, this.aim - half, this.aim + half, false).fillPath();
    g.lineStyle(1, amber, 0.9).slice(this.x, this.y, radius, this.aim - half, this.aim + half, false).strokePath();
  }

  protected inWedge(h: Hunter, radius: number, half: number): boolean {
    const d = Math.hypot(h.x - this.x, h.y - this.y);
    if (d > radius) return false;
    const diff = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(h.y - this.y, h.x - this.x) - this.aim));
    return diff <= half || d < 14;
  }

  destroy(): void {
    this.container.destroy(); this.shadow.destroy(); this.tele.destroy(); this.body.destroy(); this.warn.destroy();
    this.aura?.destroy();
  }
}
