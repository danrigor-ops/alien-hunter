import Phaser from 'phaser';
import { HEX } from '../gfx/palette';
import { Game } from '../state/game';

/** Small pixel sparks flying out from a point. */
export function burst(scene: Phaser.Scene, x: number, y: number, color: string, n = 10, speed = 90, depth = 40000): void {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.8);
    const p = scene.add.image(x, y, Math.random() < 0.5 ? 'px' : 'spark').setTint(HEX(color)).setDepth(depth);
    scene.tweens.add({
      targets: p,
      x: x + Math.cos(a) * v * 0.35,
      y: y + Math.sin(a) * v * 0.35 + 6,
      alpha: 0,
      duration: 260 + Math.random() * 260,
      ease: 'Quad.easeOut',
      onComplete: () => p.destroy(),
    });
  }
}

export function damageNumber(scene: Phaser.Scene, x: number, y: number, value: number, color: string, big = false): void {
  const t = scene.add.text(x, y, String(value), {
    fontFamily: '"Press Start 2P", monospace', fontSize: big ? '8px' : '8px', color,
    stroke: '#070812', strokeThickness: 2,
  }).setOrigin(0.5, 1).setDepth(45000).setScale(big ? 1.5 : 1);
  scene.tweens.add({ targets: t, y: y - 18, alpha: { from: 1, to: 0 }, duration: 700, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
}

export function ring(scene: Phaser.Scene, x: number, y: number, color: string, radius = 24, duration = 400, depth = -5000): void {
  const g = scene.add.graphics().setDepth(depth);
  const o = { r: 2, a: 0.8 };
  scene.tweens.add({
    targets: o, r: radius, a: 0, duration, ease: 'Quad.easeOut',
    onUpdate: () => {
      g.clear().lineStyle(1, HEX(color), o.a).strokeEllipse(x, y, o.r * 2, o.r);
    },
    onComplete: () => g.destroy(),
  });
}

export function shake(scene: Phaser.Scene, duration: number, intensity: number): void {
  if (Game.options.screenShake) scene.cameras.main.shake(duration, intensity);
}

/** Full-screen flash, skipped when the player turned flashes off. */
export function flash(scene: Phaser.Scene, ms: number, r: number, g: number, b: number): void {
  if (!Game.options.reduceFlash) scene.cameras.main.flash(ms, r, g, b);
}

/** Brief global slow-down that sells heavy impacts. */
export function hitStop(scene: Phaser.Scene, ms: number): void {
  scene.physics.world.pause();
  scene.time.delayedCall(ms, () => scene.physics.world.resume());
}
