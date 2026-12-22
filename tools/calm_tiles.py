"""Calmer placeholder floor tiles (v0.70).

Redraws FLOOR (0) and PUDDLE (6) in art/placeholder/tiles.png so open ground stops reading as a
grid of stamps: the floor loses its tile seams, and puddles become a soft darker wet patch with no
outline (the reflections come from shaders/wet_ground.gdshader and Mood instead).

    python3 tools/calm_tiles.py
"""
import random
import sys
from pathlib import Path

from PIL import Image

T = 16
BASE = (26, 24, 56, 255)
SPECK_DARK = (22, 20, 50, 255)
SPECK_LIGHT = (32, 30, 68, 255)
WET = (19, 21, 52, 255)
WET_EDGE = (22, 22, 54, 255)


def floor(im: Image.Image, ox: int, seed: int) -> None:
    rnd = random.Random(seed)
    for y in range(T):
        for x in range(T):
            im.putpixel((ox + x, y), BASE)
    for _ in range(7):
        im.putpixel((ox + rnd.randrange(T), rnd.randrange(T)), SPECK_DARK)
    for _ in range(3):
        im.putpixel((ox + rnd.randrange(T), rnd.randrange(T)), SPECK_LIGHT)


def puddle(im: Image.Image, ox: int) -> None:
    floor(im, ox, 6)
    cx, cy, rx, ry = 7.5, 8.5, 7.2, 4.2
    for y in range(T):
        for x in range(T):
            d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
            if d < 0.7:
                im.putpixel((ox + x, y), WET)
            elif d < 1.0:
                im.putpixel((ox + x, y), WET_EDGE)


def main() -> None:
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
    path = root / "art/placeholder/tiles.png"
    im = Image.open(path).convert("RGBA")
    floor(im, 0 * T, 0)
    puddle(im, 6 * T)
    im.save(path)
    print("calm tiles written to", path)


if __name__ == "__main__":
    main()
