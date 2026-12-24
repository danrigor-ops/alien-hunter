# Changelog

## 0.78.0 (2026-12-24) - Hunter final art
- Dennis's Gemini hunter sheets replace the placeholder hunter: 172 frames over 46 animations, front, back and side (mirrored for left): idle, walk, dodge roll, hurt, heal with a stim, knocked down, and an attack for each of the 7 weapon classes with the weapon drawn in the hunter's hands (wind-up, then strike timed to the hit).
- The code-drawn floating weapon is hidden while this art is in; outside attacks the weapon is stowed. Slash arcs, shots and skill effects are still drawn by the game.
- tools/cut_hunter_sheets.py keys out the magenta background, removes magenta spill from the edges, cuts each row into frames and lines them up by the feet. It writes art/hunter/base/ + hunter_frames.tres and art/hunter/layers.json. The placeholder hunter stays as the fallback without that folder. Hub NPCs still use the placeholders.

## 0.77.0 (2026-12-24) - Rifthound final art
- Dennis's ChatGPT Rifthound sheets replace the code-drawn rig: 94 frames over 27 animations (idle, walk, snap bite, claw rake, pounce, quill volley and tail sweep with wind-ups, enrage howl, stagger, jaw/quills/haunch/tail break reactions, death, trapped, captured).
- Broken parts stay visible: separate idle and walk sets once the tail is cut, the quills break, or both. A broken haunch makes it limp.
- Riftling pups use Dennis's run, bite and knocked-down frames; quills fly as his quill art; the severed tail and snapped quills drop to the floor.
- Hurtboxes for the body, jaw, quills, haunches and tail now sit where the new art draws them (normal and Alpha).
- tools/cut_rifthound_sheets.py cuts the sheets into art/rifthound/ + rifthound_frames.tres (same method as the Hexstalker cutter). The rig stays as the fallback without that folder.

## 0.76.0 (2026-12-22) - Hexstalker final art
- Dennis's ChatGPT Hexstalker sheets replace the code-drawn rig: 78 frames over 23 animations (idle, walk, right sweep, left chop, rail lunge with wind-ups, crest pulse, cloak, stagger, crest/scythe/plating break reactions, idle and walk with one or both scythes lost, stump swipe, death, trapped, captured). Moves step through their frames in time with the attack; idle and walk loop.
- Severed scythes and a broken crest shard drop to the floor as Dennis's loose-piece art.
- Hurtboxes for the body, crest, scythes, rear plating, neural cluster and hind legs now sit where the new art draws them (normal, Alpha and Mutated). Warning marker, decloak burst and break bursts follow the regions.
- tools/cut_hexstalker_sheets.py removes the white background, cuts the frames, evens out sheet sizes, lines frames up by the feet and writes art/hexstalker/ + hexstalker_frames.tres. The rig stays as the fallback without that folder.

## 0.75.0 (2026-12-22) - Story portraits
- Dennis's ChatGPT portraits for the story cast (Mara Voss, Jax Mercer, Dr Sera Kade, Nyx Calder, Lucien Vale, Marshal Rhea Strake, the Listener) and the hunter replace the code-drawn stand-ins in the dialogue box. The PLACEHOLDER tag shows only for a speaker without art.
- art/portraits/<id>.png are 240x264, cut from his 1254px masters with the same framing as his 120x132 versions, and drawn at half size with linear filtering so they stay sharp in big windows.
- The HUD vitals panel shows the hunter's helmet portrait (art/portraits/hunter-hud.png, 48x45).
## 0.74.0 (2026-12-22) - Original hunter back
- Dennis asked for the original hunter sprites again: the knight art (art/hunter/chibi/) is removed, so the hunter, HUD portrait and hub cast use the original code-drawn placeholder sheets, with the floating weapon sprite. The bigger size, outline and fight zoom from 0.71 stay.
- The code keeps its fallback: Art.hunter_chibi_sheet returns null without the art, and tools/draw_hunter_chibi.py stays in tools/, unused.

## 0.73.0 (2026-12-22) - Knight hunter
- New hunter look after Dennis's knight picture: a round blue helmet with a wide cyan visor and a white headphone ring, pink collar, light blue shoulder plates and boots, a yellow T on the chest and a glowing yellow sword. It replaces the old placeholder hunter (the hub cast keeps theirs). Front, side and back views with idle, walk, windup, strike, dodge and knocked-down frames.
- Gear changes the look: every helmet, upper body and lower body look has its own layer (5 helmets with crest, crystal, horns-and-fangs, hood or antennae; 8 upper bodies with their own colours, chest emblem and pauldron shape; 5 lower bodies), and the weapon is drawn in the hand: blade, twin razors, great sword, hammer, lance, rifle and bio-caster each have their own grip and swing pose, coloured from the weapon's icon. The old floating weapon sprite is hidden for this art; swing arcs, thrust lines and shots are unchanged.
- tools/draw_hunter_chibi.py draws the layer sheets into art/hunter/chibi/ (and preview images with --preview DIR); Art.hunter_chibi_sheet stacks them per gear set at runtime. The HUD portrait uses the new helmet.

## 0.72.0 (2026-12-22) - Unlock hints, next goal, first-hour polish
- Contract board: open contracts are listed first, then locked ones, then finished story missions. A locked contract shows TO UNLOCK with exactly what is missing (clear a contract, finish a story chapter or step, Hunter Rank, species research level), in place of the drop odds (Hunt.lock_reasons / Hunt.flag_text).
- Next goal: the story's next step is always on screen in the hub (a panel under the credits) and on the board under Hunter Rank (when no promotion is waiting).
- Results: reward rows worth only items no longer show "+0 cr".
- Board detail: more room under the bonuses line so the next heading doesn't touch it. Dev tour: also screenshots a locked contract (04b-board-locked).

## 0.71.0 (2026-12-22) - Easier-to-read fights
- Aliens stand out: every rig piece gets a glowing rim and glowing seams in the species' own colour (shaders/alien_glow.gdshader; aliens.json "glow" per species, variants use their aura). It pulses slowly, and faster and brighter when the alien is enraged; off while cloaked.
- Clear part hits: the part you strike lights up (a bright ring and glow), and glowing cracks spread across it as its durability drops (scripts/fx/part_mark.gd, on each part's hurtbox, so it works for all 18 species). Cracks vanish when the part breaks.
- Bigger hunter: the placeholder hunter (and the hub cast) is drawn 1.3x larger with a light outline (shaders/outline.gdshader). Visual only: collision, reach and hit spots are unchanged.
- Fight zoom: the camera eases in 15% while a revealed target is close and back out when the fight moves away (off with Reduce Motion). The apex phase push now stacks on top of it.

## 0.70.0 (2026-12-22) - Wet streets, pop-ups at the edges, real sound effects
- World look: floors are calmer (the placeholder floor lost its tile seams; puddle tiles are soft wet patches instead of stamped ovals), and a wet-street shader (shaders/wet_ground.gdshader) adds large darker, glossier wet patches with a slow sheen that break up the tile repeat (sheen off with Fewer Flashes). Glowing props and neon wall faces reflect in the wet ground as shimmering streaks (Mood.Reflection). The hub gets four plaza lamps, two more neon signs, a vending machine and two planters. tools/calm_tiles.py redraws the floor tiles.
- Pop-ups: event banners (TARGET SIGHTED, ENRAGED, FREE ROAM...) are smaller and sit under the target bar instead of over the fight; tips moved to a compact box at the bottom left; achievement and item toasts slide in at the bottom right instead of covering the objective and the Forge text.
- Sound: the synthesized beeps are replaced by 45 real samples (audio/sfx/, built by tools/build_sfx.py): swooshes, punch and armour-plate impacts, a bone-and-metal crunch for part breaks (new partBreak sound), creature roars, energy pulses, sci-fi UI clicks, an anvil for crafting and electronic win/lose stingers. Sounds with several files pick a different one each time, and combat sounds vary their pitch slightly. Sources: Oculus Audio Pack 01 (CC BY 4.0, credited), Kenney Impact Sounds (CC0), Wyzowl SFX Kit (CC0). The studio sting stays synthesized.

## 0.69.0 (2026-12-18) - Back to top-down 3/4 and the placeholder hunter
- Iso.FIELD and HubScene.ISO off: hub, hunts and free roam are top-down 3/4 again; hub layout restored from v0.60 (SpriteCook street tiles + props).
- Code-drawn hunter art (art/hunter/base, gear looks, grips, layers) removed; the original placeholder hunter is back. Drawing tools stay in tools/; iso code and iso art stay in the repo, unused.

## 0.68.0 (2026-12-12) - Armor looks: Dark Knight, Neon Hunter, Ronin Scout
- tools/draw_hunter_px.py writes the base look plus three armor looks to art/hunter/gear/<look>/ (same poses, frames and grips).
- art/hunter/gear_looks.json maps each armor piece to a look; each worn piece shows its look on its band (helmet, upper, lower), so mixed pieces mix cleanly. Guild starter gear keeps the base look.
- The mapping is a proposal for Dennis to review.

## 0.67.0 (2026-12-11) - Pixel-style hunter
Hunter redrawn in code in the style of Dennis's reference GIF (tools/draw_hunter_px.py): horned helmet with cyan visor slit, angular pauldrons, jagged tasset, small slate palette. Down/up/side facings; idle, idle break (weapon twirl after 6 s still), run, attack with anticipation + white smear frames, rifle aim, roll, hurt, pixel-dissolve death. Weapon held at exact grip points; attack frames follow attack timing.

## 0.66.1 (2026-12-11) - Original placeholder sprites back
Dennis asked to go back to the original coded placeholder hunter and Hexstalker; the v0.66 drawn art and the SpriteCook hunter sheets are removed (tools/draw_hunter.py and tools/draw_hexstalker.py kept, unused).

## 0.66.0 (2026-12-11) - Code-drawn hunter and Hexstalker
SpriteCook hunter sheets replaced by a code-drawn hunter (tools/draw_hunter.py): helmet with glowing visor, long coat with purple lining, cyan trims, neon rim light; front/back views; idle, walk, run, roll, hurt, down, heal and per-class attack motions (slash, smash, thrust, aim) with the weapon gripped every frame. Attack frames follow the attack's timing. Hexstalker rig redrawn in code (tools/draw_hexstalker.py) as dark biomech chitin with violet/magenta glowing seams at 2x detail.

## 0.65.2 (2026-12-11) - Smoother movement
Hunter drawn between physics ticks (smooth on 120/144 Hz screens), frame-rate independent camera follow, run cycle timed to his speed while moving (the walk cycle's feet slid).

## 0.65.1 (2026-12-11) - Even isometric movement
WASD/stick moves at the same on-screen speed in every direction (screen up/down was half as fast as left/right); rolls cover the same screen distance too.

## 0.65.0 (2026-12-11) - Weapon held in hand (Mono Blade trial)
Empty-hand slash motions (front/back) for the Mono Blade; the equipped weapon stays its own sprite and follows per-frame grip points (art/hunter/grips.json).

## 0.64.0 (2026-12-11) - Isometric hunter art
SpriteCook isometric hunter (design A): front/back idle, walk, run (also dodge), attack, hurt and death, mirrored for the left diagonals. tools/sc_import.py --iso imports it.

## 0.63.0 (2026-12-11) - Isometric hunts and free roam
- Hunts and free roam now use the isometric view (same as the hub). Gameplay stays on the flat grid; walls are raised blocks that turn see-through when they would hide the hunter; telegraphs project onto the floor.
- Aliens stand upright; their part hit spots follow where the parts are drawn (screen-up = behind the alien), with distances kept so part balance is unchanged.
- Damage numbers, warnings and area labels stay upright. Movement keys follow the screen.
- SpriteCook isometric hunter (design A) generated: base + idle, walk, run, attack, hurt, death (front and back); waiting on Dennis's upload.

## 0.62.0 (2026-12-11) - Isometric Nexus District with SpriteCook buildings (batch 2)
- Hub floor uses the SpriteCook isometric street diamonds; the guild plaza is sunken with the Hunter Hub emblem painted in it.
- Seven SpriteCook storefronts stand on the back walls: Hunter Guild (contracts), Supply Market, Deploy Gate, Bioforge, Augment Clinic, Locker, Xenobiology Institute. Each has a footprint and its use point in front of a face.
- A raised walkway on the east side with stairs: the hunter really climbs it (heights and ramps in maps.json elev; edges block).
- Pillars with neon signs, lamps, planters, crates and terminals re-placed for the new layout. tools/world_art_import.py imports batch 2 and lays out the hub.

## 0.61.0 (2026-12-11) - Isometric hub prototype
- Nexus District now draws in an isometric view (Dennis picked the isometric look from his concepts). Gameplay still runs on the flat grid: collision, pathing, ranges and saves are unchanged; only drawing changed (scripts/world/iso.gd).
- Walls are raised blocks (tall back buildings with neon strips, low front railings), the guild plaza is a sunken square with drop faces, shop signs sit on the building fronts. All code placeholders until SpriteCook isometric art.
- Movement keys follow the screen (up moves up the screen). Hunts and free roam are still top-down.

## 0.60.0 (2026-12-11) - Nexus District world art (SpriteCook batch 1)
- Hub floor is now the SpriteCook neon street tileset, drawn with a dual-grid autotile skin over the old tiles (collision and pathing unchanged). The guild plaza is a sunken square with cyan trim.
- New hub props: 5 street lamps, vending machine, 2 neon signs, 4 planters, 2 holo terminals, 2 crate stacks, all lit by the v0.59 light spill.
- tools/world_art_import.py imports SpriteCook tilesets and props into art/world/ and lays out the hub; a second tileset (nexus_slabs) is imported for later areas.
- Credits: World art line.

## 0.59.0 (2026-12-10) - Night lighting pass
- Mood (scripts/fx/mood.gd): floor tiles and prop bodies dimmed to night (hunter, aliens and telegraphs stay full bright), coloured light spill from every glowing prop (PointLight2D), a faint light on the hunter, puddles that catch the nearest neon colour with ripples (still with Fewer Flashes), and a screen vignette. Hub, hunts and free roam.
- First SpriteCook world-art test batch generated (Nexus District street tileset x2, 6 props) for Dennis to review.

## 0.58.0 (2026-12-10) - Concept look: Forge, HUD, Options
- Dennis set the UI kit concept (docs/ui-reference.jpg) as the reference look for the game.
- Forge rebuilt to the concept: FORGE / EQUIP / AUGMENT tabs, category sidebar (all, weapons, helmets, upper, lower, supplies), rows with icon, name and rarity, item header in a rarity frame, stat table with green / red change arrows, materials rows with have/need, CRAFT and EQUIP side by side, credits with medallion.
- Hunt HUD to the concept: portrait frame with HP / ST bars and numbers, target panel with medallion, health % and part chips, minimap titled with the area, item slots bottom centre (weapon ammo, medgels, traps).
- ITEM ACQUIRED toast for gathering and kit-style achievement toast.
- Options: checkboxes and SFX / MUSIC volume sliders (left / right adjusts).

## 0.57.0 (2026-12-10) - SpriteCook UI kit
- Interface art from Dennis's SpriteCook UI kit "Alien Hunter: Neon Nexus UI" (kit a3dd3179): every panel, button and HUD bar frame now uses its 9-slice parts (art/ui/, imported by tools/ui_kit_import.py, drawn by UIKit). Non-cyan panels keep the navy fill with the glowing edge tinted per accent; amber, magenta, lime and red buttons use the kit's own colour sets. Code-drawn fallback stays if art/ui is missing.
- Credits: Interface art, Dennis Yong, made with SpriteCook.

## 0.56.0 (2026-12-10) - Balance, difficulty and achievements
- Balance pass on Chapters 3-6 (tools/balance_pass.py, re-applied by tools/ch3_6.py): Alpha Ironmaw HP 3510 -> 3150 and damage x1.15 -> x1.03; Alpha Railreaper HP 4860 -> 4400 and damage x1.15 -> x1.02; apex weapons cost 12000 / 14000 / 15000 credits instead of 30000 / 35000 / 38000; Mawdrone and Neurotyrant completion pay +700. All proposals for playtest.
- Difficulty (Options > DIFFICULTY): Easy (HP x0.8, damage x0.65, slower wind-ups), Normal, Hard (HP x1.25, damage x1.35, faster wind-ups, +20% credits as its own results line). Set when a hunt starts. Drops never change.
- Achievements: 36 (27 fixed, one per chapter 1-6, three hidden endings). Unlock toast at the top right; Journal > ACHIEVEMENTS shows progress. Older saves earn past clears the first time they save (one summary toast). Save gains feats and achievements (no version bump).
- Story text review: every line checked to fit the dialogue box at normal and Large Text; Pit 2 renamed to the Gravemolt Pit to match the map; Sera now says the Alpha Rifthound also counts; new branch lines for keeping the manifest (Ch5) and for jamming the Chorus (Ch6).
- Tests: 539 checks (difficulty, feats, achievements, story text fit).

## 0.55.0 (2026-12-10) - Polish: release fixes, game feel, interface
Release fixes: huge aliens now plan wide paths around walls (clearance-aware A*) and re-path when stuck; fixed huge aliens becoming unhittable with their hurtboxes inside a top wall (they can always be struck at the legs), which is why the Alpha Mirebelcher hunt used to stall; light touch aim assist; Large Text option; the OFL font licenses ship with the game and show in Credits. Game feel: hit-stop and shake tuned per weapon class (hammer heaviest, caster lightest), impact sparks along the swing, a bigger part-break moment (ring, burst, white flash, 0.3 s slow motion), apex phase changes push the camera in toward the boss, gamepad rumble and phone vibration (Options > Vibration), thicker and stronger telegraphs and a bigger warning mark on huge aliens, and a red edge arrow when an off-screen target winds up. Interface: edge arrows to the next tracks in a hunter's first three hunts and to an off-screen target; Forge shows green/red stat changes for gear before crafting and equipping; key and gamepad remapping (Options > Controls); prompts and tips name the key, pad button or touch button of the device in use; hunts auto-pause when the app loses focus; Options in two columns. Autopilot cleared 12 of 12 hunts, including the Alpha Mirebelcher for the first time.

## 0.54.0 (2026-12-10) - Touch controls and release builds
Phones: on-screen touch controls appear after the first touch (or on any touchscreen) in the hub, free roam and hunts: a floating move stick on the left, ATK, DGE, USE, MED, SKL, TRP and pause buttons on the right, sending the same actions as keyboard and gamepad. They hide when a menu or dialogue is open; prompts and tips switch to touch wording; the screen locks to landscape. Taps and clicks now skip the splash, open the title menu and advance dialogue (before, only keys and buttons did). Release: export presets for Web (single-threaded, installable, offline), Windows, Linux, macOS and Android; app icon from the title key art. The Linux build cleared HX-017 on autopilot and the Web build was played by tap in a browser (title, new game, hub). Android needs the SDK and a keystore, not built yet.

## 0.53.0 (2026-12-10) - Original soundtrack
The game has music. Eight original cues composed in code (tools/compose.py) around one main theme in A minor: title (84 bpm), hub (92, laid-back keys), free roam (96, ambient arps and bells), hunt (108, tense ostinato with a sonar ping), fight (140, the theme at full speed) and apex (150, the theme in D minor with choir and toms) for Crown Wyrm-9, the Synapse Colossus and the Broodmother, plus win and fail stingers. Hunts start on the tracking music and switch to the fight music when the target is sighted. New Music autoload crossfades tracks; Options has a separate MUSIC volume (0 mutes it), saved between sessions. Credits updated.

## 0.52.0 (2026-12-10) - Studio branding: The Cybernetic Gorilla
Dennis's studio brand kit v1 is in. The game now opens on The Cybernetic Gorilla splash (the approved animation, 2.9 s, skippable with any input, synthesized sting that follows the game volume, a still frame under Reduce Motion or Fewer Flashes). The title shows "A Cybernetic Gorilla Game" with the emblem, and a new Credits screen lists the studio, contributors and license notices (Godot MIT text, OFL fonts). New option: Reduce Motion. The sound volume is now saved between sessions. The brand kit and full-size artwork are in branding/; CREDITS.md and THIRD_PARTY_NOTICES.md added. Credits roles and the copyright holder are placeholders for Dennis to confirm.

## 0.51.0 (2026-12-10) - Chapters 3 to 6, nine new species, twelve new variants
- Chapters 3 to 6 of the story, so the game now runs from the prologue to an ending. Chapter 3 The Iron Hunger (Gravemolt, an Alpha investigation for Sera), Chapter 4 Ghosts in the Machine (opens the full Ghost Rail line, the Chorus speaks, Railreaper), Chapter 5 Cargo of the Dead (Skygrave Port, Freighter Nine, Crown Wyrm-9), Chapter 6 The Cradle of Gods (Neurotyrant, Synapse Colossus, Broodmother). 47 new cutscenes, four new choices, story missions ST-301 to ST-601. All story text is a proposal for review.
- Three endings chosen at the end of Chapter 6: Containment, Controlled Research or Liberation. Each grants its flag, shows in the Journal and on the objective line, and keeps the board open for postgame hunts.
- Nine new species, huge like the rest: Gravemolt, Nullweaver, Railreaper, Mawdrone, Voidmanta, Crown Wyrm-9, Neurotyrant, Synapse Colossus and Broodmother, each with four breakable parts, a weak zone, five to eight moves and its own loot, research notes, exchange entries, a weapon and an armor piece. They run on one data-driven alien script (kit_alien.gd) with eleven move kinds: melee arcs, slams, charges that daze on walls, lobbed shots, tracking beams, magnet and gravity pulls, expanding rings, phase steps, bolt fans, homing drones and ground eruptions.
- Apex bosses fight in phases: Crown Wyrm-9 and the Synapse Colossus in three, the Broodmother in four. Each phase adds attacks and is announced with a banner. Apex replays CW-022 and BM-025 open after their chapters.
- Two new regions of six areas each: Skygrave Port (Cargo Customs, Docking Bays, Launch Control, Zero-G Freight Hall, Derelict Freighter, Wyrm Containment) and The Cradle (Security Checkpoint, Genetic Archive, Experiment Chambers, Neural Network, Containment Breach, Primordial Chamber), with hazards, gathering nodes, beacons and free roam.
- Twelve new variants: Alpha Voltshrike, Mirebelcher, Guttermaw, Ironmaw, Gravemolt, Railreaper, Mawdrone and Neurotyrant; Mutated Sporemother, Ashcrawler, Voidmanta and Neurotyrant. Alphas are bigger, tougher, hit harder and wind up faster; Mutated ones change their weaknesses and their direct hits carry a status. Each has its own contract, loot table and organ, and two new weapons use the organs.
- Hunter Rank promotions at HR 11, 16, 21 and 26. Legendary gear tier with the Apex Catalyst. New armor trait: pull resistance.
- Placeholder art for the new species, icons and weapons is drawn by tools/kit_art.py; any key can be replaced by a SpriteCook PNG in art/final/.
- 470 rule checks (new: every contract, table, recipe, rig and story step is checked, and a full story run reaches an ending). The autopilot cleared 24 of the 25 new contracts, the four story missions included; it gets stuck against a wall with the Alpha Mirebelcher (MB-A61), an autopilot limit rather than a game bug.

## 0.50.0 (2026-12-10) - Every system ported
- Hunts rebuilt around a list of targets, so the double threat DT-501 (Rifthound + Glasswraith) is playable, with each target's own outcome, loot pool and research.
- Arc and steam hazards cycle idle, warn and live, and hit both the hunter and the target (arc stuns it with diminishing returns, steam scalds it slow; damage x4 x the species' reaction).
- Gathering nodes in every region area, a field pack, and the Guild beacon to bank it. A successful hunt banks the pack; a failed one loses what is unbanked. Nodes refill after two expeditions.
- Free roam from the board or gate: explore an unlocked region with no target, gather, extract at the beacon. Hazards cannot down you there.
- Capture: Shock Traps and Gravity Snares (T), holds that shrink with each trap, the 25% health threshold, and containment (E). Traps are sold at the Supply Market and need the Chapter 2 licence.
- Mission modifiers on the board: Storm Grid, Frenzied Target, Lean Supplies, Rush Order, with their credit line on the results.
- Story: Chapters 0 to 2 with cutscenes (typed lines, code-drawn portraits, SKIP), one-time choices and faction standing. The story cast stands in the hub with markers; story missions ST-101 (Voltshrike) and ST-201 (Guttermaw) play their boss scene once.
- Six side quests from Jax, Sera and Nyx, counted by settled hunts, and a Journal (Esc in the hub).
- Augment Clinic (AUGMENT tab: install and remove, crafted augments go straight in) and the Xenobiology Institute SRC exchange.
- 29 new rule checks (213 in all). The autopilot cleared SM-013 by capture, DT-501, ST-101 and IM-015 with three modifiers on.

## 0.49.0 (2026-12-10) - Ironmaw and Ashcrawler
- Ironmaw is now huge (sizeScale 2.1). The Siege Shell halves body hits until broken, a charge into a wall dazes it for 1.8 s, and Shell Roll homes in. IM-015 is playable.
- Ashcrawler is now huge (sizeScale 3.2). Ember Claw and Cinder Spit set the hunter Burning, Ember Dash leaves a burning trail, Ash Veil teleports it to the hunter's flank and Slag Lash spins the tail. New part: Ember Claws (breaking them ends the claw swipe, reward table ac_claws_break). AC-016 is playable.
- Every single-target Guild contract from the web build is now playable in Godot.

## 0.48.0 (2026-12-10) - Guttermaw
- Guttermaw ported at the huge size (2.15x base, about 3x the hunter's height): grinder chomp, body slam,
  stunning bellow, gulp charge, and Burrow Strike that follows a moving hunter fast and a still one slowly.
  Breaking the jaw opens the gullet. GM-014 playable (the story fight ST-201 comes with the story slice).
- Wide bodies get a bigger area scale (up to 3x) so they still fit through 4-tile doors.

## 0.47.0 (2026-12-10) - Sporemother
- Sporemother ported at the huge size (1.9x base, about 3x the hunter's height): cap bite, tendril sweep,
  root spears that track then lock, spore burst, homing spore mines, veil step. Spore clouds keep you Spored
  (slow stamina). Breaking the veil exposes the Mycelial Heart. SM-013 playable. Its four parts plus the heart
  already cover every attack, so no new part.

## 0.46.0 (2026-12-10) - Mirebelcher
- Mirebelcher ported at the huge size (3x base): tongue lash, belly flop, acid spray (corrodes), bile
  mortar globs that leave acid puddles, shell roll. Breaking the shell exposes the soft gut. MB-011 playable.
- New part: Barbed Tongue, severable, ends the tongue lash (own loot: Bile Gland, 10% Mire Pearl).
- Hunter statuses wired for the new species: Corroded, Spored, Stunned and Burning, with resist gear and the
  status guard halving durations. The HUD shows active statuses under the HP panel.

## 0.45.0 (2026-12-10) - Voltshrike
- Voltshrike ported at the huge size (1.9x base, about 3x the hunter's height): hook beak, talon rake,
  arc bolt that tracks then locks, storm dive, lightning call circles, overcharge ring. Breaking the tail
  capacitor exposes the Charge Core weak zone. VS-006 (Guild repeat) is playable; the story fight ST-101
  comes with the story slice. Its four parts plus the core already cover every attack, so no new part.

## 0.44.0 (2026-12-10) - Glasswraith
- Glasswraith ported at the huge size (2.2x base, about 2.9x the hunter's height with its hover): refraction
  beam that tracks then locks, shard ring, shroud lash, glass blink, mirror decoys (no shadow; the Prism
  Visor greys them out). Mutated keeps Crystal Bloom nodes that halve its damage taken until shattered.
- New part on both Glasswraiths: Shard Halo, a ring of glass over its head. It rains shards on four marked
  spots around you (one right on you); breaking it ends the rain and scatters the shards (own loot: Wraith
  Glass x2, 10% Wraith Prism).
- Fix: an alien's lift (leaps, hover) was multiplied by its size twice; the Rifthound's pounce arc is now the
  intended height.
- Board: GW-004 and GW-M21 are playable.

## 0.43.0 (2026-12-10) - Rifthound and multi-area hunts
- Hunts now span the whole region: you start at the entrance and walk area to area through lit exits
  (each labelled with where it leads). Tracks sit in their own areas, the lair in another. Sealed
  shortcuts block until opened from the right side, and stay open (saved as flags).
- A target fighting you follows you through a door a moment later. A wounded target that retreats
  flees through the nearest exit and rests in the next area's den until you find it.
- This also fixes the Hexstalker variants (HX-A31, HX-M41), whose tracks and lair are in different areas.
- Rifthound ported at the huge size (3x base, so about 3x the hunter's height on average): bite, claw
  rake, marked-circle pounce, quill volley, shadow ambush when enraged, and the Riftling pack it calls in.
  Alpha keeps Double Pounce and the five-quill storm.
- New part on both Rifthounds: Barbed Tail. It sweeps the tail at a hunter standing behind it; severing
  it ends the sweep and drops the tail on the floor (own loot: Rift Sinew, 20% Rift Fang).
- Board: RF-002 and RF-A11 are playable, plus HX-A31 and HX-M41. Double threat and story missions come later.
- Not yet ported in the areas: hazard zones, gathering nodes and free roam (next slices).

## 0.42.0 (2026-12-09) - Huge aliens
- Every main alien now averages 3x the hunter's height. Each hunt rolls a size around that average:
  most land at 2.7x to 3.3x, about 1 in 25 is a runt (about 2.5x) and 1 in 20 a giant (3.7x to 4x).
  The roll comes from the hunt seed. The sighting banner and results show the size; the biggest and
  smallest of each species you bring down are kept in the save (`sizeRecords`), like crowns.
- Hexstalker: 1.45x base size (aliens.json `sizeScale`). All its moves, telegraphs, reach and the
  autopilot scale with size; walking speed grows with the square root of size.
- New breakable part on the Hexstalker: Hind Legs. Breaking them topples it for 2.6 s and slows it by 15%,
  with its own loot (Hex Chitin x2, 25% Razor Talon). HUD shows up to 6 parts.
- Big aliens get a wider arena (the map is doubled when the target is 1.3x its old size or more) and the
  camera pulls back to keep the whole body and its telegraphs on screen.

## 0.41.0 (2026-12-09) - Armor down to 3 slots
- Armor is now Helmet, Upper Body and Lower Body, plus the weapon (was head, chest, arms, waist, legs).
- Arms pieces merged into the same species' upper-body piece, waist pieces into its lower-body piece; stats
  added together so full sets keep the same defense and HP. Hex Gauntlets > Chitin Plate Rig, Hex Belt > Hex
  Greaves, Rift Bracers > Riftfang Coat, Rift Belt > Rift Runners, Glass Gauntlets > Veil Mantle, Veil Sash >
  Glass Greaves. Merged recipes cost the target's materials plus half of the removed piece's, and both credit costs.
- Ashweave Gauntlets became the Ashweave Coat (upper body, +10 HP, still blocks Burning).
- Save v17: arms and waist slots dropped; owned removed pieces are refunded at full crafting cost.
- `tools/armor3.py` made the data change; from here on the JSON in `data/` is the source of truth.

## 0.40.0 (2026-12-09) - Godot port, slice 1
- Ported to Godot 4.5 with the same systems as web v0.36.1: title, hub, contract board, HX-017 Hexstalker hunt
  with part breaking, results, forge, kiosk, saves (same save format, v16).
- Dennis's sprite art removed for now; code-drawn placeholders until SpriteCook art arrives. Title art kept.
- SpriteCook drop-in paths for the hunter and the Hexstalker (SpriteFrames) and per-image overrides.
- Shots stop at walls; aliens path around walls.
- Autopilot test and screenshot tour (`--bot-test`, `--tour=`).
