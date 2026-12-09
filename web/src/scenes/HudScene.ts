import Phaser from 'phaser';
import { CAPTURE_HP_FRAC } from '../data/capture';
import { bar, formatTime, panel, readSize, text, UI_W, UI_H } from '../ui/kit';
import { Game } from '../state/game';
import { PAL, HEX } from '../gfx/palette';
import { SOLID_TILES, T } from '../gfx/art/tiles';
import { partCondition } from '../systems/alienState';
import { hunterAccent } from '../gfx/art/hunter';
import { HUNTER_ANIMS, HUNTER_ART_CELL, hunterArtKey } from '../gfx/art/hunterArt';
import { shortcutFlag, type AreaMap } from '../data/regions';
import type { Hunter } from '../entities/Hunter';
import type { HuntTarget } from '../entities/AlienBase';
import type { HunterStats } from '../systems/stats';
import { packCount } from '../systems/gathering';

/** What the HUD reads from the scene it sits on: a hunt, or free roam with no target (M10.2). */
export interface FieldView extends Phaser.Scene {
  hunter: Hunter;
  stats: HunterStats;
  map: AreaMap;
  alien: HuntTarget | null;
  /** Every target of the hunt (M11.4b double threat). */
  targets: HuntTarget[];
  tracks: { x: number; y: number; done: boolean }[];
  objective: string;
  elapsedMs: number;
  timeLimitMs: number;
  signatureLocked: boolean;
  medgelsLeft: number;
  /** Capture traps not yet laid (M11.1); hunts only. */
  trapsLeft?: number;
  /** Capture is possible on this hunt: the HUD marks the 25% threshold. */
  captureOpen?: boolean;
  /** Revives left and allowed; null when there is nothing to fail. */
  revives: { left: number; max: number } | null;
  prompt: string;
  areaName(): string;
}

/** Tip box sits left of centre so it never covers the objective text on the right. */
const TIP_X = 130;
/** Part readouts sit in a 2x2 grid under the target bar. */
function partSlot(i: number): { x: number; y: number } {
  return { x: UI_W / 2 - 170 + (i % 2) * 180, y: 48 + Math.floor(i / 2) * 26 };
}

const COND_COLOR: Record<string, string> = { INTACT: PAL.paper, DAMAGED: PAL.amber, CRITICAL: PAL.red, BROKEN: PAL.lime };

/**
 * Hunt HUD. Top-left: vitals and supplies. Top-centre: target and part states.
 * Top-right: minimap, objective and timer. Banners announce events.
 */
export class HudScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private hp!: Phaser.GameObjects.Text;
  private med!: Phaser.GameObjects.Text;
  private downs!: Phaser.GameObjects.Text;
  private traps!: Phaser.GameObjects.Text;
  private targetName!: Phaser.GameObjects.Text;
  private parts: Phaser.GameObjects.Text[] = [];
  private objective!: Phaser.GameObjects.Text;
  private timer!: Phaser.GameObjects.Text;
  private prompt!: Phaser.GameObjects.Text;
  private skill!: Phaser.GameObjects.Text;
  private bannerTitle!: Phaser.GameObjects.Text;
  private bannerSub!: Phaser.GameObjects.Text;
  private bannerQueue: [string, string, string][] = [];
  private bannerBusy = false;
  private mini!: Phaser.GameObjects.Image;
  private ghostHp = 1;
  private ghostTarget = 1;
  private from = 'Hunt';
  private pack!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;

  constructor() { super('Hud'); }

  init(data: { from?: string }): void { this.from = data?.from ?? 'Hunt'; }

  private get hunt(): FieldView { return this.scene.get(this.from) as FieldView; }

  create(): void {
    const hs = this.hunt;
    // Scene instances are reused between hunts: drop objects from the last one.
    this.parts = [];
    this.bannerQueue = [];
    this.bannerBusy = false;
    this.g = this.add.graphics();
    this.add.image(UI_W / 2, UI_H / 2, 'vignette').setDisplaySize(UI_W * 1.25, UI_H * 1.35).setAlpha(0.9);

    // Vitals
    panel(this, 10, 10, 292, 84, PAL.cyan, 0.7);
    // Head and shoulders of Dennis's hunter, front view.
    this.add.image(40, 76, hunterArtKey(this, hunterAccent(hs.stats.looks)), HUNTER_ANIMS.downIdle[0])
      .setOrigin(0.5, 56 / HUNTER_ART_CELL.h).setScale(4 / 3).setCrop(32, 8, 48, 48);
    this.hp = text(this, 72, 14, '', { size: 18, color: PAL.paper });
    this.status = text(this, 288, 14, '', { size: 18, color: PAL.lime, align: 'right' });
    this.med = text(this, 72, 66, '', { size: 20, color: '#5cff9d' });
    this.downs = text(this, 196, 66, '', { size: 20, color: PAL.paper });
    this.traps = text(this, 128, 66, '', { size: 20, color: '#b06aff' });
    // Field pack (M10.2): gathered but not yet banked.
    this.pack = text(this, 14, 98, '', { size: 20, color: PAL.cyan, stroke: '#0b0a1c' });

    // Target
    this.targetName = text(this, UI_W / 2, 12, '', { head: true, size: 12, color: PAL.magenta, align: 'center', stroke: '#0b0a1c' });
    for (let i = 0; i < Math.max(0, ...(hs.targets ?? []).map((t) => t.def.parts.length)); i++) {
      const at = partSlot(i);
      this.parts.push(text(this, at.x, at.y, '', { size: 18, stroke: '#0b0a1c' }));
    }

    // Minimap, redrawn for each area (M10).
    this.objective = text(this, UI_W - 14, 0, '', { size: readSize(20), color: PAL.paper, align: 'right', wrap: 260, stroke: '#0b0a1c' });
    this.timer = text(this, UI_W - 14, 0, '', { head: true, size: 10, color: '#8a90c0', align: 'right' });
    this.drawMinimap();
    const onArea = () => this.drawMinimap();
    hs.events.on('area', onArea);
    this.events.once('shutdown', () => hs.events.off('area', onArea));

    // Weapon skill, lower left (touch players see it on the SKL button instead).
    this.skill = text(this, 14, UI_H - 30, '', { head: true, size: 9, color: PAL.magenta, stroke: '#0b0a1c' });
    // Touch players see the skill on the SKL button; ranged ammo still shows, above the stick.
    if (Game.touchEnabled()) this.skill.setPosition(14, 120);
    this.prompt = text(this, UI_W / 2, UI_H - 50, '', { head: true, size: 12, color: '#ffffff', align: 'center', stroke: '#0b0a1c' });
    this.bannerTitle = text(this, UI_W / 2, 360, '', { head: true, size: 22, align: 'center', stroke: '#0b0a1c' }).setAlpha(0);
    this.bannerSub = text(this, UI_W / 2, 396, '', { size: readSize(26), align: 'center', wrap: 640, stroke: '#0b0a1c' }).setAlpha(0);

    const onBanner = (t: string, s: string, col: string) => { this.bannerQueue.push([t, s, col]); this.nextBanner(); };
    hs.events.on('banner', onBanner);
    const tipBox = this.add.container(0, 0).setVisible(false);
    tipBox.add(panel(this, TIP_X, 102, 540, Game.options.largeText ? 100 : 76, PAL.lime, 0.85));
    tipBox.add(text(this, TIP_X + 16, 110, 'TIP', { head: true, size: 10, color: PAL.lime }));
    const tipText = text(this, TIP_X + 60, 108, '', { size: readSize(22), wrap: 464, lineSpacing: -4 });
    tipBox.add(tipText);
    let tipTimer: Phaser.Time.TimerEvent | undefined;
    const onTip = (msg: string) => {
      tipText.setText(msg);
      tipBox.setVisible(true).setAlpha(0);
      this.tweens.add({ targets: tipBox, alpha: 1, duration: 200 });
      tipTimer?.remove();
      tipTimer = this.time.delayedCall(7000, () => this.tweens.add({ targets: tipBox, alpha: 0, duration: 300, onComplete: () => tipBox.setVisible(false) }));
    };
    hs.events.on('tip', onTip);
    this.events.once('shutdown', () => { hs.events.off('banner', onBanner); hs.events.off('tip', onTip); });
  }

  private drawMinimap() {
    const hs = this.hunt;
    const mw = hs.map.w, mh = hs.map.h;
    const c = document.createElement('canvas');
    c.width = mw; c.height = mh;
    const ctx = c.getContext('2d')!;
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
      const t = hs.map.tiles[y][x];
      ctx.fillStyle = SOLID_TILES.includes(t as any) ? '#5a5f9a' : t === T.RAIL ? '#2c3466' : '#1a1838';
      ctx.fillRect(x, y, 1, 1);
    }
    // Exits show as cyan doorways.
    // Hazard zones show faint amber; sealed shortcuts amber.
    ctx.fillStyle = 'rgba(255,176,59,0.45)';
    for (const z of hs.map.hazards) ctx.fillRect(z.rect.x / 16, z.rect.y / 16, z.rect.w / 16, z.rect.h / 16);
    for (const e of hs.map.exits) {
      ctx.fillStyle = !e.shortcut || Game.save.flags.includes(shortcutFlag(e.shortcut.id)) ? '#3ff0ff' : '#ffb03b';
      ctx.fillRect(Math.floor(e.rect.x / 16), Math.floor(e.rect.y / 16), Math.max(1, Math.ceil(e.rect.w / 16)), Math.max(1, Math.ceil(e.rect.h / 16)));
    }
    this.mini?.destroy();
    if (this.textures.exists('minimap')) this.textures.remove('minimap');
    this.textures.addCanvas('minimap', c);
    this.mini = this.add.image(UI_W - 14, 14, 'minimap').setOrigin(1, 0).setScale(2.5).setAlpha(0.9).setDepth(-1); // under the marker graphics
    this.objective.setY(14 + mh * 2.5 + 6);
  }

  private nextBanner() {
    if (this.bannerBusy || this.bannerQueue.length === 0) return;
    this.bannerBusy = true;
    const [t, s, col] = this.bannerQueue.shift()!;
    this.bannerTitle.setText(t).setColor(col).setAlpha(0).setScale(1.3);
    this.bannerSub.setText(s).setAlpha(0);
    this.tweens.add({ targets: this.bannerTitle, alpha: 1, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.bannerSub, alpha: 1, duration: 300, delay: 100 });
    this.time.delayedCall(2300, () => {
      this.tweens.add({
        targets: [this.bannerTitle, this.bannerSub], alpha: 0, duration: 300,
        onComplete: () => { this.bannerBusy = false; this.nextBanner(); },
      });
    });
  }

  update(): void {
    const hs = this.hunt;
    if (!hs?.hunter) return;
    const h = hs.hunter, a = hs.alien;
    const g = this.g.clear();

    // Vitals
    const hpF = h.hp / hs.stats.maxHp;
    this.ghostHp = Math.max(hpF, this.ghostHp - 0.006);
    bar(g, 72, 38, 216, 12, hpF, hpF > 0.3 ? PAL.cyan : PAL.red, '#1a1830', this.ghostHp);
    bar(g, 72, 56, 216, 6, h.stamina / h.maxStamina, h.stamina >= h.dodgeCost ? PAL.lime : PAL.amberDim);
    this.hp.setText(`HP ${Math.ceil(h.hp)}/${hs.stats.maxHp}`);
    const status = [h.burning ? `BURNING ${Math.ceil(h.burningMs / 1000)}s` : '', h.corroded ? `CORRODED ${Math.ceil(h.corrodedMs / 1000)}s` : '', h.spored ? `SPORED ${Math.ceil(h.sporedMs / 1000)}s` : '', h.stunned ? 'STUNNED' : ''].filter(Boolean);
    this.status.setText(status.join('  ')).setColor(h.stunned ? PAL.amber : h.burning ? PAL.red : h.corroded ? PAL.lime : PAL.violet);
    const sk = h.cls.skill;
    const ammo = h.ammoLabel();
    const skillText = Game.touchEnabled() ? '' : `[L] ${sk.name.toUpperCase()}  ${h.skillCost} STA`;
    this.skill.setText([skillText, ammo].filter(Boolean).join('   ')).setColor(h.stamina >= h.skillCost ? PAL.magenta : '#6a6080');
    const rv = hs.revives;
    this.med.setText(rv ? `${hs.trapsLeft ? 'MED' : 'MEDGEL'} x${hs.medgelsLeft}` : '');
    this.traps.setText(rv && hs.trapsLeft ? `TRAP x${hs.trapsLeft}` : '');
    this.downs.setText(rv ? `REVIVES ${'*'.repeat(Math.max(0, rv.left))}${'-'.repeat(Math.max(0, rv.max - Math.max(0, rv.left)))}` : 'FREE ROAM');
    const n = packCount(Game.field);
    this.pack.setText(n ? `PACK ${n} UNBANKED` : '');

    // Target
    const show = !!a && a.revealed && !a.parked;
    this.targetName.setVisible(show);
    if (show && a) {
      const name = `${a.def.species.toUpperCase()}${a.enraged ? '  [ENRAGED]' : ''}${a.trapped ? '  [TRAPPED]' : ''}${a.shielded ? '  [SHIELDED]' : ''}`;
      const others = (hs.targets ?? []).filter((t) => t !== a && t.alive && t.ai !== 'captured').length;
      this.targetName.setText(others ? `${name}  (+${others} MORE)` : name);
      const f = a.hpFrac;
      this.ghostTarget = Math.max(f, this.ghostTarget - 0.004);
      bar(g, UI_W / 2 - 160, 34, 320, 10, f, a.enraged ? PAL.magenta : PAL.red, '#1a1830', this.ghostTarget);
      // Capture threshold tick (M11.1).
      if (hs.captureOpen) g.fillStyle(HEX(PAL.cyan), 1).fillRect(UI_W / 2 - 160 + 320 * CAPTURE_HP_FRAC - 1, 31, 2, 16);
      // A double threat swaps targets, so clear slots the current one does not use.
      this.parts.forEach((t, i) => t.setVisible(i < a.def.parts.length));
      a.def.parts.forEach((p, i) => {
        const ps = a.state.parts[p.id];
        const cond = partCondition(ps);
        this.parts[i].setText(`${p.name.toUpperCase()}: ${cond}`).setColor(COND_COLOR[cond]).setVisible(true);
        const at = partSlot(i);
        if (!ps.broken) bar(g, at.x, at.y + 19, 160, 3, ps.hp / ps.maxHp, PAL.amber);
      });
    } else this.parts.forEach((p) => p.setVisible(false));

    // Minimap markers
    const mx = this.mini.x - this.mini.displayWidth, my = this.mini.y, sc = 2.5 / 16;
    g.lineStyle(2, HEX(PAL.cyan), 0.6).strokeRect(mx - 2, my - 2, this.mini.displayWidth + 4, this.mini.displayHeight + 4);
    for (const t of hs.tracks) if (!t.done) g.fillStyle(HEX(PAL.lime), 0.5 + 0.5 * Math.sin(this.time.now / 200)).fillRect(mx + t.x * sc - 2, my + t.y * sc - 2, 4, 4);
    for (const t of hs.targets ?? []) {
      if (t.parked) continue; // in another area
      if (t.revealed && !t.cloaked && t.ai !== 'dead') g.fillStyle(HEX(PAL.magenta), 1).fillRect(mx + t.x * sc - 3, my + t.y * sc - 3, 6, 6);
      // A locked signature marks the hidden first target's lair (M9.2 tracking).
      else if (t === hs.targets[0] && hs.signatureLocked && !t.revealed) g.lineStyle(2, HEX(PAL.magenta), 0.5 + 0.5 * Math.sin(this.time.now / 180)).strokeCircle(mx + t.x * sc, my + t.y * sc, 6);
    }
    g.fillStyle(HEX(PAL.cyan), 1).fillRect(mx + h.x * sc - 2, my + h.y * sc - 2, 4, 4);
    this.objective.setText(hs.objective);
    // Rush Order (M11.4) counts down instead of up.
    const limit = hs.timeLimitMs;
    this.timer.setText(`${hs.areaName().toUpperCase()}  //  ${limit ? `${formatTime(Math.max(0, limit - hs.elapsedMs))} LEFT` : formatTime(hs.elapsedMs)}`);
    if (limit) this.timer.setColor(limit - hs.elapsedMs < 60000 ? PAL.red : PAL.amber);
    this.timer.setY(this.objective.y + this.objective.height + 4);

    this.prompt.setText(hs.prompt);
  }
}
