import Phaser from 'phaser';
import { Button, Menu, panel, readSize, text, UI_W, UI_H } from '../ui/kit';
import { Controls } from '../input/controls';
import { PAL, HEX } from '../gfx/palette';
import { play } from '../audio/sfx';
import { Game } from '../state/game';
import { CUTSCENES, FACTIONS, NPCS, type Line, type Speaker } from '../data/story';
import { choose, markSeen } from '../systems/story';
import { acceptQuest } from '../systems/sidequests';

const CHAR_MS = 22;

/** Drops lines written for a choice the hunter did not make. */
const linesFor = (lines: Line[]) => lines.filter((l) => !l.if || Game.save.story.choices[l.if.choice] === l.if.option);
const BOX_Y = UI_H - 184;

/**
 * Story conversations (M12.1). Plays a queue of cutscenes over a paused scene.
 * Any line can be skipped; SKIP jumps past the remaining lines, but a choice
 * always waits for an answer.
 */
export class DialogueScene extends Phaser.Scene {
  private controls!: Controls;
  private from = 'Hub';
  private queue: string[] = [];
  private lines: Line[] = [];
  private lineIdx = 0;
  private sceneId = '';
  private shown = 0;
  private typeMs = 0;
  private portrait!: Phaser.GameObjects.Graphics;
  private nameText!: Phaser.GameObjects.Text;
  private titleText!: Phaser.GameObjects.Text;
  private body!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private choiceMenu: Menu | null = null;
  private choicePrompt?: Phaser.GameObjects.Text;
  /** Set once the current cutscene has reached its choice, so SKIP stops there. */
  private inChoice = false;

  constructor() { super('Dialogue'); }

  init(data: { scenes: string[]; from?: string }): void {
    this.from = data.from ?? 'Hub';
    this.queue = [...data.scenes];
    this.choiceMenu = null;
    this.inChoice = false;
  }

  create(): void {
    this.controls = new Controls(this);
    this.registry.set('touchMode', 'menu');
    this.add.rectangle(0, 0, UI_W, UI_H, 0x05040f, 0.45).setOrigin(0);
    panel(this, 20, BOX_Y, UI_W - 40, 168, PAL.cyan, 0.94);
    this.portrait = this.add.graphics();
    text(this, 96, BOX_Y + 148, 'PLACEHOLDER', { size: 14, color: '#7a80b0', align: 'center' });
    this.nameText = text(this, 184, BOX_Y + 16, '', { head: true, size: 11, color: PAL.amber });
    this.titleText = text(this, 184, BOX_Y + 34, '', { size: 18, color: '#7a80b0' });
    this.body = text(this, 184, BOX_Y + 56, '', { size: readSize(25), wrap: UI_W - 240, lineSpacing: -4 });
    this.hint = text(this, UI_W - 36, BOX_Y + 142, '', { size: 16, color: '#7a80b0', align: 'right' });
    const skip = new Button(this, UI_W - 70, BOX_Y - 22, 'SKIP', () => this.skip(), { w: 92, h: 28, size: 10, color: PAL.amber });
    skip.setDepth(5);

    // A tap anywhere outside a button advances.
    this.input.on('pointerup', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length === 0 && !this.inChoice) this.advance();
    });
    this.nextScene();
  }

  /** Current line index, scene id and choice state, for tests. */
  get state() { return { sceneId: this.sceneId, line: this.lineIdx, inChoice: this.inChoice, queue: [...this.queue] }; }

  private nextScene() {
    const id = this.queue.shift();
    if (!id) { this.finish(); return; }
    const cut = CUTSCENES[id];
    if (!cut) { this.nextScene(); return; }
    this.sceneId = id;
    Game.update((s) => markSeen(s, id));
    this.lines = linesFor(cut.lines);
    this.lineIdx = -1;
    this.inChoice = false;
    this.nextLine();
  }

  private nextLine() {
    this.lineIdx++;
    if (this.lineIdx < this.lines.length) { this.showLine(this.lines[this.lineIdx]); return; }
    const choice = CUTSCENES[this.sceneId]?.choice;
    if (choice && !this.inChoice && !Game.save.story.choices[choice.id]) { this.showChoice(); return; }
    this.nextScene();
  }

  private showLine(l: Line) {
    this.drawPortrait(l.who);
    this.body.setText('');
    this.shown = 0;
    this.typeMs = 0;
    this.hint.setText(Game.touchEnabled() ? 'TAP: NEXT' : 'E / SPACE: NEXT   ESC: SKIP');
  }

  private drawPortrait(who: Speaker) {
    const g = this.portrait.clear();
    const x = 36, y = BOX_Y + 14, w = 120, h = 132;
    const npc = who === 'hunter' ? null : NPCS[who];
    const accent = npc ? FACTIONS[npc.faction].color : PAL.cyan;
    g.fillStyle(HEX(accent), 0.16).fillRect(x, y, w, h);
    g.lineStyle(2, HEX(accent), 0.8).strokeRect(x, y, w, h);
    // Code-drawn stand-in: shoulders, head and hair blocks in the cast member's colours.
    const tone = npc?.tone ?? '#2a2c4a', hair = npc?.hair ?? '#1a1c34';
    g.fillStyle(HEX(accent), 0.55).fillRect(x + 18, y + 92, w - 36, h - 92);
    g.fillStyle(HEX(tone), 1).fillRect(x + 38, y + 34, 44, 54);
    g.fillStyle(HEX(hair), 1).fillRect(x + 34, y + 24, 52, 18).fillRect(x + 34, y + 24, 8, 40);
    if (!npc) g.fillStyle(HEX(PAL.cyan), 1).fillRect(x + 40, y + 52, 40, 8);
    else g.fillStyle(0x0b0a1c, 1).fillRect(x + 48, y + 56, 6, 4).fillRect(x + 66, y + 56, 6, 4);
    this.nameText.setText(npc ? npc.name : 'YOU').setColor(accent);
    this.titleText.setText(npc ? `${npc.title} // ${FACTIONS[npc.faction].name}` : 'Guild hunter');
  }

  private showChoice() {
    const choice = CUTSCENES[this.sceneId].choice!;
    this.inChoice = true;
    this.body.setText('');
    this.hint.setText('');
    this.choicePrompt = text(this, 184, BOX_Y + 18, choice.prompt, { head: true, size: 11, color: PAL.amber });
    this.drawPortrait('hunter');
    this.nameText.setText('');
    this.titleText.setText('');
    const menu = new Menu();
    choice.options.forEach((o, i) => {
      menu.add(new Button(this, 184 + 320, BOX_Y + 66 + i * 40, o.label, () => this.pick(o.id), { w: 560, h: 32, size: 10, align: 'left' }));
    });
    this.choiceMenu = menu;
  }

  private pick(optionId: string) {
    const choice = CUTSCENES[this.sceneId].choice!;
    // A side quest offer (M12.3) is not a story choice: NOT NOW records nothing.
    if (choice.id.startsWith('sq:')) { if (optionId === 'accept') Game.update((s) => acceptQuest(s, choice.id.slice(3))); }
    else Game.update((s) => choose(s, choice.id, optionId));
    this.choiceMenu?.clear();
    this.choiceMenu = null;
    this.choicePrompt?.destroy();
    const reply = choice.options.find((o) => o.id === optionId)?.reply ?? [];
    this.lines = linesFor(reply);
    this.lineIdx = -1;
    this.nextLine();
  }

  private advance() {
    const full = this.lines[this.lineIdx]?.text ?? '';
    if (this.shown < full.length) { this.shown = full.length; this.body.setText(full); return; }
    play('ui');
    this.nextLine();
  }

  /** Skips to the choice if this cutscene has one still unanswered, otherwise past the queue. */
  skip() {
    if (this.inChoice && this.choiceMenu) return;
    const choice = CUTSCENES[this.sceneId]?.choice;
    if (choice && !this.inChoice && !Game.save.story.choices[choice.id]) {
      this.lines = [];
      this.lineIdx = 0;
      this.showChoice();
      return;
    }
    // Everything still queued counts as seen.
    for (const id of this.queue) Game.update((s) => markSeen(s, id));
    const pendingChoice = this.queue.find((id) => { const c = CUTSCENES[id]?.choice; return c && !Game.save.story.choices[c.id]; });
    if (pendingChoice) {
      this.queue = this.queue.slice(this.queue.indexOf(pendingChoice));
      this.sceneId = pendingChoice;
      this.queue.shift();
      this.inChoice = false;
      this.lines = [];
      this.lineIdx = 0;
      this.showChoice();
      return;
    }
    this.queue = [];
    this.finish();
  }

  private finish() {
    this.scene.stop();
    this.scene.resume(this.from);
    this.scene.get(this.from).events.emit('dialogueDone');
  }

  update(_t: number, dtMs: number): void {
    const f = this.controls.poll();
    if (this.choiceMenu) { this.choiceMenu.handle(f); return; }
    const full = this.lines[this.lineIdx]?.text;
    if (full !== undefined && this.shown < full.length) {
      this.typeMs += dtMs;
      const n = Math.min(full.length, Math.floor(this.typeMs / CHAR_MS));
      if (n !== this.shown) { this.shown = n; this.body.setText(full.slice(0, n)); }
    }
    if (f.pause || f.cancel) { this.skip(); return; }
    if (f.confirm || f.attack || f.interact) this.advance();
  }
}
