# Changelog

## 0.36.1 — Calmer hunter, Hexstalker strips (2026-10-25)

- **Hunter animation slowed:** the idle runs at roughly half its old speed (front 230 ms, side 260 ms per frame), and
  the walk and run are a little calmer. This is Dennis's feedback.
- **Hexstalker animation strips (Dennis):** 60 new frames and a loose-scythe piece. They are packed with the
  earlier 15 frames into one trimmed atlas (`hexstalker-atlas.png/json`).
  - **Idle and walk:** a 9-frame idle and a 9-frame walk.
  - **Right sweep:** two wind-up frames, then the arc swing.
  - **Left chop:** a wind-up, then a two-frame chop.
  - **Crest pulse and Neural Surge:** a crackling crest.
  - **Stump swipe:** a spin.
  - **Lunge:** three frames.
  - **Stagger:** two hurt frames.
  - **Breaks:**
    - Losing a scythe or the crest plays a reaction frame.
    - After one scythe is severed it stands on its one-armed pose.
    - With both severed it drips from both stumps.
  - **Death:** it staggers, collapses and lies where it fell.
  - **Severed scythe:** the piece that drops is now Dennis's drawn scythe.
  - **Unchanged:** cloak, plating broken, trapped and captured still use the earlier sheet's frames.

## 0.36.0 — Dennis's hunter (2026-10-25)

- **The player hunter is now Dennis's sprite.** It replaces the code-drawn hunter in hunts, free roam and the hub.
  117 frames were cut from his two sheets. Each sheet has one scale, the feet sit on one line, and the frames are
  shown at half size.
- **Animations:**
  - **Front and back:** an 11-frame idle and an 11-frame walk.
  - **Side:** a 7-frame idle and a 6-frame run.
  - **Melee:** a wind-up, then a strike with its energy arc. Each combo step uses a different strike.
  - **Ranged (Rail Rifle, Bio-Caster, snipe, cloud):** it crouches to aim, fires with a muzzle flash, then holds.
  - **Other:** the dodge roll (9 frames), the hit stagger, and the fall to lying when downed.
  - Attacks, rolls and hits always use the side view, facing the way you aim.
- **Gear accents** (Dennis's choice): the cyan glow is recoloured to the gear. This covers the visor, the armour
  lights, the slash arcs and the muzzle flash. A crafted helmet sets the colour by its visor; otherwise the chest
  trim does. The equipped weapon is still drawn in hand at rest. During actions it is hidden, because those frames
  show their own blade or pistol.
- The HUD portrait and the Forge preview use the new sprite.
- The hub NPCs keep their code-drawn look.
- No gameplay or save change.

## 0.35.3 — Hexstalker brought to life (2026-10-24)

- Motion in code on top of Dennis's frames, until more frames arrive:
  - **At rest:** a slow breathing bob and a slight sway. A violet crest glow pulses, brighter when enraged, and flares
    while it charges a crest pulse or Neural Surge.
  - **Walking:** it bounces on each step and leans into the walk.
  - **Wind-up:** it rears back and trembles, faster the closer it is to striking.
  - **Strike:** it snaps forward with a stretch, then settles.
  - **Lunge:** it leaves fading violet afterimages.
  - **Hit:** a quick flinch.
- No gameplay change.

## 0.35.2 — New Hexstalker sheet (2026-10-24)

- **Swapped in Dennis's second Hexstalker sheet.** The new mantis is lower and wider, with 15 labelled frames:
  - idle, plus two walk frames;
  - Right Scythe Sweep and Left Scythe Chop (the chop shows through its wind-up);
  - Rail Lunge, Crest Pulse (also used for Neural Surge and the enrage roar) and Refraction Cloak;
  - Crest Broken, Scythe Severed (right and left) and Plating Broken;
  - Trapped (electric), Captured and Defeated.
- Frames are shown at their drawn size (half scale), so there is no resampling.
- The first portrait is saved for the research screen later.

## 0.35.1 — Hexstalker final art (2026-10-24)

- **Dennis's Hexstalker art is in.** It replaces the code-drawn mantis. The sheet is cut into 14 frames (magenta keyed
  out), shown at half size so the detail survives. Final art, supplied by Dennis.
  - **Standing:** a two-frame idle and walk.
  - **Attacks:** both scythe attacks show the raise, then the swing. Also the lunge, the crest screech (crest pulse,
    Neural Surge and the enrage roar) and the cloak shimmer.
  - **Breaks:** each break plays its frame. After a scythe is severed it stands one-armed; with the plating broken
    it shows the exposed neural core.
  - **Other states:** trapped (shock), captured (sedated, cabled) and dead.
- Variants (Alpha, Mutated) use the new art with their tint and aura.
- The portrait frame is saved in `src/assets/hexstalker/` for later use. It is not shown anywhere yet.
- No gameplay or save change.

## 0.35.0 — Ch3.3 The Ashcrawler (2026-10-24)

- **New species: the Ashcrawler.** A medium Veilborn ash lizard from The Spill's smelters. Quick, low and very
  hot. Placeholder art, code-drawn. Numbers are proposals.
  - **Three parts:** Cinder Glands, Ash Vents and Slag Tail (can be severed). Breaking the vents bares its Ember
    Heart weak spot.
  - **Five moves:**
    - Ember Claw: a close swipe that sets you Burning.
    - Cinder Spit: three burning bolts in a fan, or five when enraged.
    - Ember Dash: a short line that tracks, then locks, and **leaves a burning trail for 3 seconds**.
    - Ash Veil: it vanishes in a puff of ash and comes out on your flank.
    - Slag Lash: the tail spins round it.
  - **Breaks:** the glands stop the spit, the vents stop the veil, and severing the tail stops the lash. The claw
    and the dash always remain.
  - Arc hurts it more (1.25). Heat barely does (0.5). Shock traps hold it. It breaks off once, near 40%.
- **Burning (new status).** You lose 3 HP every 0.8 seconds for 4 seconds, with no knockback. **A dodge roll puts
  it out at once.** The HUD shows BURNING. The Sporeveil Hood halves it.
- **Contract AC-016 "Ash on the Wind"**: tier 3, HR 8 recommended, repeatable, open after Chapter 2. You pick up
  its tracks in the Refinery Interior and the Toxic Reservoir. The lair is the Smelter Yard.
- **Gear:**
  - **Cinder Rail Rifle:** a Rail Rifle MK-III, attack 38. It upgrades the Wraithglass Rail Rifle and needs an
    Ember Heart.
  - **Ashweave Gauntlets:** arms, defense 16. **Fire cannot catch on you while you wear them.**
- **Materials:** Ash Scale, Cinder Gland, Vent Chimney, Slag Club, Ember Heart (rare), and Living Cinder Sac from
  a capture.
- Research notes (RL 1–5) and SRC exchange entries.
- No save change (still v16).

## 0.34.0 — Ch3.2 The Ironmaw (2026-10-24)

- **New species: the Ironmaw.** A large Broodkin siege beast that has grown scrap into its hide. It lives in The
  Spill's Magnet Crane Field. Placeholder art, code-drawn. Numbers are proposals.
  - **Armored.** While its Siege Shell holds, hits on its body do half damage, and a quarter while it is curled
    up. Hits on its parts do full damage. Cracking the shell drops the armor and exposes its Furnace Core.
  - **Four parts:** Scrap Mandibles, Ram Plate, Leg Armor and Siege Shell.
  - **Five moves:**
    - Mandible Crush: a close bite.
    - Quake Stomp: a ring round it.
    - Siege Charge: a long line that tracks, then locks. **If the charge ends in a wall, it is dazed for 1.8
      seconds.**
    - Shell Roll: it curls into a ball and homes on you, but turns slowly.
    - Scrap Spit: lobs scrap onto marked circles.
  - **Breaks:** the ram stops the charge, the leg armor stops the stomp, the mandibles stop the spit, and the shell
    stops the roll. The crush always remains.
  - Arc hurts it more (1.25), heat less (0.75). Gravity snares hold it. As a large species it breaks off twice,
    near 60% and 30%.
- **Contract IM-015 "Iron in the Yard"**: tier 4, HR 7 recommended, repeatable, open after Chapter 2. You pick
  up its tracks at the Scrap Entrance and the Smelter Yard.
- **Gear:**
  - **Siegebreaker:** an Impact Hammer, attack 46. It upgrades the Gutcrusher and needs a Furnace Core.
  - **Ironclad Carapace:** body armor, defense 42, +25 max HP. It is **heavy armor (new trait): hits still hurt,
    but no longer knock you back or break your combo.**
- **Materials:** Iron Hide, Mandible Shard, Ram Plate, Greave Bolt, Siege Shell, Furnace Core (rare), and Living
  Iron Marrow from a capture.
- Research notes (RL 1–5) and SRC exchange entries.
- No save change (still v16).

## 0.33.0 — Ch3.1 The Spill region (2026-10-24)

- **New region: The Spill**, the scrapyards and smelters east of the city. Chapter 3 starts here. All six areas are
  placeholder blockouts.
  - **Scrap Entrance:** the start area, with the Guild beacon and no hazards.
  - **Smelter Yard:** three slag vents that fire in turn.
  - **Refinery Interior:** a catwalk with burst steam lines.
  - **Toxic Reservoir:** a tailings pond with two catwalks, and a gas bloom on the bank.
  - **Magnet Crane Field:** crane magnets discharge **arc** into two marked bays.
  - **Gravemolt Pit:** a sunken quarry round a molten sump, where the Gravemolt will nest.
- The areas form a loop: Entrance → Smelter → Refinery → Pit → Crane Field → Reservoir → Entrance.
- **Conveyor shortcut** between the Smelter Yard and the Crane Field. It opens from the crane side.
- 17 gathering nodes.
- **Free roam opens once Chapter 2 is complete.** The board shows a third EXPLORE button. The free roam descriptions
  were shortened so all the regions fit on the page.
- No contracts yet. Ironmaw, Ashcrawler and Gravemolt come in the next slices.
- No save change (still v16).

## 0.32.0 — Ch2.5 Chapter 2: Beneath the Skin (2026-10-24)

- **Chapter 2 is playable.** It follows straight on from Chapter 1. All dialogue, names and motives are proposals.
  1. Commander Voss sends you to the Rust Warrens, where 41 residents are missing (MB-011).
  2. Jax finds a live Helix tag stapled into the Mirebelcher. Dr Kade wants one of these animals alive and gets you
     **certified for capture**.
  3. Capture the Sporemother or the Mirebelcher. Kade follows the tag signal down under the Abandoned Clinic.
  4. Nyx finds Site Kappa, a Helix test site that was never officially built. Aegis Directorate is coming to burn it.
     **Choice:** let Aegis seal it (Aegis +1, Free Circuit −1) or get Nyx inside first (Free Circuit +1, Aegis −1).
  5. Voss and Marshal Rhea Strake of Aegis (new on screen) brief the finale.
  6. **Story mission ST-201 "Beneath the Skin"**: the Guttermaw at the nest guarding Site Kappa. It plays once, with
     a boss scene on first sight. The closing scene points at The Spill (Chapter 3).
  - Lines in the finale briefing and closing scene change with your Site Kappa choice.
- **Capture now comes from the story,** not Hunter Rank 3. The board and kiosk say where it comes from.
- **GM-014 opens after the Chapter 2 finale,** like the Voltshrike contract after Chapter 1. It replaces the interim
  gate (clear MB-011 and SM-013).
- **Save v16.** Nothing is taken away. A save at Hunter Rank 3 or higher keeps capture. A save that already had GM-014
  open keeps it. A capture made before reaching that story step still counts.

## 0.31.0 — Ch2.4 The Guttermaw (2026-10-24)

- **New species: the Guttermaw.** A large Broodkin sewer maw nesting under the Rust Warrens. It hunts by
  vibration. Placeholder art, code-drawn. Numbers are proposals.
  - Four parts: Grinder Jaw, Bellow Sac, Digging Claws (sever) and Sump Hide. Breaking the jaw exposes the gullet
    weak spot.
  - Five moves: Grinder Chomp, Body Slam, Bellow (an expanding ring that stuns), Burrow Strike and Gulp Charge.
  - **Burrow.** It sinks and travels as a rubble mound, then erupts under you. It follows you fast while you run
    or roll, and only creeps toward the last place it felt you if you stand still. Underground it cannot be hit,
    trapped or hurt by hazards.
  - Breaking the jaw stops the charge, the sac stops the bellow, severing the claws stops the burrow, cracking the
    hide stops the slam.
  - Arc hurts it more (1.5), thermal less (0.75). Shock traps hold it. As a large species it breaks off twice, near
    60% and 30%.
- **Stunned (new status).** Caught by the Bellow, you cannot move or act for 1.2 seconds. The HUD shows STUNNED.
  The Sporeveil Hood halves it.
- **Contract GM-014 "The Floor Is Listening"** (tier 3, HR 6 recommended), repeatable. Interim gate: it opens once
  you have cleared both MB-011 and SM-013, until the Chapter 2 story arrives. The lair is the Guttermaw Nest.
- **Gear.** Gutcrusher (Impact Hammer, attack 40, upgrades the Guild hammer) and the Maw Hauberk (body, defense 30,
  +20 max HP, **a bellow cannot stun you**). Materials: Maw Hide, Grinder Tooth, Bellow Membrane, Digging Claw,
  Sump Plate, Maw Heart (rare), and Living Maw Gland from a capture.
- Research notes (RL 1–5) and SRC exchange entries.
- No save change (still v15).

## 0.30.0 — Ch2.3 The Sporemother (2026-10-24)

- **New species: the Sporemother.** A large Veilborn fungal brood-mother rooted in the Spore Nursery. Slow; the
  floor is the threat. Placeholder art, code-drawn. Numbers are proposals.
  - Four parts: Spore Crown, Brood Pods, Feeding Tendrils (sever) and Veil Membrane. Tearing the veil exposes the
    Mycelial Heart weak spot.
  - Six moves: Cap Bite, Tendril Sweep (a wide arc in front), Root Spears (a line that tracks, then turns white
    and locks), Spore Burst (a ring round it that leaves a cloud), Spore Mines (three drifting puffballs, four when
    enraged, that pop into clouds) and Veil Step (fades out and reappears on clear floor on your far side).
  - Breaking the crown stops the burst, the pods stop the mines, severing the tendrils stops the sweep, tearing
    the veil stops Veil Step.
  - Arc and steam both hurt it more (1.25). Gravity snares hold it. As a large species it breaks off twice, near
    55% and 25%.
- **Spored (new status).** Standing in spore clouds, or being caught by a burst or a mine, leaves you Spored for 5
  seconds: stamina recovers at about a third of its usual rate. Clouds last 4.5 seconds (longer when enraged).
  The HUD shows SPORED next to CORRODED.
- **Contract SM-013 "The Nursery Breathes"** (tier 3, HR 5 recommended), repeatable, opens after Chapter 1. Tracks
  in the Drainage Canal and Abandoned Clinic; the lair is the Spore Nursery.
- **Gear.** Broodbloom Caster (Bio-Caster MK-III, attack 38, upgrades the Mirebelch Caster and needs a Mycelial
  Heart) and the Sporeveil Hood (head, defense 14, **every status lasts half as long**). Materials: Spore Cap, Veil
  Spore, Brood Pod, Tendril Fiber, Mycelial Heart (rare), and Living Spore Colony from a capture.
- Research notes (RL 1–5) and SRC exchange entries.
- No save change (still v15).

## 0.29.0 — Ch2.2 The Mirebelcher (2026-10-24)

- **New species: the Mirebelcher.** A medium Broodkin sump bloater squatting in the Drainage Canal. Placeholder
  art, code-drawn. Numbers are proposals.
  - Three parts: Acid Sacs, Belch Throat and Rust Shell. Cracking the shell exposes the Soft Gut weak spot.
  - Five moves: Tongue Lash (a long, narrow reach), Belly Flop (a hop that lands in a ring round it), Acid
    Spray (a cone that aims, then holds), Bile Mortar (globs onto three marked circles, five when enraged) and
    Shell Roll (a line that tracks, then turns white and locks).
  - Bursting the sacs stops the spray, breaking the throat stops the mortar, cracking the shell stops the roll.
  - Takes extra damage from steam (thermal 1.5) and less from arc (0.75). Shock traps hold it. Retreats once,
    near 40%.
- **Corrosion (new status).** Acid Spray, mortar globs and the acid puddles they leave corrode you: you take a
  third more damage for 6 seconds. The HUD shows CORRODED with the time left, and you drip green. Puddles last
  5 seconds (7 when it is enraged) and also sting every second or so while you stand in them.
- **Contract MB-011 "Something in the Drains"** (tier 2, HR 4 recommended), repeatable, opens after Chapter 1.
  Tracks in the Lower Market and Residential Blocks; the lair is the Drainage Canal. All four mission modifiers.
- **Gear.** Mirebelch Caster (Bio-Caster MK-II, attack 32, upgrades the Salvage Bio-Caster) and Mire Waders
  (legs, defense 12, **acid cannot corrode you**). Materials: Mire Hide, Acid Sac, Bile Gland, Rust Shell Plate,
  Mire Pearl (rare), and Living Bile Culture from a capture.
- Research notes (RL 1–5) and SRC exchange entries for the new materials.
- No save change (still v15).

## 0.28.0 — Ch2.1 Rust Warrens region (2026-10-24)

First slice of the chapter-by-chapter content sweep Dennis chose.

- **New region: the Rust Warrens**, six connected areas under the old market: Lower Market, Drainage Canal and
  Spore Nursery along the top, Residential Blocks, Abandoned Clinic and Guttermaw Nest below, joined at both ends.
  Placeholder blockouts from the existing tile kit until region art arrives.
  - The Drainage Canal is a deep channel you can only cross on its two grate bridges.
  - A maintenance ladder links the canal and the clinic: a shortcut opened from the clinic side.
  - Hazards: sewer vents, spore vents, a burst heating main, a coolant leak and bile vents (steam). The Lower
    Market, where you arrive, has none.
  - 14 gathering nodes (scrap, copper, glowmoss, coolant) and a Guild beacon in the Lower Market.
- **Free roam** opens once Chapter 1 is complete. No contracts here yet: the Mirebelcher, Sporemother and
  Guttermaw come in the next three slices, then the Chapter 2 story.
- The board's FREE ROAM panel now gives each open region its own EXPLORE button.
- Area builder: `pits` (impassable water or sludge, bridged by grates).
- No save change (still v15).

## 0.27.0 — M12.3 Side quests, faction standing and the journal (2026-10-24)

- **Side quests.** Cast members with work for you show a cyan marker; amber still means the next story step, and
  the story always comes first. Talking plays the offer, which ends in ACCEPT or NOT NOW. NOT NOW leaves it on
  offer. Finished quests are announced when you return to the hub; hand them in to the giver for the reward.
  Six now, using the aliens and areas built so far; the spec's 12–18 fill in as regions arrive. Rewards and lines
  are proposals.
  - Jax: **Rooftop Pest Control** (two Rifthound hunts), **Clean Hunt** (a Hexstalker with no downs, HR2).
  - Dr Kade: **Glass Samples** (crack a Glasswraith prism, bring 4 Wraith Glass), **Live Specimen** (capture a
    Rifthound, HR3).
  - Nyx: **Signal Noise** (bring 4 Copper Coil from free roam), **Grid 7 Blackout** (break a Voltshrike capacitor,
    after Chapter 1).
  - Hunts count only after accepting and only on success; variants count for their base species, and both targets
    of a double threat count. Part objectives count when that part breaks. Deliveries read your stash and are
    taken at hand-in.
- **Faction standing.** Story choices and side quests move standing with the five factions (the relay choice:
  Guild +1, or Free Circuit +1 and Helix −1). The endings will read it.
- **Journal** (Esc in the hub → JOURNAL): current objective, every chapter's status, choices made, standing, and
  side quests with objective progress.
- **Save v15** adds side quests and standing. Older saves rebuild standing from choices already made.

## 0.26.0 — M12.2 Chapter 1 finale: the Voltshrike (2026-10-24)

- **New species: the Voltshrike.** A large Synthera storm raptor that nests on the Grid 7 transformers in Power
  Junction. Dennis chose to build it now as the Chapter 1 boss. Placeholder art, code-drawn. Numbers are proposals.
  - Four parts: Coil Crest, Storm Wings, Shock Talons (sever) and Tail Capacitor. Breaking the capacitor exposes
    the Charge Core weak spot.
  - Six moves: Hook Beak and Talon Rake up close, Arc Bolt (a tracking line that locks and turns white before it
    fires), Storm Dive (it rises and rakes a straight corridor), Lightning Call (strike circles round you) and
    Overcharge (a wide ring from the tail). Each part break disarms one: crest → Lightning Call, wings → Storm Dive,
    talons → Talon Rake, capacitor → Overcharge.
  - Resists arc hazards (x0.5) and steam scalds it (x1.25). Retreats once, near 45%. Gravity Snare can capture it.
  - Materials: Storm Plume, Coil Filament, Arc Talon, Capacitor Cell, Storm Heart (rare organ), Living Capacitor
    (capture only). Signature gear: Stormtalon Blade (Mono Blade MK-II) and Shrike Mantle (chest). Research notes and
    an SRC exchange catalogue like the other species.
- **Chapter 1 is playable start to finish.** After Nyx, Voss briefs the finale and the story mission **ST-101 City of
  Teeth** opens. The first sighting plays a boss scene (skippable). Winning plays the closing scene, introduces
  Lucien Vale of Helix Dominion and completes Chapter 1.
  - Story missions play once: ST-101 leaves the board when cleared and its results screen has no replay. It pays a
    one-time completion bonus; everything in it also drops from the repeatable contract.
  - The Guild then posts **VS-006 Storm over Grid 7**, repeatable, with all four mission modifiers and no scene.
- **Choices carry forward.** Voss's briefing and the closing scene each have a line that depends on who got the
  relay logs.
- No save migration (save v14).

## 0.25.0 — M12.1 Story system and the Chapter 1 opening (2026-10-24)

- **Story.** The campaign has started. A STORY panel under the credits shows the current chapter and what to do
  next. Chapter outline, factions and cast follow the package; every name, motive and line of dialogue is a
  proposal for Dennis to review.
  - **Prologue, Night Shift:** the Ghost Rail training contract (HX-017).
  - **Chapter 1, City of Teeth:** report to Commander Mara Voss, hunt the Rifthound (RF-002), take the gland
    residue to Dr Sera Kade, hunt the Glasswraith (GW-004), meet Nyx Calder of the Free Circuit. The finale (the
    Voltshrike) comes in M12.2.
  - Chapters 2–6 are listed with their region and boss, marked as not in this build until their regions and
    species exist.
- **Conversations:** portrait, name, title and faction, typed text. E / Space / tap shows the whole line, then the
  next. Esc or SKIP skips the rest of the conversation, but a choice always waits for an answer.
- **First choice:** who gets the relay logs, the Guild or the Free Circuit. Recorded once; later chapters will
  use it.
- **Hub cast:** Mara Voss now stands at the Guild desk (she was the unnamed clerk), with Jax Mercer by the gate,
  Dr Sera Kade by the Institute and Nyx Calder by the Quarters. An amber marker shows who has the next story step.
  They use reused hunter sprites, and the portraits are code-drawn placeholders.
- **Board:** the contract the story is waiting on is tagged STORY.
- **Earlier clears count.** A hunter who already cleared RF-002 or GW-004 does not hunt them again: those steps
  complete as soon as the story reaches them.
- **Save v14** adds story progress (steps done, scenes seen, choices). Older saves start at the prologue and
  catch up on their next hub visit. Nothing else changes.
- The interim capture (HR3) and variant gates stay until the chapters that replace them are playable.

## 0.24.0 — M11.4b Double threat (2026-10-24)

- **DT-501 Two in the Rain:** a Rifthound in Power Junction and a Glasswraith in the Corporate Observatory, in the
  same hunt. Both must go down. Opens once RF-002 and GW-004 are cleared, at Hunter Rank 4. Allows all four
  mission modifiers. Numbers are proposals.
  - Each target can be eliminated or captured on its own. The second target pays from its own exclusive carve or
    capture pool, so you can capture one and eliminate the other.
  - When one goes down the hunt carries on: a banner says where the other one is and the objective names it.
  - Fight them one at a time, or lead one into the other's area: an engaged target follows you through exits,
    and a second follower comes through a moment later.
  - Parts of both targets are bonuses. Research and SRC go to each species for its own parts and outcome.
- **Hunt engine:** the hunt now runs any number of targets (movement between areas, hits, traps, hazards, flight,
  containment). Single-target hunts behave as before.
- **HUD:** the target bar follows the nearest target in the fight and shows "(+1 MORE)" while another is still
  out; the minimap marks every target in the area.
- **Results:** both outcomes in the title, both species' research lines, parts of both targets, and the missed
  bonuses line now wraps.
- Traps share one diminishing count per hunt across both targets. No save migration (save v13).

## 0.23.0 — M11.4a Mission modifiers (2026-10-24)

- **Mission modifiers.** A new MODIFIERS button on the contract board opens a picker for the selected contract.
  Opt into any mix; each one makes the hunt harder and adds to the credit and HRXP payout on success. Item
  drops never change. Contracts control which modifiers they allow: every contract except the tutorial takes all four.
  All numbers are proposals.
  - **Storm Grid (+20%):** hazards cycle 40% faster and hit 50% harder, for you and the target.
  - **Frenzied Target (+25%):** the target moves 15% faster and hits 15% harder.
  - **Lean Supplies (+15%):** no medgels. Traps are still allowed.
  - **Rush Order (+20%):** 8 minute limit. The HUD counts down (red in the last minute) and the contract fails at zero.
- The board remembers your picks per contract until you close the game, so a retry keeps the same setup.
- Results show the bonus as its own "Modifiers +N%" line; HRXP shows it as its own line too. Failure pays no bonus.
- Board: FIELD NOTES and FREE ROAM moved down so they no longer overlap the fourth contract in the list.
- No save migration (save v13): modifiers live on the hunt and the unclaimed results.
- Double threat (two targets in one hunt) is the next slice.

## 0.22.0 — M11.3 Alpha and Mutated variants (2026-10-23)

- **Four variant hunts** on the board, one per agreed variant. All numbers are proposals.
  - **RF-A11 The Pack Leader (Alpha Rifthound):** 1350 HP. Double Pounce (lands, then leaps again on a 0.48 s
    warning), a five-quill storm, and three Riftlings when enraged. Breaking the haunches still stops the leaps.
  - **GW-M21 Crystal Garden (Mutated Glasswraith):** 1250 HP. New Crystal Bloom: three crystal nodes grow round
    the hunter. While any node stands it takes half damage ([SHIELDED] on the HUD). Nodes break to one or two hits
    and burst after about 4 s. Cracking the prism stops the bloom. Immune to thermal hazards.
  - **HX-A31 Twin Reaper (Alpha Hexstalker):** 2000 HP on the full Ghost Rail. Twin Reap (right sweep chains into
    the left chop; sever either scythe to break it), chained Rail Lunges, and it breaks off twice (60% and 30%).
  - **HX-M41 Static Mantis (Mutated Hexstalker):** 2200 HP. New Neural Surge: three shock rings roll outward one
    after another; roll through each ring. Breaking the rear plating ends the surge. Resists arc, weak to thermal.
- **Gates (interim):** Hunter Rank 5/7/9/11 plus research level 2/3/2/3 on the base species.
  The board says exactly what is missing. These stand in for the spec's chapter and Elite licence gates until M12.
- **Research and SRC:** variants share their base species' research. A successful variant hunt pays +2 SRC (Spec 02).
  The first sighting of each variant pays +40 RLXP once and opens its variant field notes.
- **Exchange:** two mutated specials, Mutated Neural Core and Mutated Heart Prism, at 16 SRC, RL 5, and only after
  that variant is discovered.
- **Loot:** each variant has its own completion and elimination tables with a variant material and a rare bonus
  (8 new materials, placeholder icons). Part tables and capture tables are the base species'.
- Variant art is a tint and aura on the base sprites: placeholder, not variant art.
- Fixed: settling a hunt dropped flags set by research (needed for variant discovery).
- No save migration (save v13): discovery uses save flags.

## 0.21.1 — Title screen art (2026-10-23)

- **Dennis's title art is in.** The title screen now uses Dennis's key art (hunter overlooking the city) and the
  "ALIEN HUNTER / NEON NEXUS" logo. These are final art supplied by Dennis, not placeholders.
  - Source files are stored as `src/assets/title/title-bg.jpg` (resized to 960x540) and `title-logo.png` (black
    background keyed to transparency). Both are inlined into the build, so the game is still one script.
  - The code-drawn hunter, weapon, glow and traffic were removed, since the art has its own. Rain stays on top.
  - PRESS START and the menu moved to the dark lower-left, clear of the hunter.
- The version line now says the in-game art is still placeholder. No save changes (save v13).

## 0.21.0 — M11.2 Environmental effects and part outcomes (2026-10-23)

- **Hazards hit the target too.** Live arc trenches and steam vents now hurt the target as well as the hunter, once
  per live pulse. They use Spec 01 elements: arc is Arc, steam is Thermal. Damage is the hazard's damage x4 x the
  species' reaction.
  - **Arc stuns:** 1.5 s, then half, then a quarter. From the fourth stun on it only deals damage, so it can't
    stun-lock.
  - **Thermal scalds:** the target moves at 60% speed for 3 s, scaled by its reaction.
  - **Reactions (proposals on the Spec 01 scale):** Hexstalker Arc 1.5 / Thermal 0.75, Rifthound 1.25 / 1.25,
    Glasswraith 1.25 / 0.5. Immunity (0) cancels damage and status for that element only.
  - A hazard kill counts as an elimination. Hazards never damage parts.
  - Field notes show a species' hazard reactions from research level 2. Results show hazard hits, damage and stuns.
- **Part outcomes** (Dennis's pick). Each part now ends a hunt as intact, damaged, critical, broken or severed.
  Results show this as a coloured table, and the outcome is stored with the hunt. No reward changes.
- No save format change: the new fields on settled hunts are optional.

## 0.20.0 — M11.1 Capture (2026-10-23)

- **Capture.** Bring a target to 25% health or less, catch it in a compatible trap, then stand beside it and
  contain it (E / USE) for 1.5 s. Getting hit or stepping away breaks containment. A target that dies while held
  counts as an elimination.
- **Traps.** There are two kinds: the Shock Trap holds Rifthounds and Hexstalkers, and the Gravity Snare holds
  Glasswraiths and Hexstalkers. Lay one with T (gamepad LB, touch TRP). It arms after 0.6 s and springs when the
  target steps in. Each later trap in the same hunt holds for less (100%, 60%, 35%), and the fourth fails.
  Hidden, revealing or fleeing targets slip past a trap. You can carry up to 2 of each kind, and laid traps are
  spent. Buy them at the Supply Market (150 and 180 credits) or craft them from gathered materials.
- **Separate reward pools.** A capture pays the capture pool instead of the elimination carve, never both. Part
  breaks earned before the capture still pay. New capture-only materials: Preserved Neural Tissue and Intact Optical
  Membrane (Hexstalker, Spec 02 values), Preserved Rift Marrow and Living Veil Strand. Capture gives +75 research
  XP instead of +60. Contracts can turn capture off (`allowCapture: false`); all three current contracts allow it.
- **Certification.** Capture opens at Hunter Rank 3. This stands in for Chapter 2 of the story, which will grant it
  in M12.
- The HUD shows traps left, marks the 25% capture line on the target bar and shows [TRAPPED]. Field notes list
  which traps hold each species.
- No save format change. The capture outcome is an optional field on settled hunts.

## 0.19.0 — M10.4 Ghost Rail network and Nexus District hub (2026-10-23). M10 complete

- **Nexus District hub.** The hub is now a plaza with the six facilities from the blueprint, each opening its own screen:
  - Hunter Guild board and the Ghost Rail gate: contracts and free roam.
  - Bioforge: craft.
  - Hunter Quarters: locker (equipment).
  - Augment Clinic: augments.
  - Supply Market: stash and supplies.
  - Xenobiology Institute: SRC exchange.
- **Ghost Rail line.** Six areas behind full access: Entry Station, Platform 09, Service Tunnel, Train Graveyard,
  Power Substation and the Alien Nest. They have gathering nodes, hazards and a Guild beacon. Free roam there stays
  locked until full Ghost Rail access, which Chapter 4 of the story (M12) will grant. Clearing the HX-017 training
  contract never unlocks it. The training sector stays a single contract-only area.
- Region-install caching is deferred to M14 (offline release). Every region ships in the one game bundle for now,
  so there is nothing to cache separately yet.
- No save format change: access uses the existing `region.ghost_rail.*` flags.

## 0.18.0 — M10.3 Shortcuts and hazards (2026-10-23)

- **Shortcuts.** Two sealed doors in Neon Core, each opened from the deeper side and open for good afterwards:
  - Maintenance hatch: Power Junction to Rainmarket Alley (skips Holo-Plaza).
  - Service lift: Corporate Observatory to Rooftop Gardens (skips the Skybridge).
  From the near side they show SEALED and cannot be walked through. Opening one saves a flag, so it stays open in
  hunts and free roam, after reloads too. A fleeing target cannot use a sealed shortcut.
- **Environmental hazards.** They run on the hunt clock, give an amber warning, then go live:
  - Power Junction: three live cable trenches that arc in turn.
  - Rooftop Gardens and Skybridge: steam vents.
  Damage goes through your armor's defense. On a hunt a hazard can down you. In free roam it can only take you
  down to 1 HP, since there is nothing to fail.
- The minimap marks hazard zones and sealed shortcuts in amber.
- No save format change: shortcuts are stored as flags.

## 0.17.0 — M10.2 Free roam and gathering (2026-10-23)

- **Free roam.** On the contract board, FREE ROAM then EXPLORE walks you into Neon Core with no contract and no
  target. It opens once HX-017 is cleared. Ghost Rail free roam waits for full access (Chapter 4).
- **Gathering.** 12 nodes across the six Neon Core areas give four new materials: Scrap Alloy, Copper Coil,
  Glowmoss and Coolant Gel (placeholder icons). Nodes work in free roam and during hunts.
- **Field pack (Spec 02).** What you gather rides in your pack, shown on the HUD, and only reaches your stash
  when banked:
  - at the Guild beacon in Rainmarket Alley, which in free roam also extracts you to the hub;
  - automatically when a hunt succeeds.
  Quitting free roam without extracting, or failing a hunt, loses the unbanked pack. The pause menu asks you to
  confirm first, and the hub and results screen say what was banked or lost.
- **No reset exploit.** A gathered node stays spent until two more expeditions (hunts or trips) have started.
  This is counted in the save, not by the clock, so leaving an area, abandoning, reloading or changing the system
  time never refills it.
- New recipe: **Field Medgel** (2 Glowmoss + 1 Coolant Gel = 2 medgels, no credits).
- Save format v13: adds an expedition count (starting from your past hunts) and the spent-node list.

## 0.16.0 — M10.1 Neon Core area network (2026-10-23)

- Neon Core is now six connected areas instead of one test arena: Rainmarket Alley, Holo-Plaza, Power Junction,
  Rooftop Gardens, Skybridge and Corporate Observatory. They form a loop, so you can go either way round.
  All six are placeholder blockouts built from the existing tiles until region art arrives.
- Walk into a lit doorway to move to the next area. The door shows where it leads.
- RF-002 and GW-004 hunts now span the region. Each starts in Rainmarket Alley, puts its two tracks in
  different areas and has the target denning further in (Rifthound in Power Junction, Glasswraith in the
  Corporate Observatory).
- The target keeps its HP, broken parts and rage across area changes.
  - If you leave while it is fighting you, it follows you through a moment later.
  - When it retreats, it runs for the exit farthest from you and rests in the next area's den. The banner and
    objective say where it went.
- A locked signature names the target's area when it is not in yours.
- HUD: the minimap redraws per area and shows exits; the timer line shows the area name.
- The HX-017 Ghost Rail training sector stays one closed area, as the spec asks.
- The content validator now checks every region: exits pair both ways and face each other, every area can be
  reached, and no point or doorway sits inside a wall. Contract tracks and lairs must sit on real points.

## 0.15.1 — List controls (2026-10-23)

- Forge CRAFT list: clicking or tapping a recipe now only selects it. Use the CRAFT button on the right to make
  it (it still asks you to confirm). Hovering the mouse no longer changes the selection.
- Contract board: clicking a contract only selects it. DEPLOY starts the hunt.
- All scrolling lists (Forge, board, kiosk): drag or swipe the list to scroll, larger arrows that page by a
  screen, and a scroll bar showing where you are. The mouse wheel still works.
- Keyboard and gamepad are unchanged: confirm on a recipe still asks to confirm, then crafts.

## 0.15.0 — M9.4 Board filters and craft wishlist (2026-10-22)

- **Craft wishlist.** In the Forge, press Q (or the WISHLIST button) on a recipe to add or remove it. Wished
  recipes carry a WISH tag. A unique item leaves the wishlist once you craft it.
- **Board filters.** The contract board has a filter button: ALL, AVAILABLE, WISHLIST (contracts whose target
  drops parts you still need) and PROMOTION (your pending promotion hunt). Contracts are tagged WISH and PROMO.
- The contract detail lists which wishlist parts drop there and how many you still need.
- Results say when the hunt's rewards make a wishlist recipe craftable.
- The contract list scrolls, ready for more contracts.
- Fix: a long zone line on the board no longer overlaps the briefing.
- Save format v12: adds an empty wishlist.

## 0.14.0 — M9.3 SRC exchange (2026-10-22)

- Species Research Credits (SRC), per the loot spec: +1 for each successful hunt of a species, and +1 more when
  you break every one of its parts. A failed hunt pays no SRC. SRC is per species and separate from research
  XP, which is never spent.
- New **EXCHANGE** tab at the Supply Kiosk. A species' SRC buys only that species' parts, gated by research
  level as in the spec:
  - RL 3: uncommon parts, 3 SRC each.
  - RL 4: rare components (Pristine Scythe, Phase Membrane), 8 SRC each.
  - RL 5: rare organs (Phase Lens, Pack Gland, Intact Wraith Prism) for 8 SRC, and the Neural Core for 20.
    No rare organ can be exchanged before RL 5.
- Results show the SRC earned.
- Fix: the kiosk's material list ran off the bottom of the screen. It now scrolls.
- Save format v11: each past clear credits 1 SRC to its species.

## 0.13.0 — M9.2 Species research (2026-10-22)

- Each species has a research level (RL) from 1 to 5, using the spec's thresholds (0/100/300/650/1100
  research XP). Research XP is per species, never spent, and separate from SRC, HRXP and credits.
- Research XP per hunt follows the spec: +15 for each track read, +25 for the first sighting (it stands in for
  the first scan until scanning exists), +20 for each part broken and +60 for an elimination. A failed hunt
  keeps what you learned but pays no elimination.
- Tracking: a hunt starts with the spec's tracking intel for your RL (0/15/35/55/75%), and each track you read
  adds 50%. At 100% the signature locks and the target's lair shows on the minimap. In the HX-017 tutorial
  that is when it drops in, so from RL 4 one track is enough. Tracks stay optional elsewhere.
- **Field notes** on the contract board show your RL, its XP bar, your starting tracking, and notes about the
  species that open up as RL rises (weak points, which part stops which attack, enrage and retreat).
- Results show the research XP earned and any level-up. The board shows your RL for each contract.
- Fix: the minimap drew over its own markers, hiding you, the tracks and the target. They show now.
- Save format v10: past clears credit 60 research XP each (elimination only). SRC is unchanged.

## 0.12.0 — M9.1 Hunter Rank (2026-10-22)

- Hunter Rank (HR) 1-30 with the spec curve: reaching HR n takes 100 x (n-1)^2 total HRXP.
- Every hunt pays HRXP: the contract (HX-017 80, RF-002 100, GW-004 120), +15 per part broken and +20
  for no incapacitations. A failed hunt still pays for the parts you broke. These amounts are proposals.
- Promotion assignments at HR 4, 7, 11, 16, 21, 26 and 30 hold your rank until you clear them. XP keeps
  banking, and it counts as soon as you clear the assignment.
  - HR 4, **Glass Ceiling**: clear GW-004 and break at least two parts.
  - HR 7, **Ghost Protocol**: clear HX-017 with all four parts broken and no incapacitations.
  - HR 11 and up arrive with later regions, so HR 11 is the cap for now.
- Contracts show a recommended HR. It is a recommendation, not a lock. The board shows your rank, your
  XP and any promotion, and marks the promotion contract. The hub shows HR with an XP bar. Results show
  the XP earned and any rank-up.
- Save format v9: hunts you had already cleared pay their contract XP once, so experienced hunters start
  ranked. Part and no-down bonuses are not back-paid.
- HR does not unlock anything yet. Higher-rank contracts and licenses come with later content.

## 0.11.0 — M8.5 Augments (2026-10-22)

- Three augment slots. Augments come in four categories: optic, motor, neural and bio. Any augment fits any
  slot, and each one can be installed once.
- Eight augments to start, two per category, crafted from Hexstalker, Rifthound and Glasswraith parts:
  - Optic: **Phase Optic** (see cloaked aliens) and **Prism Optic** (see through decoys). Either one frees
    your head slot for other armor.
  - Motor: **Sinew Servos** (move 8% faster) and **Talon Tendons** (dodges cost 20% less stamina).
  - Neural: **Reflex Link** (dodge invulnerability +0.06 s) and **Focus Core** (skills cost 20% less stamina).
  - Bio: **Pack Gland Graft** (medgels heal 30% more) and **Adrenal Culture** (stamina refills 20% faster).
- The Forge has a new **AUGMENT** tab to install and remove them. A freshly crafted augment goes straight
  into a free slot. The HUD shows the skill's actual stamina cost.
- Every save gets three empty slots (save format v8). Nothing else changes.
- All effect values are proposals. Augment icons are placeholder. The fourth slot (a Guild unlock) is not
  built yet.

## 0.10.0 — M8.4 Five armor slots (2026-10-22)

- Armor now has five slots: head, chest, arms, waist and legs. Each piece is drawn on the hunter, so
  mixing pieces from different sets shows on your sprite.
- Every save gets Guild Gloves, a Guild Belt and Guild Boots (save format v7). They add no defense, so the
  fights feel the same until you craft better.
- Each species now has a full five-piece set (11 new pieces): Hexstalker (Hex Gauntlets, Hex Tasset Belt,
  Hex Greaves), Rifthound (Riftfang Mask, Rift Bracers, Pack Belt, Rift Runners) and Glasswraith (Veil
  Mantle, Glass Gauntlets, Veil Sash, Glass Greaves). New arms, waist and legs pieces add 5-8 defense each,
  so a full set is a modest step up.
- The Forge lists scroll (keys, mouse wheel, or the arrows for touch), and the locker groups gear by slot.
  The craft list had grown past the bottom of the screen.
- Set bonuses are not in yet. All armor art is placeholder.

## 0.9.0 — M8.3 Rail Rifle and Bio-Caster (2026-10-22)

- The last two classes: all seven now work. Ranged weapons do less damage per second than melee
  (about 60-70%) in exchange for distance, and aim themselves at the target part nearest where you face.
  - **Rail Rifle**: a fast shot every 0.8 s, six rounds then a 1.4 s reload. Skill **Core Piercer**: plant,
    charge for 1.1 s, and fire a heavy shot that passes through decoys and Riftlings. Uses a round.
  - **Bio-Caster**: lobs a glob that bursts where it lands. Three charges that grow back one every 1.2 s.
    Skill **Overload**: a toxic cloud that keeps hitting whatever stays inside it.
- The HUD shows ammo or charges (also on touch).
- Every save gets a Salvage Rail Rifle and Salvage Bio-Caster (save format v6). New recipes: Wraithglass
  Rail Rifle (Glasswraith) and Guild Bio-Caster MK-II.
- Known: shots fly through walls for now. Rifle and caster art is placeholder.

## 0.8.1 — Great Sword, a seventh weapon class (2026-10-22)

- Added at Dennis's request; the plan is now seven classes, not six.
- **Great Sword**: three wide, heavy sweeps, the widest swing of any class. Slower than the Mono Blade,
  faster than the Hammer. Skill **Charged Cleave**: wind up for 0.7 s and release a huge cut (x4.5). While
  charging, hits only do half damage and cannot knock you out of it.
- Every save gets a Salvage Greatblade (save format v5). Guild Cleaver MK-II upgrade from Hexstalker scythe
  fragments and Rifthound hide.
- Damage numbers on the hunter now show the HP actually lost.
- Great sword art is placeholder.

## 0.8.0 — M8.2 Impact Hammer and Mag Lance (2026-10-22)

- Two more weapon classes (four of six now):
  - **Impact Hammer**: two slow, heavy blows (0.85 s and 1.35 s), part damage x1.25. Skill **Seismic Break**:
    plant your feet and slam the ground, hitting everything round you, including parts behind you.
  - **Mag Lance**: three long, narrow thrusts with the longest reach. Skill **Magnetic Thrust**: raise a guard,
    then lunge. A hit blocked from the front fires the lunge at once and makes it hit much harder. The guard
    does not cover your back.
- Every save gets a Salvage Breaker and a Salvage Lance (save format v4; only if you have none of that class).
- Guild-engineered MK-II upgrades for both, built from common Hexstalker, Rifthound and Glasswraith parts.
- Hammer and lance art is placeholder.

## 0.7.0 — M8.1 weapon classes: Mono Blade and Twin Razors (2026-10-22)

- Weapons now belong to a class that sets their moves. The first two of six:
  - **Mono Blade** (all existing blades): the same three-hit combo as before, plus a new skill,
    **Phase Counter**. Raise your guard just before a hit lands to block it and strike back for x2.4.
  - **Twin Razors** (new): four quick, short-reach cuts, about the same damage per second; a roll can
    cancel any swing. Skill **Predator Rush**: a dash that cuts three times, briefly untouchable.
- New SKILL button: L or V on keyboard, RB on a gamepad, SKL on touch. The HUD shows the skill and its
  stamina cost.
- Every save gets a free pair of Salvage Razors (save format v3; nothing else changes, nothing is equipped
  for you). New Rifthound recipe: Riftfang Razors (Twin Razors T2).
- The Forge locker shows each weapon's class and skill.
- Riftlings now show damage numbers when hit.
- Razor art is placeholder.

## 0.6.0 — M7.3 M7 wrap-up (2026-10-22)

- The Rifthound now hunts as a pack: when it enrages it howls and two Riftlings run in from the sides.
  Riftlings are small (60 HP), wind up a short bite (red circle) and drop nothing. They scatter when the
  Rifthound dies, and keep harassing you while it retreats.
- The Hexstalker now runs on the same shared alien code as the new species. Its moves, numbers and
  timings are unchanged. One small fix came with it: with the Stalker Visor, a cloaked Hexstalker keeps its
  magenta outline after being hit.
- Placeholder art for the Riftling.

## 0.5.0 — M7.2 Rifthound and Glasswraith (2026-10-22)

- Two new species on a new Rainmarket arena (Neon Core), unlocked once the Hexstalker tutorial is cleared:
  - RF-002 "Teeth in the Rainmarket": Rifthound (Broodkin, Tier 1). Breakable jaw, quills and haunches; bite,
    claw, pounce with a landing marker, quill volley and an ambush lunge. One retreat at 35%.
  - GW-004 "Glass in the Rain": Glasswraith (Veilborn, Tier 2). Floats at range. Breakable heart prism, mirror
    fins and veil shroud; tracking beam that locks late, shard ring, lash, blink and mirror decoys. Decoys cast
    no shadow; the new Prism Visor greys them out. Breaking the prism ends its decoys.
- New gear: Riftfang Coat (body) and Prism Visor (head), plus ten new materials and drop tables.
- Shared alien framework so later species reuse parts, retreat and telegraph code.
- Fix: the hunt HUD could crash on a second hunt in the same session (stale part labels).
- All new art is placeholder until approved sprites are uploaded.

## 0.4.0 — M7.1 Hexstalker to spec (2026-10-22)

- Anatomy per Spec 01: optical crest (180), right scythe (240), left scythe (240), rear plating (300).
  Each scythe has its own attack (wide right sweep, longer narrow left chop); severing one removes only that
  attack, severing both leaves the stump swipe. Breaking the plating exposes a neural cluster that takes x1.5 damage.
- Damage uses the Spec 01 formula (attack x move x zone x 100/(100+defense)), rounded once. Armor values were
  rescaled to the new formula so gear protects about as much as before.
- Limited retreat: below 40% HP it breaks off once to a cover point, rests at most 20 s (or until found),
  then comes back. It never retreats twice.
- Drops per Spec 02 (approved): guaranteed fragments on every part break plus tagged bonus rolls, a new
  elimination carve, three new materials (Optical Fragment, Reinforced Chitin, Phase Membrane).
- New T3 Phase Blade recipe: upgrades the Talon Edge (MK-II Mono Blade), no Neural Core, 6000 credits.
  The old recipe stays as "Phase Blade (old formula)". New Hexplate Rig body armor.
- Defense values: Cyan Visor 5, Stalker Visor 15, Chitin Plate 25, Hexplate Rig 40.
- Old unclaimed results keep their old tables and still pay out once.
- Notebook shows guaranteed drops and "+N%" bonus rolls; HUD shows four parts in a 2x2 grid.

## 0.3.0 — foundation for Milestones 7–14 (2026-10-22)

No visible gameplay change. Groundwork the expansion needs:

- Save format v2. Old saves upgrade automatically and keep every item, credit, clear and unclaimed reward;
  a copy of the old save is kept once as a backup. Adds save ID, revision counter, Hunter Rank and species
  research fields (empty for now) and a reward ledger so a hunt can never pay out twice.
- Ghost Rail access flags: training access for everyone; the Hexstalker tutorial counts as done after a clear.
- Combat now runs in fixed 60 Hz steps, so 30 FPS and 60 FPS screens play the same.
- Damage spread and Hexstalker move choice are seeded per hunt.
- Content check: a test fails if any item, recipe, reward table, part, move or contract ID is broken.
- `IMPLEMENTATION_LEDGER.md` tracks the status of every feature.

## 0.2.1 — accessibility options (2026-10-21)

- Options → Fewer flashes: turns off full-screen flashes (hits, breaks, crafting) and the title logo flicker.
- Options → Large text: bigger hunt tips, objective, banners and hub dialogue.
- Hunt tips box moved left so it never covers the objective text.

## 0.2.0 — polish pass, milestone 6 part 1 (2026-10-21)

- Synthesized music for the title, guild, tracking and the fight.
- One-time hunt tips for the first two clears (movement, combat, telegraphs, part breaking, medgels).
  Options → Hunt tips turns them off.
- Touch aim assist: on touch controls, swings snap toward the nearest Hexstalker hit region within reach.
- Hexstalker HP 1000 → 1400 for a longer fight.

## 0.1.1 (2026-10-21)

- Fix: on phones in landscape the bottom of the game was cut off. The game area now sits inside the
  screen's safe areas instead of being padded, and refits when the browser toolbar shows or hides.

## 0.1.0 — first vertical slice (2026-10-21)

Covers roadmap milestones 0–5 at prototype quality in one pass.

- **M0 skeleton:** Vite + Phaser 3 + TypeScript, 480×270 logical view on a 960×540 canvas, FIT letterboxing,
  title screen with New Game / Continue / Options, crisp UI text with pixel fonts.
- **M1 controller and district:** 8-way hunter movement, tile collisions, follow camera with look-ahead,
  Ghost Rail map (twin rail tracks, platforms, pillars, abandoned train), keyboard, gamepad and touch controls.
- **M2 alien battle:** Hexstalker state machine (hidden → reveal → pursue → telegraph → strike → recover,
  plus stagger and an enraged phase below 50% HP). Scythe slash, rail lunge, crest pulse and cloak-flank moves
  with distinct telegraph shapes. Hunter 3-hit combo with input buffering, stamina dodge with i-frames, medgels,
  hit flash, hit-stop, damage numbers, screen shake. Two revives, then failure.
- **M3 part breaking:** separate crest and blade hit regions with their own HP. Crest break disables cloak and
  pulse; blade sever drops the arm and swaps the slash for a weaker swipe. Breaks register once per hunt.
- **M4 contracts and rewards:** guild hub, contract board, seeded per-hunt reward opportunities, results screen,
  unclaimed-reward persistence, idempotent claiming, unlimited replay, best time and clear records, drop odds
  revealed in the notebook after the first clear. Track inspection gates the ambush.
- **M5 crafting:** forge with five recipes, missing-material display and confirm step, locker with stat
  comparison, gear that changes the hunter's look (helmet, armour, weapon), supply kiosk to buy medgels and sell
  materials, versioned localStorage saves with migration and corrupt-save backup.
- Tests: 25 Vitest unit tests (all the package's mandatory cases) and a Playwright smoke test.
