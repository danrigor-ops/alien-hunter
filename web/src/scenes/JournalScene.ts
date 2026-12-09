import Phaser from 'phaser';
import { backdrop, Button, Menu, panel, text, UI_W } from '../ui/kit';
import { Controls } from '../input/controls';
import { PAL } from '../gfx/palette';
import { Game } from '../state/game';
import { CHAPTERS, chapterFlag, CUTSCENES, FACTIONS, NPCS, type FactionId } from '../data/story';
import { SIDE_QUESTS } from '../data/sidequests';
import { objectiveLine } from '../systems/story';
import { objectiveProgress, questStatus } from '../systems/sidequests';

/** Story journal (M12.3): chapters, choices, faction standing and side quests. */
export class JournalScene extends Phaser.Scene {
  private controls!: Controls;
  private menu!: Menu;
  private from = 'Pause';

  constructor() { super('Journal'); }

  init(data: { from?: string }): void { this.from = data.from ?? 'Pause'; }

  create(): void {
    this.controls = new Controls(this);
    const s = Game.save;
    backdrop(this, 0.85);
    panel(this, 16, 16, 452, 508, PAL.magenta);
    panel(this, 480, 16, 464, 508, PAL.cyan);
    text(this, 32, 30, 'STORY', { head: true, size: 14, color: PAL.magenta });
    text(this, 32, 54, objectiveLine(s), { size: 19, color: PAL.paper, wrap: 420, lineSpacing: -4 });

    let y = 104;
    for (const c of CHAPTERS) {
      const done = s.flags.includes(chapterFlag(c.n));
      const status = done ? 'DONE' : c.blocked ? 'NOT YET BUILT' : 'IN PROGRESS';
      const color = done ? PAL.lime : c.blocked ? '#5a5f80' : PAL.amber;
      text(this, 32, y, `${c.n === 0 ? 'PROLOGUE' : `CH${c.n}`} ${c.title}`, { head: true, size: 8, color });
      text(this, 452, y - 2, status, { size: 16, color, align: 'right' });
      y += 22;
    }

    y += 8;
    text(this, 32, y, 'CHOICES', { head: true, size: 9, color: PAL.magenta });
    y += 18;
    const choices = Object.entries(s.story.choices);
    if (!choices.length) { text(this, 32, y, 'None made yet.', { size: 18, color: '#7a80b0' }); y += 20; }
    for (const [cid, oid] of choices) {
      const ch = Object.values(CUTSCENES).find((c) => c.choice?.id === cid)?.choice;
      const label = ch?.options.find((o) => o.id === oid)?.label ?? oid;
      text(this, 32, y, `${ch?.prompt ?? cid}  ${label}`, { size: 17, color: PAL.paper, wrap: 420 });
      y += 20;
    }

    y += 8;
    text(this, 32, y, 'STANDING', { head: true, size: 9, color: PAL.magenta });
    y += 18;
    for (const f of Object.keys(FACTIONS) as FactionId[]) {
      const n = s.standing[f] ?? 0;
      text(this, 32, y, FACTIONS[f].name, { size: 17, color: FACTIONS[f].color });
      text(this, 452, y, n > 0 ? `+${n}` : `${n}`, { size: 17, color: n > 0 ? PAL.lime : n < 0 ? PAL.red : '#7a80b0', align: 'right' });
      y += 18;
    }

    text(this, 496, 30, 'SIDE QUESTS', { head: true, size: 14, color: PAL.cyan });
    let qy = 56;
    const shown = SIDE_QUESTS.filter((q) => questStatus(s, q.id) !== 'locked');
    const hidden = SIDE_QUESTS.length - shown.length;
    for (const q of shown) {
      const st = questStatus(s, q.id);
      const tag = { available: `OFFERED BY ${NPCS[q.giver].name}`, active: 'ACTIVE', ready: `READY: SEE ${NPCS[q.giver].name}`, done: 'DONE', locked: '' }[st];
      const color = st === 'done' ? PAL.lime : st === 'ready' ? PAL.amber : st === 'available' ? '#9aa0c8' : PAL.cyan;
      text(this, 496, qy, q.title.toUpperCase(), { head: true, size: 8, color });
      text(this, 928, qy - 2, tag, { size: 15, color, align: 'right' });
      qy += 16;
      if (st === 'active' || st === 'ready') {
        q.objectives.forEach((o, i) => {
          const n = objectiveProgress(s, q, i);
          text(this, 508, qy, `${n >= o.count ? '[x]' : '[ ]'} ${o.text}  ${n}/${o.count}`, { size: 17, color: n >= o.count ? PAL.lime : PAL.paper });
          qy += 18;
        });
      } else if (st === 'available') {
        text(this, 508, qy, q.summary, { size: 17, color: '#7a80b0', wrap: 420 });
        qy += 36;
      }
      qy += 6;
    }
    if (hidden > 0) text(this, 496, qy + 4, `${hidden} more side quest${hidden > 1 ? 's' : ''} open up as the story goes on.`, { size: 17, color: '#7a80b0', wrap: 430 });

    this.menu = new Menu();
    this.menu.add(new Button(this, UI_W / 2, 500, 'BACK', () => this.close(), { w: 200, h: 30, size: 11 }));
    this.menu.onCancel = () => this.close();
  }

  private close() {
    this.scene.stop();
    this.scene.resume(this.from);
  }

  update(): void {
    const f = this.controls.poll();
    if (f.pause) { this.close(); return; }
    this.menu.handle(f);
  }
}
