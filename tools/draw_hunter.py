#!/usr/bin/env python3
"""Code-drawn isometric hunter (replaces the SpriteCook sheets).

Draws the hunter as pixel art from a small 2D puppet: two-bone legs and arms, torso, long coat
with tails that trail the motion, and a helmet with a glowing visor. Two views, like the SpriteCook
iso set the game already plays: "front" faces screen down-right, "back" faces screen up-right; the
game mirrors both for the left-hand diagonals.

Look (from Dennis's two reference shots, 2026-12-11): dark gunmetal armour, long charcoal coat with
a purple lining and cyan trim, cyan visor glow (armour sets can recolour it: see PALETTES).

Writes art/hunter/base/sheets/<anim>.png (one row per animation), art/hunter/base/hunter_frames.tres,
art/hunter/layers.json and art/hunter/grips.json. Grip points come straight from the puppet's hand,
so held weapons (drawn by the game as their own sprites) always sit in the hand.

Usage: python3 tools/draw_hunter.py [--palette default]
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
FW = FH = 104          # frame size (drawn at 2x detail; the game shows it at ~0.48 scale)
FOOT_Y = 100           # ground line inside the frame
CX = 52

PALETTES = {
    "default": {
        "out": (10, 10, 18), "coat": (38, 40, 60), "coat_l": (66, 70, 100), "coat_d": (22, 22, 36),
        "lining": (92, 38, 128), "lining_l": (140, 62, 190), "lining_d": (52, 20, 76),
        "armor": (66, 72, 92), "armor_l": (118, 128, 156), "armor_d": (36, 38, 52),
        "suit": (50, 52, 64), "suit_l": (80, 84, 102), "suit_d": (28, 29, 38),
        "boot": (30, 30, 38), "boot_l": (52, 52, 64), "boot_d": (16, 16, 22),
        "trim": (70, 240, 255), "visor": (90, 245, 255), "glow": (70, 240, 255),
    },
}

# --------------------------------------------------------------------------------------------
# Raster helpers (numpy boolean masks on the frame grid)


def blank_mask():
    return Image.new("1", (FW, FH), 0)


def m2a(img):
    return np.array(img, dtype=bool)


def shift(m, dx, dy):
    out = np.zeros_like(m)
    h, w = m.shape
    xs0, xs1 = max(0, -dx), min(w, w - dx)
    ys0, ys1 = max(0, -dy), min(h, h - dy)
    out[ys0 + dy:ys1 + dy, xs0 + dx:xs1 + dx] = m[ys0:ys1, xs0:xs1]
    return out


def dilate(m):
    return m | shift(m, 1, 0) | shift(m, -1, 0) | shift(m, 0, 1) | shift(m, 0, -1)


class Canvas:
    def __init__(self):
        self.rgb = np.zeros((FH, FW, 3), dtype=np.float32)
        self.a = np.zeros((FH, FW), dtype=bool)
        self.emit = np.zeros((FH, FW, 3), dtype=np.float32)

    def put(self, m, col):
        self.rgb[m] = col
        self.a |= m

    def part(self, m, pal, key, outline=True, light=1, dark=2):
        """A shaded piece: outline ring, base, lit top-left rim, dark bottom-right band."""
        if not m.any():
            return
        if outline:
            ring = dilate(m) & ~m
            self.put(ring, pal["out"])
        self.put(m, pal[key])
        if dark:
            self.put(m & ~shift(m, -dark, -dark), pal[key + "_d"])
        if light:
            self.put(m & ~shift(m, light, light) & ~(m & ~shift(m, -dark, -dark)), pal[key + "_l"])

    def glow_line(self, pts, col, width=1):
        img = blank_mask()
        d = ImageDraw.Draw(img)
        d.line([tuple(map(round, p)) for p in pts], fill=1, width=width)
        m = m2a(img)
        self.put(m & self.a, col)
        self.emit[m & self.a] = col

    def rim(self, pal):
        """Neon rim light from the street: magenta on the right edge, cool cyan on the left/top."""
        a = self.a
        right = a & ~shift(a, -1, 0)
        left = a & ~shift(a, 1, 0) & ~shift(a, 0, 1)
        mag = np.array((200, 60, 170), dtype=np.float32)
        cyn = np.array((80, 170, 220), dtype=np.float32)
        inner_r = shift(right, -1, 0) & a
        inner_l = shift(left, 1, 0) & a
        self.rgb[inner_r] = self.rgb[inner_r] * 0.45 + mag * 0.55
        self.rgb[inner_l] = self.rgb[inner_l] * 0.6 + cyn * 0.4

    def image(self):
        out = np.zeros((FH, FW, 4), dtype=np.float32)
        out[..., :3] = self.rgb
        out[..., 3] = self.a * 255
        # soft glow: blur the emissive pixels and add them around the trims and visor
        if self.emit.any():
            e = Image.fromarray(np.clip(self.emit, 0, 255).astype(np.uint8))
            b = np.array(e.filter(ImageFilter.GaussianBlur(2.2)), dtype=np.float32)
            lum = b.max(axis=2) / 255.0
            add = lum * 0.55
            inside = self.a
            out[..., :3] = np.where(inside[..., None], np.clip(out[..., :3] + b * 0.25, 0, 255), b)
            out[..., 3] = np.where(inside, 255, np.clip(add * 255 * 0.8, 0, 120))
        return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")


def poly(pts):
    img = blank_mask()
    ImageDraw.Draw(img).polygon([tuple(map(round, p)) for p in pts], fill=1)
    return m2a(img)


def capsule(a, b, r):
    img = blank_mask()
    d = ImageDraw.Draw(img)
    a = tuple(map(float, a))
    b = tuple(map(float, b))
    d.line([a, b], fill=1, width=int(round(r * 2)))
    for p in (a, b):
        d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=1)
    return m2a(img)


def ellipse(c, rx, ry):
    img = blank_mask()
    ImageDraw.Draw(img).ellipse([c[0] - rx, c[1] - ry, c[0] + rx, c[1] + ry], fill=1)
    return m2a(img)


def two_bone(a, b, l1, l2, bend):
    """Joint between a and b for bones l1, l2; bend = +1/-1 picks the side."""
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    d = max(1e-3, math.hypot(dx, dy))
    if d > l1 + l2 - 0.01:
        s = (l1 + l2 - 0.01) / d
        bx, by = ax + dx * s, ay + dy * s
        dx, dy, d = bx - ax, by - ay, l1 + l2 - 0.01
    x = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    h = math.sqrt(max(0.0, l1 * l1 - x * x))
    ux, uy = dx / d, dy / d
    return (ax + ux * x - uy * h * bend, ay + uy * x + ux * h * bend), (bx, by)


def lerp(a, b, t):
    return a + (b - a) * t


def lerp2(a, b, t):
    return (lerp(a[0], b[0], t), lerp(a[1], b[1], t))


def add(a, b):
    return (a[0] + b[0], a[1] + b[1])


# --------------------------------------------------------------------------------------------
# The puppet

THIGH, SHIN = 21.0, 21.0
UPPER, FORE = 15.0, 14.0


def base_pose(view):
    fwd = (0.82, 0.42) if view == "front" else (0.82, -0.42)
    return {
        "view": view, "fwd": fwd,
        "root": (0.0, 0.0),        # whole-body offset
        "crouch": 0.0,             # hips/torso drop
        "lean": 0.0,               # shoulders shift along x
        "footN": (47.0, FOOT_Y - 2), "footF": (59.0, FOOT_Y - 3),
        "liftN": 0.0, "liftF": 0.0,
        "handN": (40.0, 60.0), "handF": (66.0, 59.0),
        "trail": (0.0, 0.0),       # coat tails offset
        "wpn": 80.0, "two_hand": False,
        "head": (0.0, 0.0),
        "visor": 1.0,
    }


def draw_pose(P, pal):
    """Renders one pose and returns (image, grip [x, y, deg, z])."""
    view = P["view"]
    rx, ry = P["root"]
    cr = P["crouch"]
    ln = P["lean"]
    hipN = (48 + rx + ln * 0.3, 57 + ry + cr)
    hipF = (58 + rx + ln * 0.3, 56 + ry + cr)
    pelvis = lerp2(hipN, hipF, 0.5)
    chest = (53 + rx + ln, 40 + ry + cr * 0.9)
    shN = (42 + rx + ln, 31 + ry + cr * 0.85)
    shF = (64 + rx + ln, 30 + ry + cr * 0.85)
    neck = (54 + rx + ln, 25 + ry + cr * 0.85)
    head = (55 + rx + ln * 1.1 + P["head"][0], 16 + ry + cr * 0.85 + P["head"][1])
    footN = add(P["footN"], (0, -P["liftN"]))
    footF = add(P["footF"], (0, -P["liftF"]))
    kneeN, ankN = two_bone(hipN, footN, THIGH, SHIN, 1)
    kneeF, ankF = two_bone(hipF, footF, THIGH, SHIN, 1)
    # weapon hand: the near hand in front view, the far hand in back view
    grip_hand = "N" if view == "front" else "F"
    handN, handF = P["handN"], P["handF"]
    wa = math.radians(P["wpn"])
    if P["two_hand"]:
        g = handN if grip_hand == "N" else handF
        other = (g[0] + math.cos(wa) * 9, g[1] + math.sin(wa) * 9)
        if grip_hand == "N":
            handF = other
        else:
            handN = other
    elbN, handN = two_bone(shN, handN, UPPER, FORE, -1)
    elbF, handF = two_bone(shF, handF, UPPER, FORE, 1)
    trail = P["trail"]
    hem_y = 86 + ry + cr * 0.5

    cv = Canvas()
    waistN = (46 + rx + ln * 0.6, 50 + ry + cr * 0.95)
    waistF = (60 + rx + ln * 0.6, 49 + ry + cr * 0.95)
    hem = 76 + ry + cr * 0.7
    tx, ty = trail

    def leg(hip, knee, ank, far):
        cv.part(capsule(hip, knee, 4.6), pal, "suit")
        cv.part(capsule(knee, lerp2(knee, ank, 0.45), 3.8), pal, "suit")
        # armoured boot up to mid-shin, with a sole and toe cap pointing the way he faces
        d = 1 if view == "front" else 0.6
        toe = (ank[0] + 5.5 * d, ank[1] + 2.0)
        heel = (ank[0] - 2.5, ank[1] + 2.5)
        cv.part(capsule(lerp2(knee, ank, 0.4), ank, 4.0) | poly([heel, (ank[0] - 3, ank[1] - 2), (toe[0] - 2, ank[1] - 1), (toe[0] + 1, toe[1] + 0.5), (toe[0] - 1, toe[1] + 2), (heel[0], heel[1] + 1)]),
                pal, "boot", light=1, dark=1)
        cv.glow_line([lerp2(knee, ank, 0.55), lerp2(knee, ank, 0.8)], pal["trim"])
        cv.part(poly([(knee[0] - 3.5, knee[1] - 3), (knee[0] + 3.5, knee[1] - 3.5), (knee[0] + 3, knee[1] + 3), (knee[0] - 3, knee[1] + 3.5)]), pal, "armor", light=1, dark=1)

    def arm(sh, elb, hand, far):
        cv.part(capsule(sh, elb, 3.6), pal, "suit")
        cv.part(capsule(elb, hand, 3.2), pal, "armor", light=1, dark=1)
        cv.part(ellipse(elb, 3.0, 2.8), pal, "armor", light=1, dark=1)
        cv.part(ellipse(hand, 2.9, 2.9), pal, "boot", light=1, dark=1)
        cv.glow_line([lerp2(elb, hand, 0.35), lerp2(elb, hand, 0.75)], pal["trim"])

    def skirt_back():
        # inside of the coat skirt behind the legs (lining) / the back of the skirt
        m = poly([(waistN[0] - 4, waistN[1]), (waistF[0] + 4, waistF[1]), (waistF[0] + 11 + tx * 0.3, hem - 1 + ty * 0.3),
                  (lerp(waistN[0], waistF[0], 0.4) + tx, hem + 5 + ty), (waistN[0] - 12 + tx * 0.7, hem + ty * 0.7)])
        cv.part(m, pal, "lining" if view == "front" else "coat")
        if view == "back":
            cv.glow_line([(lerp(waistN[0], waistF[0], 0.45), waistN[1] + 2), (lerp(waistN[0], waistF[0], 0.4) + tx, hem + 4 + ty)], pal["lining_l"])

    def torso():
        if view == "front":
            # fitted coat body over the shoulders, open to show the chest plate
            cv.part(poly([(shN[0] - 3, shN[1] - 1), (shF[0] + 3, shF[1] - 1), (waistF[0] + 2, waistF[1]), (waistN[0] - 2, waistN[1] + 1)]), pal, "coat")
            plate = poly([(chest[0] - 7, shN[1] + 1), (chest[0] + 8, shF[1] + 1), (chest[0] + 6, waistF[1] - 1), (chest[0] - 5, waistN[1]),])
            cv.part(plate, pal, "armor", light=1, dark=2)
            # abdominal plates and the glowing core
            for k in (0.55, 0.75):
                y = lerp(shN[1], waistN[1], k)
                cv.put(poly([(chest[0] - 5, y), (chest[0] + 6, y - 0.5), (chest[0] + 6, y + 0.6), (chest[0] - 5, y + 1)]) & cv.a, pal["armor_d"])
            cv.glow_line([(chest[0] + 1, shN[1] + 5), (chest[0] + 1, shN[1] + 8)], pal["trim"], 2)
            cv.glow_line([(chest[0] - 7, shN[1] + 1), (chest[0] - 5, waistN[1])], pal["trim"])
            cv.glow_line([(chest[0] + 8, shF[1] + 1), (chest[0] + 6, waistF[1] - 1)], pal["trim"])
        else:
            cv.part(poly([(shN[0] - 3, shN[1] - 1), (shF[0] + 3, shF[1] - 1), (waistF[0] + 2, waistF[1]), (waistN[0] - 2, waistN[1] + 1)]), pal, "coat")
            cv.glow_line([(neck[0], neck[1] + 5), (lerp(waistN[0], waistF[0], 0.5), waistN[1])], pal["trim"])
            cv.glow_line([(shN[0] + 1, shN[1] + 4), (shF[0] - 1, shF[1] + 4)], pal["trim"])
        # belt, buckle, pouches
        cv.part(capsule((waistN[0] - 2, waistN[1] + 1.5), (waistF[0] + 2, waistF[1] + 1.5), 2.2), pal, "boot", light=1, dark=1)
        if view == "front":
            bx = lerp(waistN[0], waistF[0], 0.55)
            cv.glow_line([(bx - 1, waistN[1] + 1.5), (bx + 1, waistN[1] + 1.5)], pal["trim"], 2)
            cv.part(poly([(waistN[0] - 1, waistN[1] + 3), (waistN[0] + 4, waistN[1] + 3), (waistN[0] + 4, waistN[1] + 8), (waistN[0] - 1, waistN[1] + 8)]), pal, "armor", light=1, dark=1)

    def skirt_front():
        if view == "front":
            nf = [(waistN[0] - 2, waistN[1] + 1), (lerp(waistN[0], waistF[0], 0.35), waistN[1] + 2),
                  (waistN[0] + 1 + tx * 0.2, hem + 1 + ty * 0.2), (waistN[0] - 13 + tx * 0.8, hem + 2 + ty * 0.8)]
            ff = [(lerp(waistN[0], waistF[0], 0.8), waistF[1] + 2), (waistF[0] + 3, waistF[1]),
                  (waistF[0] + 11 + tx * 0.3, hem - 2 + ty * 0.3), (waistF[0] + 2 + tx * 0.2, hem - 1 + ty * 0.2)]
            for pts in (ff, nf):
                cv.part(poly(pts), pal, "coat")
            cv.glow_line([nf[1], nf[2]], pal["trim"])
            cv.glow_line([ff[0], ff[3]], pal["trim"])
            cv.glow_line([nf[2], nf[3]], pal["lining_l"])
        else:
            m = poly([(waistN[0] - 3, waistN[1] + 1), (waistF[0] + 3, waistF[1]), (waistF[0] + 11 + tx * 0.3, hem - 1 + ty * 0.3),
                      (lerp(waistN[0], waistF[0], 0.5) + 1 + tx * 0.9, hem + 2 + ty * 0.9), (waistN[0] - 12 + tx * 0.7, hem + 1 + ty * 0.7)])
            cv.part(m, pal, "coat")
            cv.glow_line([(lerp(waistN[0], waistF[0], 0.5), waistN[1] + 3), (lerp(waistN[0], waistF[0], 0.5) + 1 + tx * 0.9, hem + 1 + ty * 0.9)], pal["lining_l"])

    def pauldron(sh, far):
        cv.part(poly([(sh[0] - 6, sh[1] + 1), (sh[0] - 3, sh[1] - 4), (sh[0] + 4, sh[1] - 4), (sh[0] + 6, sh[1] + 1), (sh[0] + 4, sh[1] + 5), (sh[0] - 4, sh[1] + 5)]),
                pal, "armor", light=1, dark=2)
        cv.glow_line([(sh[0] - 4, sh[1] + 4), (sh[0] + 4, sh[1] + 4)], pal["trim"])

    def helmet():
        hx, hy = head
        cv.part(poly([(neck[0] - 7, neck[1] - 1), (neck[0] + 7, neck[1] - 2), (neck[0] + 8, neck[1] + 5), (neck[0] - 8, neck[1] + 5)]), pal, "coat")  # high collar
        cv.part(ellipse((hx, hy), 7.6, 8.4), pal, "armor", light=2, dark=2)
        if view == "front":
            vm = poly([(hx - 5, hy - 1.5), (hx + 8, hy - 2.5), (hx + 8, hy + 2), (hx - 4, hy + 2.5)])
            col = tuple(int(c * P["visor"] + 40 * (1 - P["visor"])) for c in pal["visor"])
            cv.put(vm & cv.a, col)
            cv.emit[vm & cv.a] = col
            cv.put(poly([(hx + 1, hy - 1.5), (hx + 6, hy - 2), (hx + 6, hy - 0.5)]) & cv.a, (230, 255, 255))
            cv.part(poly([(hx - 2, hy + 4), (hx + 7, hy + 3), (hx + 5, hy + 8), (hx - 1, hy + 8)]), pal, "armor", light=0, dark=1)
            cv.put(poly([(hx - 6, hy - 6), (hx - 2, hy - 8), (hx - 1, hy - 7), (hx - 5, hy - 4)]) & cv.a, pal["armor_l"])
        else:
            cv.glow_line([(hx + 6.5, hy - 1), (hx + 7.5, hy + 2)], pal["visor"], 2)
            cv.part(poly([(hx - 1, hy - 8), (hx + 2, hy - 8), (hx + 2, hy + 5), (hx - 1, hy + 5)]), pal, "armor", outline=False, light=1, dark=0)
            cv.glow_line([(hx - 5, hy + 5), (hx + 5, hy + 5)], pal["trim"])
        ant0 = (hx - 6, hy - 4)
        cv.glow_line([ant0, (ant0[0] - 2, ant0[1] - 7)], (120, 130, 150))
        cv.put(ellipse((ant0[0] - 2, ant0[1] - 7), 0.8, 0.8), pal["trim"])
        cv.emit[ellipse((ant0[0] - 2, ant0[1] - 7), 0.8, 0.8)] = pal["trim"]

    if view == "front":
        skirt_back()
        arm(shF, elbF, handF, True)
        leg(hipF, kneeF, ankF, True)
        leg(hipN, kneeN, ankN, False)
        torso()
        pauldron(shF, True)
        skirt_front()
        helmet()
        pauldron(shN, False)
        arm(shN, elbN, handN, False)
    else:
        arm(shF, elbF, handF, True)
        leg(hipF, kneeF, ankF, True)
        leg(hipN, kneeN, ankN, False)
        skirt_back()
        torso()
        skirt_front()
        pauldron(shF, True)
        helmet()
        pauldron(shN, False)
        arm(shN, elbN, handN, False)
    cv.rim(pal)

    img = cv.image()
    g = handN if grip_hand == "N" else handF
    if view == "front":
        z = 1
    else:
        z = 1 if (g[1] < head[1] + 4 or g[0] > shF[0] + 8 or g[0] < shN[0] - 6) else -1
    return img, [round(g[0], 1), round(g[1], 1), round(P["wpn"], 1), z]


# --------------------------------------------------------------------------------------------
# Animations: each returns a list of poses for a view


def cyc(t):
    return math.sin(t * math.tau), math.cos(t * math.tau)


def idle(view, n=8, heal=False):
    out = []
    for i in range(n):
        s, c = cyc(i / n)
        P = base_pose(view)
        P["crouch"] = 0.6 + 0.6 * s
        P["trail"] = (-1.0 - 0.8 * c, 0.0)
        if view == "front":
            P["handN"] = (40.0, 61.0 + 0.6 * s)
            P["wpn"] = 78.0
        else:
            P["handF"] = (67.0, 60.0 + 0.6 * s)
            P["wpn"] = 70.0
        if heal:
            t = min(1.0, i / 3.0)
            if view == "front":
                P["handF"] = lerp2((66, 59), (57, 44), t)
            else:
                P["handN"] = lerp2((40, 60), (49, 44), t)
            P["visor"] = 0.75 + 0.25 * c
        out.append(P)
    return out


def locomotion(view, n, stride, lift, bob, arm_sw, trail_k, lean):
    out = []
    fx, fy = (0.82, 0.42) if view == "front" else (0.82, -0.42)
    for i in range(n):
        t = i / n
        s, c = cyc(t)
        P = base_pose(view)
        # feet move along the facing axis: one forward while the other is back, lifted on the swing
        bn = (47.0, FOOT_Y - 2.0)
        bf = (59.0, FOOT_Y - 3.0)
        P["footN"] = (bn[0] + fx * stride * s, bn[1] + fy * stride * s * 0.6)
        P["footF"] = (bf[0] - fx * stride * s, bf[1] - fy * stride * s * 0.6)
        P["liftN"] = max(0.0, c) * lift
        P["liftF"] = max(0.0, -c) * lift
        P["crouch"] = 1.5 - bob * abs(s) + (2.0 if lift > 6 else 0.0)
        P["lean"] = lean
        P["trail"] = (-trail_k * fx - 1.5 * abs(c), -trail_k * fy * 0.4 + 1.5 * abs(s))
        sw = arm_sw * s
        if view == "front":
            P["handN"] = (40.0 - fx * sw, 58.0 - fy * sw * 0.5)
            P["handF"] = (66.0 + fx * sw, 58.0 + fy * sw * 0.5)
            P["wpn"] = 150.0 if lift > 6 else 95.0 + 10 * s
        else:
            P["handN"] = (40.0 + fx * sw, 58.0 + fy * sw * 0.5)
            P["handF"] = (67.0 - fx * sw, 58.0 - fy * sw * 0.5)
            P["wpn"] = 160.0 if lift > 6 else 100.0 - 10 * s
        out.append(P)
    return out


def dodge(view, n=6):
    out = []
    fx, fy = (0.82, 0.42) if view == "front" else (0.82, -0.42)
    for i in range(n):
        t = i / (n - 1)
        k = math.sin(t * math.pi)
        P = base_pose(view)
        P["crouch"] = 14 * k
        P["lean"] = 7 * k
        P["root"] = (fx * 6 * k, fy * 6 * k)
        P["footN"] = (47 + fx * 9 * k, FOOT_Y - 2 + fy * 5 * k)
        P["footF"] = (59 - fx * 7 * k, FOOT_Y - 3 - fy * 3 * k)
        P["trail"] = (-fx * 12 * k - 2, -fy * 4 * k + 3 * k)
        P["head"] = (2 * k, 1 * k)
        if view == "front":
            P["handN"] = (40 - 6 * k, 58 + 4 * k)
            P["handF"] = (68 + 2 * k, 52 + 6 * k)
            P["wpn"] = 160.0
        else:
            P["handN"] = (38, 56 + 4 * k)
            P["handF"] = (70 - 6 * k, 56 + 4 * k)
            P["wpn"] = 170.0
        out.append(P)
    return out


def keyed(view, keys, n, extra=None):
    """Poses tweened through hand/weapon keys: list of (handpos, wpn_deg, crouch, lean)."""
    out = []
    for i in range(n):
        t = i / max(1, n - 1) * (len(keys) - 1)
        a = int(min(len(keys) - 2, math.floor(t)))
        u = t - a
        u = u * u * (3 - 2 * u)
        k0, k1 = keys[a], keys[a + 1]
        P = base_pose(view)
        hand = lerp2(k0[0], k1[0], u)
        if view == "front":
            P["handN"] = hand
        else:
            P["handF"] = hand
        P["wpn"] = lerp(k0[1], k1[1], u)
        P["crouch"] = lerp(k0[2], k1[2], u)
        P["lean"] = lerp(k0[3], k1[3], u)
        if extra:
            extra(P, i / max(1, n - 1))
        out.append(P)
    return out


def stance(P, t, view, step=6.0):
    fx, fy = (0.82, 0.42) if view == "front" else (0.82, -0.42)
    P["footN"] = (47 + fx * step, FOOT_Y - 2 + fy * step * 0.6)
    P["footF"] = (59 - fx * 4, FOOT_Y - 3 - fy * 3)
    P["trail"] = (-3 - 2 * t, 1)


# Hand keys per motion and view: (hand, weapon angle, crouch, lean)
MOTIONS = {
    # sword: wind up over the shoulder, swing down and across, follow through low
    "slash": {
        "front": ([((40, 60), 75, 1, 0), ((36, 42), -120, 2, -2), ((37, 24), -150, 3, -3)],
                  [((37, 24), -150, 3, -3), ((46, 15), -105, 2, -1), ((72, 46), 15, 5, 5), ((63, 63), 120, 6, 4), ((44, 61), 80, 2, 1)]),
        "back": ([((67, 60), 70, 1, 0), ((70, 40), -80, 2, 2), ((63, 18), -70, 3, 2)],
                 [((63, 18), -70, 3, 2), ((52, 12), -120, 2, 1), ((36, 36), 200, 5, -4), ((35, 54), 140, 6, -3), ((65, 60), 75, 2, 0)]),
    },
    # heavy two-handed smash: haul it overhead, slam it down in front
    "smash": {
        "front": ([((44, 56), 100, 2, -1), ((46, 30), -120, 1, -3), ((48, 14), -100, 0, -4)],
                  [((48, 14), -100, 0, -4), ((58, 20), -40, 2, 0), ((72, 60), 50, 9, 7), ((70, 64), 60, 9, 6), ((52, 60), 85, 3, 1)]),
        "back": ([((62, 56), 100, 2, 1), ((60, 30), -80, 1, 2), ((56, 12), -95, 0, 2)],
                 [((56, 12), -95, 0, 2), ((66, 16), -60, 2, 3), ((76, 40), -15, 9, 7), ((74, 44), -10, 9, 6), ((64, 58), 80, 3, 0)]),
    },
    # thrust (lance and the generic attack): draw the hand back, drive it forward
    "attack": {
        "front": ([((42, 54), 20, 2, 0), ((36, 50), 18, 4, -3), ((34, 49), 18, 4, -4)],
                  [((34, 49), 18, 4, -4), ((70, 52), 22, 4, 6), ((76, 53), 22, 4, 7), ((60, 55), 30, 3, 3), ((44, 58), 60, 2, 0)]),
        "back": ([((66, 52), -25, 2, 0), ((62, 54), -25, 4, -2), ((60, 55), -25, 4, -3)],
                 [((60, 55), -25, 4, -3), ((78, 40), -28, 4, 6), ((80, 38), -28, 4, 7), ((72, 46), -25, 3, 3), ((66, 56), 70, 2, 0)]),
    },
    # rifle and caster: shoulder it, fire, recoil
    "aim": {
        "front": ([((44, 56), 60, 2, 0), ((56, 46), 20, 3, 1), ((60, 44), 14, 3, 2)],
                  [((60, 44), 14, 3, 2), ((57, 44), 6, 3, 0), ((59, 44), 12, 3, 1), ((60, 44), 14, 3, 2), ((60, 44), 14, 3, 2)]),
        "back": ([((66, 56), 70, 2, 0), ((68, 42), -25, 3, 1), ((70, 38), -28, 3, 2)],
                 [((70, 38), -28, 3, 2), ((67, 40), -36, 3, 0), ((69, 39), -30, 3, 1), ((70, 38), -28, 3, 2), ((70, 38), -28, 3, 2)]),
    },
}
TWO_HAND = {"smash", "aim"}


def motion(name, view):
    wind, strike = MOTIONS[name][view]
    th = name in TWO_HAND
    def ex(P, t):
        stance(P, t, view)
        P["two_hand"] = th
    return keyed(view, wind, 3, ex), keyed(view, strike, 5, ex)


def hurt(view, n=6):
    out = []
    fx, fy = (0.82, 0.42) if view == "front" else (0.82, -0.42)
    for i in range(n):
        k = math.sin(min(1.0, i / 2.0) * math.pi * 0.5) * (1 - max(0.0, (i - 2) / (n - 2)) * 0.8)
        P = base_pose(view)
        P["lean"] = -7 * k
        P["root"] = (-fx * 3 * k, -fy * 3 * k)
        P["crouch"] = 3 * k
        P["head"] = (-3 * k, -1 * k)
        P["trail"] = (fx * 4 * k, 2 * k)
        P["visor"] = 1 - 0.5 * k
        if view == "front":
            P["handN"] = (36 - 3 * k, 52 - 4 * k)
            P["handF"] = (68 + 2 * k, 50 - 4 * k)
            P["wpn"] = 110 + 30 * k
        else:
            P["handN"] = (38, 52 - 4 * k)
            P["handF"] = (70, 50 - 4 * k)
            P["wpn"] = 120 + 30 * k
        out.append(P)
    return out


def down_frames(view, pal, n=12):
    imgs, grips = [], []
    for i in range(n):
        P = base_pose(view)
        k = min(1.0, i / 5.0)
        P["crouch"] = 20 * k
        P["lean"] = 4 * k
        P["footN"] = (45 - 6 * k, FOOT_Y - 2)
        P["footF"] = (61 + 4 * k, FOOT_Y - 3)
        P["handN"] = (40 + 2 * k, 62 + 14 * k)
        P["handF"] = (66 - 2 * k, 62 + 14 * k)
        P["head"] = (2 * k, 3 * k)
        P["visor"] = 1 - 0.7 * k
        P["wpn"] = 120
        img, g = draw_pose(P, pal)
        fall = max(0.0, (i - 5) / (n - 6))
        if fall > 0:
            f = fall ** 1.6
            img = img.rotate(84 * f, resample=Image.NEAREST, center=(CX, FOOT_Y), translate=(44 * f, -4 * f))
        imgs.append(img)
        grips.append(g)
    return imgs, grips


# --------------------------------------------------------------------------------------------

def render(poses, pal):
    imgs, grips = [], []
    for P in poses:
        img, g = draw_pose(P, pal)
        imgs.append(img)
        grips.append(g)
    return imgs, grips


def main():
    pal_name = "default"
    if "--palette" in sys.argv:
        pal_name = sys.argv[sys.argv.index("--palette") + 1]
    pal = PALETTES[pal_name]
    out_dir = os.path.join(ROOT, "art", "hunter", "base")
    sheets = os.path.join(out_dir, "sheets")
    os.makedirs(sheets, exist_ok=True)
    for f in os.listdir(sheets):
        os.remove(os.path.join(sheets, f))

    anims = []  # (name, frames(list of images), fps, loop, grips or None)
    for view in ("front", "back"):
        im, gr = render(idle(view), pal)
        anims.append(("idle_%s" % view, im, 7, True, gr))
        im, gr = render(idle(view, heal=True), pal)
        anims.append(("heal_%s" % view, im, 7, False, gr))
        im, gr = render(locomotion(view, 8, 7.0, 4.0, 1.2, 6.0, 3.0, 1.0), pal)
        anims.append(("walk_%s" % view, im, 11, True, gr))
        im, gr = render(locomotion(view, 8, 11.0, 7.0, 2.0, 9.0, 7.0, 3.0), pal)
        anims.append(("run_%s" % view, im, 13, True, gr))
        im, gr = render(dodge(view), pal)
        anims.append(("dodge_%s" % view, im, 20, False, gr))
        im, gr = render(hurt(view), pal)
        anims.append(("hurt_%s" % view, im, 16, False, gr))
        for mname in MOTIONS:
            w, s = motion(mname, view)
            im, gr = render(w, pal)
            anims.append(("%s_windup_%s" % (mname, view), im, 12, False, gr))
            im, gr = render(s, pal)
            anims.append(("%s_%s" % (mname, view), im, 18, False, gr))
    im, gr = down_frames("front", pal)
    anims.append(("down", im, 10, False, None))

    grips = {}
    ext, subs, alist = [], [], []
    for name, frames, fps, loop, gr in anims:
        sheet = Image.new("RGBA", (FW * len(frames), FH))
        for i, f in enumerate(frames):
            sheet.paste(f, (i * FW, 0))
        sheet.save(os.path.join(sheets, name + ".png"))
        rid = "sheet_" + name
        ext.append('[ext_resource type="Texture2D" path="res://art/hunter/base/sheets/%s.png" id="%s"]' % (name, rid))
        fr = []
        for i in range(len(frames)):
            sid = "%s_%d" % (name, i)
            subs.append('[sub_resource type="AtlasTexture" id="%s"]\natlas = ExtResource("%s")\nregion = Rect2(%d, 0, %d, %d)\n' % (sid, rid, i * FW, FW, FH))
            fr.append('{"duration": 1.0, "texture": SubResource("%s")}' % sid)
        alist.append('{\n"frames": [%s],\n"loop": %s,\n"name": &"%s",\n"speed": %.1f\n}' % (", ".join(fr), "true" if loop else "false", name, fps))
        if gr:
            grips[name] = gr
    tres = '[gd_resource type="SpriteFrames" load_steps=%d format=3]\n\n%s\n\n%s\n[resource]\nanimations = [%s]\n' % (
        len(ext) + len(subs) + 1, "\n".join(ext), "\n".join(subs), ", ".join(alist))
    open(os.path.join(out_dir, "hunter_frames.tres"), "w").write(tres)
    json.dump(grips, open(os.path.join(ROOT, "art", "hunter", "grips.json"), "w"), indent=0)
    # Band split points for armour layers (head / upper / lower) as fractions of the frame height.
    cfg = {"footY": FOOT_Y, "scale": 0.4842, "headBottom": 0.27, "upperBottom": 0.56, "frameSize": [FW, FH], "codeDrawn": True}
    json.dump(cfg, open(os.path.join(ROOT, "art", "hunter", "layers.json"), "w"), indent=1)
    print("wrote %d animations, %d with grips" % (len(anims), len(grips)))


if __name__ == "__main__":
    main()
