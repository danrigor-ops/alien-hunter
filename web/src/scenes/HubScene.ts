import Phaser from 'phaser';
import { playMusic } from '../audio/music';
import { hubMap, type MapDef } from '../data/maps';
import { buildWorld, updateOcclusion, WORLD_ZOOM, type World } from './world';
import { Hunter } from '../entities/Hunter';
import { Controls } from '../input/controls';
import { Game } from '../state/game';
import { hunterStats } from '../systems/stats';
import { ensureHunterTexture, hunterFrame } from '../gfx/textures';
import { play } from '../audio/sfx';
import { HUB_CAST, IDLE_LINES, NPCS, type NpcId } from '../data/story';
import { advanceStory, hasStoryFor, talkTo } from '../systems/story';
import { questFor, turnInQuest } from '../systems/sidequests';
import { questChoiceId } from '../data/story';

interface Spot { id: string; x: number; y: number; label: string; r: number }

const NPC_LINES: Record<string, { name: string; lines: string[] }> = {
  npcA: { name: 'OLD DUTCH', lines: [
    'Break the crest first. A Hexstalker cannot hide once its eyes are cracked.',
    'Red wedge on the ground means a scythe is coming. Roll through it, not away from it.',
  ] },
  npcB: { name: 'VEX', lines: [
    'I severed a blade arm clean once. Pristine. Paid my rent for a month.',
    'Neural cores? Three hunts in a hundred, maybe. Keep hunting.',
  ] },
};

/** Which screen, and which tab of it, each hub spot opens. */
const FACILITIES: Record<string, [string, string | undefined]> = {
  gate: ['Board', undefined], board: ['Board', undefined],
  forge: ['Forge', 'craft'], clinic: ['Forge', 'augment'], quarters: ['Forge', 'equip'],
  kiosk: ['Kiosk', 'supplies'], institute: ['Kiosk', 'exchange'],
};

export class HubScene extends Phaser.Scene {
  hunter!: Hunter;
  private controls!: Controls;
  private world!: World;
  private map!: MapDef;
  private spots: Spot[] = [];
  focus: Spot | null = null;
  private npcLineIdx: Record<string, number> = {};
  /** Markers over cast members: amber for the next story step, cyan for a side quest (M12.3). */
  private markers: { npc: NpcId; g: Phaser.GameObjects.Triangle; y: number }[] = [];

  constructor() { super('Hub'); }

  create(data: { intro?: boolean }): void {
    this.controls = new Controls(this);
    playMusic('hub');
    this.map = hubMap();
    this.world = buildWorld(this, this.map);
    this.registry.set('touchMode', 'play');

    const stats = hunterStats(Game.save);
    this.hunter = new Hunter(this, this.map.spawn.x, this.map.spawn.y, stats);
    this.hunter.combatEnabled = false;
    this.physics.add.collider(this.hunter.sprite, this.world.layer);
    this.physics.add.collider(this.hunter.sprite, this.world.solids);

    // NPCs
    const npc = (key: { body: string; head: string }, x: number, y: number, dir: string, flip = false) => {
      const k = ensureHunterTexture(this, key);
      this.add.image(x, y, 'shadow').setScale(0.6, 0.7).setDepth(y - 40);
      const s = this.add.sprite(x, y, k, hunterFrame(dir, 'idle0')).setOrigin(0.5, 46 / 48).setDepth(y).setFlipX(flip);
      this.time.addEvent({ delay: 500 + Math.random() * 200, loop: true, callback: () => s.setFrame(hunterFrame(dir, s.frame.name.endsWith('0') ? 'idle1' : 'idle0')) });
      const body = this.add.rectangle(x, y - 4, 12, 8).setVisible(false);
      this.physics.add.existing(body, true);
      this.physics.add.collider(this.hunter.sprite, body);
    };
    const P = this.map.points;
    npc({ body: 'npcA', head: 'npcA' }, P.npcA.x, P.npcA.y, 'side', true);
    npc({ body: 'npcB', head: 'npcB' }, P.npcB.x, P.npcB.y, 'side');

    // Story cast (M12.1). Looks reuse hunter pieces until Dennis supplies sprites.
    const LOOKS: Record<NpcId, { body: string; head: string }> = {
      mara: { body: 'npcB', head: 'npcA' }, jax: { body: 'chitin', head: 'npcA' }, sera: { body: 'glass', head: 'npcB' },
      nyx: { body: 'riftfang', head: 'npcB' }, lucien: { body: 'glass', head: 'prism' }, rhea: { body: 'chitin', head: 'stalker' },
      listener: { body: 'glass', head: 'prism' },
    };
    this.markers = [];
    for (const c of HUB_CAST) {
      const p = P[c.point];
      npc(LOOKS[c.npc], p.x, p.y, 'down');
      const g = this.add.triangle(p.x, p.y - 40, 0, 0, 8, 0, 4, 6, 0xffb03b).setDepth(9999).setVisible(false);
      this.markers.push({ npc: c.npc, g, y: p.y - 40 });
    }

    // The six Nexus District facilities (M10.4), plus the gate out.
    this.spots = [
      { id: 'board', ...P.board, label: 'HUNTER GUILD: CONTRACTS', r: 26 },
      { id: 'forge', ...P.forge, label: 'BIOFORGE: CRAFT', r: 28 },
      { id: 'clinic', ...P.clinic, label: 'AUGMENT CLINIC', r: 26 },
      { id: 'institute', ...P.institute, label: 'XENOBIOLOGY INSTITUTE: SRC EXCHANGE', r: 26 },
      { id: 'kiosk', ...P.kiosk, label: 'SUPPLY MARKET', r: 24 },
      { id: 'quarters', ...P.quarters, label: 'HUNTER QUARTERS: LOCKER', r: 26 },
      { id: 'gate', ...P.gate, label: 'DEPLOY (CONTRACTS, FREE ROAM)', r: 24 },
      ...HUB_CAST.map((c) => ({
        id: c.npc, x: P[c.point].x, y: P[c.point].y + (c.point === 'clerk' ? 22 : 0),
        label: `TALK: ${NPCS[c.npc].name}`, r: c.point === 'clerk' ? 20 : 22,
      })),
      { id: 'npcA', ...P.npcA, label: 'TALK', r: 22 },
      { id: 'npcB', ...P.npcB, label: 'TALK', r: 22 },
    ];

    const cam = this.cameras.main;
    cam.setZoom(WORLD_ZOOM);
    cam.setBounds(0, 0, this.map.w * 16, this.map.h * 16);
    cam.startFollow(this.hunter.sprite, true, 0.12, 0.12, 0, 20);
    cam.fadeIn(400, 7, 6, 26);

    this.scene.launch('HubHud', { intro: data?.intro });
    // Story steps finished elsewhere (a contract cleared) play their scenes on arrival.
    const story = advanceStory(Game.save);
    if (story.scenes.length) {
      Game.update(() => story.save);
      this.time.delayedCall(data?.intro ? 300 : 700, () => this.playStory(story.scenes));
    }
    const onResume = () => this.onResume();
    this.events.on('resume', onResume);
    this.events.once('shutdown', () => {
      this.events.off('resume', onResume);
      this.scene.stop('HubHud');
    });
  }

  private onResume() {
    this.controls.poll(); // drop the key that closed the overlay
    this.registry.set('touchMode', 'play');
    this.hunter.setStats(hunterStats(Game.save));
  }

  private open(id: string) {
    const [overlay, tab] = FACILITIES[id] ?? [null, undefined];
    if (overlay) {
      play('ui');
      (this.hunter.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      this.registry.set('touchMode', 'menu');
      this.scene.launch(overlay, { tab });
      this.scene.pause();
      return;
    }
    if (id in NPCS) {
      const npcId = id as NpcId;
      const r = talkTo(Game.save, npcId);
      if (r) { Game.update(() => r.save); this.playStory(r.scenes); return; }
      const q = questFor(Game.save, npcId);
      if (q?.action === 'turnIn') {
        Game.update((s) => turnInQuest(s, q.quest.id));
        this.playStory([`${questChoiceId(q.quest.id)}:done`]);
        return;
      }
      if (q) { this.playStory([`${questChoiceId(q.quest.id)}:offer`]); return; }
      const lines = IDLE_LINES[npcId] ?? [];
      const i = this.npcLineIdx[id] ?? 0;
      this.npcLineIdx[id] = (i + 1) % Math.max(1, lines.length);
      if (lines.length) this.events.emit('say', NPCS[npcId].name, lines[i]);
      play('ui');
      return;
    }
    const npc = NPC_LINES[id];
    if (npc) {
      const i = this.npcLineIdx[id] ?? 0;
      this.npcLineIdx[id] = (i + 1) % npc.lines.length;
      this.events.emit('say', npc.name, npc.lines[i]);
      play('ui');
    }
  }

  /** Plays story cutscenes over the hub. */
  playStory(scenes: string[]) {
    if (!scenes.length) return;
    (this.hunter.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    for (const m of this.markers) m.g.setVisible(false);
    this.registry.set('touchMode', 'menu');
    this.scene.launch('Dialogue', { scenes, from: 'Hub' });
    this.scene.pause();
  }

  update(_t: number, dtMs: number): void {
    const bob = Math.round(Math.sin(this.time.now / 220) * 2);
    for (const m of this.markers) {
      const story = hasStoryFor(Game.save, m.npc);
      const quest = !story && questFor(Game.save, m.npc);
      m.g.setVisible(story || !!quest).setY(m.y + bob).setFillStyle(story ? 0xffb03b : 0x3ff0ff);
    }
    const dt = Math.min(dtMs, 50) / 1000;
    const f = this.controls.poll();
    this.hunter.update(dt, f);
    updateOcclusion(this.world.tall, this.hunter.x, this.hunter.y);

    let best: Spot | null = null, bd = Infinity;
    for (const s of this.spots) {
      const d = Math.hypot(s.x - this.hunter.x, s.y - this.hunter.y);
      if (d < s.r && d < bd) { best = s; bd = d; }
    }
    this.focus = best;
    if (best && (f.interact || f.attack)) this.open(best.id);
    if (f.pause) {
      this.registry.set('touchMode', 'menu');
      this.scene.launch('Pause', { from: 'Hub' });
      this.scene.pause();
    }
  }
}
