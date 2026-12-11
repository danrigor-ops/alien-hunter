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
    # Batch 2 (isometric). -1 = keep native pixels (drawn at 1/zoom so 1 art px = 1 screen px).
    "2a3d317d": ("iso-guild", -1),
    "7e246b9c": ("iso-bioforge", -1),
    "46ef2cd9": ("iso-market", -1),
    "4e50808a": ("iso-locker", -1),
    "e0151c3d": ("iso-clinic", -1),
    "d14f2fdc": ("iso-institute", -1),
    "d03084f9": ("iso-gate", -1),
    "95112d23": ("iso-wall", -1),
    "4dbc2eaf": ("iso-corner", -1),
    "412bfb28": ("iso-walkway", -1),
    "270211b7": ("iso-stairs", -1),
    "f509891f": ("iso-railing", -1),
    "a3b560ad": ("iso-pillar", -1),
    "b99d09cb": ("iso-emblem", -1),
    "68b6536c": ("iso_floor", -2),  # isometric-3x5-32 sheet of 15 loose 30x16 diamonds
}


def iso_floor_strip(im: Image.Image) -> Image.Image:
    """Packs the 15 diamonds of a SpriteCook isometric-3x5 sheet into one 30x16 strip."""
    a = im.getchannel("A")
    w, h = im.size
    cols = [x for x in range(w) if any(a.getpixel((x, y)) for y in range(h))]
    rows = [y for y in range(h) if any(a.getpixel((x, y)) for x in range(w))]

    def runs(ix):
        out, s0, p0 = [], ix[0], ix[0]
        for i in ix[1:]:
            if i != p0 + 1:
                out.append((s0, p0))
                s0 = i
            p0 = i
        out.append((s0, p0))
        return out

    cr, rr = runs(cols), runs(rows)
    tw, th = cr[0][1] - cr[0][0] + 1, rr[0][1] - rr[0][0] + 1
    strip = Image.new("RGBA", (tw * len(cr) * len(rr), th))
    i = 0
    for (y0, _) in rr:
        for (x0, _) in cr:
            strip.paste(im.crop((x0, y0, x0 + tw, y0 + th)), (i * tw, 0))
            i += 1
    return strip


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


# Batch 2: the isometric Nexus District. Buildings stand on the two back walls (north, west), each
# with a square footprint whose front corner is (x, y); their interaction point is in front of a face.
# Art is drawn at 1/1.6 so one art pixel is one screen pixel at the hub zoom.
S = 0.625
HUB_ISO_SKIN = {"atlas": "nexus_street", "fill": [9], "sunken": [10]}
BUILDINGS = [  # id, key, front x, front y, footprint, glow, side ("n" = north wall, "w" = west wall)
    ("board", "iso-guild", 150, 96, 62, "#3ff0ff", "n"),
    ("kiosk", "iso-market", 292, 100, 70, "#ff4fd8", "n"),
    ("gate", "iso-gate", 424, 94, 58, "#3ff0ff", "n"),
    ("forge", "iso-bioforge", 572, 97, 64, "#ff6a2a", "n"),
    ("clinic", "iso-clinic", 730, 100, 72, "#9dff5c", "n"),
    ("quarters", "iso-locker", 66, 206, 64, "#ffb03b", "w"),
    ("institute", "iso-institute", 70, 336, 70, "#b05cff", "w"),
]
# Raised walkway on the east side, stairs up from the plaza on its south edge (cells).
HUB_ELEV = [{"rect": [38, 12, 8, 6], "h": 30, "stairs": {"rect": [40, 18, 2, 2], "from": "s"}}]
HUB_ISO_DECOR = [
    {"key": "iso-emblem", "x": 384, "y": 232, "scale": S, "anchor": [0.5, 0.5], "ground": True, "light": 0.3},
    {"key": "iso-stairs", "x": 656, "y": 304, "scale": S * 0.62, "anchor": [0.5, 0.62], "light": 0.25},
    {"key": "iso-pillar", "x": 214, "y": 74, "scale": S, "glow": "#ff4fd8", "body": {"w": 10, "h": 8}},
    {"key": "iso-pillar", "x": 640, "y": 74, "scale": S, "glow": "#ff4fd8", "body": {"w": 10, "h": 8}},
    {"key": "iso-pillar", "x": 42, "y": 270, "scale": S, "glow": "#ff4fd8", "body": {"w": 10, "h": 8}},
    {"key": "prop-lamp", "x": 240, "y": 196, "glow": "#bfefff", "body": {"w": 6, "h": 4}},
    {"key": "prop-lamp", "x": 240, "y": 312, "glow": "#bfefff", "body": {"w": 6, "h": 4}},
    {"key": "prop-lamp", "x": 528, "y": 312, "glow": "#bfefff", "body": {"w": 6, "h": 4}},
    {"key": "prop-lamp", "x": 392, "y": 404, "glow": "#bfefff", "body": {"w": 6, "h": 4}},
    {"key": "prop-lamp", "x": 160, "y": 404, "glow": "#bfefff", "body": {"w": 6, "h": 4}},
    {"key": "prop-vending", "x": 340, "y": 84, "glow": "#ff4fd8", "body": {"w": 28, "h": 8}},
    {"key": "prop-planter", "x": 188, "y": 86, "body": {"w": 22, "h": 8}},
    {"key": "prop-planter", "x": 460, "y": 84, "body": {"w": 22, "h": 8}},
    {"key": "prop-planter", "x": 44, "y": 402, "body": {"w": 22, "h": 8}},
    {"key": "prop-neon-sign", "x": 612, "y": 80, "glow": "#ff4fd8", "body": {"w": 20, "h": 6}},
    {"key": "prop-terminal", "x": 690, "y": 224, "glow": "#3ff0ff", "body": {"w": 12, "h": 6}},
    {"key": "prop-crates", "x": 300, "y": 406, "body": {"w": 22, "h": 8}},
    {"key": "prop-crates", "x": 680, "y": 404, "body": {"w": 22, "h": 8}},
]


def layout_hub_iso() -> None:
    path = os.path.join(ROOT, "data", "maps.json")
    maps = json.load(open(path))
    hub = maps["hub"]
    hub["skin"] = HUB_ISO_SKIN
    hub["elev"] = HUB_ELEV
    props = []
    for (pid, key, x, y, foot, glow, side) in BUILDINGS:
        props.append({"key": key, "id": pid, "x": x, "y": y, "foot": foot, "scale": S, "glow": glow, "light": 0.3})
        pt = {"x": x - foot // 2, "y": y + 14} if side == "n" else {"x": x + 14, "y": y - foot // 2}
        hub["points"][pid] = pt
    hub["points"]["clerk"] = {"x": 172, "y": 112}
    hub["props"] = props + HUB_ISO_DECOR
    with open(path, "w") as fh:
        json.dump(maps, fh, indent=1)
    print("hub (iso): %d buildings + %d decor" % (len(BUILDINGS), len(HUB_ISO_DECOR)))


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
        elif h == -1:
            out = im.crop(im.getbbox())
        elif h == -2:
            out = iso_floor_strip(im)
        else:
            out = shrink(im, h)
        out.save(os.path.join(OUT, key + ".png"))
        meta[key] = {"source": f[:-4], "size": list(out.size)}
        print(key, out.size)
    with open(os.path.join(OUT, "world_art.json"), "w") as fh:
        json.dump(meta, fh, indent=1, sort_keys=True)
    layout_hub_iso()


if __name__ == "__main__":
    main(sys.argv[1])
