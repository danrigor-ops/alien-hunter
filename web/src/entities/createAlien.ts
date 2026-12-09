import type Phaser from 'phaser';
import type { AlienDefinition } from '../data/aliens';
import type { HuntTarget } from './AlienBase';
import { Ashcrawler } from './Ashcrawler';
import { Glasswraith } from './Glasswraith';
import { Guttermaw } from './Guttermaw';
import { Hexstalker } from './Hexstalker';
import { Ironmaw } from './Ironmaw';
import { Mirebelcher } from './Mirebelcher';
import { Rifthound } from './Rifthound';
import { Sporemother } from './Sporemother';
import { Voltshrike } from './Voltshrike';

type Ctor = new (scene: Phaser.Scene, x: number, y: number, def: AlienDefinition) => HuntTarget;

/** Which entity class runs each species. Every species with a contract needs an entry. */
export const ALIEN_CLASSES: Record<string, Ctor> = {
  hexstalker: Hexstalker,
  rifthound: Rifthound,
  glasswraith: Glasswraith,
  voltshrike: Voltshrike,
  mirebelcher: Mirebelcher,
  sporemother: Sporemother,
  guttermaw: Guttermaw,
  ironmaw: Ironmaw,
  ashcrawler: Ashcrawler,
};

export function createAlien(scene: Phaser.Scene, def: AlienDefinition, x: number, y: number): HuntTarget {
  // Variants run on their base species' class, which reads def.variant for their extra patterns.
  const C = ALIEN_CLASSES[def.baseId ?? def.id];
  if (!C) throw new Error(`No entity class for alien ${def.id}`);
  return new C(scene, x, y, def);
}
