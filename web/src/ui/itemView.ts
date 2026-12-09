import Phaser from 'phaser';
import { ITEMS, type ItemId } from '../data/items';
import { hunterAccent, type HunterLook } from '../gfx/art/hunter';
import { HUNTER_ANIM_MS, HUNTER_ANIMS, HUNTER_ART_CELL, HUNTER_ART_ORIGIN, hunterArtKey } from '../gfx/art/hunterArt';
import { Game } from '../state/game';

/** Icon texture key for any item. */
export function iconKey(id: ItemId): string {
  const def = ITEMS[id];
  if (def?.kind === 'gear') {
    if (def.slot === 'weapon') return `wpn-${def.look}`;
    return `icon-gear-${def.slot}-${def.look}`;
  }
  if (def?.kind === 'augment') return `icon-aug-${def.category}`;
  return `icon-${id}`;
}

export function icon(scene: Phaser.Scene, x: number, y: number, id: ItemId, scale = 2): Phaser.GameObjects.Image {
  return scene.add.image(x, y, iconKey(id)).setScale(scale);
}

/** Big hunter preview wearing the given looks (defaults to equipped gear). */
export function hunterPreview(
  scene: Phaser.Scene, x: number, y: number, looks: { weapon: string } & HunterLook, scale = 4,
): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const shadow = scene.add.image(0, 0, 'shadow').setScale(scale * 0.6, scale * 0.7);
  // Dennis's hunter, drawn at twice game resolution, with the glow in the gear's accent colour.
  const body = scene.add.image(0, 0, hunterArtKey(scene, hunterAccent(looks)), HUNTER_ANIMS.downIdle[0])
    .setOrigin(HUNTER_ART_ORIGIN.x / HUNTER_ART_CELL.w, HUNTER_ART_ORIGIN.y / HUNTER_ART_CELL.h).setScale(scale / 2);
  const wpn = scene.add.image(8 * scale, -14 * scale, `wpn-${looks.weapon}`).setScale(scale).setRotation(1.9);
  wpn.setOrigin(2 / wpn.width, 0.5);
  c.add([shadow, body, wpn]);
  let f = 0;
  const ev = scene.time.addEvent({ delay: HUNTER_ANIM_MS.idleFront, loop: true, callback: () => body.setFrame(HUNTER_ANIMS.downIdle[++f % HUNTER_ANIMS.downIdle.length]) });
  body.once('destroy', () => ev.remove());
  return c;
}

export function owned(id: ItemId): number {
  return Game.save.inventory[id] ?? 0;
}
