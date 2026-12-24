class_name Rifthound
extends AlienBase
## Rifthound, the Neon Core pack hunter (port of entities/Rifthound.ts), now huge: it closes fast,
## bites, rakes, leaps onto a marked landing circle, fires a quill volley, and when enraged
## vanishes into shadow to pounce from behind and calls its Riftling pack.
## New in the port: a barbed tail it sweeps at a hunter standing behind it, severable.
## Placeholder look: the code-drawn rig from the Phaser build plus a drawn tail. Final art (v0.77,
## Dennis's ChatGPT sheets cut by tools/cut_rifthound_sheets.py): a SpriteFrames at FINAL_FRAMES;
## the rig hides and the frames play instead, with separate idle/walk sets once the tail or the
## quills are gone. aliens.json regions match that art. Distances in this file are for a size-1
## Rifthound and multiply by S.

const FINAL_FRAMES := "res://art/rifthound/rifthound_frames.tres"
const FINAL_DIR := "res://art/rifthound/"
## Final frames: canvas size and the feet point inside it, and frame pixels to rig units.
const FRAME_CANVAS := Vector2(500, 400)
const FRAME_FEET := Vector2(250, 388)
const FRAME_SCALE := 0.25
## Riftling pup frames: feet point inside their canvas and their scale (times ps).
const PUP_FEET := Vector2(80, 112)
const PUP_SCALE := 0.33
const BODY_ORIGIN := Vector2(36, 42)
const HEAD_AT := Vector2(22, -18)
const QUILLS_AT := Vector2(-6, -30)
const HAUNCH_AT := Vector2(-20, -13)
const TAIL_ROOT := Vector2(-30, -20)
const QUILL_SPEED := 230.0
const QUILL_SPREAD := 0.28
const POUNCE_RADIUS := 24.0
const POUNCE_HEIGHT := 34.0
const PUP_REACH := 22.0
const PUP_WIND_MS := 450.0
const PUP_REST_MS := 900.0
const TAIL_REACH := 64.0
const TAIL_HALF := 0.9

var body_img: Sprite2D
var head: Sprite2D
var quills_img: Sprite2D
var haunch: Sprite2D
var tail: Polygon2D
var tail_barbs: Polygon2D
var quills: Array = []
var leap_from := Vector2.ZERO
var leap_to := Vector2.ZERO
var ambush_cd := 4000.0
var pups: Array = []
var pack_tele: TeleDraw
var chained := false
var chaining := false
var tail_swing := 0.0
var life_ms := 0.0
var frames: AnimatedSprite2D
var react_name := ""
var react_ms := 0.0

func _init() -> void:
	reveal_dist = 80
	reveal_ms = 1100
	stagger_ms = 900

## Riftlings and quills grow with the leader, but not fully (they stay hunter-sized).
var ps: float:
	get: return sqrt(S)

func build_sprites() -> void:
	tail = Polygon2D.new()
	tail.color = Color("#2a2236")
	rig.add_child(tail)
	tail_barbs = Polygon2D.new()
	tail_barbs.color = Pal.AMBER
	rig.add_child(tail_barbs)
	_shape_tail(false)
	body_img = _img("rf-body-0", Vector2.ZERO)
	body_img.centered = false
	body_img.offset = -BODY_ORIGIN
	haunch = _img("rf-haunch", HAUNCH_AT)
	quills_img = _img("rf-quills", QUILLS_AT)
	head = _img("rf-head", HEAD_AT)
	if ResourceLoader.exists(FINAL_FRAMES):
		frames = AnimatedSprite2D.new()
		frames.sprite_frames = load(FINAL_FRAMES)
		frames.scale = Vector2.ONE * FRAME_SCALE
		frames.offset = FRAME_CANVAS / 2 - FRAME_FEET
		# ChatGPT art is painted, not 1:1 pixels: smooth scaling reads better than nearest.
		frames.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
		rig.add_child(frames)
		for n in [tail, tail_barbs, body_img, haunch, quills_img, head]:
			n.visible = false

## A final-art texture next to the frames, or null without final art.
func _final_tex(key: String) -> Texture2D:
	var path := FINAL_DIR + key + ".png"
	return load(path) if frames and ResourceLoader.exists(path) else null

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

## A tapered tail that curls up and back from the haunches, with amber barbs; a stub once severed.
func _shape_tail(severed: bool) -> void:
	var pts := PackedVector2Array()
	var barbs := PackedVector2Array()
	var n := 3 if severed else 8
	var top := []
	var bot := []
	for i in n + 1:
		var t := float(i) / 8.0
		var c := TAIL_ROOT + Vector2(-26 * t, -12 * t * t + sin(t * 3.0 + tail_swing) * 3 * t)
		var w := 4.0 * (1.0 - t * 0.85)
		top.append(c + Vector2(0, -w))
		bot.append(c + Vector2(0, w))
		if not severed and i > 2 and i % 2 == 0:
			barbs.append_array(PackedVector2Array([c + Vector2(2, -w), c + Vector2(-1, -w - 5), c + Vector2(-3, -w)]))
	for p in top:
		pts.append(p)
	bot.reverse()
	for p in bot:
		pts.append(p)
	tail.polygon = pts
	var polys := []
	for i in range(0, barbs.size(), 3):
		polys.append(PackedInt32Array([i, i + 1, i + 2]))
	tail_barbs.polygon = barbs
	tail_barbs.polygons = polys

func warn_at() -> Vector2:
	return position + Vector2(10 * facing, -54) * S

func hunter_behind(h: Hunter) -> bool:
	return h.position.y < position.y - 2 * S and h.position.y > position.y - 40 * S and absf(h.position.x - position.x) < 34 * S

func decloak_fx() -> void:
	FX.burst(fx_layer, position + Vector2(0, -20) * S, Pal.CYAN, 14, 110)

# ---------- moves ----------
func move_options(dist: float) -> Array:
	var m: Dictionary = def["moves"]
	var out := []
	dist /= S
	if dist < 52:
		out.append([m["claw"], 5] if disabled_moves.has("bite") else [m["bite"], 5])
	if dist > 70 and dist < 200:
		out.append([m["pounce"], 3])
	if dist > 60 and dist < 220:
		out.append([m["quillVolley"], 2])
	if enraged and ambush_cd <= 0 and dist > 80:
		out.append([m["ambush"], 3])
	if m.has("tailSweep") and dist < TAIL_REACH and _behind(last_hunter):
		out.append([m["tailSweep"], 6])
	return out

## The hunter is behind its hindquarters (where the haunches and tail are).
func _behind(p: Vector2) -> bool:
	return (p.x - position.x) * facing < -10 * S

func on_telegraph_start(mv: Dictionary, h: Hunter) -> void:
	chained = chaining
	chaining = false
	if mv["id"] == "pounce":
		leap_from = position
		leap_to = _landable(h.position)

## A spot it can land on: the point itself, or the nearest open one toward it.
func _landable(p: Vector2) -> Vector2:
	var sz := world.pixel_size()
	p = Vector2(clampf(p.x, 20 * S, sz.x - 20 * S), clampf(p.y, 20 * S, sz.y - 10))
	var t := 1.0
	while t > 0 and world.is_solid_at(position.lerp(p, t)):
		t -= 0.1
	return position.lerp(p, maxf(t, 0.0))

func aim_for(mv: Dictionary, h: Hunter) -> float:
	if mv["id"] == "tailSweep":
		return PI if facing > 0 else 0.0
	return (h.position - position).angle()

func start_move(mv: Dictionary, h: Hunter) -> void:
	# The tail sweep keeps its facing: it swings behind, so it must not turn round first.
	if mv["id"] == "tailSweep":
		move = mv
		aim = aim_for(mv, h)
		_set_ai("telegraph")
		on_telegraph_start(mv, h)
		Sfx.play("telegraph")
		return
	super.start_move(mv, h)

func _tail_center() -> Vector2:
	return position + Vector2(TAIL_ROOT.x * facing, 0) * S

func draw_telegraph(mv: Dictionary, k: float, h: Hunter) -> void:
	var id: String = mv["id"]
	if id == "bite" or id == "claw":
		aim = (h.position - position).angle()
		wedge_telegraph(position, (46 if id == "bite" else 38) * S, 0.7 if id == "bite" else 0.9, k)
		head.rotation = -0.25 * k
	elif id == "pounce":
		# A landing circle that tightens: the leap lands where it was marked, not where the hunter is.
		var R := POUNCE_RADIUS * S
		tele.clear()
		tele.add(["ellipse", leap_to, R, R * 0.55, Color(Pal.RED, 0.15 + 0.2 * k), 1.0, true])
		tele.add(["ellipse", leap_to, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
		var r := R * (2.2 - 1.2 * k)
		tele.add(["ellipse", leap_to, r, r * 0.55, Color(Pal.AMBER, 0.6), 1.0])
		rig.scale = Vector2(facing, 1 - 0.12 * k)
	elif id == "quillVolley":
		aim = (h.position - position).angle()
		tele.clear()
		var from := position + Vector2(0, -4) * S
		for d in _quill_fan():
			var a: float = aim + d
			tele.add(["line", from, from + Vector2(cos(a), sin(a)) * 170 * S, Color(Pal.AMBER, 0.4 + 0.5 * k), 1.0 + S * 0.3])
		quills_img.scale = Vector2(1, 1 + 0.3 * k)
	elif id == "ambush":
		rig.modulate.a = 1 - 0.9 * k
	elif id == "tailSweep":
		wedge_telegraph(_tail_center(), TAIL_REACH * S, TAIL_HALF, k)
		tail.rotation = 0.35 * k * -1
		tail_barbs.rotation = tail.rotation

func on_active_start(mv: Dictionary, h: Hunter) -> void:
	rig.scale = Vector2(facing, 1)
	quills_img.scale = Vector2.ONE
	var id: String = mv["id"]
	if id == "bite" or id == "claw" or id == "tailSweep":
		Sfx.play("slash")
	if id == "pounce":
		Sfx.play("roar")
		face_to(leap_to.x - position.x)
	if id == "quillVolley":
		Sfx.play("pulse")
		for d in _quill_fan():
			var a: float = aim + d
			var img := Sprite2D.new()
			var qt := _final_tex("rf-quill-final")
			img.texture = qt if qt else Art.tex("rf-quill")
			img.rotation = a
			img.scale = Vector2.ONE * ps * (0.3 if qt else 1.0)
			if qt:
				img.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
			fx_layer.add_child(img)
			quills.append({"img": img, "p": position, "v": Vector2(cos(a), sin(a)) * QUILL_SPEED * ps, "life": 1100.0 * ps})
	if id == "ambush":
		cloaked = true
		apply_hidden_visual()
		# Circle round to the far side of the hunter.
		var side := 1.0 if h.position.x > position.x else -1.0
		var p := h.position + Vector2(side * 70, -12 + floor(rng.next() * 25)) * S
		if world.is_solid_at(p):
			p = h.position + Vector2(-side * 70, 0) * S
		leap_to = p

func active_step(mv: Dictionary, k: float, h: Hunter, _ms: float) -> Dictionary:
	var id: String = mv["id"]
	if id == "bite" or id == "claw":
		var v := 110 * (1 - k) * ps
		if k > 0.3 and in_wedge(h, position, (46 if id == "bite" else 38) * S, 0.7 if id == "bite" else 0.9):
			strike(h, float(mv["damage"]))
		if k >= 1:
			head.rotation = 0
		return {"v": Vector2(cos(aim), sin(aim)) * v, "walking": false}
	if id == "pounce":
		lift = sin(k * PI) * POUNCE_HEIGHT * S
		var T := float(mv["activeMs"]) / 1000.0
		if k >= 1:
			lift = 0
			tele.clear()
			FX.ring(fx_layer, position, Pal.AMBER, POUNCE_RADIUS * S, 350)
			Shake.add(2.4 + S * 0.5, 0.18)
			if Vector2(h.position.x - leap_to.x, (h.position.y - leap_to.y) / 0.55).length() < (POUNCE_RADIUS + 4) * S:
				strike(h, float(mv["damage"]))
			# Alpha Double Pounce: straight into a second, shorter-warning leap.
			if is_alpha and not chained and h.state != "down" and not disabled_moves.has("pounce"):
				chaining = true
				var nxt: Dictionary = def["moves"]["pounce"].duplicate()
				nxt["telegraphMs"] = 480
				start_move(nxt, h)
			return still()
		return {"v": (leap_to - leap_from) / T, "walking": false}
	if id == "ambush":
		var td := leap_to - position
		if td.length() > 8 * S and k < 1:
			return {"v": steer_to(leap_to, 170 * ps), "walking": true}
		# Burst out of the shadow straight into a short-warning pounce.
		decloak()
		FX.burst(fx_layer, position + Vector2(0, -14) * S, Pal.AMBER, 12, 100)
		ambush_cd = 9000
		if disabled_moves.has("pounce"):
			_set_ai("recover")
			return still()
		var nxt: Dictionary = def["moves"]["pounce"].duplicate()
		nxt["telegraphMs"] = 420
		start_move(nxt, h)
		return still()
	if id == "tailSweep":
		tail.rotation = -0.35 + 1.1 * sin(k * PI)
		tail_barbs.rotation = tail.rotation
		var c := _tail_center()
		tele.clear()
		var a0 := aim - TAIL_HALF
		tele.add(["arc", c, TAIL_REACH * S * 0.85, a0, a0 + 2 * TAIL_HALF * k, Color("#ffd27a", 0.9 * (1 - k * 0.6)), 4.0])
		if k > 0.3 and in_wedge(h, c, TAIL_REACH * S, TAIL_HALF):
			strike(h, float(mv["damage"]))
		return still()
	return still()

func on_active_end(mv: Dictionary) -> void:
	if mv["id"] == "tailSweep":
		tail.rotation = 0
		tail_barbs.rotation = 0
	head.rotation = 0

## Quill angles: three for a Rifthound, a wider five-quill storm for the Alpha.
func _quill_fan() -> Array:
	if not is_alpha:
		return [-QUILL_SPREAD, 0.0, QUILL_SPREAD]
	var s := QUILL_SPREAD * 0.8
	return [-2 * s, -s, 0.0, s, 2 * s]

# ---------- per step ----------
func tick(ms: float, h: Hunter) -> void:
	life_ms += ms
	ambush_cd = maxf(0, ambush_cd - ms)
	_update_pups(ms, h)
	if frames:
		if ai == "trapped" or ai == "captured":
			_frames_show(ai, -1)
		elif not alive:
			_frames_show("death", -1)
	if ai != "active" or move.get("id", "") != "pounce":
		lift = 0
	var dt := ms / 1000.0
	var keep := []
	for q in quills:
		q["p"] += q["v"] * dt
		q["life"] -= ms
		q["img"].position = q["p"] + Vector2(0, -12)
		var hit: bool = (h.position - q["p"]).length() < 9 * ps + 3
		if hit and hurt_by(h, float(def["moves"]["quillVolley"]["damage"]), q["p"]):
			FX.burst(fx_layer, q["p"] + Vector2(0, -12), Pal.AMBER, 6, 60)
		if hit or q["life"] <= 0 or world.is_solid_at(q["p"]):
			q["img"].queue_free()
		else:
			keep.append(q)
	quills = keep
	if cloaked and alive and not sight["revealCloak"] and ai == "active":
		rig.modulate.a = HIDDEN_ALPHA + (0.1 if randf() < 0.05 else 0.0)

# ---------- pack ----------
## Calls the pack in from either side of the hunter when it enrages.
func on_enraged() -> void:
	_react("howl", 900)
	if not def.has("pack"):
		return
	var pack: Dictionary = def["pack"]
	if pack_tele == null:
		pack_tele = TeleDraw.new()
		world.ground_fx.add_child(pack_tele)
	var sz := world.pixel_size()
	for i in int(pack["count"]):
		var side := -1.0 if i % 2 == 0 else 1.0
		var p := Vector2.ZERO
		for tries in 4:
			var sx := side if tries % 2 == 0 else -side
			p = Vector2(clampf(last_hunter.x + sx * 200 * ps, 30, sz.x - 30), clampf(last_hunter.y - 30 + floor(rng.next() * 61), 60, sz.y - 30))
			if not world.is_solid_at(p):
				break
		var sh := Sprite2D.new()
		sh.texture = HunterVisual._shadow_tex()
		sh.scale = Vector2(1.1, 1) * ps
		sh.modulate.a = 0.7
		sh.z_index = -1
		var img := Sprite2D.new()
		img.texture = Art.tex("rf-pup-0")
		img.centered = false
		img.offset = Vector2(-15, -20)
		img.scale = Vector2.ONE * ps
		if _final_tex("pup_run_0"):
			img.offset = -PUP_FEET
			img.scale = Vector2.ONE * ps * PUP_SCALE
			img.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
		var node := Node2D.new()
		node.position = p
		node.add_child(sh)
		node.add_child(img)
		world.entities.add_child(node)
		pups.append({"node": node, "img": img, "p": p, "hp": int(pack["maxHp"]), "state": "run", "ms": 0.0, "aim": 0.0, "walk": 0.0, "flash": 0.0})
		FX.ring(fx_layer, p, Pal.AMBER, 14 * ps, 400)

var pack_alive: int:
	get: return pups.size()

func extra_regions() -> Array:
	var out := []
	for i in pups.size():
		var p: Dictionary = pups[i]
		out.append({"id": "pup:%d" % i, "x": p["p"].x, "y": p["p"].y - 9 * ps, "r": 10 * ps, "extra": true})
	return out

func on_extra_hit(region: Dictionary, base: float) -> int:
	var i := int(String(region["id"]).split(":")[1])
	if i >= pups.size():
		return 0
	var p: Dictionary = pups[i]
	var dealt := maxi(1, roundi(base))
	p["hp"] -= dealt
	p["flash"] = 60.0
	if p["hp"] <= 0:
		Sfx.play("break")
		FX.burst(fx_layer, p["p"] + Vector2(0, -8 * ps), Pal.LIME, 14, 110)
		_pup_down(p)
		_remove_pup(p)
	elif p["state"] != "bite":
		# Knocked out of its wind-up.
		p["state"] = "rest"
		p["ms"] = 0.0
	return dealt

## A beaten Riftling tumbles over and fades out (final art only).
func _pup_down(p: Dictionary) -> void:
	if _final_tex("pup_down_0") == null:
		return
	var s := Sprite2D.new()
	s.texture = _final_tex("pup_down_0")
	s.centered = false
	s.offset = -PUP_FEET
	s.scale = p["img"].scale
	s.flip_h = p["img"].flip_h
	s.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	s.position = p["p"]
	world.entities.add_child(s)
	var tw := s.create_tween()
	tw.tween_interval(0.15)
	tw.tween_callback(func(): s.texture = _final_tex("pup_down_1"))
	tw.tween_interval(0.5)
	tw.tween_property(s, "modulate:a", 0.0, 0.5)
	tw.tween_callback(s.queue_free)

func _remove_pup(p: Dictionary) -> void:
	p["node"].queue_free()
	pups.erase(p)

func _update_pups(ms: float, h: Hunter) -> void:
	if not def.has("pack") or pack_tele == null:
		return
	var pack: Dictionary = def["pack"]
	pack_tele.clear()
	# The pack scatters when the leader falls.
	if not alive:
		for p in pups.duplicate():
			FX.burst(fx_layer, p["p"] + Vector2(0, -8), Pal.AMBER, 6, 60)
			_remove_pup(p)
		return
	var dt := ms / 1000.0
	var sz := world.pixel_size()
	for p in pups:
		p["ms"] += ms
		p["flash"] = maxf(0, p["flash"] - ms)
		var d: Vector2 = h.position - p["p"]
		var dl := maxf(d.length(), 1.0)
		var reach := PUP_REACH * ps
		if p["state"] == "run":
			if dl < reach and h.state != "down":
				p["state"] = "wind"
				p["ms"] = 0.0
				p["aim"] = d.angle()
			elif dl > 14:
				var np: Vector2 = p["p"] + d / dl * float(pack["speed"]) * ps * dt
				if not world.is_solid_at(np):
					p["p"] = np
				p["walk"] += ms
		elif p["state"] == "wind":
			var k := minf(1.0, p["ms"] / PUP_WIND_MS)
			var c: Vector2 = p["p"] + Vector2(cos(p["aim"]) * 12, sin(p["aim"]) * 8) * ps
			pack_tele.add(["ellipse", c, 12 * ps, 12 * ps, Color(Pal.RED, 0.15 + 0.25 * k), 1.0, true])
			if k >= 1:
				p["state"] = "bite"
				p["ms"] = 0.0
				Sfx.play("slash")
		elif p["state"] == "bite":
			var np2: Vector2 = p["p"] + Vector2(cos(p["aim"]), sin(p["aim"])) * 90 * ps * dt
			if not world.is_solid_at(np2):
				p["p"] = np2
			if p["ms"] < 30 and h.position.distance_to(p["p"]) < reach + 2:
				hurt_by(h, float(pack["biteDamage"]), p["p"])
			if p["ms"] >= 160:
				p["state"] = "rest"
				p["ms"] = 0.0
		elif p["ms"] >= PUP_REST_MS:
			p["state"] = "run"
			p["ms"] = 0.0
		p["p"] = Vector2(clampf(p["p"].x, 10, sz.x - 10), clampf(p["p"].y, 40, sz.y - 10))
		p["node"].position = p["p"]
		p["img"].flip_h = d.x < 0
		if _final_tex("pup_run_0"):
			var key := "pup_run_%d" % (int(p["walk"] / 90) % 4)
			if p["state"] == "wind":
				key = "pup_bite_0"
			elif p["state"] == "bite":
				key = "pup_bite_1"
			elif p["state"] == "rest":
				key = "pup_run_0"
			p["img"].texture = _final_tex(key)
		else:
			p["img"].texture = Art.tex("rf-pup-%d" % (int(p["walk"] / 120) % 2 if p["state"] == "run" else 0))
		p["img"].modulate = Color(4, 4, 4) if p["flash"] > 0 else Color.WHITE

func show_part_broken(id: String) -> void:
	var r: Dictionary = AlienState.part_def(def, id)["region"]
	var at := position + Vector2(float(r["x"]) * facing, float(r["y"])) * S
	FX.burst(fx_layer, at, Pal.LIME, 18, 130)
	match id:
		"jaw":
			_swap(head, "rf-head-broken")
			_react("react_jaw")
		"quills":
			_swap(quills_img, "rf-quills-broken")
			if frames:
				_drop_piece("rf-quill-shards", at, 0.6)
			_react("react_quills")
		"haunches":
			_swap(haunch, "rf-haunch-broken")
			Shake.add(4.0, 0.4)
			_react("react_haunch")
		"tail":
			_shape_tail(true)
			if frames:
				_drop_piece("rf-tail-severed", at, 0.75)
			else:
				_drop_tail(at)
			_react("react_tail")

func _react(name: String, ms := 650.0) -> void:
	react_name = name
	react_ms = ms

## A broken piece of the final art flies off and stays on the floor.
func _drop_piece(key: String, at: Vector2, k: float) -> void:
	var s := Sprite2D.new()
	s.texture = _final_tex(key)
	s.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	s.scale = Vector2(S, S) * FRAME_SCALE * k
	s.position = at
	s.flip_h = facing < 0
	world.entities.add_child(s)
	var drop := Vector2(at.x - 24 * S * facing, position.y + 6 * S)
	var tw := s.create_tween().set_parallel(true)
	tw.tween_property(s, "position:x", drop.x, 0.5)
	tw.tween_property(s, "position:y", drop.y, 0.5).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)
	tw.tween_property(s, "rotation", -TAU * facing, 0.5)

## The severed tail flips off and stays on the floor.
func _drop_tail(at: Vector2) -> void:
	var piece := Polygon2D.new()
	var pts := PackedVector2Array()
	for i in 6:
		var t := float(i) / 5.0
		pts.append(Vector2(-14 * t, -3 * (1 - t * 0.8)))
	for i in range(5, -1, -1):
		var t := float(i) / 5.0
		pts.append(Vector2(-14 * t, 3 * (1 - t * 0.8)))
	piece.polygon = pts
	piece.color = Color("#2a2236")
	piece.position = at
	piece.scale = Vector2(facing * S, S)
	world.entities.add_child(piece)
	var drop := Vector2(at.x - 24 * S * facing, position.y + 6 * S)
	var tw := piece.create_tween().set_parallel(true)
	tw.tween_property(piece, "position:x", drop.x, 0.5)
	tw.tween_property(piece, "position:y", drop.y, 0.5).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)
	tw.tween_property(piece, "rotation", -TAU * facing, 0.5)

func animate(walking: bool, ms: float) -> void:
	var f: int = [0, 1, 0, 2][int(walk_ms / 110) % 4] if walking else 0
	_swap(body_img, "rf-body-%s%d" % ["rage-" if enraged else "", f])
	if not state["parts"]["jaw"]["broken"]:
		_swap(head, "rf-head-rage" if enraged else "rf-head")
	# The tail sways when it is not swinging.
	var swinging: bool = move.get("id", "") == "tailSweep" and (ai == "telegraph" or ai == "active")
	if not swinging and state["parts"].has("tail") and not state["parts"]["tail"]["broken"]:
		var sway := sin(life_ms / (160.0 if walking else 420.0)) * (0.5 if walking else 0.3)
		if absf(sway - tail_swing) > 0.04:
			tail_swing = sway
			_shape_tail(false)
	if react_ms > 0:
		react_ms -= ms
	if frames:
		_frames_animate(walking)

func on_park() -> void:
	for q in quills:
		q["img"].queue_free()
	quills.clear()
	# The pack does not follow between areas.
	for p in pups.duplicate():
		_remove_pup(p)
	if pack_tele:
		pack_tele.clear()

func on_death() -> void:
	head.rotation = 0.3
	if frames:
		frames.rotation = 0
		frames.position = Vector2.ZERO
		_frames_show("death", -1)

# ---------- final art (SpriteFrames) ----------
func _broken(id: String) -> bool:
	return state["parts"].has(id) and state["parts"][id]["broken"]

func _frames_animate(walking: bool) -> void:
	# A broken haunch makes it limp: a dip and tilt on every other step.
	var limp := walking and _broken("haunches") and alive
	var step := absf(sin(walk_ms / 150.0))
	frames.position = Vector2(0, step * 3.0) if limp else Vector2.ZERO
	frames.rotation = step * 0.05 if limp else 0.0
	if not alive or ai == "trapped" or ai == "captured":
		return
	if react_ms > 0:
		_frames_show(react_name, -1)
		return
	if not move.is_empty() and (ai == "telegraph" or ai == "active") and move["id"] != "ambush":
		var tele_phase := ai == "telegraph"
		var k := minf(0.999, ai_ms / maxf(1.0, float(move["telegraphMs"] if tele_phase else move["activeMs"])))
		var names := {"bite": "bite", "claw": "claw", "pounce": "pounce", "quillVolley": "quill", "tailSweep": "tail"}
		var n: String = names.get(move["id"], "idle")
		_frames_show(n + "_windup" if tele_phase else n, k)
		return
	if ai == "stagger":
		_frames_show("stagger", -1)
		return
	var look := "both_lost" if _broken("tail") and _broken("quills") else ("tail_lost" if _broken("tail") else ("quills_lost" if _broken("quills") else ""))
	if look == "":
		_frames_show("walk" if walking else "idle", -1)
	else:
		_frames_show(look + "_walk" if walking else look, -1)

## Plays a named animation; with progress >= 0 the frame follows the move's timing instead.
func _frames_show(name: String, progress: float) -> void:
	var sf := frames.sprite_frames
	if not sf.has_animation(name):
		name = "idle"
	if frames.animation != StringName(name):
		frames.play(name)
	if progress >= 0:
		frames.pause()
		frames.frame = mini(sf.get_frame_count(name) - 1, int(progress * sf.get_frame_count(name)))
	elif not frames.is_playing() and sf.get_animation_loop(name):
		frames.play(name)

func _exit_tree() -> void:
	super._exit_tree()
	for q in quills:
		if is_instance_valid(q["img"]):
			q["img"].queue_free()
	if is_instance_valid(pack_tele):
		pack_tele.queue_free()
