#!/usr/bin/env python3
"""Placeholder pixel art for the Chapter 3-6 species (KitAlien rigs), new item icons and weapons.

Each species is drawn from simple shapes in rig coordinates (feet at 0,0, facing right, y up is
negative): a body (two walk frames, two rage frames) and one sprite per breakable part, with a
broken version. Writes PNGs to art/placeholder/ and the rig layout (body origin, part positions and
hurtbox regions) to tools/kit_layout.json for tools/ch3_6.py.

These are placeholders until Dennis designs the aliens in SpriteCook; a PNG with the same key in
art/final/ overrides any of them.

Usage: python3 tools/kit_art.py
"""
import json
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "art", "placeholder")
OUTLINE = (7, 8, 18, 255)


def hexc(s):
    s = s.lstrip("#")
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


# ---------- shapes (rig coordinates) ----------
# ("ell", cx, cy, rx, ry, col)        filled ellipse
# ("poly", [(x, y), ...], col)        filled polygon
# ("ring", cx, cy, rx, ry, w, col)    ellipse outline of width w
# ("line", [(x, y), ...], w, col)     thick polyline (spines, blades, tentacles)
# ("leg", hip, foot, w, col, knee)    two-segment leg; walk frames swing the foot
# ("glow", cx, cy, r, col)            unshaded emissive dot (eyes, cores)

def bbox(shapes, frame=0):
    xs, ys = [], []
    for s in shapes:
        for (x, y, r) in pts_of(s, frame):
            xs += [x - r, x + r]
            ys += [y - r, y + r]
    return math.floor(min(xs)) - 2, math.floor(min(ys)) - 2, math.ceil(max(xs)) + 2, math.ceil(max(ys)) + 2


def leg_pts(s, frame, idx):
    _, hip, foot, w, col, knee = s[:6]
    swing = 3 if (idx % 2 == 0) else -3
    fx = foot[0] + (swing if frame == 1 else -swing)
    fy = foot[1]
    kx = (hip[0] + fx) / 2 + knee[0]
    ky = min(hip[1], fy) + knee[1]
    return [hip, (kx, ky), (fx, fy)]


def pts_of(s, frame=0, idx=0):
    k = s[0]
    if k == "ell":
        return [(s[1], s[2], max(s[3], s[4]))]
    if k == "poly":
        return [(x, y, 0) for x, y in s[1]]
    if k == "ring":
        return [(s[1], s[2], max(s[3], s[4]) + s[5])]
    if k == "line":
        return [(x, y, s[2]) for x, y in s[1]]
    if k == "leg":
        return [(x, y, s[3]) for x, y in leg_pts(s, frame, idx)]
    if k == "glow":
        return [(s[1], s[2], s[3])]
    return []


def mask_for(s, W, H, ox, oy, frame, idx):
    m = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(m)
    k = s[0]
    if k == "ell":
        cx, cy, rx, ry = s[1] + ox, s[2] + oy, s[3], s[4]
        d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    elif k == "poly":
        d.polygon([(x + ox, y + oy) for x, y in s[1]], fill=255)
    elif k == "ring":
        cx, cy, rx, ry, w = s[1] + ox, s[2] + oy, s[3], s[4], s[5]
        d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], outline=255, width=int(w))
    elif k in ("line", "leg"):
        pts = s[1] if k == "line" else leg_pts(s, frame, idx)
        w = s[2] if k == "line" else s[3]
        pts = [(x + ox, y + oy) for x, y in pts]
        n = len(pts)
        for i in range(n - 1):
            # Taper toward the tip.
            w0 = w * (1 - 0.45 * i / max(1, n - 1))
            d.line([pts[i], pts[i + 1]], fill=255, width=max(1, int(round(w0))))
            r = w0 / 2
            d.ellipse([pts[i][0] - r, pts[i][1] - r, pts[i][0] + r, pts[i][1] + r], fill=255)
        r = max(0.5, w * 0.3)
        d.ellipse([pts[-1][0] - r, pts[-1][1] - r, pts[-1][0] + r, pts[-1][1] + r], fill=255)
    elif k == "glow":
        cx, cy, r = s[1] + ox, s[2] + oy, s[3]
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    return np.array(m) > 127


def col_of(s):
    k = s[0]
    return s[{"ell": 5, "poly": 2, "ring": 6, "line": 3, "leg": 4, "glow": 4}[k]]


def render(shapes, frame=0, box=None, tint=None, broken=False, seed=1):
    x0, y0, x1, y1 = box or bbox(shapes, frame)
    W, H = x1 - x0, y1 - y0
    ox, oy = -x0, -y0
    img = np.zeros((H, W, 4), dtype=np.float32)
    rnd = np.random.RandomState(seed)
    leg_i = 0
    for s in shapes:
        idx = 0
        if s[0] == "leg":
            idx = leg_i
            leg_i += 1
        m = mask_for(s, W, H, ox, oy, frame, idx)
        if not m.any():
            continue
        c = np.array(hexc(col_of(s)), dtype=np.float32)
        if tint is not None and s[0] != "glow":
            c = c * 0.7 + np.array(hexc(tint), dtype=np.float32) * 0.3
        if s[0] == "glow":
            if tint is not None:
                c = np.array(hexc(tint), dtype=np.float32) * 0.6 + 255 * 0.4
            layer = np.zeros((H, W, 3), dtype=np.float32) + c
            # A white-hot centre.
            ys, xs = np.nonzero(m)
            cy, cx = ys.mean(), xs.mean()
            dd = np.sqrt((np.arange(H)[:, None] - cy) ** 2 + (np.arange(W)[None, :] - cx) ** 2)
            hot = dd < max(1.0, s[3] * 0.45)
            layer[hot] = layer[hot] * 0.4 + 255 * 0.6
        else:
            ys, xs = np.nonzero(m)
            top, bot = ys.min(), ys.max()
            left, right = xs.min(), xs.max()
            yy = (np.arange(H)[:, None] - top) / max(1, bot - top)
            xx = (np.arange(W)[None, :] - left) / max(1, right - left)
            shade = 1.28 - 0.62 * yy - 0.12 * xx
            shade = np.clip(shade, 0.55, 1.35)
            # Light dither so big areas are not flat.
            shade = shade + (rnd.rand(H, W) - 0.5) * 0.08
            q = np.round(shade * 5) / 5  # posterised bands, pixel-art style
            layer = np.clip(c[None, None, :] * q[:, :, None], 0, 255)
            # Inner edge darker so overlapping shapes read apart.
            edge = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))
            layer[edge] = layer[edge] * 0.5
        img[m, :3] = layer[m]
        img[m, 3] = 255
    if broken:
        # Chipped, cracked and dimmed.
        a = img[:, :, 3] > 0
        ys, xs = np.nonzero(a)
        if len(xs):
            cx = xs.mean()
            cut = (np.arange(W)[None, :] > cx + (rnd.rand(H, 1) * 6 - 3) + (xs.max() - cx) * 0.35)
            chip = a & cut
            img[chip, 3] = 0
            img[:, :, :3] *= 0.72
            pil = Image.fromarray(img.astype(np.uint8), "RGBA")
            d = ImageDraw.Draw(pil)
            r2 = random.Random(seed)
            for _ in range(3):
                px, py = r2.choice(list(zip(xs, ys)))
                pts = [(px, py)]
                for _ in range(3):
                    px += r2.randint(-3, 3)
                    py += r2.randint(1, 4)
                    pts.append((px, py))
                d.line(pts, fill=(20, 14, 20, 255), width=1)
            img = np.array(pil).astype(np.float32)
            img[~a, 3] = 0
    out = img.astype(np.uint8)
    # Outer outline.
    a = out[:, :, 3] > 0
    grow = a.copy()
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        grow |= np.roll(np.roll(a, dy, 0), dx, 1)
    ring = grow & ~a
    out[ring] = OUTLINE
    return Image.fromarray(out, "RGBA"), (x0, y0)


def save(img, key):
    img.save(os.path.join(OUT, key + ".png"))


# ---------- species ----------
def legs(hips, foot_y=0, w=7, col="#3a3c44", spread=0, knee=(0, -8)):
    out = []
    for i, (hx, hy) in enumerate(hips):
        fx = hx + spread * (1 if hx > 0 else -1)
        out.append(("leg", (hx, hy), (fx, foot_y), w, col, knee))
    return out


SPECIES = {}

# Gravemolt: Synthera magnet-burrower. Low and wide, shovel claws, horseshoe lodestones on its back.
SPECIES["gravemolt"] = {
    "art": "gv", "rage": "#ff5a3a",
    "body": legs([(-34, -16), (-14, -12), (12, -12), (30, -16)], w=8, col="#34363e", spread=4, knee=(0, -6)) + [
        ("ell", -2, -28, 48, 22, "#4d4f58"),
        ("ell", -2, -18, 40, 10, "#3a3c44"),
        ("ell", 40, -24, 19, 15, "#5a5c66"),
        ("poly", [(50, -30), (68, -22), (66, -16), (50, -14)], "#6a6c76"),
        ("glow", 50, -28, 2.5, "#9dff5c"),
        ("glow", 44, -30, 2, "#9dff5c"),
        ("line", [(-30, -40), (-10, -46), (14, -44)], 3, "#7ff8ea"),
    ],
    "parts": {
        "crown": {"shapes": [("ring", -12, -54, 11, 11, 5, "#c83a3a"), ("ring", 10, -54, 11, 11, 5, "#c83a3a"),
                             ("glow", -21, -46, 2.5, "#7ff8ea"), ("glow", -3, -46, 2.5, "#7ff8ea"),
                             ("glow", 1, -46, 2.5, "#7ff8ea"), ("glow", 19, -46, 2.5, "#7ff8ea")]},
        "claws": {"shapes": [("poly", [(54, -16), (76, -10), (80, 0), (60, -2)], "#c8ccd8"),
                             ("poly", [(50, -10), (68, -2), (70, 6), (52, 2)], "#a8acb8"),
                             ("glow", 72, -6, 2, "#ffb03b")]},
        "plates": {"shapes": [("poly", [(-40, -38), (-28, -50), (-16, -40)], "#6a6a72"),
                              ("poly", [(-22, -42), (-6, -50), (6, -42)], "#74747c"),
                              ("poly", [(4, -42), (20, -48), (30, -38)], "#6a6a72")]},
        "tail": {"shapes": [("line", [(-44, -24), (-58, -22), (-70, -26)], 8, "#3a3c44"),
                            ("ell", -74, -28, 9, 7, "#6a6a72"), ("glow", -76, -30, 2, "#ffb03b")], "back": True},
    },
}

# Nullweaver: Veilborn weaver. Hovering abdomen on long thin legs, blade forelegs, a phase loom halo.
SPECIES["nullweaver"] = {
    "art": "nw", "rage": "#ff4fd8", "hover": 6,
    "body": legs([(-24, -40), (-8, -40), (8, -40), (20, -42)], w=4, col="#2a2348", spread=22, knee=(0, -26)) + [
        ("ell", -18, -50, 30, 22, "#2e2650"),
        ("ell", 16, -48, 18, 15, "#3a2f6a"),
        ("ell", 34, -52, 11, 10, "#4a3f80"),
        ("line", [(-40, -56), (-20, -66), (4, -62)], 2, "#8a7dff"),
        ("line", [(-36, -44), (-14, -40), (6, -46)], 2, "#8a7dff"),
    ],
    "parts": {
        "eyes": {"shapes": [("glow", 38, -56, 2.5, "#bff8ff"), ("glow", 42, -52, 2.5, "#bff8ff"),
                            ("glow", 34, -58, 2, "#bff8ff"), ("glow", 40, -48, 2, "#bff8ff")]},
        "forelegs": {"shapes": [("line", [(26, -56), (48, -70), (66, -34)], 5, "#bfb8ff"),
                                ("line", [(28, -46), (54, -54), (70, -18)], 5, "#a89ff0")]},
        "loom": {"shapes": [("ring", -16, -80, 24, 9, 3, "#8a7dff"), ("glow", -40, -80, 2.5, "#bff8ff"),
                            ("glow", 8, -80, 2.5, "#bff8ff"), ("glow", -16, -89, 2.5, "#bff8ff")]},
        "spinnerets": {"shapes": [("ell", -48, -46, 7, 6, "#4a3f80"), ("ell", -50, -38, 6, 5, "#4a3f80"),
                                  ("glow", -54, -42, 2, "#bff8ff")], "back": True},
    },
}

# Railreaper: Synthera centipede grown into a rail car. Segmented, scythe arms, a railgun spine.
SPECIES["railreaper"] = {
    "art": "rr", "rage": "#ff5a3a",
    "body": legs([(-50, -14), (-34, -14), (-18, -14), (-2, -14), (14, -14), (30, -14)], w=5, col="#2a3038", spread=3, knee=(0, -6)) + [
        ("ell", -52, -26, 16, 14, "#3e4650"),
        ("ell", -30, -28, 17, 15, "#4a5560"),
        ("ell", -6, -30, 18, 16, "#4a5560"),
        ("ell", 18, -32, 18, 17, "#525e6a"),
        ("ell", 42, -36, 16, 15, "#5a6672"),
        ("poly", [(50, -46), (66, -36), (62, -26), (48, -28)], "#6a7682"),
        ("line", [(-62, -30), (-74, -38), (-84, -36)], 5, "#3e4650"),
    ],
    "parts": {
        "scythes": {"shapes": [("line", [(46, -48), (64, -74), (84, -60)], 5, "#d8deec"),
                               ("line", [(40, -44), (52, -66), (74, -56)], 4, "#b8bec8")]},
        "railspine": {"shapes": [("poly", [(-56, -46), (40, -56), (42, -50), (-54, -40)], "#6a7682"),
                                 ("glow", -30, -46, 2.5, "#7ff8ea"), ("glow", -6, -49, 2.5, "#7ff8ea"),
                                 ("glow", 18, -52, 2.5, "#7ff8ea")]},
        "wheels": {"shapes": [("ell", -30, -12, 8, 8, "#2a3038"), ("ell", -6, -12, 8, 8, "#2a3038"),
                              ("ell", 18, -12, 8, 8, "#2a3038"), ("glow", -6, -12, 2, "#ffb03b")]},
        "lamp": {"shapes": [("glow", 60, -38, 4, "#fff2c0"), ("ell", 56, -38, 4, 4, "#8a8070")]},
    },
}

# Mawdrone: Synthera drone carrier. A floating armored maw with rotor discs and drone pods.
SPECIES["mawdrone"] = {
    "art": "md", "rage": "#ff5a3a", "hover": 18,
    "body": [
        ("ell", 0, -40, 28, 26, "#4a5560"),
        ("ell", -4, -30, 22, 12, "#3e4650"),
        ("line", [(-24, -46), (0, -62), (22, -50)], 2, "#7ff8ea"),
    ],
    "parts": {
        "maw": {"shapes": [("ell", 22, -38, 12, 12, "#1a1418"), ("poly", [(14, -48), (34, -44), (24, -40)], "#e8e2d0"),
                           ("poly", [(14, -28), (34, -32), (24, -36)], "#e8e2d0")]},
        "eyes": {"shapes": [("glow", 8, -58, 3, "#9dff5c"), ("glow", 18, -54, 2.5, "#9dff5c"),
                            ("glow", -4, -60, 2.5, "#9dff5c")]},
        "rotors": {"shapes": [("ring", -30, -54, 14, 4, 2, "#a8b0bc"), ("ring", 26, -66, 12, 4, 2, "#a8b0bc"),
                              ("line", [(-24, -50), (-30, -54)], 3, "#6a7682")], "back": True},
        "pods": {"shapes": [("ell", -12, -12, 7, 8, "#5a6a52"), ("ell", 4, -10, 7, 8, "#5a6a52"),
                            ("glow", -12, -10, 2, "#9dff5c"), ("glow", 4, -8, 2, "#9dff5c")]},
    },
}

# Voidmanta: Veilborn manta that bends gravity. Wide wings, a long tail, a glowing gland under it.
SPECIES["voidmanta"] = {
    "art": "vm", "rage": "#ff4fd8", "hover": 20,
    "body": [
        ("ell", 6, -36, 26, 12, "#3a2f6a"),
        ("poly", [(30, -40), (44, -34), (30, -30)], "#4a3f80"),
        ("glow", 36, -38, 2, "#bff8ff"),
    ],
    "parts": {
        "wings": {"shapes": [("poly", [(-20, -40), (10, -48), (40, -40), (8, -72), (-40, -60)], "#2e2650"),
                             ("poly", [(-20, -32), (10, -26), (36, -32), (6, -8), (-40, -14)], "#2e2650"),
                             ("line", [(-30, -58), (0, -54), (20, -46)], 2, "#8a7dff")], "back": True},
        "tail": {"shapes": [("line", [(-20, -36), (-46, -40), (-70, -34), (-86, -38)], 5, "#2a2348"),
                            ("poly", [(-86, -44), (-100, -38), (-86, -32)], "#bfb8ff")], "back": True},
        "gland": {"shapes": [("ell", 8, -26, 10, 6, "#6a5ab0"), ("glow", 8, -26, 4, "#bff8ff")]},
        "crest": {"shapes": [("poly", [(0, -46), (14, -64), (22, -46)], "#8a7dff"), ("glow", 14, -54, 2, "#bff8ff")]},
    },
}

# Crown Wyrm-9: Broodkin apex. A coiled serpent dragon with a crown of horn, plasma jaws and fins.
SPECIES["crown_wyrm_9"] = {
    "art": "cw", "rage": "#ff4fd8",
    "body": [
        ("ell", -40, -20, 30, 16, "#5a2a22"),
        ("ell", -10, -26, 30, 20, "#6a3226"),
        ("ell", 18, -44, 20, 24, "#6a3226"),
        ("ell", 34, -72, 16, 20, "#7a3a2a"),
        ("ell", 50, -92, 16, 12, "#8a4430"),
        ("ell", -8, -16, 26, 8, "#c8502a"),
        ("line", [(-52, -34), (-20, -46), (10, -62), (30, -88)], 3, "#ffb03b"),
        ("glow", 58, -96, 2.5, "#ffb03b"),
    ],
    "parts": {
        "crown": {"shapes": [("poly", [(40, -100), (36, -124), (48, -104)], "#e8d8b0"),
                             ("poly", [(48, -102), (52, -128), (58, -104)], "#e8d8b0"),
                             ("poly", [(56, -102), (68, -122), (64, -100)], "#e8d8b0"),
                             ("glow", 52, -108, 2.5, "#ff4fd8")]},
        "jaws": {"shapes": [("poly", [(56, -92), (82, -88), (78, -82), (58, -84)], "#9a5038"),
                            ("poly", [(56, -84), (78, -78), (72, -74), (54, -78)], "#7a3a2a"),
                            ("glow", 70, -84, 2, "#ffb03b")]},
        "fins": {"shapes": [("poly", [(0, -56), (-24, -86), (-10, -58)], "#c8502a"),
                            ("poly", [(14, -64), (-2, -100), (22, -68)], "#c8502a"),
                            ("poly", [(-26, -36), (-50, -62), (-34, -38)], "#c8502a")], "back": True},
        "tail": {"shapes": [("line", [(-64, -18), (-84, -14), (-100, -22), (-110, -36)], 9, "#5a2a22"),
                            ("poly", [(-112, -42), (-122, -50), (-108, -32)], "#e8d8b0")], "back": True},
    },
}

# Neurotyrant: Veilborn neural tyrant. A floating brain with hanging tendrils and one mind eye.
SPECIES["neurotyrant"] = {
    "art": "nt", "rage": "#ff4fd8", "hover": 12,
    "body": [
        ("line", [(-20, -36), (-24, -20), (-18, -4)], 4, "#4a3060"),
        ("line", [(-6, -34), (-8, -16), (-2, -2)], 4, "#4a3060"),
        ("line", [(8, -34), (12, -18), (6, -2)], 4, "#4a3060"),
        ("ell", 0, -42, 26, 12, "#3a2a52"),
    ],
    "parts": {
        "lobes": {"shapes": [("ell", -12, -64, 20, 18, "#7a5aa0"), ("ell", 12, -66, 20, 18, "#8a6ab0"),
                             ("line", [(-24, -66), (-12, -74), (-2, -62)], 2, "#4a3060"),
                             ("line", [(4, -70), (16, -78), (26, -66)], 2, "#4a3060")]},
        "eye": {"shapes": [("ell", 24, -46, 10, 9, "#e8e0ff"), ("glow", 27, -46, 4, "#ff4fd8")]},
        "tendrils": {"shapes": [("line", [(18, -38), (34, -26), (44, -8)], 5, "#6a4a8a"),
                                ("line", [(12, -36), (26, -18), (30, 0)], 5, "#5a3a7a")]},
        "spine": {"shapes": [("line", [(-24, -54), (-40, -48), (-52, -56)], 5, "#4a3060"),
                             ("glow", -52, -56, 3, "#bff8ff"), ("glow", -40, -48, 2, "#bff8ff")], "back": True},
    },
}

# Synapse Colossus: Synthera apex. A walking reactor: piston arms, vented back, spine coils.
SPECIES["synapse_colossus"] = {
    "art": "sc", "rage": "#ff5a3a",
    "body": [
        ("poly", [(-26, -70), (26, -74), (32, -40), (-30, -36)], "#4a5560"),
        ("ell", 0, -40, 26, 10, "#3e4650"),
        ("ell", 6, -84, 12, 10, "#5a6672"),
        ("glow", 12, -86, 2.5, "#9dff5c"),
        ("ell", 2, -58, 9, 9, "#2a3038"),
        ("glow", 2, -58, 6, "#9dff5c"),
    ],
    "parts": {
        "legs": {"shapes": [("line", [(-16, -40), (-22, -20), (-18, 0)], 12, "#3e4650"),
                            ("line", [(14, -40), (20, -20), (18, 0)], 12, "#3e4650"),
                            ("ell", -18, -2, 10, 4, "#2a3038"), ("ell", 20, -2, 10, 4, "#2a3038")], "back": True},
        "arms": {"shapes": [("line", [(26, -68), (44, -52), (50, -24)], 10, "#6a7682"),
                            ("ell", 52, -20, 10, 9, "#8a96a2"), ("glow", 52, -20, 2.5, "#ffb03b")]},
        "vents": {"shapes": [("poly", [(-34, -72), (-48, -80), (-50, -54), (-34, -50)], "#5a6672"),
                             ("line", [(-46, -76), (-46, -58)], 2, "#ffb03b"), ("line", [(-40, -74), (-40, -56)], 2, "#ffb03b")],
                  "back": True},
        "coils": {"shapes": [("ring", -8, -92, 10, 5, 3, "#7ff8ea"), ("ring", 10, -96, 9, 5, 3, "#7ff8ea"),
                             ("glow", 1, -98, 2.5, "#bff8ff")]},
    },
}

# Broodmother: Broodkin apex. A hive queen: heavy thorax, crowned head, a vast egg-chamber abdomen.
SPECIES["broodmother"] = {
    "art": "bm", "rage": "#ff4fd8",
    "body": legs([(-30, -26), (-8, -24), (14, -24), (30, -26)], w=7, col="#2e1a16", spread=14, knee=(0, -18)) + [
        ("ell", 10, -40, 26, 20, "#5a2a22"),
        ("ell", 40, -54, 16, 14, "#6a3226"),
        ("glow", 48, -58, 2.5, "#ffb03b"),
        ("glow", 44, -54, 2, "#ffb03b"),
        ("line", [(-6, -56), (16, -60), (32, -64)], 3, "#c8502a"),
    ],
    "parts": {
        "eggsac": {"shapes": [("ell", -36, -46, 36, 28, "#7a3a2a"), ("ell", -40, -40, 28, 18, "#9a5038"),
                              ("glow", -50, -50, 3, "#ffb03b"), ("glow", -34, -36, 3, "#ffb03b"),
                              ("glow", -22, -52, 3, "#ffb03b"), ("glow", -46, -32, 2.5, "#ffb03b")], "back": True},
        "mandibles": {"shapes": [("line", [(50, -50), (66, -48), (70, -38)], 5, "#e8d8b0"),
                                 ("line", [(48, -44), (62, -36), (62, -28)], 5, "#c8b890")]},
        "crown": {"shapes": [("poly", [(32, -64), (30, -86), (40, -66)], "#c8502a"),
                             ("poly", [(40, -66), (44, -90), (48, -66)], "#c8502a"),
                             ("glow", 40, -74, 2.5, "#ff4fd8")]},
        "talons": {"shapes": [("line", [(30, -34), (54, -24), (66, -2)], 6, "#3a1e18"),
                              ("poly", [(62, -4), (76, 0), (64, 2)], "#e8d8b0")]},
    },
}


def build(sid, spec):
    body = spec["body"]
    allshapes = list(body)
    for p in spec["parts"].values():
        allshapes += p["shapes"]
    # One box for both body frames so the origin stays put.
    b0 = bbox(body, 0)
    b1 = bbox(body, 1)
    box = (min(b0[0], b1[0]), min(b0[1], b1[1]), max(b0[2], b1[2]), max(b0[3], b1[3]))
    a = spec["art"]
    for f in (0, 1):
        img, (x0, y0) = render(body, f, box, seed=11 + f)
        save(img, f"{a}-body-{f}")
        img, _ = render(body, f, box, tint=spec["rage"], seed=11 + f)
        save(img, f"{a}-body-rage-{f}")
    layout = {"art": a, "origin": [-box[0], -box[1]], "bodyBox": [box[0], box[1], box[2], box[3]], "parts": {}}
    full = bbox(allshapes, 0)
    layout["fullBox"] = list(full)
    for pid, p in spec["parts"].items():
        pb = bbox(p["shapes"], 0)
        img, _ = render(p["shapes"], 0, pb, seed=sum(map(ord, pid)))
        save(img, f"{a}-{pid}")
        img, _ = render(p["shapes"], 0, pb, broken=True, seed=sum(map(ord, pid)) + 1)
        save(img, f"{a}-{pid}-broken")
        # Sprite centred on its box; Godot centres a sprite on the texture centre.
        cx = (pb[0] + pb[2]) / 2.0
        cy = (pb[1] + pb[3]) / 2.0
        w, h = pb[2] - pb[0] - 4, pb[3] - pb[1] - 4
        r = max(8, min(24, round(max(w, h) * 0.42)))
        layout["parts"][pid] = {"at": [cx, cy], "region": {"x": round(cx), "y": round(cy), "r": r}, "back": bool(p.get("back", False))}
    # Body hurtbox on the main mass (the box without legs below the belly).
    bx0, by0, bx1, by1 = box
    layout["bodyRegion"] = {"x": round((bx0 + bx1) / 2 * 0.6), "y": round(by0 + (by1 - by0) * 0.45), "r": max(14, min(34, round((by1 - by0) * 0.32)))}
    layout["height"] = full[3] - full[1] - 4
    layout["width"] = full[2] - full[0] - 4
    if spec.get("hover"):
        layout["hover"] = spec["hover"]
    return layout


# ---------- icons and weapons ----------
ICON_SHAPES = {
    "hide": [("ell", 8, 8, 6, 5, None), ("line", [(4, 6), (8, 9), (12, 7)], 1, "#1a1418")],
    "shard": [("poly", [(4, 13), (8, 2), (12, 12)], None), ("line", [(8, 4), (8, 11)], 1, "#ffffff")],
    "plate": [("poly", [(3, 5), (13, 3), (13, 11), (3, 13)], None), ("line", [(4, 8), (12, 7)], 1, "#1a1418")],
    "organ": [("ell", 8, 8, 5, 6, None), ("glow", 8, 8, 2.5, "#ffffff")],
    "coil": [("ring", 8, 8, 5, 5, 2, None), ("glow", 8, 8, 1.5, "#ffffff")],
    "claw": [("line", [(3, 13), (9, 7), (13, 2)], 3, None)],
    "gland": [("ell", 8, 9, 5, 5, None), ("glow", 7, 7, 1.5, "#ffffff"), ("line", [(8, 4), (8, 1)], 2, None)],
}


def icon(item_id, kind, col):
    shapes = []
    for s in ICON_SHAPES[kind]:
        s = list(s)
        ci = {"ell": 5, "poly": 2, "ring": 6, "line": 3, "glow": 4}[s[0]]
        if s[ci] is None:
            s[ci] = col
        shapes.append(tuple(s))
    img, _ = render(shapes, 0, (0, 0, 16, 16), seed=len(item_id))
    save(img, f"icon-{item_id}")


def weapon(look, base_look, col):
    src = Image.open(os.path.join(OUT, f"wpn-{base_look}.png")).convert("RGBA")
    a = np.array(src).astype(np.float32)
    c = np.array(hexc(col), dtype=np.float32)
    lum = a[:, :, :3].mean(axis=2, keepdims=True) / 255.0
    mask = (a[:, :, 3] > 0) & (a[:, :, :3].sum(axis=2) > 60)
    a[mask, :3] = (a[mask, :3] * 0.35 + (c[None, :] * lum[mask] * 1.3) * 0.65)
    save(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA"), f"wpn-{look}")


def main():
    layout = {}
    for sid, spec in SPECIES.items():
        layout[sid] = build(sid, spec)
        print(sid, layout[sid]["width"], "x", layout[sid]["height"])
    extra = os.path.join(ROOT, "tools", "kit_icons.json")
    if os.path.exists(extra):
        spec = json.load(open(extra))
        for item_id, (kind, col) in spec.get("icons", {}).items():
            icon(item_id, kind, col)
        for look, (base, col) in spec.get("weapons", {}).items():
            weapon(look, base, col)
    json.dump(layout, open(os.path.join(ROOT, "tools", "kit_layout.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
