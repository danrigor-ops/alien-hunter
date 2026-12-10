# Alien Hunter: Neon Nexus (Godot 4 port)

*A Cybernetic Gorilla Game.* Studio: The Cybernetic Gorilla. Studio brand kit: TCG Brand Kit v1 (`branding/`).

Godot 4.5 port of the web build (Phaser v0.36.1) with the same game systems, now past it. Version 0.51.0
has the whole story, prologue to Chapter 6 with three endings, and all 18 species of the design roster at
the huge size (each hunt's target is about 3x the hunter's height on average, sometimes bigger; the three
apex bosses are bigger still and fight in phases), 18 Alpha and Mutated variants, six regions, multi-area
hunts, hazards, gathering and free roam, capture and traps, mission modifiers, the double threat, side
quests, the Augment Clinic and the SRC exchange. Armor is 3 slots (helmet, upper body, lower body) plus the weapon.
All in-game art is code-drawn placeholder art, ready to be swapped for SpriteCook exports. The title key
art and logo are final.

## Play in the browser
https://danrigor-ops.github.io/alien-hunter/ (phone or PC; on a phone, Add to Home Screen installs it). Updated with
`tools/publish_web.sh`, which pushes the Web export to the `gh-pages` branch.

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
- 41 contracts. Guild hunts for all 18 species (HX-017 to BM-025), 16 variant hunts (Alphas: Rifthound,
  Hexstalker, Voltshrike, Mirebelcher, Guttermaw, Ironmaw, Gravemolt, Railreaper, Mawdrone, Neurotyrant;
  Mutated: Glasswraith, Hexstalker, Sporemother, Ashcrawler, Voidmanta, Neurotyrant), the double threat
  DT-501, and the story missions ST-101, ST-201, ST-301, ST-401, ST-501 and ST-601.
- Six regions of six areas each: Neon Core, Rust Warrens, The Spill, the Ghost Rail line, Skygrave Port
  and The Cradle (plus the Ghost Rail training sector).
- Hunts across a region's areas: exits, sealed shortcuts, a target that follows you through doors or
  flees to the next area. Arc and steam hazards hit you and the target (arc stuns it, steam slows it).
  Gathering nodes fill a field pack you bank at the Guild beacon; a failed hunt loses what is unbanked.
- Capture: Shock Traps and Gravity Snares (T to lay), 25% health threshold, contain with E.
  Opens with Dr Kade's licence in Chapter 2.
- Mission modifiers: Storm Grid, Frenzied Target, Lean Supplies, Rush Order (+credits and HRXP).
- Story: prologue and Chapters 1 to 6 (Voltshrike, Guttermaw, Gravemolt, Railreaper, Crown Wyrm-9, and the
  Neurotyrant, Synapse Colossus and Broodmother) with cutscenes, one-time choices, faction standing and
  6 side quests. Chapter 6 ends in one of three endings (Containment, Controlled Research, Liberation);
  every ending keeps the board open for postgame hunts and apex replays. Chapters 3 to 6 text is proposed.
- Apex bosses (Crown Wyrm-9, Synapse Colossus, Broodmother) fight in three or four phases; each phase
  adds attacks. Hunter Rank promotions at HR 11, 16, 21 and 26.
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
- **Chapter 3-6 species:** each is a body (`<art>-body-0/1`, `<art>-body-rage-0/1`) plus one sprite per part
  (`<art>-<part>`, `<art>-<part>-broken`), facing right with the feet at the body's origin. Art prefixes:
  gv Gravemolt, nw Nullweaver, rr Railreaper, md Mawdrone, vm Voidmanta, cw Crown Wyrm-9, nt Neurotyrant,
  sc Synapse Colossus, bm Broodmother. Drop same-named PNGs in `res://art/final/`; if a part moves, update
  its `kit.parts.<id>.at` and the part's `region` in `data/aliens.json`.
- **Any single image:** put a PNG with the same name in `res://art/final/` (for example
  `art/final/icon-hex_chitin.png`) and it replaces `art/placeholder/<name>.png`.
- **Sound:** put `res://audio/<name>.wav` or `.ogg` to replace a synthesized effect.
- **Music:** put `res://audio/music/<cue>.ogg` (or `.wav`) to replace a track.

SpriteCook's Godot character export produces SpriteFrames; rename its animations to the names above.

## Phones and touch
On a touchscreen (or after the first touch) the game shows on-screen controls in the hub, free roam and
hunts: a floating move stick on the left half of the screen, and ATK, DGE, USE, MED, SKL, TRP and II (pause)
buttons on the right. They send the same input actions as the keyboard and gamepad
(`scripts/ui/touch_controls.gd`, autoload `Touch`). They hide while a menu or dialogue is open, and prompts
and tips switch to touch wording. Menus take taps as clicks; lists drag-scroll. The screen locks to landscape.

## Release builds
`export_presets.cfg` has five presets: Web, Windows, Linux, macOS and Android. Install the Godot 4.5.1
export templates (Editor > Manage Export Templates), then:
```
godot --headless --export-release Web build/web/index.html
godot --headless --export-release Windows build/windows/AlienHunter.exe
godot --headless --export-release Linux build/linux/AlienHunter.x86_64
godot --headless --export-release macOS build/macos/AlienHunter.zip
godot --headless --export-release Android build/android/AlienHunter.apk
```
- Web is single-threaded, so it runs on any static host (itch.io, GitHub Pages) with no special headers, and
  can be installed to a phone home screen as an app that works offline.
- Windows and Linux are one file each (the game data is embedded). macOS is unsigned (ad-hoc), so the first
  launch needs right-click > Open.
- Android needs the Android SDK and a Java JDK set in Editor Settings, plus a release keystore. Package id
  `com.cyberneticgorilla.alienhunter`. Not built yet.
- `icon.png` is cut from the title key art as a stand-in app icon.

## Options and accessibility
Options (two columns): screen shake, fewer flashes, reduce motion, large text, vibration (gamepad rumble and
phone buzz), tips, hitboxes, sound and music volume, and CONTROLS for key and gamepad remapping
(`scripts/core/bindings.gd`). Prompts and tips name the key, gamepad button or touch button of whatever
device was used last. Hunts pause when the app loses focus.

## Music
An original soundtrack composed in code: `tools/compose.py` writes every cue to `audio/music/*.ogg`
(numpy + ffmpeg). Eight cues: title, hub, explore (free roam), hunt (tracking), fight, apex (Crown Wyrm-9,
Synapse Colossus, Broodmother), and the win and fail stingers. They share one main theme in A minor
(the apex track plays it in D minor). Loops wrap their reverb tails so they repeat without a seam.
`scripts/core/music.gd` (autoload `Music`) crossfades between tracks; Options has a MUSIC volume (0 mutes).
To replace a track, drop a same-named `.ogg` or `.wav` into `audio/music/`.

## Studio branding
Alien Hunter follows The Cybernetic Gorilla brand kit v1. The kit and full-size artwork are kept in
`branding/` (Godot ignores this folder). The game uses:
- `scenes/studio_splash.tscn` (`scripts/brand/studio_splash.gd`): the approved startup animation
  (`art/brand/splash/`, cut from `tcg_splash.gif` into 35 frames). It runs 2.9 s, any key, button, click or
  touch skips it, the sting is synthesized and follows the game volume (0 mutes it), and Reduce Motion or
  Fewer Flashes shows the finished logo as a still. It then opens the title. Reusable in other games: copy
  `scripts/brand/` and `art/brand/`, then set `next_scene`.
- "A Cybernetic Gorilla Game" with the emblem at the bottom right of the title screen.
- A Credits screen on the title menu, plus `CREDITS.md` and `THIRD_PARTY_NOTICES.md`.
- The game's own palette and key art stay as they are. The studio palette is not applied to game art.

Brand release checklist (kit v1):
- [x] Approved logo files included (Dennis's TCG artwork, 2026-12-10).
- [x] Studio splash launches and skips (checked headless and in screenshots).
- [x] Mute and reduced-motion options respected (volume is now saved; Reduce Motion is a new option).
- [x] Title-screen attribution legible at 960x540.
- [ ] Credits reflect actual contributors and assets: Dennis to confirm his roles and the copyright holder.
- [x] Third-party licenses listed (Godot MIT, two OFL fonts). Font license texts to be added from the font sources.
- [ ] Store copy and trailer: not made yet.
- [x] README records studio and kit version.
- [ ] Actual release build tested: no export presets yet.
- [ ] Commercial name and rights clearance: not checked.

## Project layout
- `web/` the original Phaser 3 + TypeScript web game (v0.36.1), kept as the reference for porting the rest.
  Run it with `cd web && npm install && npm run dev`.
- `data/` game data as JSON. First generated from the web source by `tools/dump-data.ts`; since v0.41.0
  the JSON here is the source of truth (the web data still has 5 armor slots).
- `art/placeholder/` code-drawn art baked from the web source by `tools/bake-art.ts`, plus the Chapter 3-6
  species, icons and weapons drawn by `tools/kit_art.py`. `art/title/` final title art. `art/brand/` studio splash frames and emblem.
- `tools/ch3_6.py` writes the Chapter 3-6 content (species, items, loot, gear, contracts, story, variants)
  into `data/`; `tools/build_regions.py` builds Skygrave Port and The Cradle. The nine new species run on one
  data-driven script, `scripts/actors/kit_alien.gd`, whose moves are listed in each species' `kit`.
- `scripts/core` content, save, sfx. `scripts/systems` rules (loot, damage, crafting, rank, research, hunt
  settlement). `scripts/actors` hunter and aliens. `scripts/world` hub and hunt scenes. `scripts/ui` screens.
- `tests/test_runner.tscn` checks the systems against results from the web code (`tests/ts_fixtures.json`).

## Checks
```
godot --headless res://tests/test_runner.tscn               # 519 rule checks
godot --headless -- --bot-test                                   # autopilot plays HX-017 to the end
godot -- --tour=/tmp/shots                                   # autopilot tour with screenshots
```
The autopilot crafts and wears the Hexstalker set first and starts a new save, so back up
`user://alien_hunter_save.json` before running it.
