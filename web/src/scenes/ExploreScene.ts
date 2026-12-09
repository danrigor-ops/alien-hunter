import Phaser from 'phaser';
import { playMusic } from '../audio/music';
import { REGIONS, type AreaMap, type ExitDef, type RegionDef } from '../data/regions';
import { GATHER_KINDS } from '../data/gathering';
import { Hunter } from '../entities/Hunter';
import { Controls } from '../input/controls';
import { Game } from '../state/game';
import { hunterStats, type HunterStats } from '../systems/stats';
import { packCount, startExpedition } from '../systems/gathering';
import { FixedStep, STEP_MS } from '../systems/fixedStep';
import { PAL } from '../gfx/palette';
import { incomingDamage } from '../systems/combat';
import { damageNumber } from '../entities/fx';
import { AreaStage, packLine, type NodeView } from './field';
import { Rain, updateOcclusion, WORLD_ZOOM } from './world';

/**
 * Free roam (M10.2): walk an unlocked region with no contract and no target,
 * gather resources, and extract at the Guild beacon to bank them. Leaving any
 * other way loses the unbanked pack. Shares the area stage and HUD with hunts.
 */
export class ExploreScene extends Phaser.Scene {
  hunter!: Hunter;
  stats!: HunterStats;
  region!: RegionDef;
  map!: AreaMap;
  readonly alien = null;
  readonly tracks: { x: number; y: number; done: boolean }[] = [];
  readonly signatureLocked = false;
  readonly medgelsLeft = 0;
  readonly revives = null;
  objective = '';
  elapsedMs = 0;
  nearNode: NodeView | null = null;
  private nearSeal: { exit: ExitDef; canOpen: boolean } | null = null;
  private nearBeacon = false;
  private stage!: AreaStage;
  private controls!: Controls;
  private rain!: Rain;
  private clock = new FixedStep();
  private pressed = { attack: false, dodge: false, interact: false, item: false, skill: false };
  private transit = false;
  private ended = false;
  private look = { x: 0, y: 0 };

  constructor() { super('Explore'); }

  create(): void {
    const ex = Game.explore;
    if (!ex) { this.scene.start('Hub'); return; }
    this.region = REGIONS[ex.regionId];
    this.ended = false;
    this.transit = false;
    this.elapsedMs = 0;
    this.clock.reset();
    this.pressed = { attack: false, dodge: false, interact: false, item: false, skill: false };
    // A trip counts as an expedition, so spent nodes move toward respawning.
    Game.update((s) => startExpedition(s));
    Game.field = {};
    Game.fieldResult = { banked: {}, lost: {} };
    this.controls = new Controls(this);
    playMusic('hub');
    this.registry.set('touchMode', 'play');

    this.stats = hunterStats(Game.save);
    this.hunter = new Hunter(this, 0, 0, this.stats);
    this.stage = new AreaStage(this, this.region, this.hunter);
    this.loadArea(this.region.startArea);
    this.updateObjective();

    const cam = this.cameras.main;
    cam.setZoom(WORLD_ZOOM);
    cam.startFollow(this.hunter.sprite, true, 0.1, 0.1, 0, 20);
    cam.setDeadzone(24, 16);
    cam.fadeIn(500, 7, 6, 26);
    this.rain = new Rain(this);
    this.scene.launch('Hud', { from: 'Explore' });
    const onResume = () => { this.controls.poll(); this.registry.set('touchMode', 'play'); };
    this.events.on('resume', onResume);
    this.events.once('shutdown', () => {
      this.events.off('resume', onResume);
      this.scene.stop('Hud');
    });
    this.time.delayedCall(600, () => this.events.emit('banner', `FREE ROAM: ${this.region.name.toUpperCase()}`,
      'Gather what you find. Only what you bank at the Guild beacon is kept.', PAL.cyan));
  }

  areaName(id = this.stage.areaId): string { return this.stage.areaName(id); }

  get prompt(): string {
    const k = Game.touchEnabled() ? '[USE]' : '[E]';
    if (this.nearNode) return `${k} GATHER ${GATHER_KINDS[this.nearNode.kind].label}`;
    if (this.nearSeal) return this.nearSeal.canOpen ? `${k} OPEN SHORTCUT` : 'SEALED. OPENS FROM THE OTHER SIDE';
    if (this.nearBeacon) return `${k} ${packCount(Game.field) ? 'BANK AND EXTRACT' : 'EXTRACT TO THE HUB'}`;
    return '';
  }

  private loadArea(id: string, viaExit?: string) {
    this.stage.load(id, viaExit);
    this.map = this.stage.map;
    this.events.emit('area', id);
  }

  private updateObjective() {
    const b = this.region.beacon;
    this.objective = packCount(Game.field)
      ? `Bank your pack at the Guild beacon in ${b ? this.areaName(b.area) : 'the start area'}`
      : 'Explore and gather. Nodes refill after two more trips.';
  }

  private takeExit(e: ExitDef) {
    if (this.transit || this.ended) return;
    this.transit = true;
    (this.hunter.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    this.cameras.main.fadeOut(200, 7, 6, 26);
    this.time.delayedCall(220, () => {
      this.loadArea(e.to, e.toExit);
      this.cameras.main.fadeIn(260, 7, 6, 26);
      this.transit = false;
    });
  }

  /** Banks the pack at the beacon and returns to the hub. */
  extract() {
    if (this.ended) return;
    this.ended = true;
    const banked = this.stage.bank();
    Game.fieldResult = { banked, lost: {} };
    this.events.emit('banner', 'EXTRACTED', Object.keys(banked).length ? `Banked: ${packLine(banked)}` : 'Nothing gathered this trip.', PAL.lime);
    this.time.delayedCall(2000, () => this.leave(false));
  }

  /** Returns to the hub. Without extracting, the unbanked pack is lost. */
  leave(lose = true) {
    this.ended = true;
    if (lose) { Game.fieldResult = { banked: {}, lost: Game.field }; Game.field = {}; }
    Game.explore = null;
    this.cameras.main.fadeOut(400, 7, 6, 26);
    this.time.delayedCall(420, () => this.scene.start('Hub'));
  }

  update(_t: number, dtMs: number): void {
    const f = this.controls.poll();
    this.rain.update(Math.min(dtMs, 50) / 1000);
    if (f.pause && !this.ended) {
      this.registry.set('touchMode', 'menu');
      this.scene.launch('Pause', { from: 'Explore' });
      this.scene.pause();
      return;
    }
    const p = this.pressed;
    p.attack ||= f.attack; p.dodge ||= f.dodge; p.interact ||= f.interact; p.item ||= f.item; p.skill ||= f.skill;
    const steps = this.clock.advance(dtMs);
    for (let i = 0; i < steps; i++) {
      this.step(STEP_MS / 1000, { ...f, ...p });
      p.attack = p.dodge = p.interact = p.item = p.skill = false;
    }
    updateOcclusion(this.stage.world!.tall, this.hunter.x, this.hunter.y);
    this.look.x += (-this.hunter.fx * 28 - this.look.x) * 0.04;
    this.look.y += (-this.hunter.fy * 18 + 18 - this.look.y) * 0.04;
    this.cameras.main.setFollowOffset(this.look.x, this.look.y);
  }

  private step(dt: number, f: ReturnType<Controls['poll']>) {
    if (this.transit) return;
    if (!this.ended) this.elapsedMs += dt * 1000;
    const input = this.ended ? { ...f, moveX: 0, moveY: 0, attack: false, dodge: false, item: false, skill: false } : f;
    this.hunter.update(dt, input, () => false);
    if (this.ended) return;
    const h = this.hunter;
    const e = this.stage.exitUnder(h.x, h.y);
    if (e) { this.takeExit(e); return; }
    this.nearNode = this.stage.nearNode(h.x, h.y);
    this.nearBeacon = this.stage.nearBeacon(h.x, h.y);
    this.nearSeal = this.stage.nearSeal(h.x, h.y);
    // Hazards still bite in free roam, but cannot down you: there is nothing to fail.
    const hz = this.stage.updateHazards(this.elapsedMs, h.x, h.y);
    if (hz && h.hp > 1) {
      const dmg = Math.min(h.hp - 1, incomingDamage(hz.damage, this.stats.defense));
      if (h.takeHit(dmg, hz.rect.x + hz.rect.w / 2, hz.rect.y + hz.rect.h / 2)) damageNumber(this, h.x, h.y - 36, dmg, PAL.red);
    }
    if (!f.interact) return;
    if (this.nearNode) { this.stage.gather(this.nearNode); this.updateObjective(); }
    else if (this.nearSeal?.canOpen) {
      const e = this.nearSeal.exit;
      this.stage.openSeal(e);
      this.events.emit('banner', 'SHORTCUT OPENED', `A direct way to ${this.areaName(e.to)}. It stays open from now on.`, PAL.amber);
    }
    else if (this.nearBeacon) this.extract();
  }
}
