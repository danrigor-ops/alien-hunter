#!/usr/bin/env python3
"""Code-drawn pixel hunter in the style of Dennis's reference GIF (2026-12-12).

Style notes taken from the reference (used as a style and animation guide, not copied): a black
silhouette body, slate armour plates in 3 shades, a horned helmet with one glowing visor slit,
big angular pauldrons, a jagged cloth tasset, thin dark limbs, and white smear arcs on attacks.
Adapted to this game: cool cyberpunk slate, cyan visor, a hint of magenta trim.

Animation guide from the reference: slow breathing idle, an idle break (weapon twirl), a leaning
run, attacks with an anticipation crouch + 2 smear frames + follow-through, and a death that
kneels and dissolves into drifting pixels.

Draws at 1x game pixels (frame 48x48, feet at y 46) in the three facings the game's top-down
placeholder already used: down, up, side (side faces right; the game mirrors it).
Writes art/hunter/base/{sheets/*.png, hunter_frames.tres}, art/hunter/layers.json, art/hunter/grips.json.
Usage: python3 tools/draw_hunter_px.py   (writes the base look and every armor look)
"""
import json
import math
import os
import random

from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
FW = FH = 48
FOOT = 46
CX = 24

K = (11, 11, 14)          # silhouette black
D1 = (30, 33, 42)         # darkest plate
D2 = (44, 52, 66)         # plate
D3 = (70, 84, 104)        # lit plate
WH = (236, 240, 246)      # blade white / smear
GR = (150, 160, 178)      # smear tail
VIS = (96, 236, 244)      # visor
MAG = (214, 70, 170)      # trim accent

# Style variants (2026-12-12, Dennis asked for 3 styles to compare). "slate" is the v0.67 look.
# Shape keys: helm (horns|bighorns|crest|hood), trim (neon edge colour or None), scarf (colour or None),
# hem (extra tasset length), core (chest light colour or None).
STYLES = {
    "slate": dict(K=K, D1=D1, D2=D2, D3=D3, VIS=VIS, MAG=MAG, helm="horns", trim=None, scarf=None, hem=0, core=None),
    "knight": dict(K=(7, 7, 9), D1=(22, 22, 27), D2=(36, 37, 44), D3=(104, 108, 120), VIS=(124, 255, 132), MAG=(124, 255, 132),
                   helm="bighorns", trim=None, scarf=None, hem=3, core=None),
    "neon": dict(K=(9, 10, 20), D1=(20, 24, 46), D2=(32, 40, 76), D3=(56, 74, 128), VIS=(90, 240, 255), MAG=(255, 64, 196),
                 helm="crest", trim=(70, 220, 255), scarf=None, hem=0, core=(255, 64, 196)),
    "ronin": dict(K=(16, 12, 12), D1=(40, 36, 38), D2=(62, 56, 58), D3=(104, 94, 92), VIS=(255, 184, 64), MAG=(206, 46, 54),
                  helm="hood", trim=None, scarf=(206, 46, 54), hem=2, core=None),
}
STYLE = dict(STYLES["slate"])


def use_style(name):
    global K, D1, D2, D3, VIS, MAG
    STYLE.clear()
    STYLE.update(STYLES[name])
    K, D1, D2, D3, VIS, MAG = (STYLE[k] for k in ("K", "D1", "D2", "D3", "VIS", "MAG"))


def P(**kw):
    p = dict(bob=0, lean=0, crouch=0, handL=None, handR=None, footL=None, footR=None, sway=0,
             head=(0, 0), visor=1.0, smear=None, wpn=80.0, spin=None)
    p.update(kw)
    return p


class Px:
    def __init__(self):
        self.im = Image.new("RGBA", (FW, FH), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)

    def poly(self, pts, col):
        self.d.polygon([(round(x), round(y)) for x, y in pts], fill=col)

    def line(self, pts, col, w=1):
        self.d.line([(round(x), round(y)) for x, y in pts], fill=col, width=w)

    def px(self, x, y, col):
        x, y = round(x), round(y)
        if 0 <= x < FW and 0 <= y < FH:
            self.im.putpixel((x, y), col + (255,) if len(col) == 3 else col)

    def rect(self, x0, y0, x1, y1, col):
        self.d.rectangle([round(x0), round(y0), round(x1), round(y1)], fill=col)


def limb(c, a, b, w):
    c.line([a, b], K, w)


def bend(a, b, out):
    """Elbow/knee point pushed sideways by `out` pixels."""
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    dx, dy = b[0] - a[0], b[1] - a[1]
    l = max(1e-3, math.hypot(dx, dy))
    return (mx - dy / l * out, my + dx / l * out)


def smear_arc(c, cx, cy, r0, r1, a0, a1, thick=3):
    """A solid white crescent from angle a0 to a1 (degrees, screen): thin at the tail (a0),
    thickest near the leading edge, with a grey trailing third, like a classic smear frame."""
    n = 18
    outer, inner, tail_o, tail_i = [], [], [], []
    for i in range(n + 1):
        t = i / n
        a = math.radians(a0 + (a1 - a0) * t)
        w = 0.6 + (thick + 1.5) * math.sin(min(1.0, t * 1.15) * math.pi * 0.5) * (1.0 if t < 0.92 else (1 - t) / 0.08)
        ro, ri = r1, max(1.0, r1 - w)
        po = (cx + math.cos(a) * ro, cy + math.sin(a) * ro)
        pi_ = (cx + math.cos(a) * ri, cy + math.sin(a) * ri)
        (tail_o if t < 0.34 else outer).append(po)
        (tail_i if t < 0.34 else inner).append(pi_)
        if abs(t - 0.34) < 0.5 / n:
            outer.append(po)
            inner.append(pi_)
    if len(tail_o) > 1:
        c.poly(tail_o + [outer[0]] + [inner[0]] + tail_i[::-1], GR)
    c.poly(outer + inner[::-1], WH)


def draw(view, p):
    c = Px()
    b = p["bob"]
    cr = p["crouch"]
    ln = p["lean"]
    hx, hy = p["head"]
    top = 4 + b + cr          # helmet top
    sh_y = 15 + b + cr        # shoulders
    waist = 27 + b + cr * 0.8
    hem = 37 + b + cr * 0.5 + STYLE["hem"]
    sw = p["sway"]
    if view == "side":
        cx = CX + ln
        hipL, hipR = (cx - 2, waist + 4), (cx + 1, waist + 4)
    else:
        cx = CX + ln * 0.5
        hipL, hipR = (cx - 3, waist + 5), (cx + 3, waist + 5)
    footL = p["footL"] or ((cx - 6, FOOT) if view != "side" else (cx - 4, FOOT))
    footR = p["footR"] or ((cx + 6, FOOT) if view != "side" else (cx + 4, FOOT))

    # --- scarf tails (behind everything), trail opposite the lean and wave with sway/bob
    if STYLE["scarf"]:
        sc = STYLE["scarf"]
        nx, ny = cx + (1 if view == "side" else 2), sh_y - 1
        back = -1 if view == "side" else 1
        for k, ln_ in ((0, 11), (1, 8)) if view != "up" else ((0, 12), (1, 9)):
            pts = [(nx, ny + k)]
            for i in range(1, 5):
                t_ = i / 4
                pts.append((nx + back * (ln_ * t_ + max(0, ln) * 1.5 * t_),
                            ny + k + 2 * t_ + math.sin(t_ * 3 + sw + b + k) * 1.2 * t_ + (3 * t_ if view != "side" else 0)))
            c.line(pts, sc, 2 - k)

    # --- legs (behind the tasset)
    for hip, ft, side in ((hipL, footL, -1), (hipR, footR, 1)):
        knee = bend(hip, ft, -1.5 * side if view != "side" else -1.5)
        limb(c, hip, knee, 3)
        limb(c, knee, ft, 2)
        # pointed boot
        tip = 2 if view == "side" else side
        c.poly([(ft[0] - 1, ft[1] - 1), (ft[0] + 1, ft[1] - 1), (ft[0] + 1 + tip, ft[1]), (ft[0] - 1, ft[1])], K)

    # --- arms: L = image left. Down view: image-left is his right (weapon hand).
    shL = (cx - 7 + (1 if view == "side" else 0), sh_y + 3)
    shR = (cx + 7 - (3 if view == "side" else 0), sh_y + 3)
    handL = p["handL"] or (cx - 10, waist + 4 + b * 0)
    handR = p["handR"] or (cx + 10, waist + 4)
    far_first = view == "side"

    def arm(sh, hand, out):
        el = bend(sh, hand, out)
        limb(c, sh, el, 3)
        limb(c, el, hand, 2)
        c.rect(hand[0] - 1, hand[1] - 1, hand[0] + 1, hand[1] + 1, K)

    if far_first:
        arm(shR, handR, 1.5)   # far arm in side view

    # --- torso
    c.poly([(cx - 5, sh_y), (cx + 5, sh_y), (cx + 4, waist), (cx + 2, waist + 3), (cx - 2, waist + 3), (cx - 4, waist)], K)
    if view == "down":
        c.poly([(cx - 3, sh_y + 2), (cx + 3, sh_y + 2), (cx + 2, sh_y + 8), (cx - 1, sh_y + 9)], D2)   # chest plate
        c.line([(cx - 3, sh_y + 2), (cx + 2, sh_y + 2)], D3)
        c.px(cx, sh_y + 5, MAG)
        if STYLE["core"]:
            c.rect(cx - 1, sh_y + 4, cx, sh_y + 5, STYLE["core"])
    elif view == "up":
        c.poly([(cx - 4, sh_y + 1), (cx + 4, sh_y + 1), (cx + 3, waist - 1), (cx - 3, waist - 1)], D1)   # back plate
        c.line([(cx, sh_y + 2), (cx, waist - 2)], D2)
    else:
        c.poly([(cx - 2, sh_y + 2), (cx + 4, sh_y + 2), (cx + 3, sh_y + 8), (cx - 1, sh_y + 8)], D2)
        c.px(cx + 3, sh_y + 4, MAG)
        if STYLE["core"]:
            c.rect(cx + 2, sh_y + 4, cx + 3, sh_y + 5, STYLE["core"])

    # --- tasset: jagged cloth panels that sway
    pts_l = [(cx - 4, waist), (cx, waist + 1), (cx - 1 + sw, hem - 1), (cx - 3 + sw, hem + 2), (cx - 5 + sw, hem), (cx - 8 + sw, hem + 1), (cx - 7 + sw * 0.5, waist + 4)]
    pts_r = [(cx, waist + 1), (cx + 4, waist), (cx + 7 + sw * 0.5, waist + 4), (cx + 8 + sw, hem), (cx + 5 + sw, hem + 2), (cx + 3 + sw, hem - 1), (cx + 1 + sw, hem + 1)]
    if view == "side":
        pts_l = [(cx - 4, waist), (cx + 3, waist), (cx + 4 + sw * 0.3, hem - 2), (cx + 1 + sw, hem + 1), (cx - 2 + sw, hem - 1), (cx - 6 + sw * 1.4, hem + 2), (cx - 7 + sw * 1.2, waist + 5)]
        c.poly(pts_l, D2)
        c.line([pts_l[0], pts_l[-1]], STYLE["trim"] or D3)
        c.px(pts_l[3][0], pts_l[3][1] - 1, D1)
        if STYLE["trim"]:
            c.line([pts_l[-1], pts_l[-2]], STYLE["trim"])
    else:
        c.poly(pts_l, D2 if view == "down" else D1)
        c.poly(pts_r, D1 if view == "down" else D2)
        c.line([(cx - 4, waist), (cx - 7 + sw * 0.5, waist + 4)], STYLE["trim"] or D3)
        c.px(cx, waist + 2, D1)
        if STYLE["trim"]:
            c.line([(cx + 4, waist), (cx + 7 + sw * 0.5, waist + 4)], STYLE["trim"])

    # --- pauldrons: big angular plates with lit top edges
    def pauldron(x, y, dirn, col, lit):
        pts = [(x - 4 * dirn, y - 1), (x + 3 * dirn, y - 2), (x + 5 * dirn, y + 1), (x + 4 * dirn, y + 4),
               (x + 6 * dirn, y + 6), (x + 1 * dirn, y + 5), (x - 3 * dirn, y + 4)]
        c.poly(pts, col)
        c.line([pts[0], pts[1], pts[2]], lit)
        if STYLE["trim"]:
            c.line([pts[3], pts[4]], STYLE["trim"])

    if view == "side":
        pauldron(cx - 1, sh_y, -1, D2, D3)
    else:
        pauldron(cx - 6, sh_y, -1, D2, D3)
        pauldron(cx + 6, sh_y, 1, D1 if view == "down" else D2, D2 if view == "down" else D3)

    # --- helmet: horned, one visor slit
    hcx = cx + hx + (1 if view == "side" else 0)
    t = top + hy
    c.poly([(hcx - 4, t + 4), (hcx + 4, t + 4), (hcx + 4, t + 10), (hcx + 2, t + 11), (hcx - 2, t + 11), (hcx - 4, t + 10)], K)
    helm = STYLE["helm"]
    if helm == "hood":
        # rounded hood with a peak that falls back, face in shadow
        if view == "side":
            c.poly([(hcx - 5, t + 11), (hcx - 5, t + 4), (hcx - 2, t + 1), (hcx + 3, t + 2), (hcx + 5, t + 5), (hcx + 5, t + 11)], K)
            c.poly([(hcx - 5, t + 4), (hcx - 8, t + 7), (hcx - 5, t + 8)], K)
            c.line([(hcx - 2, t + 2), (hcx + 3, t + 3)], D2)
        else:
            c.poly([(hcx - 5, t + 11), (hcx - 5, t + 4), (hcx - 2, t + 1), (hcx + 2, t + 1), (hcx + 5, t + 4), (hcx + 5, t + 11)], K)
            c.line([(hcx - 2, t + 2), (hcx + 2, t + 2)], D2)
            if view == "up":
                c.poly([(hcx - 3, t + 5), (hcx + 3, t + 5), (hcx, t + 12)], D1)
    elif view == "side":
        if helm == "crest":
            c.poly([(hcx - 3, t + 4), (hcx - 1, t - 3), (hcx + 2, t + 4)], K)          # fin crest
            c.px(hcx - 1, t - 1, STYLE["trim"] or D3)
        else:
            big = helm == "bighorns"
            c.poly([(hcx - 3, t + 4), (hcx - (9 if big else 6), t - (4 if big else 2)), (hcx - 1, t + 3)], K)        # swept horn
            c.poly([(hcx + 1, t + 4), (hcx + 1, t - (2 if big else 0)), (hcx + 3, t + 4)], K)
    else:
        if helm == "crest":
            c.poly([(hcx - 1, t + 4), (hcx, t - 3), (hcx + 1, t + 4)], K)
            c.px(hcx, t - 1, STYLE["trim"] or D3)
        elif helm == "bighorns":
            c.poly([(hcx - 3, t + 4), (hcx - 7, t - 3), (hcx - 1, t + 4)], K)
            c.poly([(hcx + 1, t + 4), (hcx + 7, t - 3), (hcx + 3, t + 4)], K)
        else:
            c.poly([(hcx - 3, t + 4), (hcx - 3, t), (hcx - 1, t + 4)], K)
            c.poly([(hcx + 1, t + 4), (hcx + 3, t - 1), (hcx + 3, t + 4)], K)
            c.px(hcx, t + 2, K)
    if view == "side":
        vis = [(hcx + 2, t + 6), (hcx + 5, t + 6)]
    else:
        vis = [(hcx - 3, t + 6), (hcx + 3, t + 6)] if view == "down" else None
    if vis:
        col = tuple(int(v * p["visor"] + 30 * (1 - p["visor"])) for v in VIS)
        c.line(vis, col)
        if view == "down":
            c.px(hcx, t + 7, col)
    else:
        c.line([(hcx - 3, t + 6), (hcx + 3, t + 6)], D1)

    # --- near arms
    if view == "side":
        arm(shL, handL, -1.5)
    else:
        arm(shL, handL, 1.5)
        arm(shR, handR, -1.5)

    # --- smear arcs and spin
    if p["smear"]:
        smear_arc(c, *p["smear"])
    if p["spin"] is not None:
        hand = handL if view != "up" else handR
        a = p["spin"]
        smear_arc(c, hand[0], hand[1], 4, 7, a, a + 200, 2)

    grip_hand = handR if view == "up" else handL
    z = -1 if view == "up" else 1
    return c.im, [float(round(grip_hand[0], 1)), float(round(grip_hand[1], 1)), float(round(p["wpn"], 1)), z]


# ---------------------------------------------------------------------------------------------

def rest_wpn(view):
    return {"down": 100.0, "up": 80.0, "side": 70.0}[view]


def idle(view, n=6):
    out = []
    for i in range(n):
        s = math.sin(i / n * math.tau)
        out.append(P(bob=round(0.6 + 0.6 * s), sway=round(0.6 * math.cos(i / n * math.tau)), wpn=rest_wpn(view)))
    return out


def heal(view, n=6):
    out = []
    for i in range(n):
        k = min(1.0, i / 2)
        cx = CX
        hand = (cx - 10 + 8 * k, 31 - 9 * k)
        if view == "up":
            out.append(P(handR=(cx + 10 - 8 * k, 31 - 9 * k), wpn=rest_wpn(view), visor=1))
        else:
            out.append(P(handL=hand if view == "down" else (cx + 4, 31 - 8 * k), wpn=rest_wpn(view), visor=0.7 + 0.3 * (i % 2)))
    return out


def idle_break(view, n=10):
    """Raise the weapon hand, twirl the weapon a full turn, settle back."""
    out = []
    cx = CX
    for i in range(n):
        t = i / (n - 1)
        up = math.sin(min(1.0, t * 1.6) * math.pi * 0.5) * (1 - max(0.0, (t - 0.75) / 0.25))
        if view == "down":
            hand = dict(handL=(cx - 10 + 3 * up, 31 - 8 * up))
        elif view == "up":
            hand = dict(handR=(cx + 10 - 3 * up, 31 - 8 * up))
        else:
            hand = dict(handL=(cx + 6 + 2 * up, 31 - 8 * up))
        spin_t = max(0.0, min(1.0, (t - 0.2) / 0.55))
        wpn = rest_wpn(view) + 360 * (spin_t * spin_t * (3 - 2 * spin_t))
        out.append(P(bob=round(-up), wpn=wpn, spin=(wpn - 200) if 0.25 < t < 0.7 else None, **hand))
    return out


def run(view, n=8):
    out = []
    cx = CX
    for i in range(n):
        t = i / n
        s, co = math.sin(t * math.tau), math.cos(t * math.tau)
        lift = lambda v: max(0.0, v) * 3
        if view == "side":
            fl = (cx + 1 + 6 * s, FOOT - lift(co))
            fr = (cx + 1 - 6 * s, FOOT - lift(-co))
            out.append(P(lean=2, bob=round(-abs(s)), footL=fl, footR=fr, sway=-3,
                         handL=(cx + 2 - 5 * s, 31 - 1), handR=(cx + 2 + 4 * s, 30), wpn=150.0))
        else:
            dy = 1 if view == "down" else -1
            fl = (cx - 5, FOOT - lift(co) + 1.5 * s * dy)
            fr = (cx + 5, FOOT - lift(-co) - 1.5 * s * dy)
            out.append(P(bob=round(-abs(s)), footL=fl, footR=fr, sway=round(co),
                         handL=(cx - 10, 31 - 2 * s), handR=(cx + 10, 31 + 2 * s), wpn=rest_wpn(view) + 15 * s))
    return out


def dodge(view, n=5):
    out = []
    cx = CX
    for i in range(n):
        k = math.sin(i / (n - 1) * math.pi)
        if view == "side":
            out.append(P(crouch=round(6 * k), lean=round(4 * k), sway=-5 * k, footL=(cx - 6 * k + 2, FOOT), footR=(cx + 7 * k, FOOT),
                         handL=(cx + 8 * k + 2, 30 + 3 * k), handR=(cx - 4, 31), wpn=170.0))
        else:
            out.append(P(crouch=round(6 * k), sway=round(2 * k), footL=(cx - 7 - 2 * k, FOOT), footR=(cx + 7 + 2 * k, FOOT),
                         handL=(cx - 11, 30 + 3 * k), handR=(cx + 11, 30 + 3 * k), wpn=rest_wpn(view) + 60 * k))
    return out


def hurt(view, n=3):
    out = []
    for i, k in enumerate((1.0, 0.7, 0.3)):
        lean = -2 * k if view == "side" else 0
        out.append(P(lean=round(lean), bob=round(-1 * k), head=(round(-1 * k) if view == "side" else 0, round(-1 * k)), visor=1 - 0.5 * k,
                     handL=(CX - 11, 27), handR=(CX + 11, 27), wpn=rest_wpn(view) + 40 * k))
    return out


# Attack: anticipation crouch (windup), then the swing with 2 smear frames, follow-through.
def slash(view):
    cx = CX
    if view == "down":
        wind = [P(crouch=1, handL=(cx - 9, 22), wpn=-110), P(crouch=2, handL=(cx - 7, 17), wpn=-140)]
        strike = [P(crouch=3, handL=(cx + 2, 34), wpn=60, smear=(cx, 30, 9, 15, 200, 20, 3)),
                  P(crouch=3, handL=(cx + 9, 33), wpn=30, smear=(cx, 30, 10, 16, 220, 40, 2)),
                  P(crouch=2, handL=(cx + 10, 34), wpn=40),
                  P(crouch=1, handL=(cx - 6, 32), wpn=90)]
    elif view == "up":
        wind = [P(crouch=1, handR=(cx + 9, 22), wpn=-60), P(crouch=2, handR=(cx + 7, 14), wpn=-40)]
        strike = [P(crouch=3, handR=(cx - 2, 12), wpn=-120, smear=(cx, 16, 9, 15, -20, -200, 3)),
                  P(crouch=3, handR=(cx - 9, 18), wpn=-160, smear=(cx, 16, 10, 16, -40, -220, 2)),
                  P(crouch=2, handR=(cx - 10, 22), wpn=200),
                  P(crouch=1, handR=(cx + 8, 30), wpn=80)]
    else:
        wind = [P(crouch=1, lean=-1, handL=(cx - 2, 20), wpn=-120, sway=1), P(crouch=2, lean=-2, handL=(cx - 3, 15), wpn=-150, sway=2)]
        strike = [P(crouch=3, lean=2, handL=(cx + 9, 26), wpn=10, sway=-2, smear=(cx + 3, 26, 9, 16, -80, 70, 3)),
                  P(crouch=3, lean=3, handL=(cx + 9, 32), wpn=50, sway=-3, smear=(cx + 3, 26, 10, 17, -50, 90, 2)),
                  P(crouch=2, lean=2, handL=(cx + 7, 34), wpn=80, sway=-2),
                  P(crouch=1, lean=0, handL=(cx + 5, 31), wpn=75)]
    return wind, strike


def aim(view):
    """Rifle and caster: brace, shoot (recoil), lower."""
    cx = CX
    if view == "down":
        w = [P(crouch=1, handL=(cx - 4, 27), handR=(cx + 3, 27), wpn=90), P(crouch=2, handL=(cx - 2, 26), handR=(cx + 3, 28), wpn=90)]
        s = [P(crouch=2, handL=(cx - 2, 26), handR=(cx + 3, 28), wpn=90, bob=-1), P(crouch=2, handL=(cx - 2, 25), handR=(cx + 3, 27), wpn=90),
             P(crouch=1, handL=(cx - 6, 29), wpn=95)]
    elif view == "up":
        w = [P(crouch=1, handR=(cx + 4, 22), handL=(cx - 3, 22), wpn=-90), P(crouch=2, handR=(cx + 3, 20), handL=(cx - 2, 21), wpn=-90)]
        s = [P(crouch=2, handR=(cx + 3, 21), handL=(cx - 2, 22), wpn=-90), P(crouch=2, handR=(cx + 3, 20), handL=(cx - 2, 21), wpn=-90),
             P(crouch=1, handR=(cx + 7, 27), wpn=-60)]
    else:
        w = [P(crouch=1, handL=(cx + 6, 24), handR=(cx + 9, 23), wpn=0), P(crouch=2, handL=(cx + 7, 23), handR=(cx + 10, 22), wpn=-2)]
        s = [P(crouch=2, lean=-1, handL=(cx + 5, 23), handR=(cx + 8, 22), wpn=-8), P(crouch=2, handL=(cx + 7, 23), handR=(cx + 10, 22), wpn=-2),
             P(crouch=1, handL=(cx + 6, 28), wpn=40)]
    return w, s


def death():
    """Side view: stagger, kneel, then dissolve into pixels that drift up; a small pile stays."""
    imgs = []
    cx = CX
    poses = [P(lean=-2, head=(-1, -1), visor=0.6, handL=(cx - 3, 27), handR=(cx + 5, 26), wpn=120),
             P(crouch=6, lean=1, head=(1, 1), visor=0.4, footL=(cx - 5, FOOT), footR=(cx + 5, FOOT), handL=(cx + 3, 36), handR=(cx - 3, 36), wpn=150),
             P(crouch=9, lean=2, head=(1, 2), visor=0.2, footL=(cx - 6, FOOT), footR=(cx + 6, FOOT), handL=(cx + 4, 40), handR=(cx - 4, 40), wpn=160)]
    for p in poses:
        imgs.append(draw("side", p)[0])
    base = imgs[-1]
    rnd = random.Random(7)
    pix = [(x, y, base.getpixel((x, y))) for y in range(FH) for x in range(FW) if base.getpixel((x, y))[3] > 0]
    order = sorted(pix, key=lambda q: (q[1] + rnd.random() * 10))     # top dissolves first
    n = len(order)
    for f in range(1, 8):
        im = Image.new("RGBA", (FW, FH), (0, 0, 0, 0))
        gone = int(n * min(1.0, f / 6.0) * 0.88)
        for i, (x, y, col) in enumerate(order):
            if i >= gone:
                im.putpixel((x, y), col)
            elif rnd.random() < 0.35 * (1 - f / 8):
                # drifting speck: rises and fades to white/cyan
                ny = y - rnd.randint(2, 4) * f
                nx = x + rnd.randint(-1, 1) * (f // 2)
                if 0 <= nx < FW and 0 <= ny < FH:
                    im.putpixel((nx, ny), (WH if rnd.random() < 0.5 else VIS) + (255,))
        imgs.append(im)
    return imgs


# ---------------------------------------------------------------------------------------------

# Armor looks: the base outfit is "slate"; each other style is a gear reskin at art/hunter/gear/<style>/.
# HunterVisual shows each armor piece's band (helmet / upper / lower) in that piece's look, so pieces of
# different looks mix cleanly (all looks share the same poses, frames and grips).
GEAR_LOOKS = ("knight", "neon", "ronin")


def main():
    write_look("slate", os.path.join(ROOT, "art", "hunter", "base"), res="res://art/hunter/base", cfg=True)
    for name in GEAR_LOOKS:
        write_look(name, os.path.join(ROOT, "art", "hunter", "gear", name), res="res://art/hunter/gear/" + name, cfg=False)
    use_style("slate")


def write_look(style, out_dir, res, cfg):
    use_style(style)
    sheets = os.path.join(out_dir, "sheets")
    os.makedirs(sheets, exist_ok=True)
    for f in os.listdir(sheets):
        if f.endswith(".png"):
            os.remove(os.path.join(sheets, f))
    anims = []  # (name, imgs, fps, loop, grips)

    def add(name, poses, view, fps, loop):
        r = [draw(view, p) for p in poses]
        anims.append((name, [x[0] for x in r], fps, loop, [x[1] for x in r]))

    for view in ("down", "up", "side"):
        add("idle_%s" % view, idle(view), view, 6, True)
        add("idle_break_%s" % view, idle_break(view), view, 10, False)
        add("heal_%s" % view, heal(view), view, 6, False)
        add("walk_%s" % view, run(view), view, 12, True)
        add("dodge_%s" % view, dodge(view), view, 16, False)
        add("hurt_%s" % view, hurt(view), view, 12, False)
        w, s = slash(view)
        add("attack_windup_%s" % view, w, view, 12, False)
        add("attack_%s" % view, s, view, 16, False)
        w, s = aim(view)
        add("aim_windup_%s" % view, w, view, 12, False)
        add("aim_%s" % view, s, view, 16, False)
    anims.append(("down", death(), 10, False, None))

    grips = {}
    ext, subs, alist = [], [], []
    for name, frames, fps, loop, gr in anims:
        sheet = Image.new("RGBA", (FW * len(frames), FH))
        for i, f in enumerate(frames):
            sheet.paste(f, (i * FW, 0))
        sheet.save(os.path.join(sheets, name + ".png"))
        rid = "sheet_" + name
        ext.append('[ext_resource type="Texture2D" path="%s/sheets/%s.png" id="%s"]' % (res, name, rid))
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
    if cfg:
        json.dump(grips, open(os.path.join(ROOT, "art", "hunter", "grips.json"), "w"), indent=0)
        lc = {"footY": FOOT, "scale": 1.0, "headBottom": 0.33, "upperBottom": 0.6, "frameSize": [FW, FH], "pixelStyle": True}
        json.dump(lc, open(os.path.join(ROOT, "art", "hunter", "layers.json"), "w"), indent=1)
    print("%s: wrote %d animations" % (style, len(anims)))


if __name__ == "__main__":
    main()
