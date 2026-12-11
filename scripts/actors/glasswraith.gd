class_name Glasswraith
extends AlienBase
## Glasswraith, the Neon Core mirror ghost (port of entities/Glasswraith.ts), now huge: it hovers
## at range and burns with a refraction beam, throws a ring of shards when crowded, blinks away
## from melee and hides among mirror decoys. Decoys cast no shadow; the Prism Visor greys them out.
## Mutated: Crystal Bloom nodes that halve its damage taken until shattered or burst.
## New in the port: a Shard Halo over its head that rains glass on marked spots; breakable.
## Distances here are for a size-1 wraith and multiply by S.

const BODY_ORIGIN := Vector2(20, 60)
const PRISM_AT := Vector2(2, -40)
const FINS_AT := Vector2(-12, -50)
const SHROUD_AT := Vector2(-2, -16)
const HALO_AT := Vector2(0, -68)
const HOVER := 8.0
const NODE_HP := 40
const NODE_RADIUS := 30.0
const NODE_FUSE_MS := 4200.0
const NODE_SHIELD := 0.5
const BEAM_LEN := 220.0
const BEAM_HALF_WIDTH := 9.0
const RING_MAX := 110.0
const DECOY_MS := 9000.0
const RAIN_RADIUS := 20.0
const RAIN_SPREAD := 46.0

var fins: Sprite2D
var body_img: Sprite2D
var prism: Sprite2D
var shroud: Sprite2D
var halo: Node2D
var halo_shards: Array[Sprite2D] = []
var decoys: Array = []
var bob_ms := 0.0
var nodes: Array = []
var node_tele: TeleDraw
var bloom_cd := 2500.0
var rain_marks: Array = []
var rain_cd := 3000.0

func _init() -> void:
	reveal_dist = 80
	reveal_ms = 1200
	stagger_ms = 900
	backs_off = true

func build_sprites() -> void:
	fins = _img("gw-fins", FINS_AT)
	shroud = _img("gw-shroud-0", SHROUD_AT)
	body_img = _img("gw-body-0", Vector2.ZERO)
	body_img.centered = false
	body_img.offset = -BODY_ORIGIN
	prism = _img("gw-prism", PRISM_AT)
	halo = Node2D.new()
	halo.position = HALO_AT
	rig.add_child(halo)
	for i in 6:
		var s := Sprite2D.new()
		s.texture = Art.tex("gw-shard")
		halo.add_child(s)
		halo_shards.append(s)
	shadow.scale *= 0.8

func _img(key: String, at: Vector2) -> Sprite2D:
	var s := Sprite2D.new()
	s.texture = Art.tex(key)
	s.position = at
	rig.add_child(s)
	return s

func _swap(s: Sprite2D, key: String) -> void:
	var t := Art.tex(key)
	if t != null and s.texture != t:
		s.texture = t

func warn_at() -> Vector2:
	return position + Vector2(0, -86) * S - Vector2(0, lift)

func hunter_behind(h: Hunter) -> bool:
	return h.position.y < position.y - 2 * S and h.position.y > position.y - 50 * S and absf(h.position.x - position.x) < 22 * S

func decloak_fx() -> void:
	FX.burst(fx_layer, position + Vector2(0, -34) * S, Color("#e8fbff"), 16, 110)

func damage_scale() -> float:
	return NODE_SHIELD if not nodes.is_empty() else 1.0

var shielded: bool:
	get: return not nodes.is_empty()

# ---------- moves ----------
func move_options(dist: float) -> Array:
	var m: Dictionary = def["moves"]
	var out := []
	dist /= S
	if dist < 50:
		out.append_array([[m["blink"], 4], [m["lash"], 3]])
	if dist < 110:
		out.append([m["shardRing"], 3])
	if dist > 50 and dist < 240:
		out.append([m["beam"], 4])
	if decoys.is_empty() and dist < 220:
		out.append([m["decoys"], 4 if enraged else 2])
	if m.has("bloom") and nodes.is_empty() and bloom_cd <= 0 and dist < 220:
		out.append([m["bloom"], 5 if enraged else 3])
	if m.has("shardRain") and rain_cd <= 0 and dist > 40 and dist < 260:
		out.append([m["shardRain"], 4 if enraged else 3])
	return out

func _beam_from() -> Vector2:
	return position - Vector2(0, 20 * S)

func on_telegraph_start(mv: Dictionary, h: Hunter) -> void:
	if mv["id"] == "shardRain":
		# One mark on the hunter, the rest spread round it: roll out of the cluster.
		rain_marks = [h.position]
		var turn := rng.next() * TAU
		for i in 3:
			var a := turn + i * TAU / 3
			rain_marks.append(_clamp_open(h.position + Vector2(cos(a), sin(a) * 0.6) * RAIN_SPREAD * S, h.position))

func draw_telegraph(mv: Dictionary, k: float, h: Hunter) -> void:
	var id: String = mv["id"]
	tele.clear()
	if id == "beam":
		# Tracks the hunter slowly for the first 60%, then locks: dodge late, not early.
		if k < 0.6:
			var want := (h.position - position).angle()
			aim += clampf(wrapf(want - aim, -PI, PI), -0.02, 0.02)
		var e := position + Vector2(cos(aim), sin(aim)) * BEAM_LEN * S
		tele.add(["line", position, e, Color(Pal.RED, 0.1 + 0.15 * k), BEAM_HALF_WIDTH * 2 * S])
		tele.add(["line", position, e, Color(Pal.AMBER, 0.9) if k < 0.6 else Color(1, 1, 1, 0.9), 1.5])
		prism.scale = Vector2.ONE * (1 + 0.3 * k)
	elif id == "shardRing":
		var R := RING_MAX * S
		for i in range(0, 20, 2):
			var a0 := float(i) / 20 * TAU - ai_ms / 500.0
			var a1 := float(i + 1) / 20 * TAU - ai_ms / 500.0
			tele.add(["line", position + Vector2(cos(a0) * R, sin(a0) * R * 0.55), position + Vector2(cos(a1) * R, sin(a1) * R * 0.55), Color(Pal.CYAN, 0.9), 1.0])
		tele.add(["ellipse", position, R * k, R * 0.55 * k, Color(Pal.RED, 0.08 + 0.15 * k), 1.0, true])
	elif id == "lash":
		aim = (h.position - position).angle()
		wedge_telegraph(position, 42 * S, 0.9, k)
	elif id == "bloom":
		# Pink motes gather round the hunter where the crystal will grow.
		for i in 3:
			var a := float(i) / 3 * TAU + ai_ms / 300.0
			var c := h.position + Vector2(cos(a) * 64, sin(a) * 40) * S * (1.4 - 0.4 * k)
			tele.add(["ellipse", c, (2 + 3 * k) * sqrt(S), (2 + 3 * k) * sqrt(S), Color(Pal.MAGENTA, 0.3 + 0.5 * k), 1.0, true])
		prism.scale = Vector2.ONE * (1 + 0.3 * k)
	elif id == "blink" or id == "decoys":
		rig.modulate.a = 1 - 0.6 * k
		if int(ai_ms / 80) % 2 == 0:
			FX.burst(fx_layer, position - Vector2(0, 34 * S + lift), Color("#e8fbff"), 1, 40)
	elif id == "shardRain":
		var R := RAIN_RADIUS * S
		for p in rain_marks:
			tele.add(["ellipse", p, R, R * 0.55, Color(Pal.RED, 0.12 + 0.25 * k), 1.0, true])
			tele.add(["ellipse", p, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
			var r2 := R * (2.0 - k)
			tele.add(["ellipse", p, r2, r2 * 0.55, Color(Pal.CYAN, 0.5), 1.0])
		halo.scale = Vector2.ONE * (1 + 0.4 * k)

func on_active_start(mv: Dictionary, h: Hunter) -> void:
	prism.scale = Vector2.ONE
	halo.scale = Vector2.ONE
	var id: String = mv["id"]
	if id == "beam" or id == "shardRing":
		Sfx.play("pulse")
	if id == "lash":
		Sfx.play("slash")
	if id == "blink":
		_blink_to(_point_near(h, float(def["keepDistance"])))
	if id == "bloom":
		Sfx.play("telegraph")
		bloom_cd = 6000.0 if enraged else 8500.0
		var turn := rng.next() * TAU
		for i in 3:
			var p := _point_near(h, 64, turn + float(i) / 3 * TAU)
			nodes.append({"p": p, "hp": NODE_HP, "ms": 0.0, "fuse": NODE_FUSE_MS * (0.8 if enraged else 1.0)})
			FX.ring(fx_layer, p, Pal.MAGENTA, 12 * sqrt(S), 300)
	if id == "decoys":
		Sfx.play("telegraph")
		# A new cast replaces any copies still standing, so there are never more than two.
		for d in decoys:
			d["node"].queue_free()
		decoys.clear()
		var spots := []
		for i in 3:
			spots.append(_point_near(h, 80, float(i) / 3 * TAU + rng.next() * 0.6))
		_blink_to(spots[0])
		for i in range(1, 3):
			_spawn_decoy(spots[i])
	if id == "shardRain":
		Sfx.play("break")
		rain_cd = 5000.0 if enraged else 7500.0
		var R := RAIN_RADIUS * S
		for p in rain_marks:
			FX.burst(fx_layer, p - Vector2(0, 6), Color("#e8fbff"), 10, 120)
			FX.ring(fx_layer, p, Pal.CYAN, R, 300)
			if Vector2(h.position.x - p.x, (h.position.y - p.y) / 0.55).length() < R + 4:
				strike(h, float(mv["damage"]))
		Shake.add(2.0, 0.15)

func active_step(mv: Dictionary, k: float, h: Hunter, _ms: float) -> Dictionary:
	var id: String = mv["id"]
	if id == "beam":
		var from := _beam_from()
		var e := position + Vector2(cos(aim), sin(aim)) * BEAM_LEN * S
		tele.clear()
		tele.add(["line", from, e, Color("#e8fbff", 0.9), BEAM_HALF_WIDTH * 2 * S * (1 - k * 0.5)])
		tele.add(["line", from, e, Pal.CYAN, 3.0])
		if Geometry2D.get_closest_point_to_segment(h.position, position, e).distance_to(h.position) < (BEAM_HALF_WIDTH + 4) * S:
			strike(h, float(mv["damage"]))
	elif id == "shardRing":
		var r := RING_MAX * S * k
		tele.clear()
		tele.add(["ellipse", position, r, r * 0.55, Color(Pal.CYAN, 1 - k * 0.5), 3.0])
		tele.add(["ellipse", position, maxf(0, r - 2), maxf(0, r * 0.55 - 1), Color(1, 1, 1, 0.8), 1.0])
		var hd := Vector2(h.position.x - position.x, (h.position.y - position.y) / 0.55).length()
		if absf(hd - r) < 12 * sqrt(S):
			strike(h, float(mv["damage"]))
	elif id == "lash":
		if k > 0.3 and in_wedge(h, position, 42 * S, 0.9):
			strike(h, float(mv["damage"]))
	elif id == "blink" or id == "decoys":
		rig.modulate.a = minf(1.0, 0.4 + k)
	elif id == "shardRain":
		if k >= 1:
			tele.clear()
	return still()

func on_active_end(_mv: Dictionary) -> void:
	rig.modulate.a = 1.0
	rain_marks.clear()

## A point at `radius` from the hunter, inside the area and off the walls.
func _point_near(h: Hunter, radius: float, angle := -1.0) -> Vector2:
	if angle < 0:
		angle = rng.next() * TAU
	return _clamp_open(h.position + Vector2(cos(angle), sin(angle) * 0.7) * radius * S, h.position)

func _clamp_open(p: Vector2, fallback: Vector2) -> Vector2:
	var sz := world.pixel_size()
	p = Vector2(clampf(p.x, 40, sz.x - 40), clampf(p.y, 40 * S, sz.y - 30))
	var t := 1.0
	while t > 0 and world.is_solid_at(fallback.lerp(p, t)):
		t -= 0.1
	return fallback.lerp(p, maxf(t, 0.0))

func _blink_to(p: Vector2) -> void:
	FX.burst(fx_layer, position - Vector2(0, 30 * S + lift), Color("#e8fbff"), 12, 90)
	position = p
	FX.burst(fx_layer, p - Vector2(0, 30 * S + lift), Color("#e8fbff"), 12, 90)
	FX.ring(fx_layer, p, Pal.CYAN, 16 * S, 300)

func _spawn_decoy(p: Vector2) -> void:
	var node := Node2D.new()
	node.position = p
	var inner := Node2D.new()
	inner.scale = Vector2(facing * S, S)
	node.add_child(inner)
	for src in [fins, shroud, body_img, prism]:
		var c: Sprite2D = src.duplicate()
		inner.add_child(c)
	# No shadow: that is the tell.
	if sight["revealDecoys"]:
		node.modulate = Color(0.42, 0.42, 0.5, 0.55)
	world.entities.add_child(node)
	decoys.append({"node": node, "inner": inner, "p": p, "life": DECOY_MS})

func extra_regions() -> Array:
	var out := []
	for i in decoys.size():
		var d: Dictionary = decoys[i]
		out.append({"id": "decoy:%d" % i, "x": d["p"].x, "y": d["p"].y - 34 * S - lift, "r": 16 * S, "extra": true})
	for i in nodes.size():
		var n: Dictionary = nodes[i]
		out.append({"id": "node:%d" % i, "x": n["p"].x, "y": n["p"].y - 8 * sqrt(S), "r": 10 * sqrt(S), "extra": true})
	return out

func on_extra_hit(region: Dictionary, base: float) -> int:
	var parts := String(region["id"]).split(":")
	var i := int(parts[1])
	if parts[0] == "node":
		if i >= nodes.size():
			return 0
		var n: Dictionary = nodes[i]
		var dealt := maxi(1, roundi(base))
		n["hp"] -= dealt
		if n["hp"] <= 0:
			Sfx.play("break")
			FX.burst(fx_layer, n["p"] - Vector2(0, 8), Color("#ffd0f0"), 16, 120)
			nodes.erase(n)
		return dealt
	if i >= decoys.size():
		return 0
	var d: Dictionary = decoys[i]
	Sfx.play("break")
	FX.burst(fx_layer, d["p"] - Vector2(0, 30 * S), Color("#e8fbff"), 20, 140)
	d["node"].queue_free()
	decoys.remove_at(i)
	return 0

## Crystal nodes grow, link to the wraith, and burst when their fuse runs out.
func _update_nodes(ms: float, h: Hunter) -> void:
	if node_tele == null:
		node_tele = TeleDraw.new()
		world.ground_fx.add_child(node_tele)
	node_tele.clear()
	if nodes.is_empty():
		return
	if not alive:
		for n in nodes:
			FX.burst(fx_layer, n["p"] - Vector2(0, 8), Color("#ffd0f0"), 6, 60)
		nodes.clear()
		return
	var R := NODE_RADIUS * sqrt(S)
	var ss := sqrt(S)
	for n in nodes.duplicate():
		n["ms"] += ms
		var k := minf(1.0, n["ms"] / n["fuse"])
		var p: Vector2 = n["p"]
		node_tele.add(["line", p - Vector2(0, 10 * ss), position - Vector2(0, lift + 30 * S), Color(Pal.MAGENTA, 0.35 + 0.2 * sin(n["ms"] / 90.0)), 1.0])
		node_tele.add(["ellipse", p, R * k, R * 0.55 * k, Color(Pal.RED, 0.08 + 0.22 * k), 1.0, true])
		node_tele.add(["ellipse", p, R, R * 0.55, Color(Pal.AMBER, 0.8), 1.0])
		var hh := (8 + 6 * k) * ss
		node_tele.add(["poly", PackedVector2Array([p + Vector2(0, -hh - 6 * ss), p + Vector2(5 * ss, -6 * ss), p, p + Vector2(-5 * ss, -6 * ss)]), Color(Pal.MAGENTA, 0.95)])
		if k >= 1:
			FX.ring(fx_layer, p, Pal.MAGENTA, R, 300)
			FX.burst(fx_layer, p - Vector2(0, 8), Color("#ffd0f0"), 12, 110)
			if Vector2(h.position.x - p.x, (h.position.y - p.y) / 0.55).length() < R + 4:
				hurt_by(h, float(def["moves"].get("bloom", {}).get("damage", 0)), p)
			nodes.erase(n)

func tick(ms: float, h: Hunter) -> void:
	bloom_cd = maxf(0, bloom_cd - ms)
	rain_cd = maxf(0, rain_cd - ms)
	_update_nodes(ms, h)
	bob_ms += ms
	if ai != "dying" and ai != "dead" and ai != "trapped":
		lift = (HOVER + sin(bob_ms / 400.0) * 2) * S
	else:
		lift = maxf(0, lift - ms * 0.05)
	var keep := []
	for d in decoys:
		d["life"] -= ms
		d["inner"].position.y = -lift / S
		if d["life"] < 600:
			d["node"].modulate.a = (d["life"] / 600.0) * (0.55 if sight["revealDecoys"] else 1.0)
		if d["life"] > 0:
			keep.append(d)
		else:
			d["node"].queue_free()
	decoys = keep
	# A decoy cannot outlive the real one, or survive it breaking its prism.
	if (not alive or state["parts"]["prism"]["broken"]) and not decoys.is_empty():
		for d in decoys:
			FX.burst(fx_layer, d["p"] - Vector2(0, 30 * S), Color("#e8fbff"), 10, 100)
			d["node"].queue_free()
		decoys.clear()

func show_part_broken(id: String) -> void:
	var r: Dictionary = AlienState.part_def(def, id)["region"]
	FX.burst(fx_layer, position + Vector2(float(r["x"]) * facing, float(r["y"])) * S - Vector2(0, lift), Color("#e8fbff"), 22, 150)
	match id:
		"prism": _swap(prism, "gw-prism-broken")
		"fins": _swap(fins, "gw-fins-broken")
		"shroud": _swap(shroud, "gw-shroud-broken")
		"halo":
			# The halo shatters: its shards scatter and fall.
			for s in halo_shards:
				var g := world.to_local(s.global_position)
				s.visible = false
				var drop := Sprite2D.new()
				drop.texture = s.texture
				drop.scale = Vector2.ONE * S
				drop.position = g
				world.entities.add_child(drop)
				var land := Vector2(g.x + randf_range(-40, 40) * S, position.y + randf_range(-6, 10) * S)
				var tw := drop.create_tween().set_parallel(true)
				tw.tween_property(drop, "position", land, 0.6).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)
				tw.tween_property(drop, "rotation", randf_range(-6, 6), 0.6)

func animate(_walking: bool, _ms: float) -> void:
	var f := int(bob_ms / 300) % 2
	_swap(body_img, "gw-body-%s%d" % ["rage-" if enraged else "", f])
	if not state["parts"]["shroud"]["broken"]:
		_swap(shroud, "gw-shroud-%d" % f)
	if not state["parts"]["prism"]["broken"]:
		_swap(prism, "gw-prism-rage" if enraged else "gw-prism")
	# The halo turns slowly: six shards on a tilted ring, faster while it charges a rain.
	var spin := bob_ms / (180.0 if move.get("id", "") == "shardRain" else 700.0)
	for i in halo_shards.size():
		var a := spin + float(i) / halo_shards.size() * TAU
		halo_shards[i].position = Vector2(cos(a) * 11, sin(a) * 3)
		halo_shards[i].z_index = 1 if sin(a) > 0 else -1
		halo_shards[i].rotation = a

func on_park() -> void:
	for d in decoys:
		d["node"].queue_free()
	decoys.clear()
	nodes.clear()
	rain_marks.clear()
	if node_tele:
		node_tele.clear()

func _exit_tree() -> void:
	super._exit_tree()
	if is_instance_valid(node_tele):
		node_tele.queue_free()
