# ALIEN HUNTER — vertical slice v0.1

A pixel-art cyberpunk alien-hunting action RPG, built with **Phaser 3 + TypeScript + Vite** as the design package asks.
This first build covers milestones 0 to 5 at prototype quality: one hub, one district, one alien, crafting and saves.
All art is placeholder pixel art drawn in code (see "Art" below).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build into dist/
npm run preview    # serve dist/ on http://localhost:4173
npm test           # 25 unit tests for loot, hunts, crafting, saves
```

Browser smoke test (optional, needs Playwright):

```bash
npm i -D playwright && npx playwright install chromium
npm run build && npx vite preview --port 4173 &
npm run test:e2e   # walks title -> hub -> hunt -> results -> forge, saves screenshots
```

## Controls

| Action  | Keyboard            | Gamepad    | Touch          |
|---------|---------------------|------------|----------------|
| Move    | WASD / arrows       | Left stick | Left thumb pad |
| Attack  | J / Space (3-hit combo) | A      | ATK            |
| Dodge   | K / Shift           | B          | DGE            |
| Interact / inspect | E        | X          | USE            |
| Medgel  | Q                   | Y          | MED            |
| Pause   | Esc / P             | Start      | II             |

Touch controls switch on automatically on touch devices (Options lets you force them on or off).

## The loop

1. **Neon Core guild hub.** Walk to the contract board, the forge, or the supply kiosk. Talk to the hunters.
2. **Contract HX-017 "Ghost in the Rails".** Deploy to Ghost Rail with up to 3 medgels.
3. **Track.** Inspect two track signatures (claw marks and acid). The cloaked Hexstalker then ambushes you, or earlier if you walk into it.
4. **Hunt.** Read telegraphs and dodge through them:
   - red wedge filling up: scythe slash
   - lane with chevrons: rail lunge
   - converging magenta dashed ring: crest pulse
   - fading out (phase 2 only): it cloaks and flanks you
5. **Break parts.** The optical crest sits high on the head (attack it from above). The blade arm is in front.
   Breaking the crest disables its cloak and pulse. Severing the blade drops the arm and weakens its slash.
   Each part earns its reward roll at most once per hunt.
6. **Results.** Shows earned reward opportunities and the drops rolled for each. Rewards are rolled once when
   the hunt ends and saved unclaimed. Reloading cannot reroll them, and claiming twice adds nothing.
7. **Forge.** Craft Talon Edge, Chitin Plate Rig, Stalker Visor (sees cloaked aliens), the Hexstalker Phase Blade, or medgels.
   Gear changes your stats and how your hunter looks. Equip it in the Locker tab.
8. **Replay.** The contract stays open forever. After the first clear, the board's hunter notebook shows the exact drop odds.

You have 2 revives per hunt. A third incapacitation fails the contract: no rewards, and used medgels are gone.

## Drop odds (from the design package, not final balance)

| Opportunity | Drops |
|---|---|
| Completion | Hex Chitin 2–4 (always), Razor Talon 55%, Neural Core 3%, +300 cr |
| Crest broken | Optical Membrane 30%, Phase Lens 12%, +80 cr |
| Blade severed | Scythe Shard 2–3 (always), Pristine Scythe 7%, +120 cr |
| No incapacitations | Hex Chitin 1, +100 cr |

Rolls are independent and seeded per hunt (`hashString(huntId)`), with one RNG stream per opportunity.
The Phase Blade needs a 3% Neural Core and two 7% Pristine Scythes, so it is a long farm on purpose.
**Options → Dev: grant test materials** adds a pile of everything if you want to try crafting right away.

## Code layout

```
src/
  data/         items, aliens, contracts, reward tables, recipes, maps (pure data)
  systems/      pure TypeScript: rng, loot, hunt lifecycle, crafting, stats, alien part damage
  persistence/  versioned save format, migrations, storage adapter
  state/        the running game's save + options
  entities/     Hunter controller, Hexstalker AI, hit FX
  scenes/       Boot, Title, Options, Hub, HubHud, Board, Forge, Kiosk, Hunt, Hud, Pause, Results, Touch
  gfx/          pixel rasterizer, palette, code-drawn sprites (art/), texture registration
  input/        keyboard + gamepad + touch merged into one frame snapshot
  ui/           buttons, menus, panels, item icons
  audio/        synthesized placeholder sound hooks
tests/          Vitest unit tests; e2e/smoke.mjs browser test
scripts/        preview-art.ts renders all sprites to PNGs for review
```

## Rendering

The canvas is 960×540, exactly 2× the 480×270 logical view. World scenes use camera zoom 2, so sprites sit on
the 480×270 pixel grid with nearest-neighbour scaling. UI scenes draw at full 960×540 so text stays crisp.
Phaser's FIT mode letterboxes to any landscape screen. 16×16 tiles, hunter frames are 32×48, the Hexstalker is
about 150×118.

## Art

Every sprite is drawn in code by `src/gfx/pixel.ts` (a tiny pixel rasterizer) and `src/gfx/art/*`. Nothing is
cut from the concept board or title image, which the package marks as reference only.
`npm run art:preview -- <outDir>` writes sprite sheets to PNG. See `KNOWN_ISSUES.md` for the asset replacement checklist.
