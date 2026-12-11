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
## Gathering nodes here: {key, kind, pos, gfx, glow, ready}; the beacon point if this area has it.
var nodes: Array = []
var beacon := Vector2.INF
var _hz_draw: Node2D
var _hz_time := 0.0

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
	_build_nodes(id)
	var b = region.get("beacon")
	beacon = Vector2.INF
	if b != null and b["area"] == id:
		var bp: Dictionary = map["points"][b["point"]]
		beacon = Vector2(float(bp["x"]), float(bp["y"]))
		var bg := Node2D.new()
		bg.position = beacon
		bg.draw.connect(func():
			bg.draw_rect(Rect2(-6, -30, 12, 38), Color("#1a1830"))
			bg.draw_rect(Rect2(-4, -28, 8, 4), Pal.CYAN)
			bg.draw_rect(Rect2(-2, -24, 4, 30), Color("#3a3c58"))
			bg.draw_rect(Rect2(-10, 4, 20, 4), Color("#2a2c44")))
		world.entities.add_child(bg)
		var glow := Art.glow_sprite(Pal.CYAN, 1.1, 0.35)
		glow.position = beacon + Vector2(0, -22)
		world.ground_fx.add_child(glow)
		glow.create_tween().set_loops().tween_property(glow, "modulate:a", 0.15, 0.7).from(0.35)
		_fx.append_array([bg, glow, _label("GUILD BEACON", beacon + Vector2(0, -40), Pal.CYAN)])
	_hz_draw = null
	if not map.get("hazards", []).is_empty():
		_hz_draw = Node2D.new()
		_hz_draw.draw.connect(_draw_hazards)
		world.ground_fx.add_child(_hz_draw)
		_fx.append(_hz_draw)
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
	var hs := Iso.host(overlay, at)
	l.position = hs[1] - Vector2(120, 5) * sc
	hs[0].add_child(l)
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


# --- Gathering (M10.2) ---

func _build_nodes(id: String) -> void:
	nodes = []
	for n in map.get("nodes", []):
		var key := Gathering.node_key(region["id"], id, n["id"])
		var ready := Gathering.node_ready(Game.save, key)
		var kind: Dictionary = Content.gathering["GATHER_KINDS"][n["kind"]]
		var col := Color(kind["color"])
		var g := Node2D.new()
		g.position = Vector2(float(n["x"]), float(n["y"]))
		var shape: String = n["kind"]
		g.draw.connect(_draw_node.bind(g, shape, col))
		g.modulate.a = 1.0 if ready else 0.35
		world.entities.add_child(g)
		_fx.append(g)
		var glow: Sprite2D = null
		if ready:
			glow = Art.glow_sprite(col, 0.6, 0.3)
			glow.position = g.position
			world.ground_fx.add_child(glow)
			glow.create_tween().set_loops().tween_property(glow, "modulate:a", 0.08, 0.8).from(0.3)
			_fx.append(glow)
		nodes.append({"key": key, "kind": n["kind"], "pos": g.position, "gfx": g, "glow": glow, "ready": ready})

static func _draw_node(g: Node2D, shape: String, col: Color) -> void:
	g.draw_rect(Rect2(-8, 2, 16, 4), Color("#14122a"))
	if shape == "scrap":
		g.draw_colored_polygon(PackedVector2Array([Vector2(-8, 4), Vector2(-4, -8), Vector2(3, -6), Vector2(8, 4)]), Color("#5a5e70"))
		g.draw_line(Vector2(-4, -8), Vector2(3, -6), col, 1)
	elif shape == "copper":
		g.draw_circle(Vector2(0, -3), 6, Color("#6a3a20"))
		g.draw_arc(Vector2(0, -3), 4, 0, TAU, 12, col, 1.5)
	elif shape == "moss":
		for i in 4:
			g.draw_circle(Vector2(-6 + i * 4, -1 - (i % 2) * 3), 3, col.darkened(0.3 + 0.1 * i))
	else:
		g.draw_rect(Rect2(-4, -10, 8, 14), Color("#1e3a48"))
		g.draw_rect(Rect2(-3, -6, 6, 8), col)

func near_node(p: Vector2) -> Dictionary:
	for n in nodes:
		if n["ready"] and n["pos"].distance_to(p) < 24:
			return n
	return {}

func near_beacon(p: Vector2) -> bool:
	return beacon != Vector2.INF and beacon.distance_to(p) < 28

## Gathers a node into the field pack. Spent nodes are saved at once.
func gather(n: Dictionary) -> Dictionary:
	var r := Gathering.gather(Game.save, n["key"], n["kind"])
	if r.is_empty():
		return {}
	Game.update(func(_s): return r["save"])
	Game.field = Gathering.add_to_pack(Game.field, r["itemId"], r["qty"])
	n["ready"] = false
	n["gfx"].modulate.a = 0.35
	if is_instance_valid(n["glow"]):
		n["glow"].queue_free()
	var col := Color(Content.gathering["GATHER_KINDS"][n["kind"]]["color"])
	Sfx.play("inspect")
	FX.burst(overlay, n["pos"] + Vector2(0, -6), col, 10, 90)
	FX.float_text(overlay, n["pos"] + Vector2(0, -24), "+%d %s" % [r["qty"], Content.item_name(r["itemId"]).to_upper()], col)
	var toasts := get_node_or_null(^"/root/Toasts")
	if toasts:
		toasts.item(r["itemId"], int(r["qty"]))
	return r

## Banks the field pack into the stash and returns what was banked.
func bank() -> Dictionary:
	var pack: Dictionary = Game.field
	if not pack.is_empty():
		Game.update(func(s): return Gathering.bank_pack(s, pack))
		Sfx.play("craft")
		if beacon != Vector2.INF:
			FX.ring(overlay, beacon, Pal.CYAN, 30, 500)
	Game.field = {}
	return pack

# --- Hazards (M10.3) ---

static func hazard_phase(z: Dictionary, time_ms: float) -> String:
	var period := float(z["periodMs"])
	var active := float(z["activeMs"])
	var t := fmod(time_ms + float(z["offsetMs"]), period)
	if t >= period - active:
		return "live"
	if t >= period - active - Content.hazard_warn_ms:
		return "warn"
	return "idle"

## Which live window of its cycle a hazard is in, so a pulse hits a target at most once.
static func hazard_pulse(z: Dictionary, time_ms: float) -> int:
	return int(floor((time_ms + float(z["offsetMs"])) / float(z["periodMs"])))

static func _hz_rect(z: Dictionary) -> Rect2:
	return Rect2(float(z["rect"]["x"]), float(z["rect"]["y"]), float(z["rect"]["w"]), float(z["rect"]["h"]))

## The live hazard at a point, or {}.
func live_hazard_at(time_ms: float, p: Vector2) -> Dictionary:
	for z in map.get("hazards", []):
		if hazard_phase(z, time_ms) == "live" and _hz_rect(z).has_point(p):
			return z
	return {}

## Redraws the hazards for this moment and returns the one live under `p`, or {}.
func update_hazards(time_ms: float, p: Vector2) -> Dictionary:
	_hz_time = time_ms
	if _hz_draw:
		_hz_draw.queue_redraw()
	return live_hazard_at(time_ms, p)

func _draw_hazards() -> void:
	var t := _hz_time
	for z in map.get("hazards", []):
		var ph := hazard_phase(z, t)
		var r := _hz_rect(z)
		var col := Pal.CYAN if z["kind"] == "arc" else Color("#e8f0ff")
		_hz_draw.draw_rect(r.grow(-0.5), Color(Pal.AMBER, 0.25 if ph == "idle" else 0.9), false, 1)
		if ph == "warn":
			_hz_draw.draw_rect(r, Color(Pal.AMBER, 0.12 + 0.12 * sin(t / 40.0)))
		elif ph == "live":
			_hz_draw.draw_rect(r, Color(col, 0.28))
			var n := maxi(2, int(r.size.x * r.size.y / (400.0 * k * k)))
			for i in n:
				var sx := r.position.x + fmod(t * 0.37 + i * 53, r.size.x)
				var sy := r.position.y + fmod(t * 0.21 + i * 31, r.size.y)
				if z["kind"] == "arc":
					_hz_draw.draw_polyline(PackedVector2Array([Vector2(sx, sy), Vector2(sx + 6, sy - 4), Vector2(sx + 10, sy + 2)]), Color(1, 1, 1, 0.9), 1)
				else:
					_hz_draw.draw_circle(Vector2(sx, sy - fmod(t / 6.0 + i * 7, 12)), 3, Color(1, 1, 1, 0.45))
