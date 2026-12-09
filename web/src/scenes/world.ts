import Phaser from 'phaser';
import type { MapDef } from '../data/maps';
import { SOLID_TILES, TILE } from '../gfx/art/tiles';
import { HEX, PAL } from '../gfx/palette';

export interface World {
  layer: Phaser.Tilemaps.TilemapLayer;
  solids: Phaser.Physics.Arcade.StaticGroup;
  /** Tall props that fade when the hunter walks behind them. */
  tall: Phaser.GameObjects.Image[];
  propsById: Record<string, Phaser.GameObjects.Image>;
  /** Everything buildWorld put in the scene, so an area change can clear it. */
  objects: Phaser.GameObjects.GameObject[];
}

export const WORLD_ZOOM = 2;

export function buildWorld(scene: Phaser.Scene, map: MapDef): World {
  const before = new Set(scene.children.list);
  const tm = scene.make.tilemap({ data: map.tiles, tileWidth: TILE, tileHeight: TILE });
  const ts = tm.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0)!;
  const layer = tm.createLayer(0, ts, 0, 0)!;
  layer.setCollision(SOLID_TILES as unknown as number[]);
  layer.setDepth(-10000);

  const solids = scene.physics.add.staticGroup();
  const tall: Phaser.GameObjects.Image[] = [];
  const propsById: Record<string, Phaser.GameObjects.Image> = {};

  for (const p of map.props) {
    if (p.label) {
      // Neon sign: crisp text over a dark plate, mounted on the wall.
      const label = scene.add.text(p.x, p.y, p.label, {
        fontFamily: '"Press Start 2P", monospace', fontSize: '8px', color: p.glow ?? PAL.cyan,
      }).setOrigin(0.5, 1).setDepth(-9000);
      const w = Math.ceil(label.width) + 10, h = 14;
      const g = scene.add.graphics().setDepth(-9001);
      g.fillStyle(0x0e0c1e, 1).fillRect(p.x - w / 2, p.y - h + 2, w, h);
      g.lineStyle(1, HEX(p.glow ?? PAL.cyan), 1).strokeRect(p.x - w / 2 + 0.5, p.y - h + 2.5, w - 1, h - 1);
      label.setY(p.y - 1);
      addGlow(scene, p.x, p.y - 6, p.glow ?? PAL.cyan, w / 20, 0.35);
      continue;
    }
    const img = scene.add.image(p.x, p.y, p.key).setOrigin(0.5, 1).setDepth(p.y);
    if (p.id) propsById[p.id] = img;
    if (img.height > 30) tall.push(img);
    if (p.body) {
      const r = scene.add.rectangle(p.x, p.y - p.body.h / 2, p.body.w, p.body.h);
      r.setVisible(false);
      scene.physics.add.existing(r, true);
      solids.add(r);
    }
    if (p.glow) addGlow(scene, p.x, p.y - img.height * 0.7, p.glow, 1.4, 0.28);
  }

  scene.physics.world.setBounds(0, 0, map.w * TILE, map.h * TILE);
  const objects = scene.children.list.filter((o) => !before.has(o));
  return { layer, solids, tall, propsById, objects };
}

/** Removes an area built by buildWorld (M10 area changes). */
export function destroyWorld(w: World): void {
  const tilemap = w.layer.tilemap;
  w.solids.destroy(true);
  for (const o of w.objects) if (o.active) o.destroy();
  tilemap.destroy();
}

export function addGlow(scene: Phaser.Scene, x: number, y: number, color: string, scale = 1.5, alpha = 0.3): Phaser.GameObjects.Image {
  return scene.add.image(x, y, 'glow')
    .setTint(HEX(color)).setBlendMode(Phaser.BlendModes.ADD).setAlpha(alpha).setScale(scale).setDepth(50000);
}

/** Fades tall props when something is just behind them. */
export function updateOcclusion(tall: Phaser.GameObjects.Image[], x: number, y: number): void {
  for (const img of tall) {
    const behind = y < img.y && y > img.y - img.height && Math.abs(x - img.x) < img.width / 2 + 6;
    const target = behind ? 0.45 : 1;
    img.alpha += (target - img.alpha) * 0.2;
  }
}

/** Screen-space rain drawn in world pixels for the pixel-art look. */
export class Rain {
  private drops: { x: number; y: number; s: number }[] = [];
  private g: Phaser.GameObjects.Graphics;
  constructor(scene: Phaser.Scene, private w = 480, private h = 270, count = 90) {
    this.g = scene.add.graphics().setScrollFactor(0).setDepth(60000);
    for (let i = 0; i < count; i++) this.drops.push({ x: Math.random() * w, y: Math.random() * h, s: 0.6 + Math.random() * 0.6 });
  }
  update(dt: number): void {
    const g = this.g;
    g.clear();
    for (const d of this.drops) {
      d.y += 320 * d.s * dt; d.x -= 60 * d.s * dt;
      if (d.y > this.h) { d.y = -6; d.x = Math.random() * (this.w + 40); }
      g.fillStyle(0x9ab0ff, 0.22 * d.s);
      // Scroll-factor-0 objects are still zoomed around the screen centre, hence the offset.
      const x = Math.round(d.x) + this.w / 2, y = Math.round(d.y) + this.h / 2;
      g.fillRect(x, y, 1, 3);
      g.fillRect(x - 1, y + 3, 1, 2);
    }
  }
}
