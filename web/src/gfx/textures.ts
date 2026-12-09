import Phaser from 'phaser';
import type { PixelArt } from './pixel';
import { drawHunter, drawWeapon, HUNTER_DIRS, HUNTER_POSES, HUNTER_W, HUNTER_H, type HunterLook } from './art/hunter';
import { drawBlade, drawBladeStump, drawCrest, drawHexBody, drawPlating, drawSeveredBlade } from './art/hexstalker';
import { drawTileset } from './art/tiles';
import { drawRiftBody, drawRiftHaunch, drawRiftHead, drawRiftling, drawRiftQuills, drawRiftQuillShot } from './art/rifthound';
import { drawWraithBody, drawWraithFins, drawWraithPrism, drawWraithShard, drawWraithShroud } from './art/glasswraith';
import { drawMireBody, drawMireGlob, drawMireSacs, drawMireShell, drawMireThroat } from './art/mirebelcher';
import { drawSporeBody, drawSporeCrown, drawSporeMine, drawSporePods, drawSporeTendrils, drawSporeVeil } from './art/sporemother';
import { drawAshBody, drawAshGlands, drawAshTail, drawAshVents, drawCinder } from './art/ashcrawler';
import { drawIronBall, drawIronBody, drawIronLegs, drawIronMandibles, drawIronRam, drawIronScrap, drawIronShell } from './art/ironmaw';
import { drawMawBody, drawMawClaws, drawMawHide, drawMawJaw, drawMawMound, drawMawSac } from './art/guttermaw';
import { drawShrikeBody, drawShrikeCapacitor, drawShrikeCrest, drawShrikeTalons, drawShrikeWings } from './art/voltshrike';
import * as props from './art/props';
import { PAL } from './palette';
import { drawIcon, ICON_IDS } from './art/icons';
import { GATHER_KINDS } from '../data/gathering';
import { drawTitleBackdrop } from './art/title';

function add(scene: Phaser.Scene, key: string, art: PixelArt): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, art.toCanvas());
}

export function hunterKey(look: HunterLook): string {
  return `hunter-${look.body}-${look.head}-${look.arms ?? 'guild'}-${look.waist ?? 'guild'}-${look.legs ?? 'guild'}`;
}

export function hunterFrame(dir: string, pose: string): string {
  return `${dir}-${pose}`;
}

/** Builds (once) a sheet with every direction and pose for a gear combination. */
export function ensureHunterTexture(scene: Phaser.Scene, look: HunterLook): string {
  const key = hunterKey(look);
  if (scene.textures.exists(key)) return key;
  const cols = HUNTER_POSES.length;
  const canvas = document.createElement('canvas');
  canvas.width = HUNTER_W * cols;
  canvas.height = HUNTER_H * HUNTER_DIRS.length;
  const ctx = canvas.getContext('2d')!;
  HUNTER_DIRS.forEach((dir, row) => {
    HUNTER_POSES.forEach((pose, col) => {
      ctx.drawImage(drawHunter(look, dir, pose).toCanvas(), col * HUNTER_W, row * HUNTER_H);
    });
  });
  const tex = scene.textures.addCanvas(key, canvas)!;
  HUNTER_DIRS.forEach((dir, row) => {
    HUNTER_POSES.forEach((pose, col) => {
      tex.add(hunterFrame(dir, pose), 0, col * HUNTER_W, row * HUNTER_H, HUNTER_W, HUNTER_H);
    });
  });
  return key;
}

function radial(scene: Phaser.Scene, key: string, size: number, stops: [number, string][]): void {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) g.addColorStop(o, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  scene.textures.addCanvas(key, c);
}

export function generateTextures(scene: Phaser.Scene): void {
  // Tiles
  add(scene, 'tiles', drawTileset());

  // Weapons
  for (const look of ['salvage', 'talon', 'phase', 'razors', 'rift_razors', 'hammer', 'guild_hammer', 'lance', 'guild_lance', 'greatsword', 'guild_greatsword', 'rifle', 'wraith_rifle', 'caster', 'guild_caster', 'mire_caster', 'brood_caster', 'gutcrusher', 'siegebreaker', 'cinder_rifle', 'storm']) add(scene, `wpn-${look}`, drawWeapon(look));

  // Hexstalker
  for (let f = 0; f < 3; f++) {
    add(scene, `hx-body-${f}`, drawHexBody(f));
    add(scene, `hx-body-rage-${f}`, drawHexBody(f, true));
  }
  add(scene, 'hx-crest', drawCrest(false));
  add(scene, 'hx-crest-rage', drawCrest(false, true));
  add(scene, 'hx-crest-broken', drawCrest(true));
  add(scene, 'hx-blade', drawBlade(false));
  add(scene, 'hx-blade-far', drawBlade(true));
  add(scene, 'hx-blade-stump', drawBladeStump());
  add(scene, 'hx-blade-stump-far', drawBladeStump(true));
  add(scene, 'hx-blade-severed', drawSeveredBlade());
  add(scene, 'hx-blade-severed-far', drawSeveredBlade(true));
  add(scene, 'hx-plating', drawPlating(false));
  add(scene, 'hx-plating-broken', drawPlating(true));

  // Rifthound (placeholder art)
  for (let f = 0; f < 3; f++) {
    add(scene, `rf-body-${f}`, drawRiftBody(f));
    add(scene, `rf-body-rage-${f}`, drawRiftBody(f, true));
  }
  add(scene, 'rf-head', drawRiftHead(false));
  add(scene, 'rf-head-rage', drawRiftHead(false, true));
  add(scene, 'rf-head-broken', drawRiftHead(true));
  add(scene, 'rf-quills', drawRiftQuills(false));
  add(scene, 'rf-quills-broken', drawRiftQuills(true));
  add(scene, 'rf-haunch', drawRiftHaunch(false));
  add(scene, 'rf-haunch-broken', drawRiftHaunch(true));
  add(scene, 'rf-quill', drawRiftQuillShot());
  add(scene, 'rf-pup-0', drawRiftling(0));
  add(scene, 'rf-pup-1', drawRiftling(1));

  // Glasswraith (placeholder art)
  for (let f = 0; f < 2; f++) {
    add(scene, `gw-body-${f}`, drawWraithBody(f));
    add(scene, `gw-body-rage-${f}`, drawWraithBody(f, true));
    add(scene, `gw-shroud-${f}`, drawWraithShroud(f, false));
  }
  add(scene, 'gw-shroud-broken', drawWraithShroud(0, true));
  add(scene, 'gw-prism', drawWraithPrism(false));
  add(scene, 'gw-prism-rage', drawWraithPrism(false, true));
  add(scene, 'gw-prism-broken', drawWraithPrism(true));
  add(scene, 'gw-fins', drawWraithFins(false));
  add(scene, 'gw-fins-broken', drawWraithFins(true));
  add(scene, 'gw-shard', drawWraithShard());

  // Mirebelcher (placeholder art, Ch2.2)
  for (let f = 0; f < 2; f++) {
    add(scene, `mb-body-${f}`, drawMireBody(f));
    add(scene, `mb-body-rage-${f}`, drawMireBody(f, true));
  }
  for (let c = 0; c < 3; c++) {
    add(scene, `mb-sacs-${c}`, drawMireSacs(false, false, c));
    add(scene, `mb-sacs-rage-${c}`, drawMireSacs(false, true, c));
    add(scene, `mb-throat-${c}`, drawMireThroat(false, c));
  }
  add(scene, 'mb-sacs-broken', drawMireSacs(true));
  add(scene, 'mb-throat-broken', drawMireThroat(true));
  add(scene, 'mb-shell', drawMireShell(false));
  add(scene, 'mb-shell-broken', drawMireShell(true));
  add(scene, 'mb-glob', drawMireGlob());

  // Sporemother (placeholder art, Ch2.3)
  for (let f = 0; f < 2; f++) {
    add(scene, `sm-body-${f}`, drawSporeBody(f));
    add(scene, `sm-body-rage-${f}`, drawSporeBody(f, true));
    add(scene, `sm-tendrils-${f}`, drawSporeTendrils(false, f));
    add(scene, `sm-veil-${f}`, drawSporeVeil(false, f));
    add(scene, `sm-mine-${f}`, drawSporeMine(f));
  }
  for (let c = 0; c < 3; c++) {
    add(scene, `sm-crown-${c}`, drawSporeCrown(false, false, c));
    add(scene, `sm-crown-rage-${c}`, drawSporeCrown(false, true, c));
  }
  add(scene, 'sm-crown-broken', drawSporeCrown(true));
  add(scene, 'sm-pods', drawSporePods(false));
  add(scene, 'sm-pods-rage', drawSporePods(false, true));
  add(scene, 'sm-pods-broken', drawSporePods(true));
  add(scene, 'sm-tendrils-broken', drawSporeTendrils(true));
  add(scene, 'sm-veil-broken', drawSporeVeil(true));

  // Guttermaw (placeholder art, Ch2.4)
  for (let f = 0; f < 2; f++) {
    add(scene, `gm-body-${f}`, drawMawBody(f));
    add(scene, `gm-body-rage-${f}`, drawMawBody(f, true));
    add(scene, `gm-mound-${f}`, drawMawMound(f));
  }
  for (let c = 0; c < 3; c++) {
    add(scene, `gm-jaw-${c}`, drawMawJaw(false, c));
    add(scene, `gm-jaw-rage-${c}`, drawMawJaw(false, c, true));
    add(scene, `gm-sac-${c}`, drawMawSac(false, c));
  }
  add(scene, 'gm-jaw-broken', drawMawJaw(true));
  add(scene, 'gm-sac-broken', drawMawSac(true));
  add(scene, 'gm-claws', drawMawClaws(false));
  add(scene, 'gm-claws-broken', drawMawClaws(true));
  add(scene, 'gm-hide', drawMawHide(false));
  add(scene, 'gm-hide-broken', drawMawHide(true));

  // Ashcrawler (placeholder art, Ch3.3)
  for (let f = 0; f < 2; f++) {
    add(scene, `ac-body-${f}`, drawAshBody(f));
    add(scene, `ac-body-rage-${f}`, drawAshBody(f, true));
    add(scene, `ac-vents-${f}`, drawAshVents(false, f));
    add(scene, `ac-tail-${f}`, drawAshTail(false, f));
  }
  for (let c = 0; c < 3; c++) {
    add(scene, `ac-glands-${c}`, drawAshGlands(false, c));
    add(scene, `ac-glands-rage-${c}`, drawAshGlands(false, c, true));
  }
  add(scene, 'ac-glands-broken', drawAshGlands(true));
  add(scene, 'ac-vents-broken', drawAshVents(true));
  add(scene, 'ac-tail-broken', drawAshTail(true));
  add(scene, 'ac-cinder', drawCinder());

  // Ironmaw (placeholder art, Ch3.2)
  for (let f = 0; f < 2; f++) {
    add(scene, `im-body-${f}`, drawIronBody(f));
    add(scene, `im-body-rage-${f}`, drawIronBody(f, true));
  }
  for (let c = 0; c < 3; c++) add(scene, `im-mandibles-${c}`, drawIronMandibles(false, c));
  for (let f = 0; f < 4; f++) {
    add(scene, `im-ball-${f}`, drawIronBall(f));
    add(scene, `im-ball-rage-${f}`, drawIronBall(f, true));
  }
  add(scene, 'im-mandibles-broken', drawIronMandibles(true));
  add(scene, 'im-ram', drawIronRam(false));
  add(scene, 'im-ram-broken', drawIronRam(true));
  add(scene, 'im-legs', drawIronLegs(false));
  add(scene, 'im-legs-broken', drawIronLegs(true));
  add(scene, 'im-shell', drawIronShell(false));
  add(scene, 'im-shell-broken', drawIronShell(true));
  add(scene, 'im-shell-broken-rage', drawIronShell(true, true));
  add(scene, 'im-scrap', drawIronScrap());

  // Voltshrike (placeholder art, M12.2)
  for (let f = 0; f < 2; f++) {
    add(scene, `vs-body-${f}`, drawShrikeBody(f));
    add(scene, `vs-body-rage-${f}`, drawShrikeBody(f, true));
    add(scene, `vs-wings-${f}`, drawShrikeWings(f, false));
  }
  add(scene, 'vs-wings-broken', drawShrikeWings(0, true));
  add(scene, 'vs-crest', drawShrikeCrest(false));
  add(scene, 'vs-crest-rage', drawShrikeCrest(false, true));
  add(scene, 'vs-crest-broken', drawShrikeCrest(true));
  add(scene, 'vs-talons', drawShrikeTalons(false));
  add(scene, 'vs-talons-rage', drawShrikeTalons(false, true));
  add(scene, 'vs-talons-broken', drawShrikeTalons(true));
  for (let c = 0; c < 3; c++) {
    add(scene, `vs-cap-${c}`, drawShrikeCapacitor(false, false, c));
    add(scene, `vs-cap-rage-${c}`, drawShrikeCapacitor(false, true, c));
  }
  add(scene, 'vs-cap-broken', drawShrikeCapacitor(true));

  // Props
  add(scene, 'pillar', props.drawPillar());
  add(scene, 'lamp', props.drawLamp());
  add(scene, 'board', props.drawBountyBoard());
  add(scene, 'forge', props.drawForge());
  add(scene, 'kiosk', props.drawKiosk());
  add(scene, 'gate', props.drawGate());
  add(scene, 'counter', props.drawCounter());
  add(scene, 'clinic', props.drawClinic());
  add(scene, 'institute', props.drawInstitute());
  add(scene, 'quarters', props.drawQuarters());
  add(scene, 'tracks', props.drawTracks());
  add(scene, 'train', props.drawTrainCar());
  add(scene, 'stall-magenta', props.drawStall('#ff4fd8', '#ffd6f6'));
  add(scene, 'stall-cyan', props.drawStall('#2aa8c0', '#bff8ff'));
  add(scene, 'stall-amber', props.drawStall('#d07a1a', '#ffe0a0'));
  add(scene, 'bins', props.drawBins());
  add(scene, 'sign-cyan', props.drawNeonSign(56, 14, PAL.cyan));
  add(scene, 'sign-magenta', props.drawNeonSign(40, 14, PAL.magenta));
  add(scene, 'sign-amber', props.drawNeonSign(72, 16, PAL.amber));

  for (const id of ICON_IDS) add(scene, `icon-${id}`, drawIcon(id));
  add(scene, 'title-bg', drawTitleBackdrop());

  // FX (smooth glow is a deliberate modern layer above the pixel art)
  radial(scene, 'glow', 64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
  radial(scene, 'vignette', 256, [[0, 'rgba(0,0,0,0)'], [0.6, 'rgba(0,0,0,0)'], [1, 'rgba(4,2,16,0.75)']]);
  const g = scene.make.graphics({}, false);
  g.fillStyle(0xffffff).fillRect(0, 0, 2, 2);
  g.generateTexture('px', 2, 2);
  g.clear().fillStyle(0xffffff).fillRect(0, 0, 1, 1).fillRect(1, 1, 1, 1).fillRect(2, 0, 1, 1).fillRect(0, 2, 1, 1).fillRect(2, 2, 1, 1);
  g.generateTexture('spark', 3, 3);
  g.clear().fillStyle(0x000000, 0.45).fillEllipse(16, 5, 32, 10);
  g.generateTexture('shadow', 32, 10);
  // Gathering nodes and the extraction beacon (M10.2, placeholder art).
  for (const k of Object.values(GATHER_KINDS)) {
    const c = Phaser.Display.Color.HexStringToColor(k.color).color;
    g.clear().fillStyle(0x0e0c1e, 1).fillRect(1, 5, 14, 9).lineStyle(1, c, 1).strokeRect(1.5, 5.5, 13, 8);
    g.fillStyle(c, 1).fillRect(4, 2, 3, 6).fillRect(9, 3, 3, 5).fillStyle(0xffffff, 0.8).fillRect(5, 3, 1, 2);
    g.generateTexture(`node-${k.id}`, 16, 14);
  }
  g.clear().fillStyle(0x1a1838, 1).fillRect(5, 6, 4, 26).fillStyle(0x3ff0ff, 1).fillRect(3, 0, 8, 7)
    .fillStyle(0xffffff, 1).fillRect(5, 2, 4, 3).fillStyle(0x3ff0ff, 0.6).fillRect(0, 30, 14, 2);
  g.generateTexture('beacon', 14, 32);
  g.destroy();

  // Default hunter looks used in the hub
  ensureHunterTexture(scene, { body: 'jacket', head: 'cyan' });
  ensureHunterTexture(scene, { body: 'npcA', head: 'npcA' });
  ensureHunterTexture(scene, { body: 'npcB', head: 'npcB' });
}
