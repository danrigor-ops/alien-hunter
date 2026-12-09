import Phaser from 'phaser';
import { ensureHunterTexture, hunterFrame } from '../gfx/textures';
import type { HunterStats } from '../systems/stats';
import type { InputFrame } from '../input/controls';
import { play } from '../audio/sfx';
import { HEX, PAL } from '../gfx/palette';
import { weaponClass, type ComboStep, type WeaponClassDef } from '../data/weapons';
import { BURN_DAMAGE, BURN_TICK_MS, corrodedDamage, SPORED_REGEN, STATUS_GUARD_MULT } from '../data/environment';
import { burst } from './fx';
import { hunterAccent } from '../gfx/art/hunter';
import { HUNTER_ANIM_MS, HUNTER_ANIMS, HUNTER_ART_CELL, HUNTER_ART_ORIGIN, HUNTER_ART_SCALE, hunterArtKey } from '../gfx/art/hunterArt';

export type HunterState = 'normal' | 'attack' | 'skill' | 'dodge' | 'hurt' | 'heal' | 'down';

export const HUNTER_SPEED = 92;
const DODGE = { cost: 25, ms: 300, iframes: 240, speed: 230, cooldown: 220 };
const WEAPON_COLOR: Record<string, string> = {
  salvage: '#d8deec', talon: '#ffb03b', phase: '#ff4fd8', razors: '#d8deec', rift_razors: '#ffb03b',
  hammer: '#ffb03b', guild_hammer: '#7ff8ea', lance: '#ffb03b', guild_lance: '#7ff8ea',
  greatsword: '#d8deec', guild_greatsword: '#7ff8ea',
  rifle: '#7ff8ea', wraith_rifle: '#e8fbff', caster: '#9dff4a', guild_caster: '#9dff4a',
};

export interface Hitbox {
  x: number; y: number; r: number; swingId: number; mult: number;
  /** Shot that keeps going through decoys and pack members. */
  pierce?: boolean;
}

interface Shot {
  x: number; y: number; vx: number; vy: number; travelled: number; range: number; r: number; mult: number;
  swingId: number; color: string; lob: boolean; burstR: number; pierce: boolean;
  /** Lobbed shot that has landed: one step of a wider hit, then gone. */
  bursting: boolean; done: boolean;
}

interface Cloud { x: number; y: number; r: number; mult: number; ms: number; durationMs: number; tickMs: number; tickId: number; spent: boolean }

export class Hunter {
  /** Physics body and the code-drawn look, kept hidden; `art` shows Dennis's sprite in its place. */
  sprite: Phaser.Physics.Arcade.Sprite;
  art: Phaser.GameObjects.Image;
  weapon: Phaser.GameObjects.Image;
  /** Second blade, shown only for Twin Razors. */
  offhand: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  private trail: Phaser.GameObjects.Graphics;

  state: HunterState = 'normal';
  fx = 0; fy = 1; // facing
  hp: number;
  stamina = 100;
  maxStamina = 100;
  private stateMs = 0;
  private comboStep = 0;
  /** The swing being performed: a combo step, or the counter riposte. */
  private cur!: ComboStep;
  cls: WeaponClassDef;
  /** Set when a skill catches a hit (Phase Counter, Mag Lance guard), for the scene's feedback. */
  onCounter?: (label: string) => void;
  /** Mag Lance: a blocked hit powers up the following thrust. */
  private thrustBoost = false;
  /** HP actually lost to the last hit (charging armor can reduce it). */
  lastDamageTaken = 0;
  private slamFired = false;
  private queued = false;
  private swingCounter = 0;
  /** First swing ID of the current rush; each cut gets the next one. */
  private rushBase = 0;
  private iframeMs = 0;
  private dodgeCooldown = 0;
  private staminaDelay = 0;
  private dodgeDir = { x: 0, y: 1 };
  private walkMs = 0;
  private healAmount = 0;
  /** Set by the scene when attacking is not allowed (e.g. in the hub). */
  combatEnabled = true;
  /** Optional aim assist: returns the point a swing should snap toward, if any. */
  aimTarget?: () => { x: number; y: number } | null;
  /** Ranged soft lock (all input modes): the target point nearest the facing direction, if any is in range. */
  lockTarget?: (range: number) => { x: number; y: number } | null;
  /** Ranged ammo: rounds in the magazine, or charges ready. */
  ammo = 0;
  /** Magazine reload time left, or time to the next charge. */
  ammoMs = 0;
  private shots: Shot[] = [];
  private clouds: Cloud[] = [];
  private shotG: Phaser.GameObjects.Graphics;
  private fired = false;
  private lastMoving = false;

  constructor(private scene: Phaser.Scene, x: number, y: number, public stats: HunterStats) {
    const key = ensureHunterTexture(scene, stats.looks);
    this.shadow = scene.add.image(x, y, 'shadow').setScale(0.6, 0.7);
    this.sprite = scene.physics.add.sprite(x, y, key, hunterFrame('down', 'idle0'));
    this.sprite.setOrigin(0.5, 46 / 48);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setSize(12, 8).setOffset(10, 39);
    body.setCollideWorldBounds(true);
    this.sprite.setVisible(false);
    this.art = scene.add.image(x, y, hunterArtKey(scene, hunterAccent(stats.looks)), HUNTER_ANIMS.downIdle[0])
      .setOrigin(HUNTER_ART_ORIGIN.x / HUNTER_ART_CELL.w, HUNTER_ART_ORIGIN.y / HUNTER_ART_CELL.h).setScale(HUNTER_ART_SCALE);
    this.weapon = scene.add.image(x, y, `wpn-${stats.looks.weapon}`);
    this.weapon.setOrigin(2 / this.weapon.width, 0.5);
    this.offhand = scene.add.image(x, y, `wpn-${stats.looks.weapon}`);
    this.offhand.setOrigin(2 / this.offhand.width, 0.5);
    this.trail = scene.add.graphics();
    this.shotG = scene.add.graphics().setDepth(100000);
    this.hp = stats.maxHp;
    this.cls = weaponClass(stats.weaponClass);
    this.cur = this.cls.combo[0];
    this.refillAmmo();
  }

  private refillAmmo() {
    const a = this.cls.ranged?.ammo;
    this.ammo = !a ? 0 : a.kind === 'magazine' ? a.size : a.max;
    this.ammoMs = 0;
  }

  /** Short HUD line for ranged ammo, or null for melee classes. */
  ammoLabel(): string | null {
    const a = this.cls.ranged?.ammo;
    if (!a) return null;
    if (a.kind === 'magazine') return this.ammo === 0 ? `RELOADING ${Math.max(0.1, this.ammoMs / 1000).toFixed(1)}s` : `AMMO ${this.ammo}/${a.size}`;
    return `CHARGES ${'#'.repeat(this.ammo)}${'-'.repeat(a.max - this.ammo)}`;
  }

  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }
  /** Walking speed with augments (Sinew Servos). */
  get speed(): number { return HUNTER_SPEED * this.stats.moveSpeedMult; }
  /** Stamina costs after augments (Talon Tendons, Focus Core). */
  get dodgeCost(): number { return Math.round(DODGE.cost * this.stats.dodgeCostMult); }
  get skillCost(): number { return Math.round(this.cls.skill.staminaCost * this.stats.skillCostMult); }

  get invulnerable() { return this.iframeMs > 0 || this.state === 'down'; }
  get isDodging() { return this.state === 'dodge'; }

  setStats(stats: HunterStats): void {
    this.stats = stats;
    this.sprite.setTexture(ensureHunterTexture(this.scene, stats.looks), hunterFrame('down', 'idle0'));
    this.art.setTexture(hunterArtKey(this.scene, hunterAccent(stats.looks)), HUNTER_ANIMS.downIdle[0]);
    this.weapon.setTexture(`wpn-${stats.looks.weapon}`);
    this.weapon.setOrigin(2 / this.weapon.width, 0.5);
    this.offhand.setTexture(`wpn-${stats.looks.weapon}`);
    this.offhand.setOrigin(2 / this.offhand.width, 0.5);
    this.cls = weaponClass(stats.weaponClass);
    this.comboStep = 0;
    this.cur = this.cls.combo[0];
    this.refillAmmo();
    this.hp = Math.min(this.hp, stats.maxHp);
  }

  private dir4(): 'down' | 'up' | 'side' {
    if (Math.abs(this.fy) > Math.abs(this.fx) + 0.05) return this.fy < 0 ? 'up' : 'down';
    return 'side';
  }

  private setState(s: HunterState) {
    this.state = s;
    this.stateMs = 0;
  }

  /** Every damaging area this step: the melee swing, shots in flight, and cloud ticks. */
  hitboxes(): Hitbox[] {
    const out: Hitbox[] = [];
    const melee = this.hitbox();
    if (melee) out.push(melee);
    for (const s of this.shots) {
      if (s.done) continue;
      out.push({ x: s.x, y: s.y, r: s.bursting ? s.burstR : s.r, swingId: s.swingId, mult: s.mult, pierce: s.pierce });
    }
    for (const c of this.clouds) if (!c.spent) out.push({ x: c.x, y: c.y, r: c.r, swingId: c.tickId, mult: c.mult });
    return out;
  }

  /** The scene calls this when a hitbox connected, so shots stop and cloud ticks count once. */
  hitLanded(swingId: number, extraTarget: boolean): void {
    for (const s of this.shots) if (s.swingId === swingId && !(s.pierce && extraTarget)) s.done = true;
    for (const c of this.clouds) if (c.tickId === swingId) c.spent = true;
  }

  /** Current damaging area of the swing, if the blade is in its active frames. */
  hitbox(): Hitbox | null {
    const sk = this.cls.skill;
    if (this.state === 'skill' && sk.kind === 'rush') {
      // Each third of the dash is a separate cut.
      const seg = Math.min(sk.hits - 1, Math.floor(this.stateMs / (sk.ms / sk.hits)));
      return { x: this.x + this.fx * 8, y: this.y - 16 + this.fy * 6, r: sk.r, swingId: this.rushBase + seg, mult: sk.mult };
    }
    if (this.state === 'skill' && sk.kind === 'slam') {
      const t = this.stateMs;
      if (t < sk.windupMs || t > sk.windupMs + sk.activeMs) return null;
      return { x: this.x + this.fx * sk.offset, y: this.y - 10 + this.fy * sk.offset * 0.7, r: sk.r, swingId: this.swingCounter, mult: sk.mult };
    }
    if (this.state === 'skill' && sk.kind === 'charge') {
      const t = this.stateMs;
      if (t < sk.chargeMs || t > sk.chargeMs + sk.activeMs) return null;
      return { x: this.x + this.fx * sk.reach, y: this.y - 16 + this.fy * sk.reach, r: sk.r, swingId: this.swingCounter, mult: sk.mult };
    }
    if (this.state === 'skill' && sk.kind === 'guardThrust') {
      const t = this.stateMs;
      if (t < sk.guardMs || t > sk.guardMs + sk.thrustMs) return null;
      return {
        x: this.x + this.fx * sk.reach, y: this.y - 16 + this.fy * sk.reach, r: sk.r,
        swingId: this.swingCounter, mult: this.thrustBoost ? sk.counterMult : sk.mult,
      };
    }
    if (this.state !== 'attack' || this.cls.swing === 'shot') return null;
    const st = this.cur;
    if (this.stateMs < st.windup || this.stateMs > st.windup + st.active) return null;
    return {
      x: this.x + this.fx * st.reach,
      y: this.y - 16 + this.fy * st.reach,
      r: st.r,
      swingId: this.swingCounter,
      mult: st.mult,
    };
  }

  update(dt: number, input: InputFrame, onUseItem?: () => boolean): void {
    const ms = dt * 1000;
    if (this.stunnedMs > 0) {
      // Reeling: no moving, attacking, rolling or items until it wears off.
      const before = this.stunnedMs;
      this.stunnedMs = Math.max(0, this.stunnedMs - ms);
      input = { ...input, moveX: 0, moveY: 0, attack: false, dodge: false, skill: false, item: false, trap: false, interact: false };
      if (Math.floor(before / 180) !== Math.floor(this.stunnedMs / 180)) burst(this.scene, this.x + Phaser.Math.Between(-8, 8), this.y - 46, '#fff2c0', 2, 30);
    }
    this.stateMs += ms;
    this.iframeMs = Math.max(0, this.iframeMs - ms);
    if (this.sporedMs > 0) {
      // Violet spores drift off while spored.
      const before = this.sporedMs;
      this.sporedMs = Math.max(0, this.sporedMs - ms);
      if (Math.floor(before / 260) !== Math.floor(this.sporedMs / 260)) burst(this.scene, this.x + Phaser.Math.Between(-6, 6), this.y - 30, PAL.violet, 2, 24);
    }
    if (this.burningMs > 0) {
      // Burning: a few points every tick, flames licking up. A roll smothers it (see setState).
      const before = this.burningMs;
      this.burningMs = Math.max(0, this.burningMs - ms);
      this.burnTickMs += ms;
      if (this.burnTickMs >= BURN_TICK_MS && this.state !== 'down') {
        this.burnTickMs -= BURN_TICK_MS;
        this.burnFor(BURN_DAMAGE);
      }
      if (Math.floor(before / 120) !== Math.floor(this.burningMs / 120)) burst(this.scene, this.x + Phaser.Math.Between(-7, 7), this.y - 20 - Phaser.Math.Between(0, 20), PAL.amber, 2, 40);
    }
    if (this.corrodedMs > 0) {
      // Green acid drips while corroded.
      const before = this.corrodedMs;
      this.corrodedMs = Math.max(0, this.corrodedMs - ms);
      if (Math.floor(before / 220) !== Math.floor(this.corrodedMs / 220)) burst(this.scene, this.x + Phaser.Math.Between(-6, 6), this.y - 24, PAL.lime, 2, 30);
    }
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - ms);
    this.staminaDelay = Math.max(0, this.staminaDelay - ms);
    if (this.staminaDelay <= 0 && this.state !== 'dodge') this.stamina = Math.min(this.maxStamina, this.stamina + 34 * this.stats.staminaRegenMult * (this.spored ? SPORED_REGEN : 1) * dt);
    this.updateAmmo(ms);
    this.updateShots(ms);

    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    const moving = input.moveX !== 0 || input.moveY !== 0;
    if (moving && (this.state === 'normal')) {
      const len = Math.hypot(input.moveX, input.moveY);
      this.fx = input.moveX / len; this.fy = input.moveY / len;
    }

    // Transitions from input
    const canAct = this.state === 'normal' || (this.state === 'attack' && this.inRecover());
    const canRoll = canAct || (this.state === 'attack' && this.cls.dodgeCancel);
    if (this.combatEnabled && input.dodge && canRoll && this.dodgeCooldown <= 0) {
      if (this.stamina >= this.dodgeCost) {
        this.stamina -= this.dodgeCost;
        this.staminaDelay = 600;
        const len = Math.hypot(input.moveX, input.moveY);
        this.dodgeDir = len > 0 ? { x: input.moveX / len, y: input.moveY / len } : { x: this.fx, y: this.fy };
        this.fx = this.dodgeDir.x; this.fy = this.dodgeDir.y;
        this.iframeMs = DODGE.iframes + this.stats.dodgeIframeMs;
        this.setState('dodge');
        play('dodge');
        if (this.burningMs > 0) {
          // Rolling smothers the flames.
          this.burningMs = 0;
          burst(this.scene, this.x, this.y - 10, '#7a8090', 10, 80);
        }
      } else play('denied');
    }
    if (this.combatEnabled && input.skill && canAct && this.state !== 'dodge') {
      if (this.stamina >= this.skillCost) this.startSkill(input);
      else play('denied');
    }
    if (this.combatEnabled && input.attack) {
      if (this.state === 'normal') this.startSwing(0, input);
      else if (this.state === 'attack') this.queued = true;
    }
    if (this.combatEnabled && input.item && this.state === 'normal' && onUseItem?.()) {
      this.healAmount = Math.round(45 * this.stats.healMult);
      this.setState('heal');
    }

    // State behaviour
    let vx = 0, vy = 0;
    let pose = 'idle0';
    const dir = this.dir4();
    switch (this.state) {
      case 'normal': {
        this.lastMoving = moving;
        if (moving) {
          vx = input.moveX * this.speed; vy = input.moveY * this.speed;
          this.walkMs += ms;
          pose = `walk${Math.floor(this.walkMs / 120) % 4}`;
        } else {
          pose = Math.floor(this.scene.time.now / 500) % 2 ? 'idle1' : 'idle0';
        }
        break;
      }
      case 'attack': {
        const st = this.cur;
        const t = this.stateMs;
        pose = t < st.windup ? 'atk0' : 'atk1';
        if (t >= st.windup && t <= st.windup + st.active) { vx = this.fx * this.cls.stepSpeed; vy = this.fy * this.cls.stepSpeed; }
        else if (moving) { vx = input.moveX * this.speed * 0.2; vy = input.moveY * this.speed * 0.2; }
        if (this.cls.swing === 'shot' && !this.fired && t >= st.windup) this.fireShot();
        if (this.cls.swing === 'shot' && this.queued && t >= st.windup + st.active + st.recover) {
          this.startSwing(0, input);
        } else if (this.queued && this.comboStep < this.cls.combo.length - 1 && t >= st.windup + st.active + st.recover * 0.35) {
          this.startSwing(this.comboStep + 1, input);
        } else if (t >= st.windup + st.active + st.recover) {
          this.comboStep = 0;
          this.setState('normal');
        }
        break;
      }
      case 'skill': {
        const sk = this.cls.skill;
        if (sk.kind === 'counter') {
          pose = 'atk0';
          if (this.stateMs >= sk.windowMs + sk.recoverMs) this.setState('normal');
        } else if (sk.kind === 'slam') {
          const t = this.stateMs;
          pose = t < sk.windupMs ? 'atk0' : 'atk1';
          if (t >= sk.windupMs && !this.slamFired) {
            this.slamFired = true;
            play('break');
            this.scene.cameras.main.shake(180, 0.006);
          }
          if (t >= sk.windupMs + sk.activeMs + sk.recoverMs) this.setState('normal');
        } else if (sk.kind === 'charge') {
          const t = this.stateMs;
          pose = t < sk.chargeMs ? 'atk0' : 'atk1';
          if (t >= sk.chargeMs && !this.slamFired) { this.slamFired = true; play('slash'); this.scene.cameras.main.shake(140, 0.005); }
          if (t >= sk.chargeMs + sk.activeMs + sk.recoverMs) this.setState('normal');
        } else if (sk.kind === 'guardThrust') {
          const t = this.stateMs;
          pose = t < sk.guardMs ? 'atk0' : 'atk1';
          if (t >= sk.guardMs && t < sk.guardMs + sk.thrustMs) {
            const k = 1 - (t - sk.guardMs) / sk.thrustMs;
            vx = this.fx * sk.speed * (0.4 + 0.6 * k); vy = this.fy * sk.speed * (0.4 + 0.6 * k);
          }
          if (t >= sk.guardMs + sk.thrustMs + sk.recoverMs) this.setState('normal');
        } else if (sk.kind === 'snipe') {
          const t = this.stateMs;
          pose = t < sk.chargeMs ? 'atk0' : 'atk1';
          if (t >= sk.chargeMs && !this.fired) {
            this.fired = true;
            this.spendAmmo();
            this.spawnShot({ speed: sk.speed, range: sk.range, r: sk.r, color: '#ffffff', lob: false, burstR: 0 }, sk.mult, true);
            play('break');
            this.scene.cameras.main.shake(120, 0.004);
          }
          if (t >= sk.chargeMs + sk.recoverMs) this.setState('normal');
        } else if (sk.kind === 'cloud') {
          const t = this.stateMs;
          pose = t < sk.castMs ? 'atk0' : 'atk1';
          if (t >= sk.castMs && !this.fired) {
            this.fired = true;
            const lock = this.lockTarget?.(sk.distance + 40);
            const at = lock ?? { x: this.x + this.fx * sk.distance, y: this.y - 10 + this.fy * sk.distance * 0.7 };
            this.swingCounter++;
            this.clouds.push({ x: at.x, y: at.y, r: sk.r, mult: sk.mult, ms: 0, durationMs: sk.durationMs, tickMs: sk.tickMs, tickId: this.swingCounter, spent: false });
            play('pulse');
          }
          if (t >= sk.castMs + sk.recoverMs) this.setState('normal');
        } else {
          const k = 1 - this.stateMs / sk.ms;
          vx = this.fx * sk.speed * (0.5 + 0.5 * k);
          vy = this.fy * sk.speed * (0.5 + 0.5 * k);
          pose = 'atk1';
          if (this.stateMs >= sk.ms) this.setState('normal');
        }
        break;
      }
      case 'dodge': {
        const k = 1 - this.stateMs / DODGE.ms;
        vx = this.dodgeDir.x * DODGE.speed * (0.4 + 0.6 * k);
        vy = this.dodgeDir.y * DODGE.speed * (0.4 + 0.6 * k);
        pose = 'dodge';
        if (this.stateMs >= DODGE.ms) { this.dodgeCooldown = DODGE.cooldown; this.setState('normal'); }
        break;
      }
      case 'hurt': {
        const k = Math.max(0, 1 - this.stateMs / 220);
        vx = this.dodgeDir.x * 150 * k; vy = this.dodgeDir.y * 150 * k;
        pose = 'dodge';
        if (this.stateMs >= 260) this.setState('normal');
        break;
      }
      case 'heal': {
        if (moving) { vx = input.moveX * this.speed * 0.3; vy = input.moveY * this.speed * 0.3; }
        pose = 'idle1';
        if (this.stateMs >= 700) {
          this.hp = Math.min(this.stats.maxHp, this.hp + this.healAmount);
          play('heal');
          this.healBurst();
          this.setState('normal');
        }
        break;
      }
      case 'down':
        pose = 'down';
        break;
    }
    body.setVelocity(vx, vy);

    // Visuals
    this.sprite.setFrame(hunterFrame(pose === 'down' ? 'side' : dir, pose));
    this.sprite.setFlipX(dir === 'side' && this.fx < 0);
    this.sprite.setDepth(this.y);
    this.sprite.setAlpha(this.iframeMs > 0 && this.state !== 'dodge' && Math.floor(this.stateMs / 60) % 2 ? 0.4 : 1);
    if (this.state === 'heal') this.sprite.setTint(0x9dff9d); else this.sprite.clearTint();
    this.shadow.setPosition(this.x, this.y).setDepth(this.y - 40);
    this.updateWeapon(dir);
    this.updateArt(dir);
  }

  /** Picks Dennis's frame for the current state and mirrors the hidden sprite's flash, tint and fade onto it. */
  private updateArt(dir: 'down' | 'up' | 'side') {
    const A = HUNTER_ANIMS;
    const now = this.scene.time.now;
    const at = (list: readonly number[], k: number) => list[Math.min(list.length - 1, Math.max(0, Math.floor(k * list.length)))];
    const loop = (list: readonly number[], ms: number, step: number) => list[Math.floor(ms / step) % list.length];
    let frame: number;
    let side = false;
    const t = this.stateMs;
    switch (this.state) {
      case 'normal':
      case 'heal': {
        const moving = this.state === 'normal' && this.walkMs > 0 && this.lastMoving;
        if (dir === 'side') {
          side = true;
          frame = moving ? loop(A.sideRun, this.walkMs, HUNTER_ANIM_MS.run) : loop(A.sideIdle, now, HUNTER_ANIM_MS.idleSide);
        } else if (dir === 'up') {
          frame = moving ? loop(A.upWalk, this.walkMs, HUNTER_ANIM_MS.walkFront) : loop(A.upIdle, now, HUNTER_ANIM_MS.idleFront);
        } else {
          frame = moving ? loop(A.downWalk, this.walkMs, HUNTER_ANIM_MS.walkFront) : loop(A.downIdle, now, HUNTER_ANIM_MS.idleFront);
        }
        break;
      }
      case 'attack': {
        side = true;
        const st = this.cur;
        if (this.cls.swing === 'shot') {
          if (t < st.windup) frame = at(A.aim, t / Math.max(1, st.windup));
          else if (t < st.windup + st.active + st.recover * 0.5) frame = at(A.fire, (t - st.windup) / Math.max(1, st.active + st.recover * 0.5));
          else frame = A.aimHold[0];
        } else if (t < st.windup) frame = A.meleeWindup[0];
        else if (t < st.windup + st.active + st.recover * 0.4) frame = A.meleeStrikes[this.comboStep % A.meleeStrikes.length];
        else frame = A.meleeFollow[0];
        break;
      }
      case 'skill': {
        side = true;
        const sk = this.cls.skill;
        const lead = sk.kind === 'counter' ? Infinity : sk.kind === 'slam' ? sk.windupMs : sk.kind === 'charge' || sk.kind === 'snipe' ? sk.chargeMs
          : sk.kind === 'guardThrust' ? sk.guardMs : sk.kind === 'cloud' ? sk.castMs : 0;
        const ranged = sk.kind === 'snipe' || sk.kind === 'cloud';
        if (t < lead) frame = ranged ? at(A.aim, Math.min(1, t / 250)) : A.meleeWindup[0];
        else if (ranged) frame = t < lead + 260 ? at(A.fire, (t - lead) / 260) : A.aimHold[0];
        else frame = A.meleeStrikes[sk.kind === 'slam' ? 2 : sk.kind === 'guardThrust' ? 1 : 0];
        break;
      }
      case 'dodge':
        side = true;
        frame = at(A.roll, t / DODGE.ms);
        break;
      case 'hurt':
        side = true;
        frame = at(A.hurt, t / 260);
        break;
      case 'down':
      default:
        side = true;
        frame = t < 450 ? at(A.fall, t / 450) : A.lying[0];
        break;
    }
    const flip = side && (this.state === 'dodge' ? this.dodgeDir.x : this.state === 'hurt' ? -this.dodgeDir.x : this.fx) < 0;
    const sp = this.sprite;
    this.art.setFrame(frame).setFlipX(flip).setPosition(sp.x, sp.y).setDepth(sp.depth).setAlpha(sp.alpha);
    // Dennis's action frames draw their own blade or pistol, so the code-drawn weapon only rides along at rest.
    if (side && this.state !== 'normal') { this.weapon.setVisible(false); this.offhand.setVisible(false); }
    if (sp.isTinted) {
      this.art.setTint(sp.tintTopLeft);
      this.art.tintFill = sp.tintFill;
    } else this.art.clearTint();
  }

  private inRecover(): boolean {
    const st = this.cur;
    return this.stateMs > st.windup + st.active;
  }

  /** Points the hunter along the stick, or at the aim-assist target if one is close. */
  private aim(input: InputFrame, range: number) {
    const len = Math.hypot(input.moveX, input.moveY);
    if (len > 0.3) { this.fx = input.moveX / len; this.fy = input.moveY / len; }
    const t = this.aimTarget?.();
    if (t) {
      const dx = t.x - this.x, dy = t.y - (this.y - 16);
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < range) { this.fx = dx / d; this.fy = dy / d; }
    }
  }

  private canFire(): boolean { return !this.cls.ranged || this.ammo > 0; }

  private spendAmmo() {
    const a = this.cls.ranged?.ammo;
    if (!a) return;
    this.ammo = Math.max(0, this.ammo - 1);
    if (a.kind === 'magazine' && this.ammo === 0) { this.ammoMs = a.reloadMs; play('telegraph'); }
    if (a.kind === 'charges' && this.ammoMs <= 0) this.ammoMs = a.regenMs;
  }

  private updateAmmo(ms: number) {
    const a = this.cls.ranged?.ammo;
    if (!a || this.ammoMs <= 0) return;
    this.ammoMs -= ms;
    if (this.ammoMs > 0) return;
    if (a.kind === 'magazine') { this.ammo = a.size; this.ammoMs = 0; play('craft'); }
    else {
      this.ammo = Math.min(a.max, this.ammo + 1);
      this.ammoMs = this.ammo < a.max ? a.regenMs : 0;
    }
  }

  /** Ranged: aim at the soft-lock target if there is one, else straight ahead. */
  private aimRanged(input: InputFrame, range: number) {
    const len = Math.hypot(input.moveX, input.moveY);
    if (len > 0.3) { this.fx = input.moveX / len; this.fy = input.moveY / len; }
    const t = this.lockTarget?.(range);
    if (t) {
      const dx = t.x - this.x, dy = t.y - (this.y - 16), d = Math.hypot(dx, dy);
      if (d > 0) { this.fx = dx / d; this.fy = dy / d; }
    }
  }

  private fireShot() {
    this.fired = true;
    const r = this.cls.ranged;
    if (!r || !this.canFire()) return;
    this.spendAmmo();
    this.spawnShot(r.shot, this.cur.mult, false);
    play(r.shot.lob ? 'pulse' : 'slash');
  }

  private spawnShot(def: { speed: number; range: number; r: number; color: string; lob: boolean; burstR: number }, mult: number, pierce: boolean) {
    this.swingCounter++;
    this.shots.push({
      x: this.x + this.fx * 10, y: this.y - 16 + this.fy * 8, vx: this.fx * def.speed, vy: this.fy * def.speed,
      travelled: 0, range: def.range, r: def.r, mult, swingId: this.swingCounter, color: def.color,
      lob: def.lob, burstR: def.burstR, pierce, bursting: false, done: false,
    });
  }

  private updateShots(ms: number) {
    const dt = ms / 1000;
    for (const s of this.shots) {
      if (s.done) continue;
      if (s.bursting) { s.done = true; continue; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.travelled += Math.hypot(s.vx, s.vy) * dt;
      if (s.travelled >= s.range) {
        if (s.lob) { s.bursting = true; play('hit'); } else s.done = true;
      }
    }
    // Hit or landed lobs leave a splash mark for the draw pass, then go.
    this.shots = this.shots.filter((s) => !s.done);
    for (const c of this.clouds) {
      const before = Math.floor(c.ms / c.tickMs);
      c.ms += ms;
      if (Math.floor(c.ms / c.tickMs) !== before) { this.swingCounter++; c.tickId = this.swingCounter; c.spent = false; }
    }
    this.clouds = this.clouds.filter((c) => c.ms < c.durationMs);
    this.drawShots();
  }

  private drawShots() {
    const g = this.shotG.clear();
    for (const s of this.shots) {
      const col = HEX(s.color);
      if (s.bursting) {
        g.fillStyle(col, 0.35).fillCircle(s.x, s.y, s.burstR);
        g.lineStyle(2, col, 0.9).strokeCircle(s.x, s.y, s.burstR);
      } else if (s.lob) {
        // Lobbed: drawn on an arc above its ground track.
        const h = Math.sin(Math.min(1, s.travelled / s.range) * Math.PI) * 14;
        g.fillStyle(0x000000, 0.3).fillEllipse(s.x, s.y + 10, 8, 4);
        g.fillStyle(col, 1).fillCircle(s.x, s.y - h, 4);
        g.fillStyle(0xffffff, 0.8).fillCircle(s.x - 1, s.y - h - 1, 1.5);
      } else {
        const len = s.pierce ? 22 : 12;
        const ux = s.vx / Math.hypot(s.vx, s.vy), uy = s.vy / Math.hypot(s.vx, s.vy);
        g.lineStyle(s.pierce ? 4 : 2, col, 1).lineBetween(s.x - ux * len, s.y - uy * len, s.x, s.y);
        g.lineStyle(1, 0xffffff, 1).lineBetween(s.x - ux * len * 0.5, s.y - uy * len * 0.5, s.x, s.y);
      }
    }
    for (const c of this.clouds) {
      const fade = 1 - c.ms / c.durationMs;
      const pulse = 1 + 0.08 * Math.sin(c.ms / 70);
      g.fillStyle(HEX('#9dff4a'), 0.22 * fade + 0.05).fillEllipse(c.x, c.y, c.r * 2 * pulse, c.r * 1.3 * pulse);
      g.lineStyle(1, HEX('#9dff4a'), 0.7 * fade).strokeEllipse(c.x, c.y, c.r * 2 * pulse, c.r * 1.3 * pulse);
    }
  }

  private startSwing(step: number, input: InputFrame) {
    if (this.cls.swing === 'shot') {
      if (!this.canFire()) { play('denied'); this.queued = false; if (this.state === 'attack') this.setState('normal'); return; }
      this.aimRanged(input, this.cls.ranged!.shot.range);
      this.fired = false;
      this.comboStep = 0;
      this.cur = this.cls.combo[0];
      this.queued = false;
      this.setState('attack');
      return;
    }
    // Let the stick re-aim between combo hits.
    this.aim(input, 70);
    this.comboStep = step;
    this.cur = this.cls.combo[step];
    this.queued = false;
    this.swingCounter++;
    this.setState('attack');
    play('slash');
  }

  private startSkill(input: InputFrame) {
    const sk = this.cls.skill;
    if (sk.kind === 'snipe' && !this.canFire()) { play('denied'); return; }
    this.stamina -= this.skillCost;
    this.staminaDelay = 600;
    this.comboStep = 0;
    this.queued = false;
    if (sk.kind === 'rush') {
      this.aim(input, 140);
      this.rushBase = this.swingCounter + 1;
      this.swingCounter += sk.hits;
      this.iframeMs = Math.max(this.iframeMs, sk.iframeMs);
      play('dodge');
    } else if (sk.kind === 'snipe' || sk.kind === 'cloud') {
      this.aimRanged(input, sk.kind === 'snipe' ? sk.range : sk.distance + 40);
      this.fired = false;
      play('telegraph');
    } else {
      this.aim(input, 90);
      this.swingCounter++;
      this.slamFired = false;
      this.thrustBoost = false;
      play('telegraph');
    }
    this.setState('skill');
  }

  /** True while a Phase Counter would catch an incoming hit. */
  get countering(): boolean {
    const sk = this.cls.skill;
    return this.state === 'skill' && sk.kind === 'counter' && this.stateMs <= sk.windowMs;
  }

  /** True while the Mag Lance guard is up, and the hit comes from inside the guarded arc. */
  private guards(fromX: number, fromY: number): boolean {
    const sk = this.cls.skill;
    if (this.state !== 'skill' || sk.kind !== 'guardThrust' || this.stateMs >= sk.guardMs) return false;
    const a = Math.atan2(fromY - this.y, fromX - this.x);
    return Math.abs(Phaser.Math.Angle.Wrap(a - Math.atan2(this.fy, this.fx))) <= sk.guardArc;
  }

  private riposte() {
    const sk = this.cls.skill;
    if (sk.kind !== 'counter') return;
    this.iframeMs = Math.max(this.iframeMs, 300);
    this.comboStep = this.cls.combo.length - 1; // no follow-up from the riposte
    this.cur = sk.riposte;
    this.queued = false;
    this.swingCounter++;
    this.setState('attack');
    play('break');
    this.onCounter?.('COUNTER');
  }

  private updateWeapon(dir: 'down' | 'up' | 'side') {
    const w = this.weapon;
    const flip = dir === 'side' && this.fx < 0;
    const face = Math.atan2(this.fy, this.fx);
    w.setVisible(this.state !== 'down' && this.state !== 'heal');
    this.trail.clear();
    this.updateOffhand();
    if (this.state === 'skill') {
      const sk = this.cls.skill;
      if (sk.kind === 'snipe') {
        // Planted aim: a sight line that narrows as the shot charges.
        w.setPosition(this.x + this.fx * 4, this.y - 16 + this.fy * 3).setRotation(face).setFlipY(this.fx < 0).setDepth(this.y + 1);
        if (this.stateMs < sk.chargeMs) {
          const k = this.stateMs / sk.chargeMs;
          this.trail.lineStyle(1, HEX(k > 0.95 ? '#ffffff' : PAL.red), 0.3 + 0.6 * k)
            .lineBetween(this.x + this.fx * 14, this.y - 16 + this.fy * 14, this.x + this.fx * sk.range * 0.5, this.y - 16 + this.fy * sk.range * 0.5);
        }
        this.trail.setDepth(this.y + 2);
      } else if (sk.kind === 'cloud') {
        w.setPosition(this.x + this.fx * 3, this.y - 20).setRotation(face - 0.6 * (this.fx < 0 ? -1 : 1)).setFlipY(this.fx < 0).setDepth(this.y + 1);
        if (this.stateMs < sk.castMs) {
          const k = this.stateMs / sk.castMs;
          this.trail.fillStyle(HEX('#9dff4a'), 0.2 + 0.4 * k).fillCircle(this.x + this.fx * 10, this.y - 22, 3 + 5 * k);
        }
        this.trail.setDepth(this.y + 2);
      } else if (sk.kind === 'charge') {
        const t = this.stateMs;
        const back = this.fx < 0 ? -1 : 1;
        if (t < sk.chargeMs) {
          // Blade drawn back over the shoulder, a glow building at the hunter.
          const k = t / sk.chargeMs;
          w.setPosition(this.x - this.fx * 3, this.y - 18).setRotation(face + Math.PI * 0.85 * back).setFlipY(false).setDepth(this.y - 1);
          this.trail.lineStyle(2, HEX(k > 0.95 ? '#ffffff' : PAL.amber), 0.4 + 0.5 * k).strokeCircle(this.x, this.y - 18, 6 + 10 * k);
        } else {
          const k = Math.min(1, (t - sk.chargeMs) / sk.activeMs);
          const a0 = face - 1.8 * back, a = a0 + 3.6 * back * k;
          w.setPosition(this.x + this.fx * 3, this.y - 16 + this.fy * 2).setRotation(a).setFlipY(false).setDepth(this.y + 1);
          if (t < sk.chargeMs + sk.activeMs + 100) {
            this.trail.lineStyle(6, HEX(PAL.amber), 0.8).beginPath()
              .arc(this.x, this.y - 16, sk.reach + 10, Math.min(a0, a), Math.max(a0, a), false).strokePath();
            this.trail.lineStyle(2, 0xffffff, 0.9).beginPath()
              .arc(this.x, this.y - 16, sk.reach + 7, Math.min(a0, a), Math.max(a0, a), false).strokePath();
          }
        }
        this.trail.setDepth(this.y + 2);
      } else if (sk.kind === 'slam') {
        const t = this.stateMs;
        if (t < sk.windupMs) {
          w.setPosition(this.x + this.fx * 2, this.y - 18).setRotation(face - 2.2 * (t / sk.windupMs) * (this.fx < 0 ? -1 : 1)).setFlipY(false);
        } else {
          w.setPosition(this.x + this.fx * 4, this.y - 12 + this.fy * 3).setRotation(face + 0.5 * (this.fx < 0 ? -1 : 1)).setFlipY(false);
          const k = Math.min(1, (t - sk.windupMs) / (sk.activeMs + 150));
          const cx = this.x + this.fx * sk.offset, cy = this.y - 4 + this.fy * sk.offset * 0.7;
          this.trail.lineStyle(3, HEX(PAL.amber), 0.9 * (1 - k)).strokeEllipse(cx, cy, sk.r * 2 * (0.4 + 0.6 * k), sk.r * 1.1 * (0.4 + 0.6 * k));
          this.trail.lineStyle(1, 0xffffff, 0.8 * (1 - k)).strokeEllipse(cx, cy, sk.r * 1.6 * (0.4 + 0.6 * k), sk.r * 0.9 * (0.4 + 0.6 * k));
        }
        w.setDepth(this.y + 1);
        this.trail.setDepth(this.y - 1);
      } else if (sk.kind === 'guardThrust') {
        const t = this.stateMs;
        if (t < sk.guardMs) {
          // Lance held upright as a shield; the guarded arc glows.
          w.setPosition(this.x + this.fx * 6, this.y - 16 + this.fy * 4).setRotation(face + Math.PI / 2).setFlipY(false).setDepth(this.y + 2);
          this.trail.lineStyle(3, HEX(PAL.cyan), 0.8).beginPath()
            .arc(this.x, this.y - 16, 18, face - sk.guardArc, face + sk.guardArc, false).strokePath();
        } else {
          const ext = t < sk.guardMs + sk.thrustMs ? (t - sk.guardMs) / sk.thrustMs : 1;
          w.setPosition(this.x + this.fx * (4 + 10 * ext), this.y - 16 + this.fy * (3 + 8 * ext)).setRotation(face).setFlipY(false).setDepth(this.y + 1);
          if (t < sk.guardMs + sk.thrustMs + 80) {
            this.trail.lineStyle(this.thrustBoost ? 4 : 3, HEX(this.thrustBoost ? PAL.cyan : PAL.amber), 0.8)
              .lineBetween(this.x, this.y - 16, this.x + this.fx * (sk.reach + sk.r), this.y - 16 + this.fy * (sk.reach + sk.r));
          }
        }
        this.trail.setDepth(this.y + 3);
      } else if (sk.kind === 'counter') {
        // Blade held across the body, glowing while the window is open.
        w.setPosition(this.x + this.fx * 6, this.y - 16 + this.fy * 4).setRotation(face + Math.PI / 2).setFlipY(false).setDepth(this.y + 2);
        const open = this.countering;
        this.trail.lineStyle(2, HEX(open ? PAL.cyan : '#5a6078'), open ? 0.9 : 0.4)
          .strokeCircle(this.x + this.fx * 8, this.y - 16 + this.fy * 6, 12 + (open ? Math.sin(this.stateMs / 40) * 2 : 0));
        this.trail.setDepth(this.y + 3);
      } else {
        w.setPosition(this.x + this.fx * 4, this.y - 16 + this.fy * 3).setRotation(face).setFlipY(false).setDepth(this.y + 1);
        this.trail.lineStyle(3, HEX(WEAPON_COLOR[this.stats.looks.weapon] ?? '#ffffff'), 0.7)
          .lineBetween(this.x - this.fx * 26, this.y - 16 - this.fy * 26, this.x + this.fx * 10, this.y - 16 + this.fy * 10);
        this.trail.setDepth(this.y + 2);
      }
      return;
    }
    if (this.state === 'attack' && this.cls.swing === 'shot') {
      // Held out toward the target; a small kick back when it fires.
      const kick = this.fired && this.stateMs < this.cur.windup + 90 ? -3 : 0;
      w.setPosition(this.x + this.fx * (5 + kick), this.y - 16 + this.fy * (4 + kick)).setRotation(face).setFlipY(this.fx < 0);
      w.setDepth(this.y + (this.fy < -0.3 ? -1 : 1));
      return;
    }
    if (this.state === 'attack' && this.cls.swing === 'thrust') {
      // Straight jab: draw back in the windup, drive forward through the active frames.
      const st = this.cur;
      const t = this.stateMs;
      const ext = t < st.windup ? -0.3 * (t / st.windup) : t < st.windup + st.active ? (t - st.windup) / st.active : 1 - Math.min(1, (t - st.windup - st.active) / st.recover);
      const reachPx = 4 + (st.reach - 12) * ext;
      w.setPosition(this.x + this.fx * reachPx, this.y - 16 + this.fy * reachPx * 0.8).setRotation(face).setFlipY(false);
      w.setDepth(this.y + (this.fy < -0.3 ? -1 : 1));
      if (t >= st.windup && t <= st.windup + st.active + 70) {
        const col = HEX(WEAPON_COLOR[this.stats.looks.weapon] ?? '#ffffff');
        const tip = st.reach + st.r;
        this.trail.lineStyle(st.mult > 2 ? 4 : 2, col, 0.75).lineBetween(this.x + this.fx * 10, this.y - 16 + this.fy * 10, this.x + this.fx * tip, this.y - 16 + this.fy * tip);
        this.trail.setDepth(this.y + 2);
      }
      return;
    }
    if (this.state === 'attack') {
      const st = this.cur;
      const t = this.stateMs;
      const sweep = this.comboStep === 1 ? -1 : 1;
      let k: number;
      if (t < st.windup) k = -0.15 * (t / st.windup);
      else if (t < st.windup + st.active) k = (t - st.windup) / st.active;
      else k = 1;
      const a0 = face - this.cls.arcHalf * sweep, a1 = face + this.cls.arcHalf * sweep;
      const a = a0 + (a1 - a0) * Phaser.Math.Clamp(k, 0, 1);
      w.setPosition(this.x + this.fx * 3, this.y - 16 + this.fy * 2).setRotation(a).setFlipY(false);
      w.setDepth(this.y + (this.fy < -0.3 ? -1 : 1));
      if (t >= st.windup && t <= st.windup + st.active + 70) {
        const col = HEX(WEAPON_COLOR[this.stats.looks.weapon] ?? '#ffffff');
        const fade = t > st.windup + st.active ? 1 - (t - st.windup - st.active) / 70 : 1;
        const rr = st.reach + 8;
        this.trail.lineStyle(st.mult > 1.2 ? (st.mult > 2 ? 6 : 4) : 3, col, 0.75 * fade);
        this.trail.beginPath();
        const from = Math.min(a0, a), to = Math.max(a0, a);
        this.trail.arc(this.x, this.y - 16, rr, from, to, false);
        this.trail.strokePath();
        this.trail.lineStyle(1, 0xffffff, 0.8 * fade);
        this.trail.beginPath();
        this.trail.arc(this.x, this.y - 16, rr - 2, from, to, false);
        this.trail.strokePath();
        this.trail.setDepth(this.y + 2);
      }
      return;
    }
    // Resting pose: blade held low at the hand.
    if (dir === 'down') w.setPosition(this.x + 8, this.y - 14).setRotation(1.9).setDepth(this.y + 1);
    else if (dir === 'up') w.setPosition(this.x - 8, this.y - 16).setRotation(-1.2).setDepth(this.y - 1);
    else w.setPosition(this.x + (flip ? -3 : 3), this.y - 14).setRotation(flip ? Math.PI - 0.6 : 0.6).setDepth(this.y + 1);
    w.setFlipY(flip);
  }

  /** Twin Razors: the off-hand blade mirrors the main one, swinging the other way. */
  private updateOffhand() {
    const twin = this.cls.id === 'twin_razors';
    const o = this.offhand;
    o.setVisible(twin && this.weapon.visible);
    if (!twin) return;
    const face = Math.atan2(this.fy, this.fx);
    const side = { x: -this.fy * 7, y: this.fx * 7 };
    if (this.state === 'attack' || this.state === 'skill') {
      const k = this.state === 'attack' ? Math.min(1, this.stateMs / (this.cur.windup + this.cur.active)) : 0.5;
      o.setPosition(this.x - side.x, this.y - 16 - side.y).setRotation(face + 1.1 - 2.2 * k).setFlipY(false);
    } else {
      o.setPosition(this.x - side.x * 0.8, this.y - 14 - side.y * 0.5).setRotation(face + Math.PI / 2 + 0.3).setFlipY(false);
    }
    o.setDepth(this.y + (this.fy < -0.3 ? -1.5 : 0.5));
  }

  private healBurst() {
    for (let i = 0; i < 8; i++) {
      const p = this.scene.add.image(this.x + Phaser.Math.Between(-8, 8), this.y - 10, 'px').setTint(0x9dff4a).setDepth(this.y + 5);
      this.scene.tweens.add({ targets: p, y: p.y - 22, alpha: 0, duration: 500 + i * 30, onComplete: () => p.destroy() });
    }
  }

  /** Returns true if damage was applied. */
  /** Corroded by acid (Ch2.2): hits land harder until this runs out. */
  corrodedMs = 0;
  get corroded() { return this.corrodedMs > 0; }

  /** Acid splashes the hunter. Armor with corrosion resistance ignores it. */
  corrode(ms: number): boolean {
    if (this.stats.corrosionResist || this.state === 'down') return false;
    this.corrodedMs = Math.max(this.corrodedMs, this.statusMs(ms));
    return true;
  }

  /** Spored (Ch2.3): stamina recovers slowly until this runs out. */
  sporedMs = 0;
  get spored() { return this.sporedMs > 0; }

  /** Spores settle on the hunter. */
  spore(ms: number): boolean {
    if (this.state === 'down') return false;
    this.sporedMs = Math.max(this.sporedMs, this.statusMs(ms));
    return true;
  }

  /** Stunned by a bellow (Ch2.4): no moving or acting until this runs out. */
  stunnedMs = 0;
  get stunned() { return this.stunnedMs > 0; }

  /** A bellow staggers the hunter. Sonic dampers (Maw Hauberk) ignore it. */
  stun(ms: number): boolean {
    if (this.stats.stunResist || this.state === 'down') return false;
    this.stunnedMs = Math.max(this.stunnedMs, this.statusMs(ms));
    return true;
  }

  /** Burning (Ch3.3): a few points every tick until it runs out or a roll puts it out. */
  burningMs = 0;
  private burnTickMs = 0;
  get burning() { return this.burningMs > 0; }

  /** Fire catches on the hunter. Ashweave ignores it. */
  ignite(ms: number): boolean {
    if (this.stats.burnResist || this.state === 'down') return false;
    if (this.burningMs <= 0) this.burnTickMs = 0;
    this.burningMs = Math.max(this.burningMs, this.statusMs(ms));
    return true;
  }

  /** Burn damage: no knockback, no hurt state, but it can put the hunter down. */
  private burnFor(amount: number) {
    this.hp = Math.max(0, this.hp - amount);
    this.lastDamageTaken = amount;
    this.onBurn?.(amount);
    if (this.hp <= 0) {
      this.burningMs = 0;
      this.setState('down');
      (this.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    }
  }

  /** Called with each burn tick's damage (the hunt scene shows a number and counts it). */
  onBurn?: (amount: number) => void;

  /** A status guard (Sporeveil Hood) halves how long statuses last. */
  private statusMs(ms: number) { return this.stats.statusGuard ? ms * STATUS_GUARD_MULT : ms; }

  takeHit(amount: number, fromX: number, fromY: number): boolean {
    if (this.invulnerable) return false;
    amount = corrodedDamage(amount, this.corroded);
    const sk = this.cls.skill;
    if (this.state === 'skill' && sk.kind === 'charge' && this.stateMs < sk.chargeMs) {
      // Charging through it: reduced damage, no knockback, the cleave still comes.
      const dmg = Math.max(1, Math.round(amount * sk.armor));
      this.lastDamageTaken = dmg;
      this.hp = Math.max(0, this.hp - dmg);
      this.iframeMs = 300;
      play('hurt');
      this.sprite.setTintFill(0xffffff);
      this.scene.time.delayedCall(70, () => this.sprite.clearTint());
      if (this.hp <= 0) {
        this.setState('down');
        (this.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      }
      return true;
    }
    if (this.guards(fromX, fromY)) {
      // Mag Lance: blocked. Skip straight to a powered thrust at the attacker.
      const dx = fromX - this.x, dy = fromY - this.y, d = Math.hypot(dx, dy) || 1;
      this.fx = dx / d; this.fy = dy / d;
      this.thrustBoost = true;
      this.stateMs = (this.cls.skill as { guardMs: number }).guardMs;
      this.iframeMs = Math.max(this.iframeMs, 250);
      play('break');
      this.onCounter?.('GUARD');
      return false;
    }
    if (this.countering) {
      // Face the attacker and answer it.
      const dx = fromX - this.x, dy = fromY - this.y, d = Math.hypot(dx, dy) || 1;
      this.fx = dx / d; this.fy = dy / d;
      this.riposte();
      return false;
    }
    this.lastDamageTaken = amount;
    this.hp = Math.max(0, this.hp - amount);
    if (this.stats.steadfast && this.hp > 0) {
      // Heavy armor (Ch3.2): the hit lands, but no knockback and the combo carries on.
      this.iframeMs = 900;
      play('hurt');
      this.sprite.setTintFill(0xffffff);
      this.scene.time.delayedCall(70, () => this.sprite.clearTint());
      return true;
    }
    const dx = this.x - fromX, dy = this.y - fromY;
    const len = Math.hypot(dx, dy) || 1;
    this.dodgeDir = { x: dx / len, y: dy / len };
    this.iframeMs = 900;
    this.comboStep = 0;
    this.queued = false;
    play('hurt');
    if (this.hp <= 0) {
      this.setState('down');
      (this.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    } else this.setState('hurt');
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => this.sprite.clearTint());
    return true;
  }

  /** Moves the hunter into a newly loaded area; shots and clouds stay behind. */
  placeAt(x: number, y: number): void {
    (this.sprite.body as Phaser.Physics.Arcade.Body).reset(x, y);
    this.shots = [];
    this.clouds = [];
    this.drawShots();
  }

  revive(x: number, y: number): void {
    this.sprite.setPosition(x, y);
    this.hp = this.stats.maxHp;
    this.stamina = this.maxStamina;
    this.corrodedMs = 0;
    this.sporedMs = 0;
    this.stunnedMs = 0;
    this.burningMs = 0;
    this.iframeMs = 1500;
    this.fx = 0; this.fy = 1;
    this.setState('normal');
  }

  destroy(): void {
    this.sprite.destroy(); this.art.destroy(); this.weapon.destroy(); this.offhand.destroy(); this.shotG.destroy(); this.shadow.destroy(); this.trail.destroy();
  }
}
