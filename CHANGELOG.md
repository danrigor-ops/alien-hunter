# Changelog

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
