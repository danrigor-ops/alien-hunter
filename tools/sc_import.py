"""Build Godot SpriteFrames for the hunter from SpriteCook top-down animation sheets.

Usage:
  python3 tools/sc_import.py <folder of sheets> [--target base | --target gear/<item_id>]

The folder holds one-row PNG sheets named after the SpriteCook preset ids, e.g. idle.png,
idle_back.png, idle_right.png, walk_down.png, walk_up.png, walk_right.png, attack.png,
attack_back.png, attack_right.png, hurt.png, death.png (extra words after the id are fine:
"idle_back_8f.png"). Frames are square (frame size = sheet height) unless the name ends in
_<w>x<h>.png. Writes art/hunter/<target>/sheets/*.png and art/hunter/<target>/hunter_frames.tres;
for the base it also writes art/hunter/layers.json (feet line, scale, layer split points).
"""
import json, os, re, sys, shutil
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
GAME_HEIGHT = 46.0  # hunter height in game pixels (the placeholder is 46 tall)

# SpriteCook preset id -> list of (game animation, first frame, last frame or None, fps, loop)
MAP = {
    "idle":         [("idle_down", 0, None, 7, True), ("heal_down", 0, None, 7, False)],
    "idle_back":    [("idle_up", 0, None, 7, True), ("heal_up", 0, None, 7, False)],
    "idle_right":   [("idle_side", 0, None, 7, True), ("heal_side", 0, None, 7, False)],
    "walk_down":    [("walk_down", 0, None, 11, True), ("dodge_down", 0, None, 22, False)],
    "walk_up":      [("walk_up", 0, None, 11, True), ("dodge_up", 0, None, 22, False)],
    "walk_right":   [("walk_side", 0, None, 11, True), ("dodge_side", 0, None, 22, False)],
    "attack":       [("attack_windup_down", 0, 2, 10, False), ("attack_down", 3, None, 18, False)],
    "attack_back":  [("attack_windup_up", 0, 2, 10, False), ("attack_up", 3, None, 18, False)],
    "attack_right": [("attack_windup_side", 0, 2, 10, False), ("attack_side", 3, None, 18, False)],
    "hurt":         [("hurt_down", 0, None, 14, False), ("hurt_up", 0, None, 14, False), ("hurt_side", 0, None, 14, False)],
    "death":        [("down", 0, None, 10, False)],
}

def preset_of(name):
    """Preset id from a sheet file name. Works with SpriteCook's own names
    ("character_back_idle_attack_back.png" -> attack_back) and with names that start with the id."""
    base = re.sub(r"_\d+x\d+$", "", os.path.splitext(name)[0].lower().replace("-", "_").replace(" ", "_"))
    ids = sorted(MAP, key=len, reverse=True)  # "idle_back" before "idle"
    for pid in ids:
        if base == pid or base.endswith("_" + pid):
            return pid
    for pid in ids:
        if base.startswith(pid + "_"):
            return pid
    return None

def main():
    args = sys.argv[1:]
    if not args:
        sys.exit(__doc__)
    src = args[0]
    target = "base"
    if "--target" in args:
        target = args[args.index("--target") + 1]
    out = os.path.join(ROOT, "art", "hunter", target)
    sheets_dir = os.path.join(out, "sheets")
    os.makedirs(sheets_dir, exist_ok=True)
    found = {}
    for f in sorted(os.listdir(src)):
        if not f.lower().endswith(".png"):
            continue
        pid = preset_of(f)
        if pid and pid not in found:
            found[pid] = f
    missing = [p for p in MAP if p not in found]
    if not found:
        sys.exit("no sheets recognised in " + src)
    ext, subs, anims = [], [], []
    fw = fh = None
    for pid, f in found.items():
        img = Image.open(os.path.join(src, f)).convert("RGBA")
        m = re.search(r"_(\d+)x(\d+)\.png$", f)
        w, h = (int(m.group(1)), int(m.group(2))) if m else (img.height, img.height)
        n = img.width // w
        if fw is None:
            fw, fh = w, h
        dest = "%s.png" % pid
        img.save(os.path.join(sheets_dir, dest))
        rid = "sheet_%s" % pid
        ext.append('[ext_resource type="Texture2D" path="res://art/hunter/%s/sheets/%s" id="%s"]' % (target, dest, rid))
        for (name, a, b, fps, loop) in MAP[pid]:
            last = n - 1 if b is None else min(b, n - 1)
            first = min(a, last)
            frames = []
            for i in range(first, last + 1):
                sid = "%s_%d" % (name, i)
                subs.append('[sub_resource type="AtlasTexture" id="%s"]\natlas = ExtResource("%s")\nregion = Rect2(%d, 0, %d, %d)\n' % (sid, rid, i * w, w, h))
                frames.append('{"duration": 1.0, "texture": SubResource("%s")}' % sid)
            anims.append('{\n"frames": [%s],\n"loop": %s,\n"name": &"%s",\n"speed": %.1f\n}' % (", ".join(frames), "true" if loop else "false", name, fps))
    tres = '[gd_resource type="SpriteFrames" load_steps=%d format=3]\n\n%s\n\n%s\n[resource]\nanimations = [%s]\n' % (
        len(ext) + len(subs) + 1, "\n".join(ext), "\n".join(subs), ", ".join(anims))
    open(os.path.join(out, "hunter_frames.tres"), "w").write(tres)
    print("wrote %s with %d sheets; missing: %s" % (os.path.join(out, "hunter_frames.tres"), len(found), ", ".join(missing) or "none"))
    if target == "base" and "idle" in found:
        img = Image.open(os.path.join(sheets_dir, "idle.png")).convert("RGBA").crop((0, 0, fw, fh))
        box = img.getbbox()
        top, bottom = box[1], box[3]
        ch = bottom - top
        cfg = {
            "footY": bottom,                       # feet line, pixels from the frame top
            "scale": round(GAME_HEIGHT / ch, 4),   # frame pixels -> game pixels
            "headBottom": round((top + ch * 0.26) / fh, 4),
            "upperBottom": round((top + ch * 0.60) / fh, 4),
            "frameSize": [fw, fh],
        }
        p = os.path.join(ROOT, "art", "hunter", "layers.json")
        if os.path.exists(p):
            old = json.load(open(p))
            for k in ("headBottom", "upperBottom"):  # keep hand-tuned split points
                if k in old:
                    cfg[k] = old[k]
        json.dump(cfg, open(p, "w"), indent=1)
        print("layers.json:", cfg)

if __name__ == "__main__":
    main()
