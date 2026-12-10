#!/usr/bin/env python3
"""Builds the Skygrave Port (Chapter 5) and The Cradle (Chapter 6) regions into data/regions.json.

A Python port of buildArea() in web/src/data/regions.ts: each area is a compact blockout (walls,
door gaps, pits, grates, hazard paint, crates, pillars, props, points, gathering nodes and hazard
zones) expanded to the tile grid the game loads. Re-running replaces the two regions.

Both regions share one layout, a 2 x 3 grid joined round the edges and through the middle, so a
fleeing target can always be cut off by going the other way round:

    start --- mid_top --- far_top
      |          |           |
    low_1 --- low_2 ----- lair
"""
import json
import math
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAPS = json.load(open(os.path.join(ROOT, "data", "maps.json")))
T = MAPS["T"]
TILE = MAPS["TILE"]
SOLID = MAPS["SOLID_TILES"]


def noise(x, y, seed):
    n = math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453
    return n - math.floor(n)


def px(t):
    return t * TILE + TILE // 2


def build_area(s):
    W, H = s["w"], s["h"]
    top = s.get("top", 3)
    t = [[T["FLOOR"]] * W for _ in range(H)]

    def setp(x, y, v):
        if 0 <= x < W and 0 <= y < H:
            t[y][x] = v

    def fill(x0, y0, x1, y1, v):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                setp(x, y, v)

    fill(0, 0, W - 1, top - 1, T["WALL_TOP"])
    fill(0, H - 3, W - 1, H - 1, T["WALL_TOP"])
    fill(0, 0, 1, H - 1, T["WALL_TOP"])
    fill(W - 2, 0, W - 1, H - 1, T["WALL_TOP"])
    for r in s.get("pits", []):
        fill(*r, T["VOID"])
    for r in s.get("grates", []):
        fill(*r, T["GRATE"])
    for r in s.get("hazards", []):
        fill(*r, T["HAZARD"])
    for r in s.get("rails", []):
        fill(*r, T["RAIL"])
    for r in s.get("blocks", []):
        fill(*r, T["WALL_TOP"])
    for x, y in s.get("crates", []):
        setp(x, y, T["CRATE"])
    for x, y in s.get("pillars", []):
        setp(x, y, T["PILLAR"])

    exits = []
    for e in s["exits"]:
        a, b = e["at"], e["at"] + e["width"] - 1
        mid = (e["at"] + e["width"] / 2) * TILE
        side = e["side"]
        if side == "n":
            fill(a, 0, b, top - 1, T["FLOOR"]); fill(a, top, b, top, T["HAZARD"])
            rect = {"x": a * TILE, "y": 0, "w": e["width"] * TILE, "h": TILE + 6}
            entry = {"x": mid, "y": (top + 2) * TILE}
        elif side == "s":
            fill(a, H - 3, b, H - 1, T["FLOOR"]); fill(a, H - 4, b, H - 4, T["HAZARD"])
            rect = {"x": a * TILE, "y": (H - 1) * TILE - 6, "w": e["width"] * TILE, "h": TILE + 6}
            entry = {"x": mid, "y": (H - 5) * TILE}
        elif side == "w":
            fill(0, a, 1, b, T["FLOOR"]); fill(2, a, 2, b, T["HAZARD"])
            rect = {"x": 0, "y": a * TILE, "w": TILE - 4, "h": e["width"] * TILE}
            entry = {"x": 4 * TILE, "y": mid + 8}
        else:
            fill(W - 2, a, W - 1, b, T["FLOOR"]); fill(W - 3, a, W - 3, b, T["HAZARD"])
            rect = {"x": (W - 1) * TILE + 4, "y": a * TILE, "w": TILE - 4, "h": e["width"] * TILE}
            entry = {"x": (W - 4) * TILE, "y": mid + 8}
        ex = dict(e)
        ex["rect"] = rect
        ex["entry"] = entry
        exits.append(ex)

    if "puddles" in s:
        seed, rate = s["puddles"]
        for y in range(top, H - 3):
            for x in range(2, W - 2):
                if t[y][x] == T["FLOOR"] and noise(x, y, seed) > 1 - rate:
                    t[y][x] = T["PUDDLE"]
    neon = s.get("neonEvery", 0)
    for y in range(0, H - 1):
        for x in range(W):
            if t[y][x] != T["WALL_TOP"] or t[y + 1][x] in SOLID:
                continue
            t[y][x] = T["WALL_FACE_NEON"] if neon and x % neon == 3 else T["WALL_FACE"]

    points = {k: {"x": px(x), "y": px(y)} for k, (x, y) in s["points"].items()}
    for k, (x, y) in s["points"].items():
        assert t[y][x] not in SOLID, f"point {k} in a wall at {x},{y}"
    props = [{"key": "pillar", "x": px(x), "y": y * TILE + TILE} for x, y in s.get("pillars", [])] + s.get("props", [])
    nodes = [{"id": i, "kind": k, "x": px(x), "y": px(y)} for i, k, x, y in s.get("nodes", [])]
    hazards = [{"id": i, "kind": k, "rect": {"x": x0 * TILE, "y": y0 * TILE, "w": (x1 - x0 + 1) * TILE, "h": (y1 - y0 + 1) * TILE},
                "periodMs": p, "activeMs": a, "offsetMs": o, "damage": d} for i, k, x0, y0, x1, y1, p, a, o, d in s.get("zones", [])]
    return {"w": W, "h": H, "tiles": t, "props": props, "spawn": points["spawn"], "points": points, "exits": exits, "nodes": nodes, "hazards": hazards}


def lamp(x, y):
    return {"key": "lamp", "x": px(x), "y": px(y), "glow": "#fff2c0"}


def sign(x, top, label, color):
    glow = {"cyan": "#3ff0ff", "magenta": "#ff4fd8", "amber": "#ffb03b"}[color]
    return {"key": f"sign-{color}", "x": px(x), "y": (top - 1) * TILE + 12, "glow": glow, "label": label}


def prop(key, x, y, glow=None, body=None):
    p = {"key": key, "x": px(x), "y": y * TILE + TILE}
    if glow:
        p["glow"] = glow
    if body:
        p["body"] = {"w": body[0], "h": body[1]}
    return p


def ex(id, side, at, to, to_exit, width=4):
    return {"id": id, "side": side, "at": at, "width": width, "to": to, "toExit": to_exit}


# ---------- Skygrave Port (Chapter 5) ----------
def skygrave():
    A = {}
    A["cargo_customs"] = ("Cargo Customs", {
        "w": 50, "h": 30, "top": 4, "neonEvery": 7, "puddles": (131, 0.05),
        # Scanner lanes and a customs counter; crates waiting for inspection.
        "blocks": [[12, 9, 13, 16], [20, 9, 21, 16], [28, 9, 29, 16], [36, 18, 44, 19]],
        "hazards": [[12, 17, 29, 17]],
        "crates": [[6, 8], [7, 8], [6, 9], [40, 8], [41, 8], [44, 24], [43, 24], [16, 23]],
        "props": [lamp(4, 12), lamp(46, 12), lamp(24, 24), sign(16, 4, "CUSTOMS", "cyan"), sign(34, 4, "SKYGRAVE", "amber")],
        "points": {"spawn": [6, 20], "beacon": [9, 22], "clue": [33, 13], "den": [40, 24]},
        "nodes": [["g1", "scrap", 45, 8], ["g2", "copper", 4, 25]],
        "zones": [["scan_1", "arc", 14, 10, 19, 15, 4200, 1300, 0, 10], ["scan_2", "arc", 22, 10, 27, 15, 4200, 1300, 2100, 10]],
        "exits": [ex("east", "e", 13, "docking_bays", "west"), ex("south", "s", 22, "zero_g_freight_hall", "north")],
    })
    A["docking_bays"] = ("Docking Bays", {
        "w": 58, "h": 30, "top": 4, "neonEvery": 9,
        # Two open docking pits with gantry grates across them.
        "pits": [[10, 8, 20, 13], [34, 8, 46, 13]],
        "grates": [[14, 8, 16, 13], [39, 8, 41, 13]],
        "hazards": [[10, 14, 20, 14], [34, 14, 46, 14]],
        "pillars": [[8, 20], [26, 20], [30, 20], [50, 20]],
        "crates": [[24, 7], [25, 7], [52, 24], [4, 24]],
        "props": [lamp(4, 16), lamp(54, 16), lamp(28, 25), sign(15, 4, "BAY 3", "amber"), sign(40, 4, "BAY 4", "amber")],
        "points": {"spawn": [5, 15], "clue": [28, 12], "den": [46, 22]},
        "nodes": [["g1", "copper", 22, 25], ["g2", "coolant", 52, 8]],
        "zones": [["vent_a", "steam", 22, 17, 26, 19, 5000, 1600, 0, 12]],
        "exits": [ex("west", "w", 13, "cargo_customs", "east"), ex("east", "e", 13, "launch_control", "west"),
                  ex("south", "s", 28, "derelict_freighter", "north")],
    })
    A["launch_control"] = ("Launch Control", {
        "w": 48, "h": 32, "top": 5, "neonEvery": 5,
        # A tiered control floor: consoles in rows, a launch rail running south.
        "blocks": [[10, 10, 16, 11], [22, 10, 28, 11], [34, 10, 40, 11], [10, 16, 16, 17], [34, 16, 40, 17]],
        "rails": [[22, 18, 25, 28]],
        "crates": [[6, 25], [42, 25], [43, 25]],
        "props": [lamp(6, 9), lamp(42, 9), lamp(18, 26), sign(24, 5, "LAUNCH CONTROL", "cyan")],
        "points": {"spawn": [5, 15], "clue": [24, 14], "den": [38, 24]},
        "nodes": [["g1", "copper", 44, 13], ["g2", "scrap", 8, 28]],
        "zones": [["console_arc", "arc", 18, 12, 31, 15, 4600, 1400, 800, 10]],
        "exits": [ex("west", "w", 14, "docking_bays", "east"), ex("south", "s", 22, "wyrm_containment", "north")],
    })
    A["zero_g_freight_hall"] = ("Zero-G Freight Hall", {
        "w": 56, "h": 30, "top": 4, "neonEvery": 0,
        # Freight floats in the dead gravity field: cargo stacks you can hide behind, open floor between.
        "blocks": [[10, 9, 13, 11], [22, 15, 25, 17], [36, 9, 39, 11], [44, 18, 47, 20], [14, 21, 17, 23]],
        "crates": [[30, 8], [31, 8], [30, 9], [8, 18], [50, 9], [28, 24], [29, 24]],
        "pillars": [[20, 9], [33, 21]],
        "props": [lamp(5, 14), lamp(51, 14), sign(28, 4, "ZERO-G", "magenta")],
        "points": {"spawn": [24, 7], "clue": [18, 14], "den": [40, 23]},
        "nodes": [["g1", "coolant", 6, 25], ["g2", "scrap", 50, 25]],
        "zones": [["field_a", "arc", 26, 10, 33, 13, 5200, 1500, 0, 9], ["field_b", "arc", 6, 10, 9, 15, 5200, 1500, 2600, 9]],
        "exits": [ex("north", "n", 22, "cargo_customs", "south"), ex("east", "e", 13, "derelict_freighter", "west")],
    })
    A["derelict_freighter"] = ("Derelict Freighter", {
        "w": 54, "h": 30, "top": 4, "neonEvery": 0, "puddles": (151, 0.07),
        # The hull of a wrecked freighter: ribbed corridors and a breached hold.
        "blocks": [[8, 8, 9, 13], [16, 8, 17, 13], [36, 16, 37, 22], [44, 16, 45, 22], [12, 19, 22, 20]],
        "pits": [[26, 10, 31, 14]],
        "hazards": [[25, 15, 32, 15]],
        "crates": [[40, 8], [41, 8], [6, 24], [48, 24]],
        "props": [lamp(4, 14), lamp(50, 14), lamp(28, 24), sign(28, 4, "HOLD 9", "amber")],
        "points": {"spawn": [5, 18], "clue": [20, 14], "den": [40, 12]},
        "nodes": [["g1", "scrap", 48, 8], ["g2", "moss", 30, 24]],
        "zones": [["breach", "steam", 22, 22, 27, 24, 4800, 1500, 1200, 12]],
        "exits": [ex("north", "n", 26, "docking_bays", "south"), ex("west", "w", 13, "zero_g_freight_hall", "east"),
                  ex("east", "e", 13, "wyrm_containment", "west")],
    })
    A["wyrm_containment"] = ("Wyrm Containment", {
        "w": 56, "h": 36, "top": 5, "neonEvery": 6,
        # A broken containment ring round an open floor; coolant channels on either side.
        "blocks": [[12, 10, 15, 11], [40, 10, 43, 11], [12, 27, 15, 28], [40, 27, 43, 28]],
        "pits": [[4, 18, 7, 24], [48, 18, 51, 24]],
        "hazards": [[20, 9, 35, 9]],
        "pillars": [[18, 14], [37, 14], [18, 24], [37, 24]],
        "props": [lamp(10, 8), lamp(45, 8), lamp(28, 31), sign(28, 5, "CONTAINMENT 9", "magenta")],
        "points": {"spawn": [8, 14], "clue": [28, 12], "den": [30, 22]},
        "nodes": [["g1", "coolant", 6, 30], ["g2", "copper", 50, 30]],
        "zones": [["ring_n", "arc", 20, 6, 35, 8, 5400, 1500, 0, 12], ["ring_s", "arc", 20, 29, 35, 31, 5400, 1500, 2700, 12]],
        "exits": [ex("west", "w", 15, "derelict_freighter", "east"), ex("north", "n", 26, "launch_control", "south")],
    })
    return {
        "id": "skygrave_port", "name": "Skygrave Port", "startArea": "cargo_customs",
        "explore": {"unlockFlags": ["story.chapter_4.completed"],
                    "blurb": "The orbital freight port above the city: customs, docks, the zero-g hall and the wrecks. Bank at the beacon in Cargo Customs.",
                    "locked": "Locked. Skygrave Port opens once Chapter 4 is complete."},
        "beacon": {"area": "cargo_customs", "point": "beacon"},
        "areas": {k: {"id": k, "name": n, "map": build_area(s)} for k, (n, s) in A.items()},
    }


# ---------- The Cradle (Chapter 6) ----------
def cradle():
    A = {}
    A["security_checkpoint"] = ("Security Checkpoint", {
        "w": 50, "h": 30, "top": 4, "neonEvery": 4,
        "blocks": [[14, 8, 15, 18], [34, 12, 35, 22], [20, 22, 28, 23]],
        "hazards": [[16, 18, 33, 18]],
        "crates": [[6, 8], [44, 8], [45, 8], [8, 24]],
        "props": [lamp(4, 14), lamp(46, 14), sign(24, 4, "HELIX CRADLE", "magenta"), sign(40, 4, "CHECKPOINT", "cyan")],
        "points": {"spawn": [6, 16], "beacon": [8, 20], "clue": [24, 12], "den": [42, 24]},
        "nodes": [["g1", "copper", 44, 25], ["g2", "moss", 22, 8]],
        "zones": [["gate_arc", "arc", 16, 15, 33, 17, 4000, 1200, 0, 11]],
        "exits": [ex("east", "e", 13, "genetic_archive", "west"), ex("south", "s", 22, "neural_network", "north")],
    })
    A["genetic_archive"] = ("Genetic Archive", {
        "w": 58, "h": 30, "top": 4, "neonEvery": 8, "puddles": (171, 0.04),
        # Long rows of sample stacks.
        "blocks": [[8, 8, 20, 9], [8, 13, 20, 14], [36, 8, 50, 9], [36, 13, 50, 14], [24, 20, 33, 21]],
        "crates": [[22, 8], [34, 15], [6, 24], [52, 24]],
        "props": [lamp(4, 18), lamp(54, 18), lamp(28, 25), sign(28, 4, "ARCHIVE", "cyan")],
        "points": {"spawn": [5, 18], "clue": [28, 11], "den": [46, 22]},
        "nodes": [["g1", "moss", 14, 11], ["g2", "coolant", 44, 11]],
        "zones": [["cryo", "steam", 24, 16, 33, 18, 5200, 1600, 1000, 11]],
        "exits": [ex("west", "w", 13, "security_checkpoint", "east"), ex("east", "e", 13, "experiment_chambers", "west"),
                  ex("south", "s", 28, "containment_breach", "north")],
    })
    A["experiment_chambers"] = ("Experiment Chambers", {
        "w": 48, "h": 32, "top": 4, "neonEvery": 6,
        # Four glass test cells round a central floor.
        "blocks": [[8, 8, 14, 9], [8, 8, 9, 13], [34, 8, 40, 9], [39, 8, 40, 13], [8, 22, 14, 23], [8, 18, 9, 23], [34, 22, 40, 23], [39, 18, 40, 23]],
        "grates": [[18, 14, 30, 18]],
        "props": [lamp(4, 16), lamp(44, 16), sign(24, 4, "TEST CELLS", "amber")],
        "points": {"spawn": [5, 15], "clue": [12, 11], "den": [26, 22]},
        "nodes": [["g1", "copper", 36, 11], ["g2", "moss", 12, 20]],
        "zones": [["cell_arc", "arc", 18, 14, 30, 18, 4400, 1400, 0, 12]],
        "exits": [ex("west", "w", 14, "genetic_archive", "east"), ex("south", "s", 22, "primordial_chamber", "north")],
    })
    A["neural_network"] = ("Neural Network", {
        "w": 56, "h": 30, "top": 4, "neonEvery": 3,
        # Server racks fused with living nerve cable.
        "blocks": [[8, 9, 9, 15], [16, 15, 17, 22], [26, 9, 27, 15], [36, 15, 37, 22], [46, 9, 47, 15]],
        "hazards": [[10, 12, 15, 12], [38, 18, 45, 18]],
        "crates": [[30, 24], [31, 24]],
        "props": [lamp(4, 24), lamp(52, 24), sign(28, 4, "NEURAL NETWORK", "magenta")],
        "points": {"spawn": [24, 7], "clue": [12, 20], "den": [42, 12]},
        "nodes": [["g1", "copper", 20, 10], ["g2", "moss", 50, 22]],
        "zones": [["synapse_a", "arc", 19, 9, 24, 13, 3800, 1200, 0, 11], ["synapse_b", "arc", 29, 17, 34, 21, 3800, 1200, 1900, 11]],
        "exits": [ex("north", "n", 22, "security_checkpoint", "south"), ex("east", "e", 13, "containment_breach", "west")],
    })
    A["containment_breach"] = ("Containment Breach", {
        "w": 54, "h": 30, "top": 4, "neonEvery": 0, "puddles": (181, 0.09),
        # Blown-out cell walls and a flooded floor.
        "blocks": [[10, 8, 12, 10], [40, 8, 42, 10], [18, 19, 20, 22], [32, 19, 34, 22]],
        "pits": [[24, 9, 29, 13]],
        "hazards": [[23, 14, 30, 14]],
        "crates": [[6, 24], [47, 24], [46, 24]],
        "pillars": [[14, 15], [38, 15]],
        "props": [lamp(4, 14), lamp(50, 14), sign(26, 4, "BREACH", "magenta")],
        "points": {"spawn": [5, 18], "clue": [26, 22], "den": [44, 18]},
        "nodes": [["g1", "moss", 8, 9], ["g2", "coolant", 48, 9]],
        "zones": [["leak", "steam", 22, 22, 30, 24, 5000, 1700, 0, 12]],
        "exits": [ex("north", "n", 26, "genetic_archive", "south"), ex("west", "w", 13, "neural_network", "east"),
                  ex("east", "e", 13, "primordial_chamber", "west")],
    })
    A["primordial_chamber"] = ("Primordial Chamber", {
        "w": 56, "h": 36, "top": 5, "neonEvery": 0, "puddles": (191, 0.06),
        # The hive heart: an open floor ringed by egg clusters and a living pit.
        "blocks": [[8, 10, 11, 12], [44, 10, 47, 12], [8, 27, 11, 29], [44, 27, 47, 29]],
        "pits": [[25, 9, 31, 11]],
        "hazards": [[24, 12, 32, 12]],
        "pillars": [[17, 16], [38, 16], [17, 24], [38, 24]],
        "props": [lamp(6, 18), lamp(50, 18), sign(28, 5, "PRIMORDIAL", "magenta")],
        "points": {"spawn": [8, 15], "clue": [20, 20], "den": [30, 21]},
        "nodes": [["g1", "moss", 6, 31], ["g2", "moss", 50, 31]],
        "zones": [["brood_n", "steam", 20, 14, 35, 15, 5600, 1700, 0, 13], ["brood_s", "steam", 20, 28, 35, 29, 5600, 1700, 2800, 13]],
        "exits": [ex("west", "w", 15, "containment_breach", "east"), ex("north", "n", 26, "experiment_chambers", "south")],
    })
    return {
        "id": "the_cradle", "name": "The Cradle", "startArea": "security_checkpoint",
        "explore": {"unlockFlags": ["story.chapter_5.completed"],
                    "blurb": "Helix Dominion's sealed research arcology. Bank at the beacon in the Security Checkpoint.",
                    "locked": "Locked. The Cradle opens once Chapter 5 is complete."},
        "beacon": {"area": "security_checkpoint", "point": "beacon"},
        "areas": {k: {"id": k, "name": n, "map": build_area(s)} for k, (n, s) in A.items()},
    }


def validate(r):
    areas = r["areas"]
    for aid, a in areas.items():
        for e in a["map"]["exits"]:
            other = areas[e["to"]]["map"]
            back = [x for x in other["exits"] if x["id"] == e["toExit"]]
            assert back and back[0]["to"] == aid, f"{r['id']}: {aid}.{e['id']} not paired"


def main():
    p = os.path.join(ROOT, "data", "regions.json")
    data = json.load(open(p))
    for r in (skygrave(), cradle()):
        validate(r)
        data["REGIONS"][r["id"]] = r
        print(r["id"], list(r["areas"].keys()))
    json.dump(data, open(p, "w"), indent=1)


if __name__ == "__main__":
    main()
