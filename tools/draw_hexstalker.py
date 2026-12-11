#!/usr/bin/env python3
"""Code-drawn Hexstalker rig art in the biomechanical neon style (Dennis's reference, 2026-12-11).

Redraws every rig piece the Hexstalker script uses (body walk frames, rage body, crest, scythes,
stumps, severed scythes, plating) as dark gunmetal chitin plates with violet/magenta glowing seams
and a few cyan accents. Pieces keep the placeholder's layout and pivots but are drawn at 2x detail
(SCALE); the game shows art/final pieces at 1/SCALE (Hexstalker._part reads the size ratio).

Writes art/final/hx-*.png.  Usage: python3 tools/draw_hexstalker.py
"""
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "art", "final")
SCALE = 2

PAL = {
    "out": (8, 6, 14),
    "plate": (40, 42, 58), "plate_l": (86, 92, 122), "plate_d": (20, 20, 30),
    "under": (30, 26, 44), "under_l": (60, 50, 86), "under_d": (14, 12, 22),
    "joint": (54, 40, 80), "joint_l": (110, 80, 160), "joint_d": (26, 18, 40),
    "blade": (72, 76, 100), "blade_l": (150, 158, 190), "blade_d": (34, 34, 50),
    "seam": (190, 70, 255), "seam_hot": (255, 80, 210), "cyan": (70, 230, 255),
    "eye": (215, 120, 255), "eye_hot": (255, 90, 150),
}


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
    """Draws in placeholder (1x) coordinates onto a SCALE-times bigger grid."""

    def __init__(self, w, h):
        self.W, self.H = w * SCALE, h * SCALE
        self.rgb = np.zeros((self.H, self.W, 3), dtype=np.float32)
        self.a = np.zeros((self.H, self.W), dtype=bool)
        self.emit = np.zeros((self.H, self.W, 3), dtype=np.float32)

    def _img(self):
        return Image.new("1", (self.W, self.H), 0)

    def _pts(self, pts):
        return [(p[0] * SCALE, p[1] * SCALE) for p in pts]

    def poly(self, pts):
        im = self._img()
        ImageDraw.Draw(im).polygon(self._pts(pts), fill=1)
        return np.array(im, dtype=bool)

    def ell(self, c, rx, ry):
        im = self._img()
        x, y = c[0] * SCALE, c[1] * SCALE
        ImageDraw.Draw(im).ellipse([x - rx * SCALE, y - ry * SCALE, x + rx * SCALE, y + ry * SCALE], fill=1)
        return np.array(im, dtype=bool)

    def cap(self, a, b, r):
        im = self._img()
        d = ImageDraw.Draw(im)
        A, B = (a[0] * SCALE, a[1] * SCALE), (b[0] * SCALE, b[1] * SCALE)
        d.line([A, B], fill=1, width=int(round(r * 2 * SCALE)))
        for p in (A, B):
            d.ellipse([p[0] - r * SCALE, p[1] - r * SCALE, p[0] + r * SCALE, p[1] + r * SCALE], fill=1)
        return np.array(im, dtype=bool)

    def put(self, m, col):
        self.rgb[m] = col
        self.a |= m

    def part(self, m, key, outline=True, light=1, dark=3):
        if not m.any():
            return
        if outline:
            self.put(dilate(m) & ~m, PAL["out"])
        self.put(m, PAL[key])
        d = m & ~shift(m, -dark, -dark)
        self.put(d, PAL[key + "_d"])
        self.put(m & ~shift(m, light, light) & ~d, PAL[key + "_l"])

    def seam(self, pts, col, width=1, on_body=True):
        im = self._img()
        ImageDraw.Draw(im).line(self._pts(pts), fill=1, width=width * SCALE // 2 + 1)
        m = np.array(im, dtype=bool)
        if on_body:
            m &= self.a
        self.put(m, col)
        self.emit[m] = col

    def dot(self, c, r, col):
        m = self.ell(c, r, r)
        self.put(m, col)
        self.emit[m] = col

    def rim(self):
        a = self.a
        r = a & ~shift(a, -1, 0)
        top = a & ~shift(a, 0, 1)
        mag = np.array((210, 60, 200), dtype=np.float32)
        cyn = np.array((90, 190, 240), dtype=np.float32)
        self.rgb[shift(r, -1, 0) & a] = self.rgb[shift(r, -1, 0) & a] * 0.5 + mag * 0.5
        self.rgb[shift(top, 0, 1) & a] = self.rgb[shift(top, 0, 1) & a] * 0.65 + cyn * 0.35

    def save(self, name, glow=True):
        out = np.zeros((self.H, self.W, 4), dtype=np.float32)
        out[..., :3] = self.rgb
        out[..., 3] = self.a * 255
        if glow and self.emit.any():
            e = Image.fromarray(np.clip(self.emit, 0, 255).astype(np.uint8))
            b = np.array(e.filter(ImageFilter.GaussianBlur(3.0)), dtype=np.float32)
            lum = b.max(axis=2) / 255.0
            out[..., :3] = np.where(self.a[..., None], np.clip(out[..., :3] + b * 0.3, 0, 255), b)
            out[..., 3] = np.where(self.a, 255, np.clip(lum * 200, 0, 130))
        Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA").save(os.path.join(OUT, name + ".png"))


# ---------------------------------------------------------------------------------------------
# Body (150 x 118, feet origin at (70, 112))

LEG_SETS = [
    # (hip, knee, foot) for the four visible legs; three walk poses
    [((34, 86), (22, 96), (18, 112)), ((52, 90), (46, 100), (44, 112)), ((76, 86), (88, 96), (90, 112)), ((88, 80), (104, 92), (108, 112))],
    [((34, 86), (26, 94), (26, 111)), ((52, 90), (40, 99), (36, 112)), ((76, 86), (82, 98), (80, 112)), ((88, 80), (108, 90), (114, 110))],
    [((34, 86), (18, 98), (12, 112)), ((52, 90), (52, 100), (54, 111)), ((76, 86), (94, 94), (98, 112)), ((88, 80), (100, 94), (100, 112))],
]


def leg(cv, hip, knee, foot, far):
    key = "under" if far else "plate"
    cv.part(cv.cap(hip, knee, 3.2), key, dark=2)
    cv.part(cv.cap(knee, foot, 2.2), key, dark=2)
    # spur claw at the foot, glowing joint
    cv.part(cv.poly([(foot[0] - 2, foot[1] - 4), (foot[0] + 4, foot[1] - 1), (foot[0] - 1, foot[1])]), "blade", light=1, dark=1)
    cv.dot(knee, 1.1, PAL["seam"] if not far else PAL["joint_l"])


def body(frame, rage):
    cv = Canvas(150, 118)
    legs = LEG_SETS[frame]
    seam = PAL["seam_hot"] if rage else PAL["seam"]
    # far legs first (darker), then the abdomen, thorax, near legs
    for i in (1, 3):
        leg(cv, *legs[i], far=True)
    # tail spike
    cv.part(cv.poly([(16, 64), (2, 56), (8, 66), (14, 76)]), "plate", dark=2)
    # abdomen: big segmented shell
    ab = cv.ell((52, 72), 42, 23)
    cv.part(ab, "plate", light=2, dark=4)
    # underside band
    cv.part(cv.poly([(16, 80), (90, 80), (84, 92), (24, 92)]) & cv.ell((52, 74), 41, 21), "under", outline=False, light=0, dark=2)
    # segment ridges with glowing seams
    for x in (24, 36, 48, 60, 72):
        cv.seam([(x, 52 + abs(x - 52) * 0.18), (x - 4, 90 - abs(x - 52) * 0.1)], PAL["plate_d"], 2)
        cv.seam([(x + 1, 54 + abs(x - 52) * 0.18), (x - 3, 88 - abs(x - 52) * 0.1)], seam, 1)
    # dorsal spines
    for x, h in ((28, 7), (40, 9), (52, 10), (64, 8)):
        cv.part(cv.poly([(x - 3, 52 - (52 - x) * 0.08), (x + 1, 52 - h - (52 - x) * 0.08), (x + 4, 52 - (52 - x) * 0.08)]), "plate", light=1, dark=1)
    # thorax rising to the head
    th = cv.poly([(76, 60), (88, 52), (98, 42), (106, 44), (100, 58), (92, 74), (80, 80)])
    cv.part(th, "plate", light=2, dark=3)
    cv.seam([(82, 74), (94, 56), (100, 46)], seam, 1)
    # neck rings
    for t in (0.3, 0.6):
        x, y = 80 + 20 * t, 72 - 26 * t
        cv.seam([(x - 4, y - 2), (x + 4, y + 3)], PAL["plate_d"], 2)
    # head: wedge with mandibles and an eye cluster
    hd = cv.poly([(92, 42), (104, 36), (114, 40), (116, 48), (110, 54), (98, 52)])
    cv.part(hd, "plate", light=2, dark=3)
    cv.part(cv.poly([(108, 52), (118, 54), (112, 60), (106, 56)]), "blade", light=1, dark=1)
    cv.part(cv.poly([(104, 53), (110, 58), (104, 62), (101, 56)]), "under", light=1, dark=1)
    eye = PAL["eye_hot"] if rage else PAL["eye"]
    cv.dot((108, 44), 2.6, eye)
    cv.dot((112, 46), 1.4, eye)
    cv.dot((104, 46), 1.2, eye)
    cv.put(cv.ell((107.4, 43.2), 0.8, 0.8), (255, 240, 255))
    # cyan accent lights along the flank
    for x, y in ((30, 84), (44, 87), (58, 87)):
        cv.dot((x, y), 0.9, PAL["cyan"])
    for i in (0, 2):
        leg(cv, *legs[i], far=False)
    cv.rim()
    cv.save("hx-body-%s%d" % ("rage-" if rage else "", frame))


# ---------------------------------------------------------------------------------------------
# Scythe arms (62 x 46, pivot (6, 10)): upper arm down to the elbow, scythe blade up and forward


def scythe(name, far=False, stump=False):
    cv = Canvas(62, 46)
    key = "under" if far else "plate"
    cv.part(cv.cap((6, 10), (24, 36), 4.2), key, light=1, dark=2)
    cv.dot((15, 23), 1.0, PAL["seam"])
    cv.part(cv.ell((24, 36), 4.6, 4.2), "joint", light=1, dark=2)
    if stump:
        cv.part(cv.poly([(20, 34), (30, 32), (32, 40), (22, 42)]), key, light=1, dark=2)
        cv.dot((30, 37), 2.2, (190, 255, 120))
    else:
        # curved blade: thick back, thin glowing edge, serrations
        back = [(24, 34), (32, 26), (42, 18), (52, 11), (59, 9), (55, 14), (45, 22), (35, 32), (28, 40)]
        cv.part(cv.poly(back), "blade", light=2, dark=2)
        cv.seam([(27, 37), (35, 29), (45, 20), (54, 12)], PAL["blade_l"], 1)
        cv.seam([(29, 39), (37, 31), (47, 22), (56, 14)], PAL["seam_hot"], 2)
        for i in range(5):
            t = 0.15 + i * 0.17
            x, y = 28 + 27 * t, 39 - 25 * t
            cv.part(cv.poly([(x, y), (x + 1.5, y + 3.5), (x + 3, y)]), "blade", outline=False, light=0, dark=1)
        cv.part(cv.cap((24, 36), (30, 30), 3.0), "joint", light=1, dark=1)
    cv.rim()
    cv.save(name)


def severed(name, far=False):
    cv = Canvas(48, 20)
    back = [(2, 16), (12, 12), (26, 8), (40, 4), (46, 3), (42, 7), (28, 12), (14, 16), (4, 19)]
    cv.part(cv.poly(back), "blade", light=2, dark=2)
    cv.seam([(5, 18), (16, 15), (30, 10), (43, 5)], PAL["seam"], 1)
    cv.dot((3, 17), 1.6, (190, 255, 120))
    cv.rim()
    cv.save(name)


# ---------------------------------------------------------------------------------------------
# Crest (30 x 30, pivot (15, 30)): a fan of spines with a glowing membrane


def crest(name, state):
    cv = Canvas(30, 30)
    hot = PAL["seam_hot"] if state == "rage" else PAL["seam"]
    if state == "broken":
        for x, h in ((9, 9), (14, 13), (19, 8)):
            cv.part(cv.poly([(x - 2.5, 30), (x - 1, 30 - h), (x + 1.5, 30 - h + 2), (x + 2.5, 30)]), "plate", light=1, dark=1)
        cv.dot((14, 22), 1.4, PAL["seam"])
    else:
        mem = cv.poly([(15, 29), (2, 9), (8, 4), (15, 2), (22, 4), (28, 9)])
        cv.put(mem, tuple(int(c * 0.45) for c in hot))
        cv.emit[mem] = tuple(int(c * 0.5) for c in hot)
        for ang in (-62, -36, -12, 12, 36, 62):
            r = math.radians(ang - 90)
            tip = (15 + math.cos(r) * 27, 29 + math.sin(r) * 27)
            cv.part(cv.cap((15, 29), tip, 1.3), "plate", light=1, dark=1)
            cv.dot(tip, 1.0, hot)
        cv.part(cv.ell((15, 27), 4, 3), "joint", light=1, dark=1)
    cv.rim()
    cv.save(name)


def plating(name, broken):
    cv = Canvas(30, 24)
    m = cv.poly([(2, 12), (8, 3), (22, 2), (28, 10), (25, 20), (10, 22)])
    cv.part(m, "plate", light=2, dark=3)
    if broken:
        cv.put(cv.poly([(12, 4), (16, 11), (13, 14), (18, 21), (15, 21), (10, 14), (13, 11)]) & cv.a, PAL["out"])
        cv.dot((15, 12), 3.0, PAL["seam_hot"])
    else:
        cv.seam([(6, 12), (14, 6), (24, 8)], PAL["seam"], 1)
        cv.seam([(8, 17), (16, 13), (25, 14)], PAL["plate_d"], 1)
        cv.dot((20, 11), 1.0, PAL["cyan"])
    cv.rim()
    cv.save(name)


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in range(3):
        body(f, False)
        body(f, True)
    scythe("hx-blade")
    scythe("hx-blade-far", far=True)
    scythe("hx-blade-stump", stump=True)
    scythe("hx-blade-stump-far", far=True, stump=True)
    severed("hx-blade-severed")
    severed("hx-blade-severed-far", far=True)
    crest("hx-crest", "normal")
    crest("hx-crest-rage", "rage")
    crest("hx-crest-broken", "broken")
    plating("hx-plating", False)
    plating("hx-plating-broken", True)
    print("wrote Hexstalker rig art to", OUT)


if __name__ == "__main__":
    main()
