#!/usr/bin/env python3
"""Chibi knight hunter, drawn after Dennis's reference picture (2026-12-22).

The base look: a big round blue helmet with a wide cyan visor, a white headphone ring, a pink collar,
light blue shoulder plates and boots, a dark blue suit with a yellow T on the chest, and a short
glowing yellow sword with an orange guard held in the hand.

Gear changes the look. Each armor slot is its own layer sheet and the weapon is drawn into the hand:
  art/hunter/chibi/head-<look>.png          helmet (items.json "look" of the helmet)
  art/hunter/chibi/upper-<look>-<class>.png upper body + arms posed for the weapon class
  art/hunter/chibi/legs-<look>.png          lower body
  art/hunter/chibi/wpnb-<look>.png          weapon parts behind the body
  art/hunter/chibi/wpnf-<look>.png          weapon parts in front of the body
  art/hunter/chibi/cast-<id>.png            hub characters, already stacked (CAST, FACES)
The game stacks them (wpnb, legs, upper, head, wpnf) into one sheet per gear set at runtime
(Art.hunter_chibi_sheet). Every sheet has the placeholder layout: poses
idle0 idle1 walk0-3 atk0 (windup) atk1 (strike) dodge down, rows down/up/side (side faces right),
frames 64x80 with the feet at y 74.

Usage: python3 tools/draw_hunter_chibi.py              writes every sheet into art/hunter/chibi/
       python3 tools/draw_hunter_chibi.py --preview DIR  also writes preview images into DIR
"""
import colorsys
import json
import math
import os
import sys

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT_DIR = os.path.join(ROOT, "art", "hunter", "chibi")
FW, FH = 64, 80
FOOT = 74
CX = 32
POSES = ["idle0", "idle1", "walk0", "walk1", "walk2", "walk3", "atk0", "atk1", "dodge", "down"]
DIRS = ["down", "up", "side"]
OUT = (16, 14, 40)


def hx(s):
    s = s.lstrip("#")
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


# ---------------------------------------------------------------- looks
# Helmets: shell dark/mid/light/shine, headphone ring light/dark, visor dark/mid/light, extra feature.
HEADS = {
    "cyan": dict(d=(40, 46, 112), m=(66, 80, 164), l=(104, 124, 214), s=(180, 200, 250), r=(232, 232, 242), rd=(150, 150, 176),
                 vd=(24, 130, 180), v=(64, 228, 255), vl=(200, 255, 255), feat=None),
    "prism": dict(d=hx("4a7a98"), m=hx("9fd8e8"), l=hx("d8f6ff"), s=hx("ffffff"), r=hx("b89cff"), rd=hx("6a4ab8"),
                  vd=hx("4a2a9a"), v=hx("8a5cff"), vl=hx("d8c8ff"), feat="crystal"),
    "rift": dict(d=hx("3a1a14"), m=hx("7a3a24"), l=hx("c06a3a"), s=hx("e8a070"), r=hx("e8d8b0"), rd=hx("a8946a"),
                 vd=hx("a86010"), v=hx("ffb03b"), vl=hx("ffe0a0"), feat="horns"),
    "spore": dict(d=hx("4a3460"), m=hx("8a6aa0"), l=hx("c8a8d8"), s=hx("ecdcf6"), r=hx("e8c8a0"), rd=hx("b88a60"),
                  vd=hx("3c8a10"), v=hx("9dff4a"), vl=hx("e0ffc0"), feat="hood"),
    "stalker": dict(d=hx("2a1638"), m=hx("55306e"), l=hx("8a5aaa"), s=hx("c8a0e0"), r=hx("c09ad8"), rd=hx("6a4a88"),
                    vd=hx("a01c80"), v=hx("ff4fd8"), vl=hx("ffc8f2"), feat="antennae"),
}
# Upper bodies: suit dark/mid/light, chest plate, pauldron dark/mid/light, collar, emblem colour + shape, feature.
UPPERS = {
    "jacket": dict(bd=(26, 32, 76), b=(40, 54, 116), bl=(62, 84, 158), ch=(64, 108, 164), sd=(58, 104, 164), s=(104, 164, 218),
                   sl=(168, 214, 244), col=(232, 64, 138), em=(246, 226, 64), emb="T", feat=None),
    "chitin": dict(bd=hx("1b2b3a"), b=hx("2a4050"), bl=hx("3f6a7a"), ch=hx("3f6a7a"), sd=hx("3f6a7a"), s=hx("8fd3d8"),
                   sl=hx("d0f4f4"), col=hx("9dff4a"), em=hx("9dff4a"), emb="stripe", feat="segments"),
    "glass": dict(bd=hx("3a5a78"), b=hx("4a6a88"), bl=hx("7ab0c8"), ch=hx("c8f0ff"), sd=hx("7ab0c8"), s=hx("c8f0ff"),
                  sl=hx("ffffff"), col=hx("8a5cff"), em=hx("8a5cff"), emb="diamond", feat="mantle"),
    "iron": dict(bd=hx("343a46"), b=hx("4a505c"), bl=hx("6a7280"), ch=hx("6a7280"), sd=hx("6a7280"), s=hx("a8b0bc"),
                 sl=hx("dde2e8"), col=hx("9a5428"), em=hx("ffb03b"), emb="bar", feat="big"),
    "maw": dict(bd=hx("2a3424"), b=hx("3e4a34"), bl=hx("56664a"), ch=hx("8a9a7a"), sd=hx("56664a"), s=hx("8a9a7a"),
                sl=hx("c0d0a8"), col=hx("ffb03b"), em=hx("ffb03b"), emb="chevron", feat="chain"),
    "riftfang": dict(bd=hx("3a1a14"), b=hx("5a2a1c"), bl=hx("7a3a24"), ch=hx("c06a3a"), sd=hx("7a3a24"), s=hx("c06a3a"),
                     sl=hx("e8a070"), col=hx("e8d8b0"), em=hx("ffb03b"), emb="fang", feat="fur"),
    "shrike": dict(bd=hx("1c2640"), b=hx("2a3a58"), bl=hx("3a4e70"), ch=hx("6a86a8"), sd=hx("3a4e70"), s=hx("6a86a8"),
                   sl=hx("a8c8e8"), col=hx("3ff0ff"), em=hx("3ff0ff"), emb="bolt", feat="spikes"),
    "ash": dict(bd=hx("1c1a22"), b=hx("2a2830"), bl=hx("3e3a46"), ch=hx("3e3a46"), sd=hx("3e3a46"), s=hx("5a5664"),
                sl=hx("7a7684"), col=hx("ffb03b"), em=hx("ffb03b"), emb="ember", feat="embers"),
    # hub cast outfits
    "officer": dict(bd=hx("4a1420"), b=hx("6e1e2e"), bl=hx("9a2c40"), ch=hx("9a2c40"), sd=hx("8a6a2a"), s=hx("d8b048"),
                    sl=hx("f8e08a"), col=hx("f8e08a"), em=hx("f8e08a"), emb="bar", feat="coat"),
    "labcoat": dict(bd=hx("8a96a8"), b=hx("c8d0dc"), bl=hx("eef2f6"), ch=hx("2a5050"), sd=hx("8a96a8"), s=hx("dfe6ee"),
                    sl=hx("ffffff"), col=hx("3ff0ff"), em=hx("3ff0ff"), emb="stripe", feat="coat"),
    "hoodie": dict(bd=hx("1a1428"), b=hx("2a2040"), bl=hx("3e3060"), ch=hx("3e3060"), sd=hx("2a2040"), s=hx("3e3060"),
                   sl=hx("5a4a88"), col=hx("ff4fd8"), em=hx("ff4fd8"), emb="bolt", feat="slim"),
}
# Lower bodies: leg dark/mid, boot dark/mid/light, boot height.
LEGS = {
    "guild": dict(ld=(24, 30, 70), l=(38, 50, 108), bd=(58, 104, 164), b=(104, 164, 218), bl=(168, 214, 244), boot=3),
    "glass": dict(ld=hx("3a5a78"), l=hx("4a6a88"), bd=hx("7ab0c8"), b=hx("c8f0ff"), bl=hx("ffffff"), boot=4),
    "hex": dict(ld=hx("16242e"), l=hx("2a3a48"), bd=hx("3f6a7a"), b=hx("8fd3d8"), bl=hx("d0f4f4"), boot=4),
    "mire": dict(ld=hx("3e4a1e"), l=hx("56682a"), bd=hx("4a220e"), b=hx("7a3a18"), bl=hx("d08040"), boot=6),
    "rift": dict(ld=hx("3a1a14"), l=hx("5a2a1c"), bd=hx("7a3a24"), b=hx("c06a3a"), bl=hx("e8d8b0"), boot=4),
    # hub cast
    "slacks": dict(ld=hx("1a1a24"), l=hx("2a2a38"), bd=hx("101018"), b=hx("2a2a34"), bl=hx("5a5a6a"), boot=3),
    "street": dict(ld=hx("1a1a30"), l=hx("2a2a48"), bd=hx("3a1a40"), b=hx("ff4fd8"), bl=hx("ffc8f2"), boot=3),
}
# Hub cast faces (no helmet): skin, hair, hair style, extras.
FACES = {
    "mara": dict(skin=hx("c89a7a"), hair=hx("3a3440"), style="bun", extra=None),
    "jax": dict(skin=hx("a87858"), hair=hx("6a6a72"), style="crop", extra="beard"),
    "sera": dict(skin=hx("e0b898"), hair=hx("1a2e2e"), style="long", extra="glasses"),
    "nyx": dict(skin=hx("d0a888"), hair=hx("ff4fd8"), style="side", extra="goggles"),
}
# Outfits only the hub cast wears (no gear sheets are written for them).
CAST_ONLY = {"officer", "labcoat", "hoodie", "slacks", "street"}
# Hub characters: (head look or face id, upper look, lower look). Dex and Ivo are hunters in gear.
CAST = {
    "npcA": ("stalker", "chitin", "hex"),
    "npcB": ("rift", "shrike", "rift"),
    "mara": ("face:mara", "officer", "slacks"),
    "jax": ("face:jax", "iron", "rift"),
    "sera": ("face:sera", "labcoat", "slacks"),
    "nyx": ("face:nyx", "hoodie", "street"),
}
# The starter blade keeps the reference's glowing yellow sword; every other weapon takes its colours
# from its inventory icon.
SALVAGE = dict(core=(255, 255, 228), m=(255, 240, 130), e=(240, 196, 48), acc=(244, 160, 52), accd=(184, 100, 30),
               grip=(118, 70, 40), glow=True)


def weapon_palette(look):
    if look == "salvage":
        return SALVAGE
    p = os.path.join(ROOT, "art", "placeholder", "wpn-%s.png" % look)
    im = Image.open(p).convert("RGBA")
    w, h = im.size
    head, tail = {}, {}
    sat_best, acc = -1, None
    for y in range(h):
        for x in range(w):
            r, g, b, a = im.getpixel((x, y))
            if a < 200 or (r + g + b) < 60:
                continue
            col = (r, g, b)
            bucket = head if x > w * 0.42 else tail
            bucket[col] = bucket.get(col, 0) + 1
            _, ll, ss = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
            score = ss * min(ll, 1 - ll) * 4
            if score > sat_best:
                sat_best, acc = score, col
    top = sorted(head, key=lambda c: -head[c])[:4] or [(200, 200, 210)]
    lum = lambda c: 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
    m = top[0]
    light = max(top, key=lum)
    dark = min(top, key=lum)
    if light == m:
        light = mix(m, (255, 255, 255), 0.45)
    if dark == m:
        dark = mix(m, (0, 0, 0), 0.4)
    grip = max(tail, key=lambda c: tail[c]) if tail else (60, 50, 50)
    return dict(core=light, m=m, e=dark, acc=acc or light, accd=mix(acc or light, (0, 0, 0), 0.4), grip=grip,
                glow=sat_best > 0.9)


# ---------------------------------------------------------------- canvas
class Canvas:
    def __init__(self):
        self.px = {}
        self.glow = []

    def set(self, x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < FW and 0 <= y < FH:
            self.px[(x, y)] = c

    def get(self, x, y):
        return self.px.get((int(round(x)), int(round(y))))

    def rect(self, x0, y0, x1, y1, c):
        for y in range(int(round(y0)), int(round(y1)) + 1):
            for x in range(int(round(x0)), int(round(x1)) + 1):
                self.set(x, y, c)

    def image(self, outline=True):
        img = Image.new("RGBA", (FW, FH), (0, 0, 0, 0))
        if outline:
            for (x, y) in self.px:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    q = (x + dx, y + dy)
                    if q not in self.px and 0 <= q[0] < FW and 0 <= q[1] < FH:
                        img.putpixel(q, OUT + (255,))
        for (x, y), c in self.px.items():
            img.putpixel((x, y), c + (255,))
        for (x, y), c in self.glow:
            if 0 <= x < FW and 0 <= y < FH and img.getpixel((x, y))[3] == 0:
                img.putpixel((x, y), c)
        return img


# ---------------------------------------------------------------- poses
def pose_params(pose):
    p = dict(bob=0, lL=0, lR=0, sL=0, sR=0, atk=None, dodge=False)
    if pose == "idle1":
        p["bob"] = 1
    elif pose.startswith("walk"):
        i = int(pose[-1])
        p["bob"] = 1 if i in (1, 3) else 0
        p["lL"], p["lR"] = [(2, 0), (0, 0), (0, 2), (0, 0)][i]
        p["sL"], p["sR"] = [(-2, 2), (0, 0), (2, -2), (0, 0)][i]
    elif pose in ("atk0", "atk1"):
        p["atk"] = pose
    elif pose == "dodge":
        p["dodge"] = True
    return p


def body_frame(view, pose):
    """Anchor points shared by every layer for one frame."""
    p = pose_params(pose)
    sq = 5 if p["dodge"] else 0
    top = FOOT - 23 + p["bob"] + sq
    f = dict(p=p, top=top, head_y=top - 12, hip=top + 12, cx=CX - 1 if view == "side" else CX)
    if view == "side" and p["dodge"]:
        f["head_x"] = f["cx"] + 4
    else:
        f["head_x"] = f["cx"] + (1 if view == "side" else 0)
    return f


FAMILY = {"mono_blade": "blade", "twin_razors": "twin", "great_sword": "heavy", "impact_hammer": "hammer",
          "mag_lance": "lance", "rail_rifle": "gun", "bio_caster": "gun", "none": "none"}


def grip(view, pose, cls):
    """Where the hands are and how the weapon is held.
    Returns dict(main=(x,y), off=(x,y) or None, pieces=[(x, y, angle, scale, behind)], flash=bool)."""
    f = body_frame(view, pose)
    p, t, c = f["p"], f["top"], f["cx"]
    fam = FAMILY[cls]
    st = "strike" if p["atk"] == "atk1" else "windup" if p["atk"] == "atk0" else "dodge" if p["dodge"] else "rest"
    sw = p["sR"]
    g = dict(main=None, off=None, pieces=[], flash=False)

    def piece(x, y, a, k=1.0, behind=False):
        g["pieces"].append((x, y, a, k, behind))

    if fam == "none":  # hub cast: empty hands at the sides
        if view == "down":
            g["main"] = (c + 11, t + 9 + sw // 2)
        elif view == "up":
            g["main"] = (c - 11, t + 9 - sw // 2)
        else:
            g["main"] = (c + 3 + sw, t + 9)
        return g
    if view == "down":
        if fam in ("blade", "twin"):
            m = {"rest": (c + 13, t + 8 + sw // 2, 106), "windup": (c + 11, t - 3, -60), "strike": (c + 3, t + 11, 125),
                 "dodge": (c + 10, t + 6, 20)}[st]
            g["main"] = m[:2]
            piece(*m, k=0.62 if fam == "twin" else 1.0)
            if fam == "twin":
                o = {"rest": (c - 13, t + 8 - sw // 2, 74), "windup": (c - 11, t - 3, -120), "strike": (c - 4, t + 11, 55),
                     "dodge": (c - 10, t + 6, 160)}[st]
                g["off"] = o[:2]
                piece(*o, k=0.62)
        elif fam in ("heavy", "hammer"):
            m = {"rest": (c + 12, t + 6, -72), "windup": (c + 10, t - 3, -40), "strike": (c - 2, t + 12, 150),
                 "dodge": (c + 10, t + 6, 15)}[st]
            g["main"] = m[:2]
            if st in ("windup", "strike"):
                g["off"] = (m[0] - 3, m[1] + 1)
            piece(*m)
        elif fam == "lance":
            m = {"rest": (c + 12, t + 9 + sw // 2, -90), "windup": (c + 9, t + 3, 70), "strike": (c + 5, t + 11, 90),
                 "dodge": (c + 10, t + 6, 10)}[st]
            g["main"] = m[:2]
            if st in ("windup", "strike"):
                g["off"] = (m[0] - 4, m[1] - 2)
            piece(m[0], m[1], m[2], 0.55 if st in ("windup", "strike") else 1.0)
        else:  # gun
            m = {"rest": (c + 8, t + 7, -32), "windup": (c + 4, t + 7, 90), "strike": (c + 4, t + 6, 90),
                 "dodge": (c + 9, t + 6, 10)}[st]
            g["main"] = m[:2]
            g["off"] = (c - 4, t + 3) if st == "rest" else (c - 2, t + 6) if st != "dodge" else None
            piece(m[0], m[1], m[2], 0.6 if st in ("windup", "strike") else 1.0)
            g["flash"] = st == "strike"
    elif view == "side":
        if fam in ("blade", "twin"):
            m = {"rest": (c + 5 + sw, t + 9, 75), "windup": (c - 4, t - 4, -150), "strike": (c + 9, t + 5, 25),
                 "dodge": (c + 6, t + 6, 160)}[st]
            g["main"] = m[:2]
            piece(*m, k=0.62 if fam == "twin" else 1.0)
            if fam == "twin":
                o = {"rest": (c + 1 - sw, t + 8, 60), "windup": (c - 6, t - 1, -135), "strike": (c + 6, t + 8, 5),
                     "dodge": (c + 3, t + 7, 170)}[st]
                g["off"] = o[:2]
                piece(*o, k=0.62, behind=True)
        elif fam in ("heavy", "hammer"):
            m = {"rest": (c + 3, t + 5, -125), "windup": (c - 2, t - 2, -165), "strike": (c + 9, t + 7, 35),
                 "dodge": (c + 3, t + 6, 180)}[st]
            g["main"] = m[:2]
            g["off"] = (m[0] - 2, m[1] + 1) if st != "rest" else None
            piece(*m)
        elif fam == "lance":
            m = {"rest": (c + 5 + sw, t + 9, -82), "windup": (c - 1, t + 6, 0), "strike": (c + 9, t + 6, 0),
                 "dodge": (c + 3, t + 6, 175)}[st]
            g["main"] = m[:2]
            g["off"] = (m[0] - 4, m[1]) if st in ("windup", "strike") else None
            piece(*m)
        else:
            m = {"rest": (c + 5, t + 8, -35), "windup": (c + 7, t + 5, 0), "strike": (c + 6, t + 5, -3),
                 "dodge": (c + 4, t + 7, 170)}[st]
            g["main"] = m[:2]
            g["off"] = (c + 2, t + 7) if st != "dodge" else None
            piece(*m)
            g["flash"] = st == "strike"
    else:  # up: weapon in the viewer-left hand, everything is behind the body
        if fam in ("blade", "twin"):
            m = {"rest": (c - 13, t + 8 - sw // 2, 95), "windup": (c - 11, t - 4, -125), "strike": (c - 12, t - 1, -105),
                 "dodge": (c - 10, t + 6, 200)}[st]
            g["main"] = m[:2]
            piece(*m, k=0.62 if fam == "twin" else 1.0, behind=True)
            if fam == "twin":
                o = {"rest": (c + 13, t + 8 + sw // 2, 85), "windup": (c + 11, t - 4, -55), "strike": (c + 12, t - 1, -75),
                     "dodge": (c + 10, t + 6, -20)}[st]
                g["off"] = o[:2]
                piece(*o, k=0.62, behind=True)
        elif fam in ("heavy", "hammer"):
            m = {"rest": (c - 12, t + 6, -108), "windup": (c - 11, t - 2, -145), "strike": (c - 12, t - 1, -100),
                 "dodge": (c - 10, t + 6, 200)}[st]
            g["main"] = m[:2]
            g["off"] = (m[0] + 3, m[1] + 1) if st != "rest" else None
            piece(*m, behind=True)
        elif fam == "lance":
            m = {"rest": (c - 12, t + 9 - sw // 2, -90), "windup": (c - 13, t + 5, -92), "strike": (c - 14, t - 1, -92),
                 "dodge": (c - 10, t + 6, 190)}[st]
            g["main"] = m[:2]
            g["off"] = (m[0] + 3, m[1] + 3) if st in ("windup", "strike") else None
            piece(*m, behind=True)
        else:
            m = {"rest": (c - 14, t + 7, -100), "windup": (c - 15, t + 2, -95), "strike": (c - 15, t + 3, -95),
                 "dodge": (c - 9, t + 6, 190)}[st]
            g["main"] = m[:2]
            g["off"] = (m[0] + 3, m[1] + 4) if st != "dodge" else None
            piece(*m, behind=True)
            g["flash"] = st == "strike"
    return g


# ---------------------------------------------------------------- layers
def draw_face(view, pose, fid):
    """A bare chibi head for the hub cast: skin, hair and a simple face."""
    F = FACES[fid]
    f = body_frame(view, pose)
    c = Canvas()
    hxp, hy, r = f["head_x"], f["head_y"], 9
    skin, sd = F["skin"], mix(F["skin"], (40, 20, 30), 0.3)
    hair, hd = F["hair"], mix(F["hair"], (0, 0, 0), 0.35)
    hl = mix(F["hair"], (255, 255, 255), 0.3)
    st = F["style"]
    if st == "long":  # hair falls behind the shoulders
        c.rect(hxp - r, hy, hxp + r, hy + 9, hd)
    if st == "bun" and view != "down":
        for y in range(-3, 4):
            for x in range(-3, 4):
                if x * x + y * y <= 9:
                    c.set(hxp + (-r + 1 if view == "side" else 0) + x, hy - r - 1 + y + (4 if view == "side" else 0), hair)
    for y in range(-r, r + 1):
        for x in range(-r, r + 1):
            if x * x + y * y > r * r + r * 0.6:
                continue
            c.set(hxp + x, hy + y, sd if (x + y * 0.6) > r * 0.55 else skin)
    # hair cap
    for y in range(-r - 1, r + 1):
        for x in range(-r - 1, r + 2):
            d = x * x + y * y
            if d > (r + 1) * (r + 1) + 1:
                continue
            if view == "up":
                inside = y < r - 2
            elif view == "side":
                inside = y < -3 + (0 if st != "crop" else -1) or x < -2
            else:
                fringe = -3 if st != "side" else (-1 if x < 2 else -4)
                inside = y < fringe or (st in ("long", "bun") and abs(x) > r - 2 and y < 4)
                if st == "crop":
                    inside = y < -5 or (abs(x) > r - 1 and y < -1)
            if inside:
                c.set(hxp + x, hy + y, hl if (x + y) < -r else hd if (x + y * 0.6) > r * 0.5 else hair)
    if st == "bun" and view == "down":
        c.rect(hxp - 2, hy - r - 3, hxp + 2, hy - r - 1, hair)
    if st == "side" and view != "up":  # long swept fringe over one eye
        c.rect(hxp + 1, hy - 4, hxp + 6, hy - 2, hair)
        c.set(hxp + 5, hy - 1, hair)
    if view == "down":
        for ex in (-3, 3):
            c.rect(hxp + ex, hy + 1, hxp + ex, hy + 2, (30, 20, 30))
        c.set(hxp, hy + 5, sd)
        c.rect(hxp - 1, hy + 5, hxp + 1, hy + 5, mix(skin, (120, 40, 50), 0.5))
        if F["extra"] == "glasses":
            for ex in (-3, 3):
                c.rect(hxp + ex - 2, hy, hxp + ex + 2, hy, (60, 220, 230))
                c.rect(hxp + ex - 2, hy + 3, hxp + ex + 2, hy + 3, (60, 220, 230))
                c.set(hxp + ex - 2, hy + 1, (60, 220, 230))
                c.set(hxp + ex + 2, hy + 1, (60, 220, 230))
        if F["extra"] == "goggles":
            c.rect(hxp - 7, hy - 6, hxp + 7, hy - 5, (40, 30, 60))
            c.rect(hxp - 5, hy - 7, hxp - 2, hy - 5, (64, 228, 255))
            c.rect(hxp + 2, hy - 7, hxp + 5, hy - 5, (64, 228, 255))
        if F["extra"] == "beard":
            c.rect(hxp - 5, hy + 4, hxp + 5, hy + 7, hair)
            c.rect(hxp - 3, hy + 8, hxp + 3, hy + 8, hd)
            c.rect(hxp - 1, hy + 5, hxp + 1, hy + 5, mix(skin, (120, 40, 50), 0.5))
    elif view == "side":
        c.rect(hxp + 4, hy + 1, hxp + 4, hy + 2, (30, 20, 30))
        if F["extra"] == "glasses":
            c.rect(hxp + 2, hy, hxp + 6, hy, (60, 220, 230))
        if F["extra"] == "goggles":
            c.rect(hxp + 1, hy - 7, hxp + 6, hy - 5, (64, 228, 255))
        if F["extra"] == "beard":
            c.rect(hxp + 1, hy + 4, hxp + 8, hy + 7, hair)
    return c.image()


def draw_head(view, pose, look):
    if look.startswith("face:"):
        return draw_face(view, pose, look[5:])
    P = HEADS[look]
    f = body_frame(view, pose)
    c = Canvas()
    hxp, hy, r = f["head_x"], f["head_y"], 10
    feat = P["feat"]
    if feat == "horns":
        for sx in ((-1, 1) if view != "side" else (-1,)):
            bx = hxp + sx * 7 if view != "side" else hxp - 4
            for i in range(6):
                c.set(bx + sx * (i // 2), hy - 8 - i, P["r"] if i < 4 else P["rd"])
                c.set(bx + sx * (i // 2) + sx, hy - 8 - i, P["r"])
    if feat == "antennae":
        for sx in ((-1, 1) if view != "side" else (-1,)):
            bx = hxp + sx * 4 if view != "side" else hxp - 2
            for i in range(7):
                c.set(bx + sx * (i // 3) - (i // 2 if view == "side" else 0), hy - 9 - i, P["l"] if i < 5 else P["v"])
    if feat == "crystal":
        for ox, hgt in ((-4, 4), (0, 7), (4, 4)):
            for i in range(hgt):
                c.set(hxp + ox, hy - 9 - i, P["l"] if i < hgt - 1 else P["s"])
                if i < hgt - 2:
                    c.set(hxp + ox + 1, hy - 9 - i, P["m"])
    for y in range(-r, r + 1):
        for x in range(-r, r + 1):
            if x * x + y * y > r * r + r * 0.6:
                continue
            s = (x + y * 1.2) / r
            c.set(hxp + x, hy + y, P["l"] if s < -0.7 else P["m"] if s < 0.55 else P["d"])
    for i in range(4):
        c.set(hxp - 5 + i, hy - 6 - (i > 1), P["s"])
    c.set(hxp - 6, hy - 4, P["s"])
    if feat == "hood":
        # a cloth cap over the dome with a draped rim
        for y in range(-r - 1, -2):
            for x in range(-r - 1, r + 2):
                if x * x + y * y <= (r + 1) * (r + 1) + 2:
                    c.set(hxp + x, hy + y, P["r"] if (x + y) % 5 else P["rd"])
        c.rect(hxp - r - 1, hy - 3, hxp + r + 1, hy - 2, P["rd"])
    else:
        for a in range(196, 345, 3):
            t = math.radians(a)
            for k, rr in enumerate((r + 1, r + 2)):
                c.set(hxp + math.cos(t) * rr, hy + math.sin(t) * rr, P["r"] if (a // 12 + k) % 2 == 0 else P["rd"])
    if view == "side":
        c.rect(hxp - 4, hy - 2, hxp - 1, hy + 4, P["r"])
        c.rect(hxp - 3, hy - 1, hxp - 2, hy + 3, P["rd"])
        c.set(hxp - 4, hy - 2, P["m"])
        c.set(hxp - 4, hy + 4, P["m"])
    elif feat != "hood":
        for sx in (-1, 1):
            ex = hxp + sx * (r + 1)
            c.rect(min(ex, ex + 2 * sx), hy - 2, max(ex, ex + 2 * sx), hy + 4, P["r"])
            c.rect(min(ex, ex + sx), hy - 1, max(ex, ex + sx), hy + 3, P["rd"] if sx > 0 else P["r"])
    if view == "down":
        c.rect(hxp - 7, hy - 1, hxp + 7, hy + 2, P["v"])
        c.rect(hxp - 8, hy, hxp - 8, hy + 1, P["vd"])
        c.rect(hxp + 8, hy, hxp + 8, hy + 1, P["vd"])
        c.rect(hxp - 6, hy - 1, hxp + 2, hy - 1, P["vl"])
        c.rect(hxp - 7, hy + 2, hxp + 7, hy + 2, P["vd"])
        if feat == "horns":  # fang mask under the visor
            for x in range(-5, 6, 2):
                c.set(hxp + x, hy + 5, P["r"])
                c.set(hxp + x, hy + 6, P["rd"])
    elif view == "side":
        c.rect(hxp + 1, hy - 1, hxp + r, hy + 2, P["v"])
        c.rect(hxp + 2, hy - 1, hxp + 7, hy - 1, P["vl"])
        c.rect(hxp + 1, hy + 2, hxp + r, hy + 2, P["vd"])
        if feat == "horns":
            for x in range(3, 10, 2):
                c.set(hxp + x, hy + 5, P["r"])
    else:
        c.rect(hxp - 4, hy + 4, hxp + 4, hy + 4, P["d"])
    return c.image()


def draw_legs(view, pose, look):
    P = LEGS[look]
    f = body_frame(view, pose)
    p, hip, cx = f["p"], f["hip"], f["cx"]
    c = Canvas()

    def leg(x, foot, lift=0, w=5):
        bt = P["boot"]
        c.rect(x, hip, x + w - 1, foot - bt - lift, P["l"])
        c.rect(x, hip, x, foot - bt - lift, P["ld"])
        c.rect(x - 1, foot - bt - lift, x + w, foot - lift, P["b"])
        c.rect(x - 1, foot - lift, x + w, foot - lift, P["bd"])
        c.rect(x, foot - bt - lift, x + w - 1, foot - bt - lift, P["bl"])
        if look == "hex":  # knee spike
            c.set(x + w // 2, foot - bt - lift - 4, P["bl"])
            c.set(x + w // 2, foot - bt - lift - 3, P["b"])

    if view == "side":
        stride = {0: 0, 2: 3, -2: -3}
        if p["dodge"]:
            leg(cx - 5, FOOT, w=4)
            leg(cx + 2, FOOT - 1, w=4)
        else:
            leg(cx - 4 + stride.get(p["sL"], 0), FOOT, lift=p["lL"])
            leg(cx + 1 + stride.get(p["sR"], 0), FOOT, lift=p["lR"])
    elif p["dodge"]:
        leg(CX - 7, FOOT - 1)
        leg(CX + 3, FOOT - 1)
    else:
        leg(CX - 6, FOOT, lift=p["lL"])
        leg(CX + 1, FOOT, lift=p["lR"])
    return c.image()


def draw_upper(view, pose, look, cls):
    P = UPPERS[look]
    f = body_frame(view, pose)
    p, top, cx = f["p"], f["top"], f["cx"]
    g = grip(view, pose, cls)
    c = Canvas()
    w = (7 if view != "side" else 6) - (1 if P["feat"] == "slim" else 0)
    bottom = top + 10
    big = P["feat"] == "big"

    def fist(x, y):
        c.rect(x - 2, y - 2, x + 2, y + 2, P["bl"])
        c.rect(x - 2, y + 2, x + 2, y + 2, P["b"])
        c.rect(x - 2, y - 2, x, y - 2, P["s"])
        if P["feat"] == "embers":
            c.set(x + 1, y, P["em"])
            c.glow.append(((x + 3, y), P["em"] + (90,)))

    def arm(sx, sy, hx_, hy_):
        n = max(abs(hx_ - sx), abs(hy_ - sy), 1)
        for i in range(n + 1):
            t = i / n
            x, y = sx + (hx_ - sx) * t, sy + (hy_ - sy) * t
            c.rect(x - 1, y - 1, x + 1, y + 1, P["bd"])
        fist(hx_, hy_)

    def shoulder(x, y, flip):
        y -= 1
        ww = 8 if big else 6
        x = x - 1 if (big and not flip) else x
        c.rect(x, y, x + ww, y + 5, P["s"])
        c.rect(x, y + 5, x + ww, y + 5, P["sd"])
        c.rect(x + (1 if flip else 0), y, x + ww - (0 if flip else 1), y + 1, P["sl"])
        if P["feat"] == "spikes":
            for k in range(3):
                bx = x + 1 + k * 2 + (1 if flip else 0)
                c.set(bx, y - 1 - (k % 2), P["sl"])
                c.set(bx, y - 1, P["s"])
        if P["feat"] == "fur":
            for k in range(ww + 1):
                c.set(x + k, y - (k % 2), P["col"])

    if view == "down":
        main_sh, off_sh = (cx + 9, top + 3), (cx - 9, top + 3)
    elif view == "up":
        main_sh, off_sh = (cx - 9, top + 3), (cx + 9, top + 3)
    else:
        main_sh, off_sh = (cx + 1, top + 3), (cx - 2, top + 3)
    off = g["off"]
    if off is None:
        if view == "side":
            off = (cx - 4 - p["sR"], top + 9)
        else:
            sx = -1 if view == "down" else 1
            off = (cx + sx * 11, top + 9 + (p["sL"] if view == "down" else p["sR"]) // 2)
    if view == "side":
        arm(off_sh[0], off_sh[1], off[0], off[1])  # back arm behind the body
    if P["feat"] == "mantle" and view != "side":
        for sx in (-1, 1):
            c.rect(cx + sx * (w + 1) - (1 if sx > 0 else 0), top + 2, cx + sx * (w + 1) + (0 if sx > 0 else 1), bottom + 3, P["sd"])
    if P["feat"] == "mantle" and view == "side":
        c.rect(cx - w - 2, top + 1, cx - w, bottom + 4, P["sd"])
    c.rect(cx - w, top, cx + w, bottom, P["b"])
    c.rect(cx - w, top, cx - w + 1, bottom, P["bd"])
    if view == "down":
        c.rect(cx - w + 2, top + 1, cx + w - 2, bottom - 2, P["ch"])
        ex, ey = cx, top + 3
    elif view == "side":
        c.rect(cx - 1, top + 1, cx + w - 1, bottom - 2, P["ch"])
        ex, ey = cx + 3, top + 3
    else:
        c.rect(cx - w + 2, top + 1, cx + w - 2, bottom - 3, P["bl"])
        c.rect(cx, top + 1, cx, bottom - 3, P["b"])
        ex = ey = None
    if P["feat"] == "segments" and view != "side":
        for yy in (top + 4, top + 7):
            c.rect(cx - w + 2, yy, cx + w - 2, yy, P["bd"])
    if P["feat"] == "chain":
        for yy in range(top + 1, bottom - 1, 2):
            for xx in range(cx - w + 2 + (yy % 4 == 0), cx + w - 1, 2):
                if c.get(xx, yy) == P["ch"]:
                    c.set(xx, yy, P["bl"])
    if ex is not None:
        em, k = P["em"], P["emb"]
        side = view == "side"
        if k == "T":
            if side:
                c.rect(ex - 1, ey, ex + 1, ey, em)
                c.rect(ex, ey, ex, ey + 3, em)
            else:
                c.rect(ex - 3, ey, ex + 3, ey + 1, em)
                c.rect(ex - 1, ey, ex, ey + 5, em)
        elif k == "stripe":
            c.rect(ex, ey - 1, ex + (0 if side else 1), ey + 5, em)
        elif k == "diamond":
            for d in range(3):
                c.rect(ex - d, ey + d, ex + d, ey + d, em)
                c.rect(ex - d, ey + 4 - d, ex + d, ey + 4 - d, em)
        elif k == "bar":
            c.rect(ex - (1 if side else 4), ey + 1, ex + (1 if side else 4), ey + 2, em)
        elif k == "chevron":
            for d in range(4 if not side else 2):
                c.set(ex - d, ey + d, em)
                c.set(ex + d, ey + d, em)
        elif k == "fang":
            for d in range(3):
                c.set(ex - 2 + d // 2, ey + d * 2, em)
                c.set(ex + 2 - d // 2, ey + d * 2, em)
        elif k == "bolt":
            for dx, dy in ((1, 0), (0, 1), (-1, 2), (0, 2), (1, 3), (0, 4), (-1, 5)):
                c.set(ex + dx, ey + dy, em)
        elif k == "ember":
            c.rect(ex - 1, ey + 1, ex + 1, ey + 3, em)
            c.set(ex, ey, em)
            c.glow.append(((ex, ey - 1), em + (90,)))
    if P["feat"] == "coat":  # coat tails over the hips
        c.rect(cx - w, bottom + 2, cx + w, bottom + 6, P["b"])
        c.rect(cx - w, bottom + 2, cx - w + 1, bottom + 6, P["bd"])
        if view == "down":
            c.rect(cx, bottom + 2, cx, bottom + 6, P["bd"])
        c.rect(cx - w, bottom + 6, cx + w, bottom + 6, P["bd"])
    c.rect(cx - w, bottom + 1, cx + w, bottom + 1, P["bd"])
    if view != "up":
        c.rect(cx - 1, bottom + 1, cx + 1, bottom + 1, P["sl"])
    c.rect(cx - 4, top - 1, cx + 4, top, P["col"])
    if view == "side":
        shoulder(cx - 3, top, False)
        arm(main_sh[0], main_sh[1], g["main"][0], g["main"][1])
    else:
        arm(off_sh[0], off_sh[1], off[0], off[1])
        shoulder(cx - 13, top, False)
        shoulder(cx + 7, top, True)
        arm(main_sh[0], main_sh[1], g["main"][0], g["main"][1])
    return c.image()


def draw_weapon(view, pose, look, cls, behind):
    W = weapon_palette(look)
    g = grip(view, pose, cls)
    fam = FAMILY[cls]
    c = Canvas()
    for (hx_, hy_, ang, k, bh) in g["pieces"]:
        if bh != behind:
            continue
        a = math.radians(ang)
        dx, dy = math.cos(a), math.sin(a)
        px_, py_ = -dy, dx

        def at(i, j=0):
            return hx_ + dx * i + px_ * j, hy_ + dy * i + py_ * j

        def glow(x, y):
            if W["glow"]:
                c.glow.append(((int(round(x)), int(round(y))), W["m"] + (70,)))

        if fam in ("blade", "twin", "heavy"):
            L = int(round((20 if fam == "heavy" else 14) * k))
            half = 2 if fam == "heavy" else 1
            for i in range(1, 4 if fam != "twin" else 3):
                c.set(*at(-i), W["grip"])
            c.set(*at(-4 if fam != "twin" else -3), W["accd"])
            gw = 4 if fam == "heavy" else 3 if fam == "blade" else 2
            for j in range(-gw, gw + 1):
                c.set(*at(1, j), W["acc"] if abs(j) < gw else W["accd"])
                if fam != "twin":
                    c.set(*at(2, j * 0.6), W["accd"])
            for i in range(3, L + 1):
                for j in range(-half, half + 1):
                    col = W["core"] if j == 0 else W["m"] if j < 0 else W["e"]
                    if i >= L - 1 and abs(j) == half:
                        continue
                    c.set(*at(i, j), col)
                glow(*at(i, half + 2))
                glow(*at(i, -half - 2))
            c.set(*at(L + 1), W["m"])
            if fam == "twin":  # hooked tip
                c.set(*at(L, half + 1), W["m"])
        elif fam == "hammer":
            L = 12
            for i in range(-3, L):
                c.set(*at(i), W["grip"])
            for i in range(L, L + 6):
                for j in range(-4, 5):
                    col = W["m"] if abs(j) < 4 and L < i < L + 5 else W["e"]
                    c.set(*at(i, j), col)
            for i in range(L + 2, L + 4):
                for j in (-1, 0, 1):
                    c.set(*at(i, j), W["acc"])
            glow(*at(L + 3, 6))
        elif fam == "lance":
            L = int(round(24 * k))
            for i in range(-4, L):
                c.set(*at(i), W["e"] if i < 0 else W["m"])
                if i > 0 and i % 6 == 0:
                    c.set(*at(i, 1), W["acc"])
                    c.set(*at(i, -1), W["acc"])
            for i in range(L, L + 5):
                hw = 1 if i < L + 3 else 0
                for j in range(-hw, hw + 1):
                    c.set(*at(i, j), W["core"])
            glow(*at(L + 2, 2))
        else:  # gun
            caster = cls == "bio_caster"
            L = int(round(14 * k))
            for i in range(-5, 0):
                c.set(*at(i), W["grip"])
                c.set(*at(i, 1), W["grip"])
            for i in range(0, L):
                c.set(*at(i), W["m"])
                c.set(*at(i, -1), W["core"] if i % 4 else W["acc"])
                if i < L - 4:
                    c.set(*at(i, 1), W["e"])
            if caster:
                for i in range(2, 7):
                    for j in range(-3, 4):
                        if (i - 4) ** 2 + j * j <= 7:
                            c.set(*at(i, j), W["acc"] if (i - 4) ** 2 + j * j > 2 else W["core"])
                glow(*at(4, 4))
            else:
                c.set(*at(3, 2), W["e"])
                c.set(*at(4, 2), W["e"])
            if g["flash"]:
                tip = at(L + 1)
                for j in range(-2, 3):
                    for i in range(0, 3 - abs(j)):
                        x, y = tip[0] + dx * i + px_ * j, tip[1] + dy * i + py_ * j
                        c.set(x, y, (255, 255, 230) if abs(j) < 1 else W["acc"])
    return c.image(outline=True)


# ---------------------------------------------------------------- sheets
DOWN_SHIFT = None


def compose(imgs):
    out = Image.new("RGBA", imgs[0].size, (0, 0, 0, 0))
    for im in imgs:
        out.alpha_composite(im)
    return out


def down_pose(frame):
    """The knocked-down frame: the side idle frame laid flat (same shift for every layer)."""
    global DOWN_SHIFT
    if DOWN_SHIFT is None:
        base = compose([draw_legs("side", "idle0", "guild"), draw_upper("side", "idle0", "jacket", "mono_blade"),
                        draw_head("side", "idle0", "cyan")]).rotate(-90, expand=True)
        x0, y0, x1, y1 = base.getbbox()
        DOWN_SHIFT = (CX - (x0 + x1) // 2, FOOT + 1 - y1)
    rot = frame.rotate(-90, expand=True)
    out = Image.new("RGBA", (FW, FH), (0, 0, 0, 0))
    out.paste(rot, DOWN_SHIFT, rot)
    return out


def frames(frame_fn):
    """All frames of one layer: {(dir, pose): image}."""
    out = {}
    for d in DIRS:
        for pz in POSES:
            out[(d, pz)] = down_pose(frame_fn("side", "idle0")) if pz == "down" else frame_fn(d, pz)
    return out


def sheet(frame_fn):
    fr = frame_fn if isinstance(frame_fn, dict) else frames(frame_fn)
    img = Image.new("RGBA", (FW * len(POSES), FH * len(DIRS)), (0, 0, 0, 0))
    for j, d in enumerate(DIRS):
        for i, pz in enumerate(POSES):
            img.paste(fr[(d, pz)], (i * FW, j * FH), fr[(d, pz)])
    return img


def weapon_looks():
    d = json.load(open(os.path.join(ROOT, "data", "items.json")))
    out = {}
    for v in d["ITEMS"].values():
        if v.get("kind") == "gear" and v.get("slot") == "weapon":
            out[v["look"]] = v.get("weaponClass", "mono_blade")
    return out


def main(args):
    os.makedirs(OUT_DIR, exist_ok=True)
    w = os.path.join
    if "--preview-only" not in args:
        for look in HEADS:
            sheet(lambda d, pz: draw_head(d, pz, look)).save(w(OUT_DIR, "head-%s.png" % look))
        for look in [k for k in LEGS if k not in CAST_ONLY]:
            sheet(lambda d, pz: draw_legs(d, pz, look)).save(w(OUT_DIR, "legs-%s.png" % look))
        for look in [k for k in UPPERS if k not in CAST_ONLY]:
            for cls in [k for k in FAMILY if k != "none"]:
                sheet(lambda d, pz: draw_upper(d, pz, look, cls)).save(w(OUT_DIR, "upper-%s-%s.png" % (look, cls)))
        for look, cls in weapon_looks().items():
            for tag, bh in (("wpnb", True), ("wpnf", False)):
                sheet(lambda d, pz: draw_weapon(d, pz, look, cls, bh)).save(w(OUT_DIR, "%s-%s.png" % (tag, look)))
        for cid, (h, u, l) in CAST.items():
            sheet(lambda d, pz: compose([draw_legs(d, pz, l), draw_upper(d, pz, u, "none"), draw_head(d, pz, h)])
                  ).save(w(OUT_DIR, "cast-%s.png" % cid))
        meta = {"frame": [FW, FH], "foot": FOOT, "poses": POSES, "dirs": DIRS, "weapons": weapon_looks(),
                "heads": list(HEADS), "uppers": [k for k in UPPERS if k not in CAST_ONLY],
                "legs": [k for k in LEGS if k not in CAST_ONLY], "cast": list(CAST)}
        json.dump(meta, open(w(OUT_DIR, "chibi.json"), "w"), indent=1)
    if "--preview" in args:
        preview(args[args.index("--preview") + 1])


def full(look_h, look_u, look_l, wlook, cls):
    def fn(d, pz):
        if pz == "down":
            return down_pose(fn("side", "idle0"))
        return compose([draw_weapon(d, pz, wlook, cls, True), draw_legs(d, pz, look_l), draw_upper(d, pz, look_u, cls),
                        draw_head(d, pz, look_h), draw_weapon(d, pz, wlook, cls, False)])
    return fn


def preview(out):
    os.makedirs(out, exist_ok=True)
    bg = (14, 12, 40, 255)
    reps = {}
    for look, cls in weapon_looks().items():
        reps.setdefault(cls, look)
    cols = [("down", "idle0"), ("down", "atk0"), ("down", "atk1"), ("side", "idle0"), ("side", "atk0"), ("side", "atk1"),
            ("up", "idle0"), ("up", "atk1")]
    img = Image.new("RGBA", (len(cols) * FW, len(reps) * FH), bg)
    for r, (cls, look) in enumerate(reps.items()):
        fn = full("cyan", "jacket", "guild", look, cls)
        for k, (d, pz) in enumerate(cols):
            img.alpha_composite(fn(d, pz), (k * FW, r * FH))
    img.resize((img.width * 3, img.height * 3), Image.NEAREST).save(os.path.join(out, "weapons.png"))
    combos = [("cyan", "jacket", "guild"), ("stalker", "chitin", "hex"), ("prism", "glass", "glass"), ("rift", "riftfang", "rift"),
              ("spore", "maw", "mire"), ("rift", "iron", "rift"), ("stalker", "shrike", "hex"), ("cyan", "ash", "guild")]
    img = Image.new("RGBA", (len(combos) * FW, 3 * FH), bg)
    for k, (h, u, l) in enumerate(combos):
        fn = full(h, u, l, "salvage", "mono_blade")
        for r, d in enumerate(DIRS):
            img.alpha_composite(fn(d, "idle0"), (k * FW, r * FH))
    img.resize((img.width * 3, img.height * 3), Image.NEAREST).save(os.path.join(out, "armor.png"))
    img = Image.new("RGBA", (len(CAST) * FW, 3 * FH), bg)
    for k, (cid, (h, u, l)) in enumerate(CAST.items()):
        for r, d in enumerate(DIRS):
            img.alpha_composite(compose([draw_legs(d, "idle0", l), draw_upper(d, "idle0", u, "none"), draw_head(d, "idle0", h)]),
                                (k * FW, r * FH))
    img.resize((img.width * 3, img.height * 3), Image.NEAREST).save(os.path.join(out, "cast.png"))


if __name__ == "__main__":
    main(sys.argv[1:])
