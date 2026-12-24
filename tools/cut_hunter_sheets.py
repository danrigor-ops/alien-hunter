#!/usr/bin/env python3
"""Cuts Dennis's Gemini hunter sheets (v0.78) into game frames.

Usage: python3 tools/cut_hunter_sheets.py <folder with 02-idle.png ... 14-attack-bio-caster.png>

Each sheet is one action on flat magenta (#FF00FF), usually in 3 rows: FRONT (faces the camera),
BACK (faces away) and SIDE (faces right). The script keys out the magenta, removes magenta spill
from the edges, finds the frames in each row (the biggest shapes are the frames, smaller ones such
as a loose smear join the nearest frame), scales every sheet to a common size and lines frames up
by their feet. It writes:
  art/hunter/base/<anim>_<n>.png     frames on a shared canvas, feet at ANCHOR
  art/hunter/base/hunter_frames.tres SpriteFrames that HunterVisual loads (BASE_FRAMES)
  art/hunter/layers.json             where the feet sit and the draw scale

Animation names follow HunterVisual: idle_<dir>, walk_<dir>, dodge_<dir>, hurt_<dir>, heal_<dir>,
down, and per weapon class <class>_windup_<dir> / <class>_<dir>, with <dir> = down, up, side.
"""
import os, sys, json
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "art", "hunter", "base")
# Stored size = source px x BASE x sheet factor; the game draws frames at FRAME_SCALE, so a standing
# hunter (~245 px in the sheets) ends up ~62 units tall.
BASE = 0.5
FRAME_SCALE = 0.5
CANVAS = (300, 200)
ANCHOR = (150, 190)
DIRS = ["down", "up", "side"]
# sheet -> (frames per row, rows, size factor, [(anim, [frame indexes in the row]), ...])
CLASSES = ["mono_blade", "twin_razors", "great_sword", "impact_hammer", "mag_lance", "rail_rifle", "bio_caster"]
SHEETS = {
    "02-idle": (4, 3, 1.0, [("idle", [0, 1, 2, 3])]),
    "03-walk": (6, 3, 1.0, [("walk", [0, 1, 2, 3, 4, 5])]),
    "04-dodge-roll": (4, 3, 1.0, [("dodge", [0, 1, 2, 3])]),
    "05-hurt": (3, 3, 1.0, [("hurt", [0, 1, 2])]),
    "06-heal": (4, 3, 1.0, [("heal", [0, 1, 2, 3])]),
    "07-knocked-down": (6, 1, 1.0, [("down", [0, 1, 2, 3])]),  # frames 5-6 (getting up) unused: down = fainted
}
for i, c in enumerate(CLASSES):
    SHEETS["%02d-attack-%s" % (8 + i, c.replace("_", "-"))] = (5, 3, 1.0, [(c + "_windup", [0, 1]), (c, [2, 3, 4])])
# fps fitted to the hunter's state lengths: dodge 300 ms, hurt 260 ms, heal 700 ms
SPEED = {"idle": (5, True), "walk": (10, True), "dodge": (13.3, False), "hurt": (11.5, False),
    "heal": (5.7, False), "down": (7, False)}


def keys(a):
    r, g, b = (a[..., i].astype(np.int16) for i in range(3))
    return (r - g > 110) & (b - g > 110) & (np.abs(r - b) < 100)


def despill(rgb, near):
    """Pulls magenta out of edge pixels: red and blue above green by the same amount is spill."""
    a = rgb.astype(np.int16)
    spill = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    spill = np.where(near & (spill > 0), spill, 0)
    a[..., 0] -= spill
    a[..., 2] -= spill
    return np.clip(a, 0, 255).astype(np.uint8)


def label(mask, dil):
    """Connected shapes of a mask after growing it by dil px: list of (pixel mask, size)."""
    from collections import deque
    grown = np.asarray(Image.fromarray(mask.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(dil))) > 0
    H, W = grown.shape
    seen = np.zeros_like(grown)
    out = []
    for y0, x0 in zip(*np.nonzero(grown[::4, ::4])):
        y0, x0 = y0 * 4, x0 * 4
        if seen[y0, x0]:
            continue
        q = deque([(y0, x0)]); seen[y0, x0] = True; pts = []
        while q:
            y, x = q.popleft(); pts.append((y, x))
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = y + dy, x + dx
                if 0 <= ny < H and 0 <= nx < W and grown[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True; q.append((ny, nx))
        m = np.zeros_like(mask)
        ys, xs = zip(*pts)
        m[ys, xs] = True
        m &= mask
        if m.sum() > 30:
            out.append(m)
    return out


def bands(fg, rows):
    occ = fg.sum(1) > 2
    out, s = [], None
    for y, v in enumerate(occ):
        if v and s is None:
            s = y
        if not v and s is not None:
            if y - s > 40:
                out.append((s, y))
            s = None
    if s is not None:
        out.append((s, len(occ)))
    if len(out) != rows:
        raise SystemExit(f"found {len(out)} rows, expected {rows}")
    return out


def cut_sheet(path, cols, rows):
    a = np.asarray(Image.open(path).convert("RGB"))
    bg = keys(a)
    fg = ~bg
    # drop specks
    fg = np.asarray(Image.fromarray(fg.astype(np.uint8) * 255).filter(ImageFilter.MedianFilter(3))) > 0
    near = np.asarray(Image.fromarray(bg.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(7))) > 0
    clean = despill(a, near)
    out = []
    for (y0, y1) in bands(fg, rows):
        band = np.zeros_like(fg); band[y0:y1] = fg[y0:y1]
        parts = sorted(label(band, 9), key=lambda m: -m.sum())
        if len(parts) < cols:
            raise SystemExit(f"{path}: row {y0}-{y1} has {len(parts)} shapes, expected {cols}")
        seeds = parts[:cols]
        cx = [np.nonzero(m)[1].mean() for m in seeds]
        for m in parts[cols:]:  # loose bits join the nearest frame
            x = np.nonzero(m)[1].mean()
            seeds[int(np.argmin([abs(x - c) for c in cx]))] |= m
        seeds.sort(key=lambda m: np.nonzero(m)[1].min())
        row = []
        for m in seeds:
            ys, xs = np.nonzero(m)
            t, b, l, r = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            rgba = np.dstack([clean[t:b, l:r], m[t:b, l:r].astype(np.uint8) * 255])
            # x anchor: median of each row's pixels over the torso band, so a weapon held out
            # to one side doesn't pull the hunter off centre
            hgt = b - t
            meds = [np.median(np.nonzero(m[y])[0]) for y in range(t + int(hgt * 0.15), t + int(hgt * 0.6)) if m[y].any()]
            row.append((Image.fromarray(rgba, "RGBA"), float(np.median(meds)) - l, b - t))
        out.append(row)
    return out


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
        lines.append(f'[ext_resource type="Texture2D" path="res://art/hunter/base/{f}.png" id="{i + 1}"]')
    lines += ["", "[resource]", "animations = ["]
    entries, idx = [], 1
    for name, n in anims:
        base = name.rsplit("_", 1)[0] if name.rsplit("_", 1)[-1] in DIRS else name
        fps, loop = SPEED.get(base, (10, False))
        fr = ", ".join('{\n"duration": 1.0,\n"texture": ExtResource("%d")\n}' % (idx + i) for i in range(n))
        idx += n
        entries.append('{\n"frames": [%s],\n"loop": %s,\n"name": &"%s",\n"speed": %s\n}' % (fr, "true" if loop else "false", name, float(fps)))
    lines.append(", ".join(entries) + "]")
    open(os.path.join(OUT, "hunter_frames.tres"), "w").write("\n".join(lines) + "\n")


def main(src):
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(".png") or f.endswith(".png.import"):
            os.remove(os.path.join(OUT, f))
    anims = []
    for sheet, (cols, rows, factor, split) in SHEETS.items():
        grid = cut_sheet(os.path.join(src, sheet + ".png"), cols, rows)
        k = BASE * factor
        for r, frames in enumerate(grid):
            for name, ids in split:
                full = name if rows == 1 else f"{name}_{DIRS[r]}"
                for j, fi in enumerate(ids):
                    img, cx, fy = frames[fi]
                    place(img, cx, fy, k).save(os.path.join(OUT, f"{full}_{j}.png"))
                anims.append((full, len(ids)))
        print(sheet, "->", ", ".join(f"{n} x{len(i)}" for n, i in split))
    write_tres(anims)
    json.dump({"footY": ANCHOR[1], "scale": FRAME_SCALE, "headBottom": 0.3, "upperBottom": 0.6,
        "canvas": CANVAS, "anchor": ANCHOR}, open(os.path.join(ROOT, "art", "hunter", "layers.json"), "w"))
    print("wrote", sum(n for _, n in anims), "frames")


if __name__ == "__main__":
    main(sys.argv[1])
