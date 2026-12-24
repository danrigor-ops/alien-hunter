#!/usr/bin/env python3
"""Cuts Dennis's ChatGPT Rifthound sheets (v0.77) into game frames.

Usage: python3 tools/cut_rifthound_sheets.py <folder with 02-idle.png ... 18-loose-pieces.png>

Same method as tools/cut_hexstalker_sheets.py (white removed, frames found as connected shapes,
each frame lined up by its feet). It writes:
  art/rifthound/<anim>_<n>.png        frames on a shared canvas, feet at ANCHOR
  art/rifthound/pup_<anim>_<n>.png    Riftling pup frames on a small canvas, feet at PUP_ANCHOR
  art/rifthound/rf-tail-severed.png, rf-quill-final.png, rf-quill-shards.png   loose pieces
  art/rifthound/rifthound_frames.tres  SpriteFrames that Rifthound loads (FINAL_FRAMES)
"""
import os, sys, json
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cut_hexstalker_sheets import cut_sheet  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "art", "rifthound")
RES = "res://art/rifthound/"
# Stored size = source px x BASE x sheet factor. ChatGPT drew the 4- and 8-frame sheets smaller
# than the 6-frame ones; the factors bring every sheet to the idle sheet's size.
BASE = 0.85
CANVAS = (500, 400)
ANCHOR = (250, 388)
PUP_BASE = 0.42
PUP_CANVAS = (160, 120)
PUP_ANCHOR = (80, 112)
SHEETS = {
    "02-idle": (6, 2, 1.0, [("idle", [0, 1, 2, 3, 4, 5])]),
    "03-walk": (8, 2, 1.3, [("walk", [0, 1, 2, 3, 4, 5, 6, 7])]),
    "04-snap-bite": (6, 2, 1.0, [("bite_windup", [0, 1]), ("bite", [2, 3, 4, 5])]),
    "05-claw-rake": (6, 2, 1.0, [("claw_windup", [0, 1]), ("claw", [2, 3, 4, 5])]),
    "06-pounce": (6, 2, 1.0, [("pounce_windup", [0, 1]), ("pounce", [2, 3, 4, 5])]),
    "07-quill-volley": (4, 1, 1.28, [("quill_windup", [0, 1]), ("quill", [2, 3])]),
    "08-tail-sweep": (6, 2, 1.0, [("tail_windup", [0, 1]), ("tail", [2, 3, 4, 5])]),
    "09-howl": (4, 1, 1.22, [("howl", [0, 1, 2, 3])]),
    "10-stagger": (4, 1, 1.05, [("stagger", [0, 1, 2, 3])]),
    "11-part-breaks": (8, 2, 1.18, [("react_jaw", [0, 1]), ("react_quills", [2, 3]),
        ("react_haunch", [4, 5]), ("react_tail", [6, 7])]),
    "12-tail-lost": (8, 2, 1.12, [("tail_lost", [0, 1, 2, 3]), ("tail_lost_walk", [4, 5, 6, 7])]),
    "13-quills-broken": (8, 2, 1.18, [("quills_lost", [0, 1, 2, 3]), ("quills_lost_walk", [4, 5, 6, 7])]),
    "14-tail-and-quills-lost": (8, 2, 1.08, [("both_lost", [0, 1, 2, 3]), ("both_lost_walk", [4, 5, 6, 7])]),
    "15-death": (6, 2, 1.0, [("death", [0, 1, 2, 3, 4, 5])]),
    "16-trapped-captured": (6, 2, 1.0, [("trapped", [0, 1, 2, 3]), ("captured", [4, 5])]),
}
SPEED = {"idle": (6, True), "walk": (11, True), "tail_lost": (6, True), "tail_lost_walk": (11, True),
    "quills_lost": (6, True), "quills_lost_walk": (11, True), "both_lost": (6, True), "both_lost_walk": (11, True),
    "howl": (5, False), "stagger": (8, False), "react_jaw": (5, False), "react_quills": (5, False),
    "react_haunch": (5, False), "react_tail": (5, False), "death": (7, False), "trapped": (8, True),
    "captured": (1.5, True)}
PUP = ("17-riftling", 8, [("run", [0, 1, 2, 3]), ("bite", [4, 5]), ("down", [6, 7])])
# Loose pieces: severed tail, a flying quill, snapped quills. Drawn about 2x too big on their sheet.
PIECES = (["rf-tail-severed", "rf-quill-final", "rf-quill-shards"], [0.4, 0.2, 0.4])


def place(img, cx, foot_y, k, canvas, anchor):
    w, h = img.size
    img = img.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
    c = Image.new("RGBA", canvas, (0, 0, 0, 0))
    ox = round(anchor[0] - cx * k)
    oy = round(anchor[1] - foot_y * k)
    if ox < 0 or oy < 0 or ox + img.width > canvas[0] or oy + img.height > canvas[1]:
        print(f"  warn: frame {img.size} at {ox},{oy} clipped by canvas {canvas}")
    c.alpha_composite(img, (max(0, ox), max(0, oy)), (max(0, -ox), max(0, -oy)))
    return c


def write_tres(anims):
    files = []
    for name, n in anims:
        files += [f"{name}_{i}" for i in range(n)]
    lines = [f'[gd_resource type="SpriteFrames" load_steps={len(files) + 1} format=3]', ""]
    for i, f in enumerate(files):
        lines.append(f'[ext_resource type="Texture2D" path="{RES}{f}.png" id="{i + 1}"]')
    lines += ["", "[resource]", "animations = ["]
    entries, idx = [], 1
    for name, n in anims:
        fps, loop = SPEED.get(name, (10, False))
        fr = ", ".join('{\n"duration": 1.0,\n"texture": ExtResource("%d")\n}' % (idx + i) for i in range(n))
        idx += n
        entries.append('{\n"frames": [%s],\n"loop": %s,\n"name": &"%s",\n"speed": %s\n}' % (fr, "true" if loop else "false", name, float(fps)))
    lines.append(", ".join(entries) + "]")
    open(os.path.join(OUT, "rifthound_frames.tres"), "w").write("\n".join(lines) + "\n")


def main(src):
    os.makedirs(OUT, exist_ok=True)
    anims = []
    for sheet, (count, rows, factor, split) in SHEETS.items():
        frames = cut_sheet(os.path.join(src, sheet + ".png"), count, rows)
        for name, ids in split:
            for j, fi in enumerate(ids):
                img, cx, fy = frames[fi]
                place(img, cx, fy, BASE * factor, CANVAS, ANCHOR).save(os.path.join(OUT, f"{name}_{j}.png"))
            anims.append((name, len(ids)))
        print(sheet, "->", ", ".join(f"{n} x{len(i)}" for n, i in split))
    sheet, count, split = PUP
    frames = cut_sheet(os.path.join(src, sheet + ".png"), count, 2)
    for name, ids in split:
        for j, fi in enumerate(ids):
            img, cx, fy = frames[fi]
            place(img, cx, fy, PUP_BASE, PUP_CANVAS, PUP_ANCHOR).save(os.path.join(OUT, f"pup_{name}_{j}.png"))
    names, ks = PIECES
    for name, k, (img, cx, fy) in zip(names, ks, cut_sheet(os.path.join(src, "18-loose-pieces.png"), 3, 1)):
        w, h = img.size
        img.resize((round(w * k), round(h * k)), Image.LANCZOS).save(os.path.join(OUT, name + ".png"))
    write_tres(anims)
    json.dump({"canvas": CANVAS, "anchor": ANCHOR, "pup_canvas": PUP_CANVAS, "pup_anchor": PUP_ANCHOR},
        open(os.path.join(OUT, "layout.json"), "w"))
    print("wrote", sum(n for _, n in anims), "frames")


if __name__ == "__main__":
    main(sys.argv[1])
