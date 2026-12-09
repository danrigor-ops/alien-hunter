import Phaser from 'phaser';
import { hazardPhase, shortcutFlag, type AreaMap, type ExitDef, type HazardZone, type RegionDef } from '../data/regions';
import { HEX } from '../gfx/palette';
import { GATHER_KINDS } from '../data/gathering';
import { ITEMS } from '../data/items';
import type { Hunter } from '../entities/Hunter';
import { Game } from '../state/game';
import { addToPack, bankPack, gatherNode, nodeKey, nodeReady, type Pack } from '../systems/gathering';
import { PAL } from '../gfx/palette';
import { play } from '../audio/sfx';
import { burst, ring } from '../entities/fx';
import { addGlow, buildWorld, destroyWorld, type World } from './world';
import { TILE } from '../gfx/art/tiles';

export interface NodeView {
  key: string; kind: string; x: number; y: number;
  img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image | null; ready: boolean;
}

const LABEL_STYLE = { fontFamily: '"Press Start 2P", monospace', fontSize: '8px', stroke: '#070812', strokeThickness: 3 };

/**
 * One area of a region on screen (M10): the world, the hunter's collisions, lit
 * exits, gathering nodes and the extraction beacon. Hunts and free roam share it.
 */
export class AreaStage {
  world: World | null = null;
  map!: AreaMap;
  areaId = '';
  nodes: NodeView[] = [];
  beacon: { x: number; y: number } | null = null;
  private colliders: Phaser.Physics.Arcade.Collider[] = [];
  private fx: Phaser.GameObjects.GameObject[] = [];
  /** Sealed shortcut doors in this area: the blocking body and its drawing. */
  private seals = new Map<string, { body: Phaser.GameObjects.Rectangle; gfx: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text }>();
  private hazardG: Phaser.GameObjects.Graphics | null = null;

  /** `bodies` are extra physics bodies (the target) that also collide with the walls. */
  constructor(private scene: Phaser.Scene, readonly region: RegionDef, private hunter: Hunter, private bodies: () => Phaser.GameObjects.GameObject[] = () => []) {}

  areaName(id = this.areaId): string { return this.region.areas[id]?.name ?? ''; }

  load(id: string, viaExit?: string): void {
    const sc = this.scene;
    if (this.world) {
      for (const c of this.colliders) c.destroy();
      destroyWorld(this.world);
      for (const o of this.fx) o.destroy();
    }
    this.areaId = id;
    this.map = this.region.areas[id].build();
    const world = buildWorld(sc, this.map);
    this.world = world;
    // Sealed shortcuts are solid until opened (M10.3).
    this.seals = new Map();
    for (const e of this.map.exits) {
      if (!e.shortcut || this.isOpen(e)) continue;
      const r = e.rect, vertical = e.side === 'e' || e.side === 'w';
      // Block the doorway one tile inside the edge, so the hunter cannot reach the trigger.
      const bx = e.side === 'w' ? TILE * 1.5 : e.side === 'e' ? this.map.w * TILE - TILE * 1.5 : r.x + r.w / 2;
      const by = e.side === 'n' ? TILE * 1.5 : e.side === 's' ? this.map.h * TILE - TILE * 1.5 : r.y + r.h / 2;
      const bw = vertical ? TILE : r.w, bh = vertical ? r.h : TILE;
      const body = sc.add.rectangle(bx, by, bw, bh).setVisible(false);
      sc.physics.add.existing(body, true);
      world.solids.add(body);
      const gfx = sc.add.graphics().setDepth(by + bh / 2);
      gfx.fillStyle(0x1a1830, 1).fillRect(bx - bw / 2, by - bh / 2, bw, bh);
      gfx.lineStyle(1, HEX(PAL.amber), 1);
      for (let i = 2; i < (vertical ? bh : bw); i += 6) {
        if (vertical) gfx.lineBetween(bx - bw / 2, by - bh / 2 + i, bx + bw / 2, by - bh / 2 + i);
        else gfx.lineBetween(bx - bw / 2 + i, by - bh / 2, bx - bw / 2 + i, by + bh / 2);
      }
      const label = sc.add.text(e.entry.x, e.entry.y + 18, e.shortcut.opensFrom ? 'SEALED SHORTCUT' : 'SEALED', { ...LABEL_STYLE, color: PAL.amber })
        .setOrigin(0.5).setDepth(40000);
      this.seals.set(e.id, { body, gfx, label });
    }
    this.colliders = [this.hunter.sprite, ...this.bodies()].flatMap((b) => [
      sc.physics.add.collider(b, world.layer), sc.physics.add.collider(b, world.solids),
    ]);
    const at = this.map.exits.find((e) => e.id === viaExit)?.entry ?? this.map.spawn;
    this.hunter.placeAt(at.x, at.y);

    this.fx = [];
    // Exits: a lit threshold and the name of where it leads.
    for (const e of this.map.exits) {
      const cx = e.rect.x + e.rect.w / 2, cy = e.rect.y + e.rect.h / 2;
      const glow = addGlow(sc, cx, cy, PAL.cyan, Math.max(e.rect.w, e.rect.h) / 40, 0.3);
      sc.tweens.add({ targets: glow, alpha: 0.12, duration: 1100, yoyo: true, repeat: -1 });
      const arrow = { n: '^ ', s: 'v ', e: '', w: '< ' }[e.side] + this.areaName(e.to).toUpperCase() + (e.shortcut ? ' (SHORTCUT)' : '') + (e.side === 'e' ? ' >' : '');
      const ly = e.side === 'n' ? cy + 26 : e.side === 's' ? cy - 26 : cy - 22;
      const label = sc.add.text(cx, ly, arrow, { ...LABEL_STYLE, color: PAL.cyan }).setOrigin(0.5).setDepth(40000);
      // Keep the whole label inside the area.
      label.setX(Phaser.Math.Clamp(cx, label.width / 2 + 6, this.map.w * 16 - label.width / 2 - 6));
      this.fx.push(glow, label);
    }

    // Gathering nodes; a spent one stays dim until it respawns.
    this.nodes = this.map.nodes.map((n) => {
      const key = nodeKey(this.region.id, id, n.id);
      const ready = nodeReady(Game.save, key);
      const img = sc.add.image(n.x, n.y + 6, `node-${n.kind}`).setOrigin(0.5, 1).setDepth(n.y).setAlpha(ready ? 1 : 0.35);
      let glow: Phaser.GameObjects.Image | null = null;
      if (ready) {
        glow = addGlow(sc, n.x, n.y, GATHER_KINDS[n.kind].color, 0.6, 0.3);
        sc.tweens.add({ targets: glow, alpha: 0.08, duration: 800, yoyo: true, repeat: -1 });
      }
      this.fx.push(img);
      if (glow) this.fx.push(glow);
      return { key, kind: n.kind, x: n.x, y: n.y, img, glow, ready };
    });

    // Extraction beacon
    const b = this.region.beacon;
    this.beacon = b && b.area === id ? this.map.points[b.point] : null;
    if (this.beacon) {
      const { x, y } = this.beacon;
      const img = sc.add.image(x, y + 8, 'beacon').setOrigin(0.5, 1).setDepth(y);
      const glow = addGlow(sc, x, y - 22, PAL.cyan, 1.1, 0.35);
      sc.tweens.add({ targets: glow, alpha: 0.15, duration: 700, yoyo: true, repeat: -1 });
      const label = sc.add.text(x, y - 40, 'GUILD BEACON', { ...LABEL_STYLE, color: PAL.cyan }).setOrigin(0.5).setDepth(40000);
      this.fx.push(img, glow, label);
    }

    // Hazards are redrawn every frame by drawHazards.
    this.hazardG = this.map.hazards.length ? sc.add.graphics().setDepth(-5500) : null;
    if (this.hazardG) this.fx.push(this.hazardG);

    sc.cameras.main.setBounds(0, 0, this.map.w * 16, this.map.h * 16);
  }

  isOpen(e: ExitDef): boolean {
    return !e.shortcut || Game.save.flags.includes(shortcutFlag(e.shortcut.id));
  }

  /** Exits a fleeing target can use: sealed shortcuts are closed to it too. */
  get openExits(): ExitDef[] { return this.map.exits.filter((e) => this.isOpen(e)); }

  /** A sealed shortcut the hunter stands at; `canOpen` is false on the far side. */
  nearSeal(x: number, y: number): { exit: ExitDef; canOpen: boolean } | null {
    const e = this.map.exits.find((x2) => x2.shortcut && !this.isOpen(x2) && Math.hypot(x2.entry.x - x, x2.entry.y - y) < 36);
    return e ? { exit: e, canOpen: !!e.shortcut?.opensFrom } : null;
  }

  /** Opens a shortcut for good: saved as a flag at once. */
  openSeal(e: ExitDef): void {
    if (!e.shortcut || this.isOpen(e)) return;
    const flag = shortcutFlag(e.shortcut.id);
    Game.update((s) => ({ ...s, flags: s.flags.includes(flag) ? s.flags : [...s.flags, flag] }));
    const seal = this.seals.get(e.id);
    if (seal) { seal.body.destroy(); seal.gfx.destroy(); seal.label.destroy(); this.seals.delete(e.id); }
    play('break');
    ring(this.scene, e.entry.x, e.entry.y, PAL.amber, 30, 500);
    this.scene.events.emit('area', this.areaId);
  }

  /** Draws hazard zones for this moment and returns the one live under (x, y), if any. */
  /** The live hazard at a point, without drawing (for the target, M11.2). */
  liveHazardAt(timeMs: number, x: number, y: number): HazardZone | null {
    for (const z of this.map.hazards) {
      const r = z.rect;
      if (hazardPhase(z, timeMs) === 'live' && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return z;
    }
    return null;
  }

  updateHazards(timeMs: number, x: number, y: number): HazardZone | null {
    const g = this.hazardG?.clear();
    let hit: HazardZone | null = null;
    for (const z of this.map.hazards) {
      const ph = hazardPhase(z, timeMs);
      const r = z.rect;
      const col = z.kind === 'arc' ? HEX(PAL.cyan) : 0xe8f0ff;
      if (g) {
        g.lineStyle(1, HEX(PAL.amber), ph === 'idle' ? 0.25 : 0.9).strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
        if (ph === 'warn') g.fillStyle(HEX(PAL.amber), 0.12 + 0.12 * Math.sin(timeMs / 40)).fillRect(r.x, r.y, r.w, r.h);
        if (ph === 'live') {
          g.fillStyle(col, 0.28).fillRect(r.x, r.y, r.w, r.h);
          // Arcs jag across the trench; steam puffs rise.
          for (let i = 0; i < Math.max(2, (r.w * r.h) / 400); i++) {
            const sx = r.x + ((timeMs * 0.37 + i * 53) % r.w), sy = r.y + ((timeMs * 0.21 + i * 31) % r.h);
            if (z.kind === 'arc') g.lineStyle(1, 0xffffff, 0.9).lineBetween(sx, sy, sx + 6, sy - 4).lineBetween(sx + 6, sy - 4, sx + 10, sy + 2);
            else g.fillStyle(0xffffff, 0.45).fillCircle(sx, sy - ((timeMs / 6 + i * 7) % 12), 3);
          }
        }
      }
      if (ph === 'live' && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) hit = z;
    }
    return hit;
  }

  exitUnder(x: number, y: number): ExitDef | undefined {
    return this.openExits.find((e) => x >= e.rect.x && x <= e.rect.x + e.rect.w && y >= e.rect.y && y <= e.rect.y + e.rect.h);
  }

  nearNode(x: number, y: number): NodeView | null {
    return this.nodes.find((n) => n.ready && Math.hypot(n.x - x, n.y - y) < 24) ?? null;
  }

  nearBeacon(x: number, y: number): boolean {
    return !!this.beacon && Math.hypot(this.beacon.x - x, this.beacon.y - y) < 28;
  }

  /** Gathers a node into the field pack. Spent nodes are saved at once. */
  gather(n: NodeView): { itemId: string; qty: number } | null {
    const r = gatherNode(Game.save, n.key, n.kind);
    if (!r) return null;
    Game.update(() => r.save);
    Game.field = addToPack(Game.field, r.itemId, r.qty);
    n.ready = false;
    n.img.setAlpha(0.35);
    n.glow?.destroy();
    n.glow = null;
    play('inspect');
    burst(this.scene, n.x, n.y - 6, GATHER_KINDS[n.kind].color, 10, 90);
    const t = this.scene.add.text(n.x, n.y - 24, `+${r.qty} ${ITEMS[r.itemId].name.toUpperCase()}`, { ...LABEL_STYLE, color: GATHER_KINDS[n.kind].color })
      .setOrigin(0.5).setDepth(100000);
    this.scene.tweens.add({ targets: t, y: t.y - 16, alpha: 0, duration: 1100, onComplete: () => t.destroy() });
    return r;
  }

  /** Banks the field pack into the stash and returns what was banked. */
  bank(): Pack {
    const pack = Game.field;
    if (Object.keys(pack).length) {
      Game.update((s) => bankPack(s, pack));
      play('craft');
      if (this.beacon) ring(this.scene, this.beacon.x, this.beacon.y, PAL.cyan, 30, 500);
    }
    Game.field = {};
    return pack;
  }

  destroy(): void {
    if (!this.world) return;
    for (const c of this.colliders) c.destroy();
    destroyWorld(this.world);
    for (const o of this.fx) o.destroy();
    this.world = null;
  }
}

export function packLine(pack: Pack): string {
  return Object.entries(pack).filter(([, n]) => n > 0).map(([id, n]) => `${ITEMS[id]?.name ?? id} x${n}`).join(', ');
}
