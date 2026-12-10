# Alien Hunter: Neon Nexus (Godot 4 port)

Godot 4.5 port of the web build (Phaser v0.36.1) with the same game systems. Version 0.50.0 has every
system and every contract of the web build: all nine species at the new huge size (each hunt's target is about
3x the hunter's height on average, sometimes bigger), multi-area hunts, hazards, gathering and free roam,
capture and traps, mission modifiers, the double threat, Chapters 0 to 2 of the story with side quests,
the Augment Clinic and the SRC exchange. Armor is 3 slots (helmet, upper body, lower body) plus the weapon.
All in-game art is code-drawn placeholder art, ready to be swapped for SpriteCook exports. The title key
art and logo are final.

## Run it
1. Install Godot 4.5 (standard build, not .NET).
2. Open Godot, choose Import, pick `project.godot` in this folder, then press F5.

The first open imports about 700 placeholder images, which takes a minute.

## Controls
| Action | Keyboard | Gamepad |
|---|---|---|
| Move | WASD / arrows | Left stick / d-pad |
| Attack (combo) | J or Space | A |
| Dodge roll | K or Shift | B |
| Interact / inspect tracks | E or Enter | X |
| Use medgel | Q | Y |
| Weapon skill | L or V | RB |
| Pause | Esc or P | Start |
| Show hitboxes | F3 | |

## What is in
- Title (NEW GAME / CONTINUE / OPTIONS) and the Nexus District hub: contract board and gate (contracts,
  modifiers, free roam), Bioforge (craft), Augment Clinic, Supply Market (medgels, traps, selling),
  Xenobiology Institute (SRC exchange), Hunter Quarters (locker), and the story cast. Amber markers point
  at the next story step, cyan ones at side quests. Esc in the hub opens the Journal and field research.
- All 16 contracts: HX-017, RF-002, GW-004, VS-006, MB-011, SM-013, GM-014, IM-015, AC-016, the variants
  RF-A11, GW-M21, HX-A31, HX-M41, the double threat DT-501, and the story missions ST-101 and ST-201.
- Hunts across a region's areas: exits, sealed shortcuts, a target that follows you through doors or
  flees to the next area. Arc and steam hazards hit you and the target (arc stuns it, steam slows it).
  Gathering nodes fill a field pack you bank at the Guild beacon; a failed hunt loses what is unbanked.
- Capture: Shock Traps and Gravity Snares (T to lay), 25% health threshold, contain with E.
  Opens with Dr Kade's licence in Chapter 2.
- Mission modifiers: Storm Grid, Frenzied Target, Lean Supplies, Rush Order (+credits and HRXP).
- Story: prologue, Chapter 1 (Voltshrike) and Chapter 2 (Guttermaw) with cutscenes, one-time choices,
  faction standing and 6 side quests. Later chapters wait on their regions and species, as in the web build.
- Results with seeded reward opportunities, Hunter Rank, research for each target, hazards and gathering.
  Save format v17 (web v16 saves upgrade on load).
- Fixes over the web build: shots stop at walls, and aliens path around walls (A* grid).

## Dropping in SpriteCook art
Nothing in the code changes; the game checks these paths at start-up.

- **Hunter:** a SpriteFrames resource at `res://art/hunter/hunter_frames.tres`. Animation names:
  `idle_<dir>`, `walk_<dir>`, `attack_windup_<dir>`, `attack_<dir>`, `dodge_<dir>`, `hurt_<dir>`,
  `heal_<dir>` with `<dir>` = `down`, `up`, `side` (side faces right; the game flips it), plus `down`
  (knocked out). Missing animations fall back to idle. Feet sit at the node origin.
- **Hexstalker:** a SpriteFrames resource at `res://art/hexstalker/hexstalker_frames.tres` using the names in
  `FRAME_ANIMS` in `scripts/actors/hexstalker.gd` (`idle`, `walk`, `slash_r_windup`, `slash_r`, ... `death`).
  When it exists, the code-drawn rig is hidden. Hit areas are the Hurtbox nodes under the alien's Rig and
  stay as they are; press F3 in a hunt to check they still line up with the new art.
- **Any single image:** put a PNG with the same name in `res://art/final/` (for example
  `art/final/icon-hex_chitin.png`) and it replaces `art/placeholder/<name>.png`.
- **Sound:** put `res://audio/<name>.wav` or `.ogg` to replace a synthesized effect.

SpriteCook's Godot character export produces SpriteFrames; rename its animations to the names above.

## Project layout
- `web/` the original Phaser 3 + TypeScript web game (v0.36.1), kept as the reference for porting the rest.
  Run it with `cd web && npm install && npm run dev`.
- `data/` game data as JSON. First generated from the web source by `tools/dump-data.ts`; since v0.41.0
  the JSON here is the source of truth (the web data still has 5 armor slots).
- `art/placeholder/` code-drawn art baked from the web source by `tools/bake-art.ts`. `art/title/` final title art.
- `scripts/core` content, save, sfx. `scripts/systems` rules (loot, damage, crafting, rank, research, hunt
  settlement). `scripts/actors` hunter and aliens. `scripts/world` hub and hunt scenes. `scripts/ui` screens.
- `tests/test_runner.tscn` checks the systems against results from the web code (`tests/ts_fixtures.json`).

## Checks
```
godot --headless res://tests/test_runner.tscn               # 102 rule checks
godot --headless res://scenes/title.tscn -- --bot-test      # autopilot plays HX-017 to the end
godot res://scenes/title.tscn -- --tour=/tmp/shots          # autopilot tour with screenshots
```
The autopilot crafts and wears the Hexstalker set first and starts a new save, so back up
`user://alien_hunter_save.json` before running it.
