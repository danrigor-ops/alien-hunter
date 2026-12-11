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

# Isometric set (SpriteCook "isometric" workflow): front = facing screen down-left, back = up-right;
# the game mirrors them for the other two diagonals. SpriteCook calls the front walk "walk_right"
# and the back walk "walk_down".
ISO_MAP = {
    "idle":         [("idle_front", 0, None, 7, True), ("heal_front", 0, None, 7, False)],
    "idle_back":    [("idle_back", 0, None, 7, True), ("heal_back", 0, None, 7, False)],
    "walk_right":   [("walk_front", 0, None, 11, True)],
    "walk_down":    [("walk_back", 0, None, 11, True)],
    "run_right":    [("run_front", 0, None, 14, True), ("dodge_front", 0, None, 26, False)],
    "run_down":     [("run_back", 0, None, 14, True), ("dodge_back", 0, None, 26, False)],
    "attack":       [("attack_windup_front", 0, 3, 12, False), ("attack_front", 4, None, 18, False)],
    "attack_back":  [("attack_windup_back", 0, 3, 12, False), ("attack_back", 4, None, 18, False)],
    "hurt":         [("hurt_front", 0, None, 16, False), ("hurt_back", 0, None, 16, False)],
    "death":        [("down", 0, None, 10, False)],
    # Empty-hand weapon-class motions (custom animations "<motion>_grip_<dir>"); weapons are drawn
    # separately at the grip points in art/hunter/grips.json.
    "slash_grip_front": [("slash_windup_front", 0, 2, 12, False), ("slash_front", 3, None, 18, False)],
    "slash_grip_back":  [("slash_windup_back", 0, 2, 12, False), ("slash_back", 3, None, 18, False)],
}
PRESCALE_HEIGHT = 92.0  # iso: shrink sheets so the body is 2x game height (1:1 on screen at zoom 2)


def preset_of(name):
    """Preset id from a sheet file name. Works with SpriteCook's own names
    ("character_back_idle_attack_back.png" -> attack_back) and with names that start with the id."""
    base = re.sub(r"_\d+x\d+$", "", os.path.splitext(name)[0].lower().replace("-", "_").replace(" ", "_"))
    base = re.sub(r"_sheet$", "", base)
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
    global MAP
    src = args[0]
    iso = "--iso" in args
    if iso:
        MAP = ISO_MAP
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
        if iso:
            if "k" not in globals():
                ref = Image.open(os.path.join(src, found.get("idle", f))).convert("RGBA")
                bb = ref.crop((0, 0, ref.height, ref.height)).getbbox()
                globals()["k"] = PRESCALE_HEIGHT / (bb[3] - bb[1])
            k = globals()["k"]
            nw, nh = round(w * k), round(h * k)
            frames_img = Image.new("RGBA", (nw * n, nh))
            for i in range(n):
                fr = img.crop((i * w, 0, (i + 1) * w, h)).resize((nw, nh), Image.LANCZOS)
                frames_img.paste(fr, (i * nw, 0))
            img, w, h = frames_img, nw, nh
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
        global GAME_HEIGHT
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
