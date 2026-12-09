import Phaser from 'phaser';
import { playMusic } from '../audio/music';
import { REGIONS, type AreaMap, type ExitDef, type RegionDef } from '../data/regions';
import { updateOcclusion, Rain, WORLD_ZOOM, addGlow, type World } from './world';
import { AreaStage, packLine, type NodeView } from './field';
import { GATHER_KINDS } from '../data/gathering';
import { bankPack, packCount } from '../systems/gathering';
import { Hunter } from '../entities/Hunter';
import { createAlien } from '../entities/createAlien';
import { TRAPPABLE_AI, type HuntTarget } from '../entities/AlienBase';
import { burst, damageNumber, flash, hitStop, ring, shake } from '../entities/fx';
import { Controls } from '../input/controls';
import { Game } from '../state/game';
import { hunterStats, type HunterStats } from '../systems/stats';
import { completeHunt, failHunt, finalizeHunt, registerClue, registerDown, registerPartBreak, registerSighting, spendSupplies, type HuntInstance } from '../systems/hunt';
import { researchOf } from '../systems/research';
import { partOutcomes } from '../systems/alienState';
import { TRACK_VALUE } from '../data/research';
import { CONTRACTS_BY_ID, type ContractDefinition } from '../data/contracts';
import type { HuntOutcome } from '../persistence/save';
import { ALIENS, speciesKey } from '../data/aliens';
import { HEX, PAL } from '../gfx/palette';
import { play } from '../audio/sfx';
import { incomingDamage, physicalRaw } from '../systems/combat';
import { FixedStep, STEP_MS } from '../systems/fixedStep';
import { hashString, mulberry32 } from '../systems/rng';
import { CONTAIN_MS, CONTAIN_RANGE, TRAPS, TRAP_ARM_MS, TRAP_KINDS, TRAP_RADIUS, type TrapKind } from '../data/capture';
import { HAZARD_ELEMENT, ELEMENT_NAMES } from '../data/environment';
import { envEffect, hazardPulse, reactionLabel, reactionOf } from '../systems/environment';
import { FRENZY_DAMAGE, FRENZY_SPEED, MODIFIERS, RUSH_LIMIT_MS, STORM_DAMAGE, STORM_SPEED, type ModifierId } from '../data/modifiers';
import { canContain, captureThresholdMet, captureUnlocked, contractAllowsCapture, pickTrap, trapHoldMs } from '../systems/capture';

/** A trap laid on the ground (M11.1). It is lost if the hunter leaves the area. */
interface LaidTrap { kind: TrapKind; x: number; y: number; armMs: number; g: Phaser.GameObjects.Graphics }

/** A track in the current area; `i` is its index in the contract's track list. */
interface Track { i: number; x: number; y: number; img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image | null; done: boolean; text: string }

/**
 * One target of the hunt and where it is. A double threat (M11.4b) has two; every other contract has one.
 * `ended` is set when this target is down, eliminated or captured.
 */
interface Quarry {
  a: HuntTarget;
  slot: 'primary' | 'second';
  area: string;
  spot: { x: number; y: number };
  ended: HuntOutcome | null;
  revealHandled: boolean;
  weakHandled: boolean;
}

/** States in which the target is busy with the hunter and follows them to the next area. */
const ENGAGED = ['reveal', 'pursue', 'telegraph', 'active', 'recover', 'stagger', 'cloak'];

export class HuntScene extends Phaser.Scene {
  hunter!: Hunter;
  /** Every target of the hunt (M11.4b). */
  quarries: Quarry[] = [];
  hunt!: HuntInstance;
  contract!: ContractDefinition;
  stats!: HunterStats;
  region!: RegionDef;
  /** The area on screen (M10) and the area the target is in. */
  areaId = '';
  map!: AreaMap;
  tracks: Track[] = [];
  elapsedMs = 0;
  objective = '';
  ended = false;
  nearTrack: Track | null = null;
  /** Tracking meter in percent (M9.2): starts at the species' research intel, tracks fill it. */
  tracking = 0;
  /** Tracking reached 100%: the target's lair shows on the minimap. */
  signatureLocked = false;
  private controls!: Controls;
  private world!: World;
  private rain!: Rain;
  private downHandled = false;
  /** Any target sighted yet: starts the fight music and combat tips once. */
  private revealHandled = false;
  private tipsShown = new Set<string>();
  private fightMs = 0;
  private debug!: Phaser.GameObjects.Graphics;
  private look = { x: 0, y: 0 };
  private clock = new FixedStep();
  private pressed = { attack: false, dodge: false, interact: false, item: false, skill: false, trap: false };
  private combatRng: () => number = Math.random;
  private transit = false;
  private trackDone: boolean[] = [];
  private stage!: AreaStage;
  nearNode: NodeView | null = null;
  private nearSeal: { exit: ExitDef; canOpen: boolean } | null = null;
  private nearBeacon = false;
  // Capture (M11.1)
  private laid: LaidTrap | null = null;
  /** Containment progress in ms, or -1 when not containing; and the target being contained. */
  private containMs = -1;
  private containing: Quarry | null = null;
  private licensed = false;
  /** Hazard pulses that already hit the target (area|zone|pulse), and elements announced. */
  private envPulses = new Set<string>();
  private envSeen = new Set<string>();
  /** Mission modifiers on this hunt (M11.4). */
  mods = new Set<ModifierId>();
  private rushWarned = false;

  constructor() { super('Hunt'); }

  /**
   * The target the HUD and objective follow: one still standing in this area (revealed first, then
   * nearest), else the first one still standing, else the first.
   */
  get focus(): Quarry {
    const live = this.quarries.filter((q) => !q.ended && q.a.alive);
    const pool = live.length ? live : this.quarries;
    const here = pool.filter((q) => q.area === this.areaId && !q.a.parked);
    if (here.length) {
      const d = (q: Quarry) => (q.a.revealed ? 0 : 1e6) + Math.hypot(q.a.x - (this.hunter?.x ?? 0), q.a.y - (this.hunter?.y ?? 0));
      return here.reduce((b, q) => (d(q) < d(b) ? q : b));
    }
    return pool[0];
  }

  get alien(): HuntTarget { return this.focus.a; }
  /** The focus target's area and resting spot. */
  get alienArea(): string { return this.focus.area; }
  set alienArea(v: string) { this.focus.area = v; }
  get alienSpot(): { x: number; y: number } { return this.focus.spot; }
  set alienSpot(v: { x: number; y: number }) { this.focus.spot = v; }
  /** All targets, for the HUD minimap. */
  get targets(): HuntTarget[] { return this.quarries.map((q) => q.a); }
  /** Targets on screen with the hunter and still in the fight. */
  private inPlay(): Quarry[] { return this.quarries.filter((q) => !q.ended && !q.a.parked && q.area === this.areaId); }

  /** Rush Order: the hunt's time limit, or 0 when there is none. */
  get timeLimitMs(): number { return this.mods.has('rush') ? RUSH_LIMIT_MS : 0; }

  /** Hazards run on a faster clock under Storm Grid. */
  private get hazardMs(): number { return this.elapsedMs * (this.mods.has('storm') ? STORM_SPEED : 1); }
  private get hazardDamage(): number { return this.mods.has('storm') ? STORM_DAMAGE : 1; }

  create(): void {
    if (!Game.hunt) { this.scene.start('Hub'); return; }
    this.hunt = Game.hunt;
    this.contract = CONTRACTS_BY_ID[this.hunt.contractId];
    this.ended = false;
    this.downHandled = false;
    this.revealHandled = false;
    this.signatureLocked = false;
    this.tipsShown = new Set();
    this.fightMs = 0;
    this.elapsedMs = 0;
    this.clock.reset();
    this.pressed = { attack: false, dodge: false, interact: false, item: false, skill: false, trap: false };
    this.laid = null;
    this.containMs = -1;
    this.containing = null;
    this.licensed = captureUnlocked(Game.save);
    this.envPulses = new Set();
    this.envSeen = new Set();
    this.mods = new Set(this.hunt.modifiers ?? []);
    this.rushWarned = false;
    // Lean Supplies: medgels stay in the stash.
    if (this.mods.has('lean')) Game.supplies.carried = 0;
    this.combatRng = mulberry32(hashString(`${this.hunt.huntId}|combat`));
    this.controls = new Controls(this);
    playMusic('hunt');
    this.registry.set('touchMode', 'play');

    this.region = REGIONS[this.contract.zoneId] ?? REGIONS.ghost_rail;
    this.stats = hunterStats(Game.save);
    this.transit = false;
    this.tracks = [];
    Game.field = {};
    Game.fieldResult = { banked: {}, lost: {} };
    this.trackDone = this.contract.trackSites.map(() => false);

    const spotAt = (site: { area: string; point: string }) => ({ ...this.region.areas[site.area].build().points[site.point] });
    const first = spotAt(this.contract.lairSite);
    this.hunter = new Hunter(this, first.x, first.y, this.stats);
    this.quarries = [];
    const sites: [string, { area: string; point: string }, Quarry['slot']][] = [[this.contract.targetAlienId, this.contract.lairSite, 'primary']];
    if (this.contract.second) sites.push([this.contract.second.alienId, this.contract.second.lairSite, 'second']);
    for (const [alienId, site, slot] of sites) {
      const spot = spotAt(site);
      const a = createAlien(this, ALIENS[alienId], spot.x, spot.y);
      a.rng = mulberry32(hashString(`${this.hunt.huntId}|alien${slot === 'second' ? '2' : ''}`));
      a.setSight({ revealCloak: this.stats.revealCloak, revealDecoys: this.stats.revealDecoys });
      if (this.mods.has('frenzy')) a.power = { speed: FRENZY_SPEED, damage: FRENZY_DAMAGE };
      const q: Quarry = { a, slot, area: site.area, spot, ended: null, revealHandled: false, weakHandled: false };
      this.quarries.push(q);
      this.physics.add.collider(this.hunter.sprite, a.body, undefined, () => !this.hunter.isDodging && a.alive && a.revealed, this);
      this.wire(q);
    }

    this.stage = new AreaStage(this, this.region, this.hunter, () => this.quarries.map((q) => q.a.body));
    this.loadArea(this.region.startArea);
    this.tracking = researchOf(Game.save, speciesKey(this.quarries[0].a.def)).intel;
    this.objective = this.trackingObjective();


    const cam = this.cameras.main;
    cam.setZoom(WORLD_ZOOM);
    cam.startFollow(this.hunter.sprite, true, 0.1, 0.1, 0, 20);
    cam.setDeadzone(24, 16);
    cam.fadeIn(500, 7, 6, 26);

    this.rain = new Rain(this);
    this.debug = this.add.graphics().setDepth(70000);
    this.scene.launch('Hud', { from: 'Hunt' });
    const onResume = () => { this.controls.poll(); this.registry.set('touchMode', 'play'); };
    this.events.on('resume', onResume);
    this.events.once('shutdown', () => {
      this.events.off('resume', onResume);
      this.scene.stop('Hud');
    });
    this.hunter.onBurn = (n) => damageNumber(this, this.hunter.x, this.hunter.y - 36, n, PAL.amber);
    this.hunter.onCounter = (label) => {
      ring(this, this.hunter.x, this.hunter.y - 16, PAL.cyan, 22, 260);
      burst(this, this.hunter.x + this.hunter.fx * 10, this.hunter.y - 18, PAL.cyan, 12, 120);
      hitStop(this, 90);
      const t = this.add.text(this.hunter.x, this.hunter.y - 44, label, {
        fontFamily: '"Press Start 2P", monospace', fontSize: '8px', color: PAL.cyan, stroke: '#070812', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(100000);
      this.tweens.add({ targets: t, y: t.y - 14, alpha: 0, duration: 700, onComplete: () => t.destroy() });
    };
    // Ranged weapons get a soft lock in every input mode: the target region closest to where the hunter faces.
    this.hunter.lockTarget = (range) => {
      const h = this.hunter, face = Math.atan2(h.fy, h.fx);
      let best: { x: number; y: number } | null = null, bestA = 0.7;
      for (const r of this.inPlay().filter((q) => q.a.alive && q.a.revealed).flatMap((q) => q.a.regions())) {
        const dx = r.x - h.x, dy = r.y - (h.y - 16);
        if (Math.hypot(dx, dy) > range) continue;
        const da = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - face));
        if (da < bestA) { bestA = da; best = r; }
      }
      return best;
    };
    // Touch players get a light aim assist toward the nearest target region.
    this.hunter.aimTarget = () => {
      if (!Game.touchEnabled()) return null;
      let best: { x: number; y: number } | null = null, bd = Infinity;
      for (const r of this.inPlay().filter((q) => q.a.alive && q.a.revealed).flatMap((q) => q.a.regions())) {
        const d = Math.hypot(r.x - this.hunter.x, r.y - (this.hunter.y - 16));
        if (d < bd) { bd = d; best = r; }
      }
      return best;
    };
    const t = Game.touchEnabled();
    this.time.delayedCall(3600, () => this.tip('move', t
      ? 'Drag the left pad to move. Walk to the glowing tracks and tap USE to inspect them.'
      : 'Move with WASD or the arrows. Walk to the glowing tracks and press E to inspect them.'));
    const modLine = [...this.mods].map((m) => MODIFIERS[m].name).join(', ');
    this.time.delayedCall(700, () => this.events.emit('banner', `${this.contract.id}: ${this.contract.title.toUpperCase()}`,
      modLine ? `${this.contract.intro} Modifiers: ${modLine}.` : this.contract.intro, PAL.cyan));
  }

  /** Banners and objective updates for one target's breaks, retreats and rage. */
  private wire(q: Quarry) {
    const a = q.a;
    const name = a.def.species;
    a.onBreak = (id) => {
      if (registerPartBreak(this.hunt, id)) {
        const part = a.def.parts.find((p) => p.id === id)!;
        const sub: Record<string, string> = {
          crest: 'Its cloak is disrupted. Crest pulse disabled.',
          scythe_r: 'Right scythe sweep disabled.',
          scythe_l: 'Left scythe chop disabled.',
          plating: 'Neural cluster exposed. Hit its back for heavy damage.',
          jaw: 'Its bite is gone. It can only rake now.',
          quills: 'No more quill volleys.',
          haunches: 'It cannot leap any more.',
          prism: 'No more decoys.',
          fins: 'Refraction beam disabled.',
          shroud: 'Shard ring disabled.',
        };
        this.events.emit('banner', `${part.name.toUpperCase()} ${part.breakKind === 'partSever' ? 'SEVERED' : 'BROKEN'}`,
          sub[id] ?? 'Reward opportunity earned.', PAL.lime);
      }
    };
    a.onRetreat = () => {
      this.objective = `Pursue the ${name}`;
      this.events.emit('banner', 'TARGET RETREATING', `The ${name} is breaking off to cover. Follow it on the map.`, PAL.amber);
    };
    a.onReturn = () => {
      this.objective = this.goal();
      this.events.emit('banner', 'TARGET RE-ENGAGING', `The ${name} is back, and it is still wounded.`, PAL.magenta);
    };
    a.onEnrage = () => this.events.emit('banner', `${name.toUpperCase()} ENRAGED`, a.def.enrageText, PAL.magenta);
  }

  /**
   * Builds an area of the region and puts the hunter in it, at an exit's entry or
   * the area's spawn. Hunt state (target, tracks, timer) carries over (M10).
   */
  private loadArea(id: string, viaExit?: string) {
    for (const t of this.tracks) { t.img.destroy(); t.glow?.destroy(); }
    this.laid?.g.destroy();
    this.laid = null;
    this.containMs = -1;
    this.containing = null;
    this.stage.load(id, viaExit);
    this.areaId = id;
    this.map = this.stage.map;
    this.world = this.stage.world!;

    // Tracks that lie in this area.
    this.tracks = [];
    this.contract.trackSites.forEach((site, i) => {
      if (site.area !== id) return;
      const p = this.map.points[site.point];
      const done = this.trackDone[i];
      const img = this.add.image(p.x, p.y, 'tracks').setDepth(-6000).setAlpha(done ? 0.5 : 1);
      let glow: Phaser.GameObjects.Image | null = null;
      if (!done) {
        glow = addGlow(this, p.x, p.y, PAL.lime, 0.7, 0.25);
        this.tweens.add({ targets: glow, alpha: 0.05, duration: 900, yoyo: true, repeat: -1 });
      }
      this.tracks.push({ i, x: p.x, y: p.y, img, glow, done, text: this.contract.tracks[i] });
    });

    // Targets flee through exits where there are any, otherwise to cover points.
    const cover = this.stage.openExits.length
      ? this.stage.openExits.map((e) => e.entry)
      : Object.entries(this.map.points).filter(([k]) => k.startsWith('retreat')).map(([, p]) => p);
    for (const q of this.quarries) {
      q.a.retreatPoints = cover;
      if (q.area === id) { if (q.a.parked) q.a.unpark(q.spot.x, q.spot.y); }
      else if (!q.a.parked) q.a.park();
    }

    this.events.emit('area', id);
  }

  areaName(id = this.areaId): string { return this.stage.areaName(id); }

  /** What the interact button would do here, for the HUD prompt. */
  get prompt(): string {
    const touch = Game.touchEnabled() ? '[USE]' : '[E]';
    if (this.containMs >= 0) return `CONTAINING ${Math.floor((this.containMs / CONTAIN_MS) * 100)}%  STAY CLOSE`;
    const held = this.containable();
    if (held) return `${touch} CONTAIN THE ${held.a.def.species.toUpperCase()}`;
    if (this.nearTrack) return `${touch} INSPECT TRACKS`;
    if (this.nearNode) return `${touch} GATHER ${GATHER_KINDS[this.nearNode.kind].label}`;
    if (this.nearSeal) return this.nearSeal.canOpen ? `${touch} OPEN SHORTCUT` : 'SEALED. OPENS FROM THE OTHER SIDE';
    if (this.nearBeacon && packCount(Game.field) > 0) return `${touch} BANK YOUR PACK`;
    return '';
  }

  /** Walks the hunter through an exit. A target that is fighting them follows a moment later. */
  private takeExit(e: ExitDef) {
    if (this.transit || this.ended) return;
    this.transit = true;
    const follows = this.inPlay().filter((q) => q.a.alive && ENGAGED.includes(q.a.ai));
    (this.hunter.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    this.cameras.main.fadeOut(200, 7, 6, 26);
    this.time.delayedCall(220, () => {
      for (const q of follows) { q.a.park(); q.area = ''; }
      this.loadArea(e.to, e.toExit);
      this.cameras.main.fadeIn(260, 7, 6, 26);
      this.transit = false;
      const dest = e.to, door = this.map.exits.find((x) => x.id === e.toExit)!.entry;
      follows.forEach((q, i) => this.time.delayedCall(1400 + i * 700, () => {
        if (this.ended || q.area) return;
        q.area = dest;
        // A second follower comes through a little to the side.
        q.spot = { x: door.x + i * 24, y: door.y + i * 12 };
        if (this.areaId === dest) {
          q.a.unpark(q.spot.x, q.spot.y);
          this.events.emit('banner', 'IT FOLLOWED YOU', `The ${q.a.def.species} came through after you.`, PAL.magenta);
        }
      }));
    });
  }

  /** A retreating target that reaches an exit leaves for the next area and rests there. */
  private checkFlight() {
    for (const q of this.inPlay()) this.checkFlightOf(q);
  }

  private checkFlightOf(q: Quarry) {
    const a = q.a;
    if (a.ai !== 'rest') return;
    const e = this.stage.openExits.find((x) => Math.hypot(x.entry.x - a.x, x.entry.y - a.y) < 30);
    if (!e) return;
    const dest = this.region.areas[e.to];
    const m = dest.build();
    q.area = e.to;
    q.spot = { ...(m.points.den ?? m.spawn) };
    a.park();
    this.objective = `Pursue the ${a.def.species} into ${dest.name}`;
    this.events.emit('banner', 'TARGET FLED', `It went through to ${dest.name}. Follow it.`, PAL.amber);
  }

  /** Shows a one-time hint during a hunter's first two clears, unless tips are off. */
  private tip(id: string, msg: string) {
    if (this.tipsShown.has(id) || this.ended || !Game.options.tips || (Game.save.clears[this.contract.id] ?? 0) >= 2) return;
    this.tipsShown.add(id);
    this.events.emit('tip', msg);
  }

  get revives(): { left: number; max: number } {
    return { left: this.contract.maxDowns - this.hunt.downs, max: this.contract.maxDowns };
  }

  get medgelsLeft(): number {
    return Game.supplies.carried - Game.supplies.used;
  }

  /** Traps not yet laid this hunt, per kind. */
  private trapsLeftByKind(): Record<TrapKind, number> {
    const s = Game.supplies;
    return Object.fromEntries(TRAP_KINDS.map((k) => [k, (s.traps[k] ?? 0) - (s.trapsUsed[k] ?? 0)])) as Record<TrapKind, number>;
  }

  get trapsLeft(): number {
    return Object.values(this.trapsLeftByKind()).reduce((a, b) => a + b, 0);
  }

  /** Whether the HUD should mark the capture threshold on the target bar. */
  get captureOpen(): boolean {
    return this.licensed && contractAllowsCapture(this.contract) && this.quarries.some((q) => q.a.def.captureTraps.length > 0);
  }

  /** The contract's objective, naming capture when it is open on this hunt. */
  private goal(): string {
    // A double threat with one target down names only the one left.
    const left = this.quarries.filter((q) => !q.ended);
    const o = this.quarries.length > 1 && left.length === 1 ? `Eliminate the ${left[0].a.def.species}` : this.contract.objective;
    return this.captureOpen ? o.replace(/^Eliminate the /, 'Eliminate or capture the ') : o;
  }

  /** A held target next to the hunter that can be contained now, if any. */
  private containable(): Quarry | null {
    if (this.ended) return null;
    for (const q of this.inPlay()) {
      const a = q.a;
      if (Math.hypot(a.x - this.hunter.x, a.y - this.hunter.y) > CONTAIN_RANGE) continue;
      if (canContain({ hpFrac: a.hpFrac, trapped: a.trapped, allowed: contractAllowsCapture(this.contract), licensed: this.licensed })) return q;
    }
    return null;
  }

  private layTrap() {
    const a = this.alien.def;
    if (!this.licensed) {
      play('denied');
      this.events.emit('tip', 'Capture needs Guild certification. It opens at Hunter Rank 3.');
      return;
    }
    if (this.laid) { play('denied'); this.events.emit('tip', 'One trap at a time. Lure the target onto the one you laid.'); return; }
    const left = this.trapsLeftByKind();
    const kind = pickTrap(left, a);
    if (!kind) {
      play('denied');
      const need = a.captureTraps.map((k) => TRAPS[k].name).join(' or ');
      this.events.emit('tip', this.trapsLeft === 0 ? 'No traps left. Buy or craft them before the next hunt.'
        : `Your traps cannot hold a ${a.species}. It needs a ${need}.`);
      return;
    }
    Game.supplies.trapsUsed[kind] = (Game.supplies.trapsUsed[kind] ?? 0) + 1;
    const g = this.add.graphics().setDepth(-5500);
    this.laid = { kind, x: this.hunter.x, y: this.hunter.y, armMs: TRAP_ARM_MS, g };
    play('inspect');
    this.drawTrap();
  }

  private drawTrap() {
    const t = this.laid;
    if (!t) return;
    const c = HEX(TRAPS[t.kind].color);
    const armed = t.armMs <= 0;
    const pulse = armed ? 0.55 + 0.35 * Math.sin(this.elapsedMs / 160) : 0.3;
    t.g.clear().fillStyle(0x1a1830, 0.9).fillEllipse(t.x, t.y, 18, 8)
      .lineStyle(2, c, pulse).strokeEllipse(t.x, t.y, TRAP_RADIUS * 2, TRAP_RADIUS * 0.9)
      .fillStyle(c, armed ? 1 : 0.4).fillRect(t.x - 2, t.y - 2, 4, 4);
  }

  /** Arms the laid trap and springs it when the target steps into it. */
  private updateTrap(dt: number) {
    const t = this.laid;
    if (!t) return;
    t.armMs -= dt * 1000;
    this.drawTrap();
    if (t.armMs > 0) return;
    // The first target to step in springs it.
    const a = this.inPlay().map((q) => q.a).find((x) => x.alive && TRAPPABLE_AI.includes(x.ai)
      && Math.hypot(x.x - t.x, (x.y - t.y) * 1.6) <= TRAP_RADIUS + x.def.footprint.w / 2);
    if (!a) return;
    const before = this.hunt.trapsSprung ?? 0;
    const hold = trapHoldMs(t.kind, a.def, before);
    t.g.destroy();
    this.laid = null;
    this.hunt.trapsSprung = before + 1;
    if (hold <= 0 || !a.trap(hold)) {
      play('denied');
      burst(this, t.x, t.y - 8, TRAPS[t.kind].color, 10, 90);
      this.events.emit('banner', 'IT TORE FREE', `The ${a.def.species} has learned your traps. It will not be held again this hunt.`, PAL.amber);
      return;
    }
    ring(this, t.x, t.y - 8, TRAPS[t.kind].color, 34, 500);
    const weak = captureThresholdMet(a.hpFrac);
    this.events.emit('banner', 'TARGET TRAPPED', weak
      ? `Held for ${(hold / 1000).toFixed(1)} s. Get close and contain it now.`
      : `Held for ${(hold / 1000).toFixed(1)} s. It must be at 25% health or less to capture. Hit it while it cannot move.`, PAL.cyan);
  }

  /** Hazards hit the target too (M11.2): once per live pulse, scaled by its reaction to the element. */
  private updateTargetHazards() {
    for (const q of this.inPlay()) this.hazardHit(q);
  }

  private hazardHit(q: Quarry) {
    const a = q.a;
    if (!a.alive || !a.revealed) return;
    const z = this.stage.liveHazardAt(this.hazardMs, a.x, a.y);
    if (!z) return;
    const key = `${q.slot}|${this.areaId}|${z.id}|${hazardPulse(z, this.hazardMs)}`;
    if (this.envPulses.has(key)) return;
    this.envPulses.add(key);
    const el = HAZARD_ELEMENT[z.kind];
    const env = (this.hunt.env ??= { arc: 0, thermal: 0, damage: 0, stuns: 0 });
    const fx = envEffect(a.def, el, z.damage * this.hazardDamage, env.stuns);
    const out = a.envHit(fx.damage, fx.stunMs, fx.scaldMs);
    env[el] += 1;
    env.damage += out.dealt;
    if (out.stunned) env.stuns += 1;
    const col = el === 'arc' ? PAL.cyan : '#e8f0ff';
    if (out.dealt > 0) damageNumber(this, a.x, a.y - a.def.footprint.h - 10, out.dealt, col, true);
    burst(this, a.x, a.y - 16, col, 14, 120);
    if (out.dealt > 0) shake(this, 140, 0.005);
    const r = reactionOf(a.def, el);
    if (!this.envSeen.has(el)) {
      this.envSeen.add(el);
      const what = el === 'arc' ? (out.stunned ? 'It is stunned.' : 'It shrugs off the stun.') : 'Scalded, it slows down.';
      this.events.emit('banner', `${ELEMENT_NAMES[el].toUpperCase()} ${r === 0 ? 'IGNORED' : 'HIT'}`,
        r === 0 ? `The ${a.def.species} is immune to ${ELEMENT_NAMES[el]}.` : `The ${a.def.species} is ${reactionLabel(r)} ${ELEMENT_NAMES[el]}. ${what}`, PAL.cyan);
    } else if (el === 'arc' && fx.stunMs === 0 && r > 0 && !this.envSeen.has('arc-resist')) {
      this.envSeen.add('arc-resist');
      this.events.emit('banner', 'STUN RESISTED', 'It has learned the arcs. They still burn, but no longer stun it this hunt.', PAL.amber);
    }
    if (out.killed) this.quarryDown(q, 'elimination');
  }

  private updateContainment(dt: number) {
    if (this.containMs < 0) return;
    const h = this.hunter;
    if (!this.containing || this.containable() !== this.containing || h.state === 'hurt' || h.state === 'down') {
      this.containMs = -1;
      this.containing = null;
      play('denied');
      this.events.emit('tip', 'Containment broken. Stay next to the held target until it is done.');
      return;
    }
    this.containMs += dt * 1000;
    if (this.containMs >= CONTAIN_MS) this.captured();
  }

  private useMedgel = (): boolean => {
    if (this.medgelsLeft <= 0 || this.hunter.hp >= this.stats.maxHp) { play('denied'); return false; }
    Game.supplies.used++;
    return true;
  };

  private trackingObjective(): string {
    const names = this.quarries.map((q) => q.a.def.species).join(' and the ');
    return this.contract.tutorialTracks
      ? `Read the tracks. Tracking ${this.tracking}%`
      : `Find the ${names}. Tracking ${this.tracking}% (tracks optional)`;
  }

  private inspect(t: Track) {
    t.done = true;
    registerClue(this.hunt, t.i);
    this.tracking = Math.min(100, this.tracking + TRACK_VALUE);
    play('inspect');
    ring(this, t.x, t.y, PAL.lime, 30, 600);
    const glow = t.glow;
    t.glow = null;
    if (glow) this.tweens.add({ targets: glow, alpha: 0, duration: 300, onComplete: () => glow.destroy() });
    t.img.setAlpha(0.5);
    this.trackDone[t.i] = true;
    if (this.tracking < 100 || this.signatureLocked) {
      this.objective = this.trackingObjective();
      this.events.emit('banner', 'TRACKS LOGGED', t.text, PAL.lime);
    } else {
      this.signatureLocked = true;
      const first = this.quarries[0];
      this.objective = this.contract.tutorialTracks ? this.goal()
        : first.area === this.areaId ? `Signature locked. The ${first.a.def.species}'s lair is on your map.`
          : `Signature locked. The ${first.a.def.species} is denning in ${this.areaName(first.area)}.`;
      this.events.emit('banner', 'SIGNATURE LOCKED', t.text, PAL.lime);
      if (this.contract.tutorialTracks) this.time.delayedCall(1200, () => this.revealAlien());
    }
  }

  private revealAlien() {
    const a = this.quarries[0].a;
    if (a.revealed) return;
    // It was stalking the hunter all along: drop it in nearby, off to one side.
    const side = this.hunter.x < this.map.w * 8 ? 1 : -1;
    a.body.setPosition(this.hunter.x + side * 110, this.hunter.y - 6);
    a.reveal();
  }

  update(_t: number, dtMs: number): void {
    const f = this.controls.poll();
    this.rain.update(Math.min(dtMs, 50) / 1000);

    if (f.pause && !this.ended) {
      this.registry.set('touchMode', 'menu');
      this.scene.launch('Pause', { from: 'Hunt' });
      this.scene.pause();
      return;
    }

    // Gameplay runs in fixed 60 Hz steps. Presses count once, on the first step of the frame.
    // Presses on a frame with no step (high refresh screens) wait for the next one.
    const p = this.pressed;
    p.attack ||= f.attack; p.dodge ||= f.dodge; p.interact ||= f.interact; p.item ||= f.item; p.skill ||= f.skill; p.trap ||= f.trap;
    const steps = this.clock.advance(dtMs);
    let hb: ReturnType<Hunter['hitbox']> = null;
    for (let i = 0; i < steps; i++) {
      hb = this.step(STEP_MS / 1000, { ...f, ...p });
      p.attack = p.dodge = p.interact = p.item = p.skill = p.trap = false;
    }

    updateOcclusion(this.world.tall, this.hunter.x, this.hunter.y);

    // Camera look-ahead in the facing direction
    this.look.x += (-this.hunter.fx * 28 - this.look.x) * 0.04;
    this.look.y += (-this.hunter.fy * 18 + 18 - this.look.y) * 0.04;
    this.cameras.main.setFollowOffset(this.look.x, this.look.y);

    this.drawDebug(hb ?? this.hunter.hitbox());
  }

  /** One fixed simulation step. Returns the hunter's active hitbox, if any. */
  private step(dt: number, f: ReturnType<Controls['poll']>): ReturnType<Hunter['hitbox']> {
    if (!this.ended) this.elapsedMs += dt * 1000;

    if (this.transit) return null;
    const input = this.ended ? { ...f, moveX: 0, moveY: 0, attack: false, dodge: false, item: false, skill: false } : f;
    this.hunter.update(dt, input, this.useMedgel);

    // Track inspection
    this.nearTrack = null;
    for (const t of this.tracks) if (!t.done && Math.hypot(t.x - this.hunter.x, t.y - this.hunter.y) < 26) this.nearTrack = t;
    this.nearNode = this.nearTrack ? null : this.stage.nearNode(this.hunter.x, this.hunter.y);
    this.nearBeacon = this.stage.nearBeacon(this.hunter.x, this.hunter.y);
    this.nearSeal = this.stage.nearSeal(this.hunter.x, this.hunter.y);
    if (f.trap && !this.ended && this.hunter.state !== 'down') this.layTrap();
    if (f.interact && !this.ended) {
      const held = this.containMs < 0 ? this.containable() : null;
      if (held) { this.containMs = 0; this.containing = held; play('inspect'); }
      else if (this.nearTrack) this.inspect(this.nearTrack);
      else if (this.nearNode) this.stage.gather(this.nearNode);
      else if (this.nearSeal?.canOpen) this.openShortcut(this.nearSeal.exit);
      else if (this.nearBeacon && packCount(Game.field) > 0) {
        const banked = this.stage.bank();
        this.addBanked(banked);
        this.events.emit('banner', 'PACK BANKED', `${packLine(banked)} sent to your stash. It is safe even if the hunt fails.`, PAL.cyan);
      }
    }

    // Environmental hazards (M10.3)
    const hz = this.stage.updateHazards(this.hazardMs, this.hunter.x, this.hunter.y);
    if (hz && !this.ended && this.hunter.state !== 'down') {
      const dmg = incomingDamage(hz.damage * this.hazardDamage, this.stats.defense);
      if (this.hunter.takeHit(dmg, hz.rect.x + hz.rect.w / 2, hz.rect.y + hz.rect.h / 2)) {
        damageNumber(this, this.hunter.x, this.hunter.y - 36, dmg, PAL.red);
        shake(this, 120, 0.004);
        this.tip('hazard', hz.kind === 'arc' ? 'Live cables arc in turn. Cross when the amber warning is gone.' : 'Vents blow steam on a cycle. Wait for the amber warning to pass.');
      }
    }

    // Exits
    if (!this.ended && this.hunter.state !== 'down') {
      const h = this.hunter;
      const e = this.stage.exitUnder(h.x, h.y);
      if (e) { this.takeExit(e); return null; }
    }

    // Targets in this area
    for (const q of this.quarries) if (!q.a.parked) q.a.update(dt, this.hunter, this.stats.defense, (dmg) => {
      damageNumber(this, this.hunter.x, this.hunter.y - 36, this.hunter.lastDamageTaken || dmg, PAL.red);
      shake(this, 160, 0.006);
      flash(this, 80, 120, 0, 30);
    });
    if (!this.ended) { this.updateTrap(dt); this.updateContainment(dt); this.updateTargetHazards(); }
    for (const q of this.quarries) {
      const a = q.a;
      if (q.weakHandled || q.ended || !this.captureOpen || !a.revealed || !a.alive || !captureThresholdMet(a.hpFrac)) continue;
      q.weakHandled = true;
      const how = Game.touchEnabled() ? 'TRP' : 'T';
      this.events.emit('banner', 'TARGET WEAKENED', pickTrap(this.trapsLeftByKind(), a.def) || this.laid
        ? `The ${a.def.species} can be captured. Lay a trap (${how}), let it step in, then contain it.`
        : `The ${a.def.species} can be captured, but you carry no trap that holds it.`, PAL.cyan);
    }
    for (const q of this.quarries) {
      if (!q.a.revealed || q.revealHandled) continue;
      q.revealHandled = true;
      registerSighting(this.hunt, q.slot);
      const d = q.a.def;
      this.events.emit('banner', 'TARGET SIGHTED', `${d.species.toUpperCase()} // ${d.faction} // Tier ${d.tier}`, PAL.magenta);
      this.objective = this.goal();
      // Story missions (M12.2) cut to their boss scene once, the first time the target shows itself.
      const cine = this.contract.cinematic;
      if (cine && q.slot === 'primary' && !Game.save.story.seen.includes(cine)) {
        this.registry.set('touchMode', 'menu');
        this.scene.launch('Dialogue', { scenes: [cine], from: 'Hunt' });
        this.scene.pause();
      }
    }
    if (this.quarries.some((q) => q.a.revealed) && !this.revealHandled) {
      this.revealHandled = true;
      playMusic('fight');
      for (const t of this.tracks) if (!t.done) { t.done = true; t.glow?.destroy(); t.glow = null; }
      this.trackDone = this.trackDone.map(() => true);
      const touch = Game.touchEnabled();
      const cls = this.hunter.cls;
      const n = cls.combo.length;
      this.time.delayedCall(2600, () => this.tip('attack', touch
        ? `Tap ATK to strike, up to ${n} times for a combo. Tap DGE to roll: you cannot be hit mid-roll.`
        : `J or Space to strike, up to ${n} times for a combo. K or Shift to roll: you cannot be hit mid-roll.`));
      const skillHow = {
        counter: 'raise your guard just before a hit lands to block it and strike back hard',
        rush: 'dash in, cutting three times, briefly untouchable as you go',
        slam: 'plant and slam the ground, hitting everything round you. Great on parts',
        guardThrust: 'guard, then lunge. Block a hit from the front and the lunge hits much harder',
        charge: 'wind up a huge cleave. Hits only half-hurt you while charging and cannot stop it',
        snipe: 'plant and charge a piercing shot that ignores decoys. Uses a round',
        cloud: 'cast a toxic cloud that keeps hitting whatever stays inside it',
      }[cls.skill.kind];
      if (this.captureOpen && this.trapsLeft > 0) this.time.delayedCall(24000, () => this.tip('trap', touch
        ? 'Capture: tap TRP to lay a trap. Once it is at 25% health or less, hold it in the trap and tap USE beside it.'
        : 'Capture: press T to lay a trap. Once it is at 25% health or less, hold it in the trap and press E beside it.'));
      this.time.delayedCall(12000, () => this.tip('skill',
        `${touch ? 'Tap SKL' : 'L or V'}: ${cls.skill.name}. ${skillHow[0].toUpperCase()}${skillHow.slice(1)}. Costs stamina.`));
    }
    if (this.alien.revealed && this.alien.alive) {
      this.fightMs += dt * 1000;
      if (this.alien.ai === 'telegraph') this.tip('dodge', 'Red and magenta shapes on the ground show where it will strike. Roll out, or straight through it.');
      if (this.fightMs > 16000) this.tip('parts', this.alien.def.partsTip);
      if (this.hunter.hp < this.stats.maxHp * 0.5 && this.medgelsLeft > 0)
        this.tip('medgel', Game.touchEnabled() ? 'Running low. Tap MED to use a medgel.' : 'Running low. Press Q to use a medgel.');
    }

    // Hunter strikes: the swing, shots in flight and cloud ticks.
    for (const hb of this.hunter.hitboxes()) for (const q of this.inPlay()) {
      const a = q.a;
      if (this.ended || !a.canBeHitBy(hb.swingId)) continue;
      const region = a.resolveHit(hb.x, hb.y, hb.r, hb.pierce);
      if (!region) continue;
      const real = region.id === 'body' || a.def.parts.some((p) => p.id === region.id) || a.def.weakZones.some((z) => z.id === region.id);
      this.hunter.hitLanded(hb.swingId, !real);
      // A mirror decoy just shatters inside receiveHit; no damage, no number.
      const decoy = region.id.startsWith('decoy');
      if (decoy) a.receiveHit(hb.swingId, region, 0, 1);
      if (!decoy) {
        // Spec 01: attack x move x zone x defense factor. The zone is applied, and the hit rounded, by the alien.
        const base = physicalRaw({
          attack: this.stats.attack, moveCoef: hb.mult * (0.92 + this.combatRng() * 0.16), zoneMult: 1, defense: a.def.defense,
        });
        const out = a.receiveHit(hb.swingId, region, base, this.stats.partDamageMult);
        const isPart = region.id !== 'body';
        play(isPart ? 'hitPart' : 'hit');
        burst(this, (hb.x + region.x) / 2, (hb.y + region.y) / 2, isPart ? PAL.amber : PAL.lime, isPart ? 12 : 8);
        damageNumber(this, region.x, region.y - region.r, out.mainDamage, isPart ? PAL.amber : '#ffffff', hb.mult > 1.2);
        hitStop(this, hb.mult > 1.2 ? 70 : 35);
        if (out.killed) this.quarryDown(q, 'elimination');
      }
    }

    this.checkFlight();

    // Rush Order (M11.4)
    const limit = this.timeLimitMs;
    if (limit && !this.ended) {
      if (!this.rushWarned && this.elapsedMs >= limit - 60000) {
        this.rushWarned = true;
        this.events.emit('banner', 'ONE MINUTE LEFT', 'The client is about to cancel. Finish it.', PAL.amber);
      }
      if (this.elapsedMs >= limit) this.failure('Out of time. The client cancelled the Rush Order.');
    }

    // Downs
    if (this.hunter.state === 'down' && !this.downHandled && !this.ended) this.onDown();
    return this.hunter.hitbox();
  }

  private onDown() {
    this.downHandled = true;
    registerDown(this.hunt);
    shake(this, 400, 0.01);
    const allowed = this.contract.maxDowns;
    if (this.hunt.downs > allowed) {
      this.events.emit('banner', 'INCAPACITATED', 'No revives left.', PAL.red);
      this.time.delayedCall(1500, () => this.failure('Too many incapacitations.'));
      return;
    }
    this.events.emit('banner', 'INCAPACITATED', `Guild medics are hauling you back. Revives left: ${allowed - this.hunt.downs}`, PAL.red);
    this.cameras.main.fadeOut(900, 7, 6, 26);
    this.time.delayedCall(1800, () => {
      this.hunter.revive(this.map.spawn.x, this.map.spawn.y);
      this.cameras.main.fadeIn(600, 7, 6, 26);
      this.downHandled = false;
    });
  }

  /** Opens a sealed shortcut from its lever side; it stays open on every later visit. */
  private openShortcut(e: ExitDef) {
    this.stage.openSeal(e);
    for (const q of this.quarries) q.a.retreatPoints = this.stage.openExits.map((x) => x.entry);
    this.events.emit('banner', 'SHORTCUT OPENED', `A direct way to ${this.areaName(e.to)}. It stays open from now on.`, PAL.amber);
  }

  private addBanked(p: Record<string, number>) {
    const b = { ...Game.fieldResult.banked };
    for (const [id, n] of Object.entries(p)) b[id] = (b[id] ?? 0) + n;
    Game.fieldResult = { ...Game.fieldResult, banked: b };
  }

  /** Supplies spent this hunt, used or not: medgels taken and traps laid. */
  private used(): Record<string, number> {
    return { medgel: Game.supplies.used, ...Game.supplies.trapsUsed };
  }

  /** Contained alive (M11.1): the capture pool pays instead of the elimination carve. */
  private captured() {
    const q = this.containing;
    if (this.ended || !q) return;
    this.containMs = -1;
    this.containing = null;
    q.a.capture();
    this.quarryDown(q, 'capture');
  }

  /** One target is down. The hunt is won when every target is (M11.4b). */
  private quarryDown(q: Quarry, how: HuntOutcome) {
    if (this.ended || q.ended) return;
    q.ended = how;
    const left = this.quarries.filter((x) => !x.ended);
    if (left.length === 0) { this.victory(); return; }
    const r = left[0];
    this.objective = this.goal();
    play('break');
    this.events.emit('banner', how === 'capture' ? `${q.a.def.species.toUpperCase()} CAPTURED` : `${q.a.def.species.toUpperCase()} DOWN`,
      r.area === this.areaId ? `One left. The ${r.a.def.species} is still here.`
        : `One left. The ${r.a.def.species} is in ${r.area ? this.areaName(r.area) : 'the next area'}.`, PAL.lime);
  }

  /** Parts of every target, as each ended the hunt (M11.2). */
  private allPartOutcomes() {
    return Object.assign({}, ...this.quarries.map((q) => partOutcomes(q.a.def, q.a.state)));
  }

  private victory(outcome?: HuntOutcome) {
    if (this.ended) return;
    // Anything not already marked down ends the way it stands: contained if captured, otherwise as given.
    for (const q of this.quarries) q.ended ??= q.a.ai === 'captured' ? 'capture' : outcome ?? 'elimination';
    this.ended = true;
    this.laid?.g.destroy();
    this.laid = null;
    this.hunt.partOutcomes = this.allPartOutcomes();
    completeHunt(this.hunt, this.elapsedMs, this.quarries[0].ended!, this.quarries[1]?.ended ?? undefined);
    // A successful hunt banks whatever was gathered, in the same save write as the rewards.
    const pack = Game.field;
    Game.field = {};
    this.addBanked(pack);
    Game.update((s) => finalizeHunt(spendSupplies(bankPack(s, pack), this.used()), this.hunt));
    play('win');
    playMusic(null);
    if (this.hunt.outcome === 'capture') this.events.emit('banner', 'TARGET CAPTURED', 'Containment team inbound. The specimen is secured alive.', PAL.cyan);
    else this.events.emit('banner', 'TARGET ELIMINATED', 'Extraction team inbound. Carve what you can.', PAL.lime);
    this.time.delayedCall(3200, () => this.toResults());
  }

  failure(reason: string) {
    if (this.ended) return;
    this.ended = true;
    this.hunt.partOutcomes = this.allPartOutcomes();
    failHunt(this.hunt, this.elapsedMs);
    // Unbanked gathering is lost with the hunt (Spec 02).
    Game.fieldResult = { ...Game.fieldResult, lost: Game.field };
    Game.field = {};
    Game.update((s) => finalizeHunt(spendSupplies(s, this.used()), this.hunt));
    play('fail');
    playMusic(null);
    this.events.emit('banner', 'CONTRACT FAILED', reason, PAL.red);
    this.time.delayedCall(2200, () => this.toResults());
  }

  private toResults() {
    this.cameras.main.fadeOut(500, 7, 6, 26);
    this.time.delayedCall(520, () => {
      Game.hunt = null;
      this.scene.start('Results');
    });
  }

  private drawDebug(hb: ReturnType<Hunter['hitbox']>) {
    const g = this.debug.clear();
    if (!Game.options.showHitboxes) return;
    if (hb) g.lineStyle(1, HEX(PAL.cyan), 1).strokeCircle(hb.x, hb.y, hb.r);
    for (const q of this.inPlay()) {
      if (q.a.alive) for (const r of q.a.regions()) g.lineStyle(1, r.id === 'body' ? 0xffffff : HEX(PAL.amber), 0.9).strokeCircle(r.x, r.y, r.r);
      const ab = q.a.body.body as Phaser.Physics.Arcade.Body;
      g.lineStyle(1, HEX(PAL.red), 1).strokeRect(ab.x, ab.y, ab.width, ab.height);
    }
    const b = this.hunter.sprite.body as Phaser.Physics.Arcade.Body;
    g.lineStyle(1, HEX(PAL.lime), 1).strokeRect(b.x, b.y, b.width, b.height);
  }
}
