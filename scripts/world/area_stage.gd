class_name AreaStage
extends Node
## One region's areas, loaded one at a time into a shared TileWorld (port of scenes/field.ts
## AreaStage): exits with a lit threshold and the name of where they lead, sealed shortcuts that
## block until opened from the right side, and routes between areas for the autopilot.

var region: Dictionary
var k := 1
var world: TileWorld
var overlay: Node2D
var area_id := ""
var map: Dictionary
## Sealed doors in this area: exit id -> {body, rect, gfx, label}.
var seals := {}
var _fx: Array[Node] = []

func setup(region_def: Dictionary, scale_k: int, w: TileWorld, ov: Node2D) -> void:
	region = region_def
	k = scale_k
	world = w
	overlay = ov

func area_map(id: String) -> Dictionary:
	return Content.area_map(region["id"], id, k)

func area_name(id := "") -> String:
	return Content.area_name(region["id"], id if id != "" else area_id)

## Builds area `id` and returns where the hunter stands: the far side of `via_exit`, or the spawn.
func load_area(id: String, via_exit := "") -> Vector2:
	for n in _fx:
		if is_instance_valid(n):
			n.queue_free()
	_fx.clear()
	seals = {}
	area_id = id
	map = area_map(id)
	world.build(map)
	var t := float(TileWorld.TILE * k)
	for e in map.get("exits", []):
		if not e.has("shortcut") or is_open(e):
			continue
		var r := rect_of(e)
		var vertical: bool = e["side"] == "e" or e["side"] == "w"
		var bx: float = t * 1.5 if e["side"] == "w" else (world.w * TileWorld.TILE - t * 1.5 if e["side"] == "e" else r.get_center().x)
		var by: float = t * 1.5 if e["side"] == "n" else (world.h * TileWorld.TILE - t * 1.5 if e["side"] == "s" else r.get_center().y)
		var size := Vector2(t, r.size.y) if vertical else Vector2(r.size.x, t)
		var block := Rect2(Vector2(bx, by) - size / 2, size)
		var body := world.add_wall(block)
		var gfx := Node2D.new()
		gfx.draw.connect(func():
			gfx.draw_rect(block, Color("#1a1830"))
			var i := 2.0
			while i < (block.size.y if vertical else block.size.x):
				if vertical:
					gfx.draw_line(block.position + Vector2(0, i), block.position + Vector2(block.size.x, i), Pal.AMBER, 1)
				else:
					gfx.draw_line(block.position + Vector2(i, 0), block.position + Vector2(i, block.size.y), Pal.AMBER, 1)
				i += 6)
		gfx.z_index = 1
		world.ground_fx.add_child(gfx)
		var lab := _label("SEALED SHORTCUT" if e["shortcut"]["opensFrom"] else "SEALED", entry_of(e) + Vector2(0, 18), Pal.AMBER)
		_fx.append_array([gfx, lab])
		seals[e["id"]] = {"body": body, "rect": block, "gfx": gfx, "label": lab}
	for e in map.get("exits", []):
		var r := rect_of(e)
		var c := r.get_center()
		var g := Art.glow_sprite(Pal.CYAN, maxf(r.size.x, r.size.y) / 40.0, 0.3)
		g.position = c
		world.ground_fx.add_child(g)
		g.create_tween().set_loops().tween_property(g, "modulate:a", 0.12, 1.1).from(0.3)
		var arrow: String = {"n": "^ ", "s": "v ", "e": "", "w": "< "}[e["side"]] + area_name(e["to"]).to_upper() \
			+ (" (SHORTCUT)" if e.has("shortcut") else "") + (" >" if e["side"] == "e" else "")
		var ly: float = c.y + 26 if e["side"] == "n" else (c.y - 26 if e["side"] == "s" else c.y - 22)
		var lx := clampf(c.x, arrow.length() * 2.0 * k + 8, world.w * TileWorld.TILE - arrow.length() * 2.0 * k - 8)
		_fx.append_array([g, _label(arrow, Vector2(lx, ly), Pal.CYAN)])
	for e in map.get("exits", []):
		if e["id"] == via_exit:
			return entry_of(e)
	return Vector2(float(map["spawn"]["x"]), float(map["spawn"]["y"]))

func _label(text: String, at: Vector2, col: Color) -> Label:
	var l := UI.label(text, 8, col, true)
	l.size = Vector2(240, 10)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var sc := 0.5 * k  # readable when the camera pulls back for big targets
	l.scale = Vector2(sc, sc)
	l.position = at - Vector2(120, 5) * sc
	overlay.add_child(l)
	return l

static func rect_of(e: Dictionary) -> Rect2:
	return Rect2(float(e["rect"]["x"]), float(e["rect"]["y"]), float(e["rect"]["w"]), float(e["rect"]["h"]))

static func entry_of(e: Dictionary) -> Vector2:
	return Vector2(float(e["entry"]["x"]), float(e["entry"]["y"]))

func is_open(e: Dictionary) -> bool:
	return not e.has("shortcut") or Game.save["flags"].has("shortcut.%s" % e["shortcut"]["id"])

## Exits a fleeing target can use: sealed shortcuts are closed to it too.
func open_exits() -> Array:
	return map.get("exits", []).filter(func(e): return is_open(e))

## The open exit whose threshold contains `p`, if any.
func exit_at(p: Vector2) -> Dictionary:
	for e in open_exits():
		if rect_of(e).has_point(p):
			return e
	return {}

## A sealed shortcut the hunter stands at, with whether it opens from this side.
func near_seal(p: Vector2) -> Dictionary:
	for e in map.get("exits", []):
		if e.has("shortcut") and not is_open(e) and entry_of(e).distance_to(p) < 36 * k:
			return {"exit": e, "canOpen": bool(e["shortcut"]["opensFrom"])}
	return {}

## Opens a shortcut for good: saved as a flag at once.
func open_seal(e: Dictionary) -> void:
	if not e.has("shortcut") or is_open(e):
		return
	var flag := "shortcut.%s" % e["shortcut"]["id"]
	Game.update(func(s):
		if not s["flags"].has(flag):
			s["flags"].append(flag)
		return s)
	if seals.has(e["id"]):
		var sl: Dictionary = seals[e["id"]]
		world.remove_wall(sl["body"], sl["rect"])
		sl["gfx"].queue_free()
		sl["label"].queue_free()
		seals.erase(e["id"])
	Sfx.play("break")
	FX.ring(overlay, entry_of(e), Pal.AMBER, 30, 500)

## The exit to take from area `from` toward area `to` (breadth-first over open exits), or {}.
func route(from: String, to: String) -> Dictionary:
	if from == to:
		return {}
	var first := {}
	var seen := {from: true}
	var queue := [from]
	while not queue.is_empty():
		var a: String = queue.pop_front()
		for e in area_map(a).get("exits", []):
			if not is_open(e) or seen.has(e["to"]):
				continue
			seen[e["to"]] = true
			first[e["to"]] = first.get(a, e) if a != from else e
			if e["to"] == to:
				return first[to]
			queue.append(e["to"])
	return {}

## The den (or spawn) of an area, where a fleeing target settles.
func den_of(id: String) -> Vector2:
	var m := area_map(id)
	var p: Dictionary = m["points"].get("den", m["spawn"])
	return Vector2(float(p["x"]), float(p["y"]))
