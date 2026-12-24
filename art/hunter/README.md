# Hunter art

## v0.78: Dennis's Gemini sheets
`python3 tools/cut_hunter_sheets.py <folder with 02-idle.png ... 14-attack-bio-caster.png>` rebuilds
`base/` and `layers.json` from the sheets (flat magenta background, rows FRONT/BACK/SIDE). Each weapon
class has its own attack with the weapon in hand: `<class>_windup_<dir>` and `<class>_<dir>`
(e.g. `mono_blade_windup_side`); the code-drawn weapon is hidden while these exist.
Armor sets (one full redraw per set, same frames) would go in `gear/<set>/` the same way.

## Older notes (SpriteCook)

The hunter is drawn in three layers: helmet, upper body and lower body. Each layer uses the art of the
piece equipped in that slot, so mixed sets look mixed (Monster Hunter style).

- `base/hunter_frames.tres`: the base outfit (design A). Used for any piece without its own art.
- `gear/<item_id>/hunter_frames.tres`: a full-body reskin of the base animations for one armor piece,
  e.g. `gear/chitin_plate/hunter_frames.tres`. Only that piece's band is shown. One reskin can serve a
  whole armor family: set `"art": "hex_set"` on each piece in data/items.json and use `gear/hex_set/`.
- `layers.json`: where the bands split, as fractions of the frame height from the top:
  `{"headBottom": 0.3, "upperBottom": 0.6}`. Tune it to the art.

Animation names (side faces right; the game mirrors it for left):
`idle_<dir>`, `walk_<dir>`, `attack_windup_<dir>`, `attack_<dir>`, `dodge_<dir>`, `hurt_<dir>`, `heal_<dir>`, `down`
with `<dir>` = `down`, `up`, `side`. Missing names fall back (attack_windup > attack frame 0, dodge > hurt, etc).

Every set must use the same animations, frame counts and frame size as the base, so the layers stay in step.
`tools/sc_import.py` builds these .tres files from SpriteCook sheets.

## Code-drawn looks (v0.68)

`tools/draw_hunter_px.py` draws the base look (`base/`) and the armor looks `gear/knight/`, `gear/neon/`,
`gear/ronin/`. `gear_looks.json` maps armor piece ids to a look folder (items.json `"art"` still wins).
