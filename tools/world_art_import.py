#!/usr/bin/env python3
"""Imports SpriteCook world art (tilesets and props) into art/world/.

Usage: python3 -I tools/world_art_import.py <dir with the SpriteCook PNGs>

Tilesets are 16px dual-grid 15-piece atlases (4x4) and are copied as they are.
Props come out of SpriteCook at ~150-215px; they are shrunk to their in-game
height with a box filter and their alpha snapped, so edges stay crisp.
"""
import json, os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "art", "world")

# SpriteCook asset id prefix -> (key, in-game height in px; 0 = tileset)
ASSETS = {  # heights re-tuned after the first in-game look
    "bc47e427": ("nexus_street", 0),
    "54abcc51": ("nexus_slabs", 0),
    "198d9608": ("prop-lamp", 72),
    "23ad3780": ("prop-vending", 60),
    "3df428bc": ("prop-neon-sign", 58),
    "49a62671": ("prop-planter", 46),
    "ce9561e4": ("prop-terminal", 44),
    "cf16a0dd": ("prop-crates", 48),
}


def shrink(im: Image.Image, h: int) -> Image.Image:
    im = im.crop(im.getbbox())
    w = max(1, round(im.width * h / im.height))
    # Premultiply so transparent pixels don't bleed dark fringes.
    r, g, b, a = im.split()
    pre = Image.merge("RGBA", [Image.composite(c, Image.new("L", im.size, 0), a) for c in (r, g, b)] + [a])
    s = pre.resize((w, h), Image.LANCZOS)
    r, g, b, a = s.split()
    px = []
    for (cr, cg, cb, ca) in zip(r.getdata(), g.getdata(), b.getdata(), a.getdata()):
        if ca < 96:
            px.append((0, 0, 0, 0))
        else:
            k = 255.0 / ca
            px.append((min(255, int(cr * k)), min(255, int(cg * k)), min(255, int(cb * k)), 255))
    o = Image.new("RGBA", (w, h))
    o.putdata(px)
    return o


# Nexus District hub dressing (batch 1). Feet positions in px; bodies block movement.
HUB_SKIN = {"atlas": "nexus_street", "fill": [9], "sunken": [10]}  # floor is street; the plaza rug stays a sunken square
HUB_DECOR = [
    {"key": "prop-lamp", "x": 56, "y": 152, "glow": "#bfefff", "body": {"w": 6, "h": 4}},
    {"key": "prop-lamp", "x": 712, "y": 152, "glow": "#bfefff", "body": {"w": 6, "h": 4}},
    {"key": "prop-lamp", "x": 392, "y": 400, "glow": "#bfefff", "body": {"w": 6, "h": 4}},
    {"key": "prop-lamp", "x": 264, "y": 400, "glow": "#bfefff", "body": {"w": 6, "h": 4}},
    {"key": "prop-lamp", "x": 520, "y": 400, "glow": "#bfefff", "body": {"w": 6, "h": 4}},
    {"key": "prop-vending", "x": 300, "y": 86, "glow": "#ff4fd8", "body": {"w": 28, "h": 8}},
    {"key": "prop-neon-sign", "x": 34, "y": 74, "glow": "#ff4fd8", "body": {"w": 20, "h": 6}},
    {"key": "prop-neon-sign", "x": 736, "y": 74, "glow": "#ff4fd8", "body": {"w": 20, "h": 6}},
    {"key": "prop-planter", "x": 346, "y": 84, "body": {"w": 22, "h": 8}},
    {"key": "prop-planter", "x": 438, "y": 84, "body": {"w": 22, "h": 8}},
    {"key": "prop-planter", "x": 40, "y": 340, "body": {"w": 22, "h": 8}},
    {"key": "prop-planter", "x": 728, "y": 340, "body": {"w": 22, "h": 8}},
    {"key": "prop-terminal", "x": 664, "y": 402, "glow": "#3ff0ff", "body": {"w": 12, "h": 6}},
    {"key": "prop-terminal", "x": 108, "y": 402, "glow": "#3ff0ff", "body": {"w": 12, "h": 6}},
    {"key": "prop-crates", "x": 44, "y": 412, "body": {"w": 22, "h": 8}},
    {"key": "prop-crates", "x": 724, "y": 412, "body": {"w": 22, "h": 8}},
]


def layout_hub() -> None:
    path = os.path.join(ROOT, "data", "maps.json")
    maps = json.load(open(path))
    hub = maps["hub"]
    hub["skin"] = HUB_SKIN
    keep = [p for p in hub["props"] if p["key"] != "lamp" and not p["key"].startswith("prop-")]
    hub["props"] = keep + HUB_DECOR
    with open(path, "w") as fh:
        json.dump(maps, fh, indent=1)
    print("hub: skin", HUB_SKIN["atlas"], "+", len(HUB_DECOR), "props")


def main(src: str) -> None:
    os.makedirs(OUT, exist_ok=True)
    meta = {}
    for f in sorted(os.listdir(src)):
        pre = f[:8]
        if not f.endswith(".png") or pre not in ASSETS:
            continue
        key, h = ASSETS[pre]
        im = Image.open(os.path.join(src, f)).convert("RGBA")
        if h == 0:
            assert im.size == (64, 64), f"{f}: expected a 64x64 4x4 atlas"
            out = im
        else:
            out = shrink(im, h)
        out.save(os.path.join(OUT, key + ".png"))
        meta[key] = {"source": f[:-4], "size": list(out.size)}
        print(key, out.size)
    with open(os.path.join(OUT, "world_art.json"), "w") as fh:
        json.dump(meta, fh, indent=1, sort_keys=True)
    layout_hub()


if __name__ == "__main__":
    main(sys.argv[1])
