#!/usr/bin/env python3
"""Cuts Dennis's ChatGPT Hexstalker sheets (v0.76) into game frames.

Usage: python3 tools/cut_hexstalker_sheets.py <folder with 02-idle.png ... 15-loose-pieces.png>

Each sheet is one action on a flat white background. The script removes the white (flood fill
from the edges, plus enclosed white pockets), unmixes the anti-aliased edge from white, finds the
frames as connected shapes, sorts them into rows, scales each sheet to a common size and lines
every frame up by its feet (lowest pixel, centre of mass). It writes:
  art/hexstalker/<anim>_<n>.png   frames on a shared canvas, feet at ANCHOR
  art/hexstalker/hx-blade-severed*.png, hx-crest-shard.png   the loose pieces
  art/hexstalker/hexstalker_frames.tres   SpriteFrames that Hexstalker loads (FINAL_FRAMES)
"""
import os, sys, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "art", "hexstalker")
# Stored size = source px x BASE x sheet factor. 6-frame sheets draw the creature ~1.25x bigger
# than the 4- and 8-frame ones, so those get 1.25 to match.
BASE = 0.75
CANVAS = (440, 400)
ANCHOR = (200, 388)  # feet point inside the canvas
# sheet -> (frame count, rows, size factor, [(anim, [frame indexes]), ...])
SHEETS = {
    "02-idle": (6, 2, 1.0, [("idle", [0, 1, 2, 3, 4, 5])]),
    "03-walk": (8, 2, 1.25, [("walk", [0, 1, 2, 3, 4, 5, 6, 7])]),
    "04-right-scythe-sweep": (6, 2, 1.0, [("slash_r_windup", [0, 1]), ("slash_r", [2, 3, 4, 5])]),
    "05-left-scythe-chop": (6, 2, 1.0, [("slash_l_windup", [0, 1]), ("slash_l", [2, 3, 4, 5])]),
    "06-rail-lunge": (6, 2, 1.0, [("lunge_windup", [0, 1]), ("lunge", [2, 3, 4, 5])]),
    "07-crest-pulse": (4, 1, 1.25, [("pulse", [0, 1, 2, 3])]),
    "08-cloak": (4, 1, 1.25, [("cloak", [0, 1, 2, 3])]),
    "09-stagger": (4, 1, 1.25, [("stagger", [0, 1, 2, 3])]),
    "10-part-breaks": (6, 2, 1.0, [("react_crest", [0, 1]), ("react_sever", [2, 3]), ("plating_broken", [4, 5])]),
    "11-one-scythe-lost": (8, 2, 1.25, [("one_severed", [0, 1, 2, 3]), ("one_severed_walk", [4, 5, 6, 7])]),
    "12-both-scythes-lost": (8, 2, 1.25, [("both_severed", [0, 1]), ("both_severed_walk", [2, 3, 4]),
        ("stump_swipe_windup", [5]), ("stump_swipe", [6, 7])]),
    "13-death": (6, 2, 1.0, [("death", [0, 1, 2, 3, 4, 5])]),
    "14-trapped-captured": (6, 2, 1.0, [("trapped", [0, 1, 2, 3]), ("captured", [4, 5])]),
}
# Playback: fps and loop per animation (moves driven by progress ignore fps).
SPEED = {"idle": (6, True), "walk": (10, True), "one_severed": (6, True), "one_severed_walk": (9, True),
    "both_severed": (4, True), "both_severed_walk": (8, True), "cloak": (8, False), "stagger": (8, False),
    "react_crest": (6, False), "react_sever": (6, False), "plating_broken": (6, False), "death": (7, False),
    "trapped": (8, True), "captured": (1.5, True), "pulse": (8, False)}
# Pieces: severed near scythe, severed far scythe, crest shard. Drawn ~3x too big on their sheet.
PIECES = (["hx-blade-severed", "hx-blade-severed-far", "hx-crest-shard"], 0.3)
FULL_UNMIX = {("08-cloak", 2), ("08-cloak", 3)}  # glassy frames: every pixel unmixed from white


def white_cand(a):
    mn = a.min(2); mx = a.max(2)
    return (mn >= 228) & ((mx - mn) <= 20)


def background(a):
    cand = white_cand(a)
    im = Image.fromarray(cand.astype(np.uint8) * 255).copy()
    H, W = cand.shape
    for x in range(W):
        for y in (0, H - 1):
            if im.getpixel((x, y)) == 255:
                ImageDraw.floodfill(im, (x, y), 128)
    for y in range(H):
        for x in (0, W - 1):
            if im.getpixel((x, y)) == 255:
                ImageDraw.floodfill(im, (x, y), 128)
    bg = np.asarray(im) == 128
    # Enclosed white pockets (between legs and arms) bigger than a highlight are background too.
    rest = np.asarray(im) == 255
    ys, xs = np.nonzero(rest)
    done = np.zeros_like(rest)
    for y, x in zip(ys, xs):
        if done[y, x] or not rest[y, x]:
            continue
        ImageDraw.floodfill(im, (int(x), int(y)), 64)
        lab = np.asarray(im) == 64
        done |= lab
        if lab.sum() > 60:
            bg |= lab
        ImageDraw.floodfill(im, (int(x), int(y)), 32)
    return bg


def components(fg, dil=15):
    m = Image.fromarray(fg.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(dil)).copy()
    out, v = [], 200
    while True:
        ys, xs = np.nonzero(np.asarray(m) == 255)
        if len(ys) == 0:
            break
        ImageDraw.floodfill(m, (int(xs[0]), int(ys[0])), v)
        lab = np.asarray(m) == v
        v -= 1
        if lab.sum() > 3000:
            out.append(lab & fg)
    return out


def unmix(rgb, alpha_mask, region):
    """Colour-to-alpha against white inside `region`; opaque elsewhere in alpha_mask."""
    a = rgb.astype(np.float32)
    al = np.where(alpha_mask, 1.0, 0.0).astype(np.float32)
    ua = ((255 - a).max(2) / 255.0)
    ua = np.clip(ua * 1.4, 0, 1)  # keep thin dark lines solid
    al = np.where(region & alpha_mask, ua, al)
    safe = np.maximum(al, 1e-3)[..., None]
    col = np.clip((a - 255 * (1 - al[..., None])) / safe, 0, 255)
    col = np.where((region & alpha_mask)[..., None], col, a)
    return np.dstack([col, al * 255]).astype(np.uint8)


def cut_sheet(path, count, rows, full_ids=()):
    a = np.asarray(Image.open(path).convert("RGB"))
    bg = background(a)
    fg = ~bg
    edge = np.asarray(Image.fromarray(bg.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5))) > 0
    parts = components(fg)
    if len(parts) != count:
        raise SystemExit(f"{path}: found {len(parts)} frames, expected {count}")
    H = a.shape[0]
    boxes = []
    for m in parts:
        ys, xs = np.nonzero(m)
        cy = (ys.min() + ys.max()) / 2
        row = int(cy > H / 2) if rows == 2 else 0
        boxes.append((row, xs.min(), m))
    boxes.sort(key=lambda b: (b[0], b[1]))
    frames = []
    for i, (_, _, m) in enumerate(boxes):
        ys, xs = np.nonzero(m)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        sub = a[y0:y1, x0:x1]
        mm = m[y0:y1, x0:x1]
        region = np.ones_like(mm) if i in full_ids else edge[y0:y1, x0:x1]
        rgba = unmix(sub, mm, region)
        # feet: lowest opaque row; x: centre of mass of the solid body
        foot_y = y1 - y0
        cx = float(xs.mean() - x0)
        frames.append((Image.fromarray(rgba, "RGBA"), cx, foot_y))
    return frames


def place(img, cx, foot_y, k):
    w, h = img.size
    img = img.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
    c = Image.new("RGBA", CANVAS, (0, 0, 0, 0))
    ox = round(ANCHOR[0] - cx * k)
    oy = round(ANCHOR[1] - foot_y * k)
    if ox < 0 or oy < 0 or ox + img.width > CANVAS[0] or oy + img.height > CANVAS[1]:
        print(f"  warn: frame {img.size} at {ox},{oy} clipped by canvas {CANVAS}")
    c.alpha_composite(img, (max(0, ox), max(0, oy)), (max(0, -ox), max(0, -oy)))
    return c


def write_tres(anims):
    files = []
    for name, n in anims:
        files += [f"{name}_{i}" for i in range(n)]
    lines = [f'[gd_resource type="SpriteFrames" load_steps={len(files) + 1} format=3]', ""]
    for i, f in enumerate(files):
        lines.append(f'[ext_resource type="Texture2D" path="res://art/hexstalker/{f}.png" id="{i + 1}"]')
    lines += ["", "[resource]", "animations = ["]
    entries, idx = [], 1
    for name, n in anims:
        fps, loop = SPEED.get(name, (10, False))
        fr = ", ".join('{\n"duration": 1.0,\n"texture": ExtResource("%d")\n}' % (idx + i) for i in range(n))
        idx += n
        entries.append('{\n"frames": [%s],\n"loop": %s,\n"name": &"%s",\n"speed": %s\n}' % (fr, "true" if loop else "false", name, float(fps)))
    lines.append(", ".join(entries) + "]")
    open(os.path.join(OUT, "hexstalker_frames.tres"), "w").write("\n".join(lines) + "\n")


def main(src):
    os.makedirs(OUT, exist_ok=True)
    anims = []
    for sheet, (count, rows, factor, split) in SHEETS.items():
        full = {i for (s, i) in FULL_UNMIX if s == sheet}
        frames = cut_sheet(os.path.join(src, sheet + ".png"), count, rows, full)
        k = BASE * factor
        for name, ids in split:
            for j, fi in enumerate(ids):
                img, cx, fy = frames[fi]
                place(img, cx, fy, k).save(os.path.join(OUT, f"{name}_{j}.png"))
            anims.append((name, len(ids)))
        print(sheet, "->", ", ".join(f"{n} x{len(i)}" for n, i in split))
    names, pk = PIECES
    for name, (img, cx, fy) in zip(names, cut_sheet(os.path.join(src, "15-loose-pieces.png"), 3, 1)):
        w, h = img.size
        img.resize((round(w * pk), round(h * pk)), Image.LANCZOS).save(os.path.join(OUT, name + ".png"))
    write_tres(anims)
    json.dump({"canvas": CANVAS, "anchor": ANCHOR}, open(os.path.join(OUT, "layout.json"), "w"))
    print("wrote", sum(n for _, n in anims), "frames")


if __name__ == "__main__":
    main(sys.argv[1])
