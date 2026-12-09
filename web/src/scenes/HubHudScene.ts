import Phaser from 'phaser';
import { bar, panel, readSize, text, UI_W, UI_H } from '../ui/kit';
import { hrThreshold, MAX_HR } from '../data/ranks';
import { pendingPromotion } from '../systems/rank';
import { Game } from '../state/game';
import { PAL } from '../gfx/palette';
import type { HubScene } from './HubScene';
import { packLine } from './field';
import { objectiveLine } from '../systems/story';
import { questStatus } from '../systems/sidequests';
import { SIDE_QUESTS } from '../data/sidequests';
import { NPCS } from '../data/story';

export class HubHudScene extends Phaser.Scene {
  private credits!: Phaser.GameObjects.Text;
  private rank!: Phaser.GameObjects.Text;
  private rankBar!: Phaser.GameObjects.Graphics;
  private prompt!: Phaser.GameObjects.Text;
  private objective!: Phaser.GameObjects.Text;
  private say!: Phaser.GameObjects.Container;
  private sayName!: Phaser.GameObjects.Text;
  private sayText!: Phaser.GameObjects.Text;
  private sayTimer?: Phaser.Time.TimerEvent;

  constructor() { super('HubHud'); }

  create(data: { intro?: boolean }): void {
    panel(this, 10, 10, 330, 80, PAL.amber, 0.75);
    text(this, 24, 20, 'NEXUS DISTRICT // HUNTER GUILD', { head: true, size: 10, color: PAL.amber });
    this.credits = text(this, 24, 38, '', { size: 22, color: PAL.paper });
    this.rank = text(this, 24, 62, '', { head: true, size: 9, color: PAL.cyan });
    this.rankBar = this.add.graphics();
    // Current story objective (M12.1).
    panel(this, 10, 96, 430, 52, PAL.magenta, 0.7);
    text(this, 24, 104, 'STORY', { head: true, size: 8, color: PAL.magenta });
    this.objective = text(this, 24, 116, '', { size: 18, color: PAL.paper, wrap: 404, lineSpacing: -6 });

    text(this, UI_W - 14, 14, 'Move: WASD / Arrows   Interact: E   Menu: Esc', { size: 18, color: '#7a80b0', align: 'right' });

    this.prompt = text(this, UI_W / 2, UI_H - 64, '', { head: true, size: 12, color: '#ffffff', align: 'center', stroke: '#0b0a1c' });

    this.say = this.add.container(0, 0).setVisible(false);
    const pnl = panel(this, UI_W / 2 - 330, UI_H - 160, 660, 116, PAL.cyan, 0.92);
    this.sayName = text(this, UI_W / 2 - 310, UI_H - 148, '', { head: true, size: 10, color: PAL.cyan });
    this.sayText = text(this, UI_W / 2 - 310, UI_H - 126, '', { size: readSize(24), wrap: 620, lineSpacing: -4 });
    this.say.add([pnl, this.sayName, this.sayText]);

    const hub = this.scene.get('Hub') as HubScene;
    const onSay = (name: string, line: string) => this.showSay(name, line);
    hub.events.on('say', onSay);
    this.events.once('shutdown', () => hub.events.off('say', onSay));
    // What the last free-roam trip banked or lost (M10.2).
    const fr = Game.fieldResult;
    if (Object.keys(fr.banked).length || Object.keys(fr.lost).length) {
      const msg = Object.keys(fr.banked).length ? `Banked to your stash: ${packLine(fr.banked)}.` : `You left without extracting. Lost: ${packLine(fr.lost)}.`;
      Game.fieldResult = { banked: {}, lost: {} };
      this.time.delayedCall(500, () => this.showSay('GUILD QUARTERMASTER', msg, 6000));
    }
    // A side quest finished out in the field (M12.3).
    const ready = SIDE_QUESTS.find((q) => questStatus(Game.save, q.id) === 'ready');
    if (ready && !Object.keys(fr.banked).length && !Object.keys(fr.lost).length) {
      this.time.delayedCall(500, () => this.showSay('SIDE QUEST', `${ready.title}: done. Report to ${NPCS[ready.giver].name}.`, 5000));
    }
    if (data?.intro) {
      this.time.delayedCall(600, () => this.showSay('MARA VOSS // GUILD COMMANDER',
        'New blood? Welcome to the Guild. The contract board is to the north-west. Take HX-017 and bring me something with blades on it.', 7000));
    }
  }

  private showSay(name: string, line: string, ms = 4500) {
    this.sayName.setText(name);
    this.sayText.setText(line);
    this.say.setVisible(true);
    this.sayTimer?.remove();
    this.sayTimer = this.time.delayedCall(ms, () => this.say.setVisible(false));
  }

  update(): void {
    const s = Game.save;
    this.objective.setText(objectiveLine(s));
    this.credits.setText(`CREDITS ${s.credits}   MEDGELS ${s.inventory.medgel ?? 0}`);
    const { hrXp, hunterRank: hr } = s.progression;
    const held = pendingPromotion(s) && hrXp >= hrThreshold(hr + 1);
    this.rank.setText(`HR ${hr}${held ? '  PROMOTION' : ''}`);
    this.rankBar.clear();
    if (hr < MAX_HR) {
      const lo = hrThreshold(hr), hi = hrThreshold(hr + 1);
      bar(this.rankBar, 150, 64, 176, 6, (hrXp - lo) / (hi - lo), held ? PAL.amber : PAL.cyan);
    }
    const hub = this.scene.get('Hub') as HubScene;
    const touch = Game.touchEnabled();
    this.prompt.setText(hub.focus ? `${touch ? '[USE]' : '[E]'} ${hub.focus.label}` : '');
    this.prompt.setVisible((!this.say.visible || !hub.focus) && !this.scene.isPaused('Hub'));
  }
}
