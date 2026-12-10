#!/usr/bin/env python3
"""Imports Dennis's SpriteCook UI kit ("Alien Hunter: Neon Nexus UI", kit a3dd3179) into art/ui/.
Usage: python3 tools/ui_kit_import.py "<unzipped>/SpriteCook/UI Kit"
The kit is drawn at about 2x the game's 960x540 canvas, so each part is scaled down to the size the
game uses, and 9-slice margins are written for the scaled image. "tint" parts are greyscale copies
that the game colours per accent (amber, magenta, lime, red). Writes art/ui/ui_kit.json."""
import json, os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "art", "ui")

# name in game: (kit element, target height in px or None for scale, scale, margin fraction of height, tint)
PARTS = {
    "panel":          ("large_empty_panel", None, 0.4, None, False, 24),
    "panel_tint":     ("large_empty_panel", None, 0.4, None, "border", 24),
    "panel_fill":     ("large_empty_panel", None, 0.4, None, "fill", 24),
    "btn_normal":     ("cyan_button_idle", 32, None, 0.32, False, None),
    "btn_hover":      ("cyan_button_bright", 32, None, 0.32, False, None),
    "btn_pressed":    ("cyan_button_glow", 32, None, 0.32, False, None),
    "btn_disabled":   ("cyan_button_disabled", 32, None, 0.32, False, None),
    "btn_amber":      ("orange_button_dim", 32, None, 0.32, False, None),
    "btn_amber_hi":   ("orange_button_bright_a", 32, None, 0.32, False, None),
    "btn_magenta":    ("magenta_button_dim_a", 32, None, 0.32, False, None),
    "btn_magenta_hi": ("magenta_button_bright_a", 32, None, 0.32, False, None),
    "btn_lime":       ("green_button_idle", 32, None, 0.32, False, None),
    "btn_lime_hi":    ("green_button_glow", 32, None, 0.32, False, None),
    "btn_red":        ("pink_button_idle", 32, None, 0.32, False, None),
    "btn_red_hi":     ("pink_button_dim", 32, None, 0.32, False, None),
    "bar_track":      ("blue_meter_track", 20, None, 0.3, False, None),
    "toast":          ("orange_message_panel", 64, None, 0.3, False, None),
    "slot":           ("cyan_square_frame", 40, None, 0.3, False, None),
    "row":            ("cyan_button_dim", 40, None, 0.3, False, None),
    "row_sel":        ("cyan_button_idle", 40, None, 0.3, False, None),
    "tab":            ("blue_tab_idle_a", 34, None, 0.42, False, None),
    "tab_active":     ("blue_tab_active", 34, None, 0.42, False, None),
    "chip":           ("cyan_button_dim", 18, None, 0.3, False, None),
    "chip_hot":       ("pink_button_idle", 18, None, 0.3, False, None),
    "frame_item":     ("cyan_square_frame", 64, None, 0.25, False, None),
    "frame_rare":     ("pink_square_frame", 64, None, 0.25, False, None),
    "frame_gold":     ("orange_square_frame", 64, None, 0.25, False, None),
    "medal_target":   ("pink_medallion", 44, None, 0.5, False, None),
    "medal_credit":   ("orange_medallion", 30, None, 0.5, False, None),
    "check_on":       ("cyan_checkbox_checked", 22, None, 0.3, False, None),
    "check_off":      ("cyan_checkbox_empty", 22, None, 0.3, False, None),
    "slider":         ("cyan_slider_handle", 18, None, 0.3, False, None),
    "toast_kit":      ("orange_message_panel", 60, None, 0.3, False, None),
    "dialog":         ("cyan_message_panel", 60, None, 0.3, False, None),
}


def split(im, part):
    """border: the glowing edge as white, faded by brightness, for tinting. fill: the panel with
    the edge painted over in its own dark navy, drawn under a tinted border."""
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            v = max(r, g, b)
            k = min(1.0, max(0.0, (v - 45) / 110.0))
            if part == "border":
                px[x, y] = (255, 255, 255, int(a * k))
            else:
                px[x, y] = (int(r + (6 - r) * k), int(g + (12 - g) * k), int(b + (28 - b) * k), a)
    return im


def main(src):
    os.makedirs(OUT, exist_ok=True)
    meta = {"source": "SpriteCook UI kit a3dd3179-a960-4d09-b189-edd460bf213c", "parts": {}}
    for name, (el, th, sc, mf, tint, mpx) in PARTS.items():
        im = Image.open(os.path.join(src, "elements", el + ".png")).convert("RGBA")
        s = sc if sc else th / im.height
        im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
        if tint:
            im = split(im, tint)
        im.save(os.path.join(OUT, name + ".png"))
        m = mpx if mpx else max(3, round(im.height * mf))
        meta["parts"][name] = {"element": el, "size": [im.width, im.height], "margin": m, "tint": bool(tint)}
    json.dump(meta, open(os.path.join(OUT, "ui_kit.json"), "w"), indent=1)
    print("imported", len(PARTS), "parts into art/ui")


if __name__ == "__main__":
    main(sys.argv[1])
