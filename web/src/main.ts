import Phaser from 'phaser';
import '@fontsource/press-start-2p/latin-400.css';
import '@fontsource/vt323/latin-400.css';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { OptionsScene } from './scenes/OptionsScene';
import { HubScene } from './scenes/HubScene';
import { HubHudScene } from './scenes/HubHudScene';
import { BoardScene } from './scenes/BoardScene';
import { ForgeScene } from './scenes/ForgeScene';
import { KioskScene } from './scenes/KioskScene';
import { ExploreScene } from './scenes/ExploreScene';
import { HuntScene } from './scenes/HuntScene';
import { HudScene } from './scenes/HudScene';
import { PauseScene } from './scenes/PauseScene';
import { ResultsScene } from './scenes/ResultsScene';
import { TouchScene } from './scenes/TouchScene';
import { DialogueScene } from './scenes/DialogueScene';
import { JournalScene } from './scenes/JournalScene';
import { UI_W, UI_H } from './ui/kit';
import { Game } from './state/game';

/**
 * The canvas is 960x540: twice the 480x270 logical view. World scenes use a
 * camera zoom of 2 so pixel art stays on a 480x270 grid, while UI scenes draw
 * at full resolution for crisp text. Phaser's FIT mode letterboxes the result.
 */
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: UI_W,
  height: UI_H,
  backgroundColor: '#07061a',
  pixelArt: true,
  roundPixels: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  input: { gamepad: true, activePointers: 4 },
  scene: [
    BootScene, TitleScene, OptionsScene, HubScene, HubHudScene, BoardScene, ForgeScene, KioskScene,
    HuntScene, ExploreScene, HudScene, PauseScene, ResultsScene, DialogueScene, JournalScene, TouchScene,
  ],
});

// Handy for debugging and the browser smoke test.
// Phone browsers change the visible height as toolbars show and hide; refit on every change.
const refit = () => game.scale.refresh();
window.visualViewport?.addEventListener('resize', refit);
window.addEventListener('orientationchange', () => setTimeout(refit, 300));

(window as any).__ALIEN_HUNTER__ = game;
(window as any).__ALIEN_HUNTER_STATE__ = Game;
