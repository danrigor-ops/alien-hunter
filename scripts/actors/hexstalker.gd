class_name Hexstalker
extends AlienBase
## Hexstalker, the Ghost Rail mantis (port of entities/Hexstalker.ts). Two scythes with their
## own attacks, a crest pulse, a long lunge, and a cloak it uses to ambush once enraged.
## Placeholder look: the code-drawn part rig (body, crest, two scythes, plating) from the Phaser
## build. Final art (v0.76, Dennis's ChatGPT sheets cut by tools/cut_hexstalker_sheets.py): a
## SpriteFrames at res://art/hexstalker/hexstalker_frames.tres with the animation names listed in
## FRAME_ANIMS; the rig hides and the frames play instead. aliens.json regions match that art.

const FINAL_FRAMES := "res://art/hexstalker/hexstalker_frames.tres"
## Animation names the final art can provide (missing ones fall back to idle).
const FRAME_ANIMS := ["idle", "walk", "slash_r_windup", "slash_r", "slash_l_windup", "slash_l", "stump_swipe_windup", "stump_swipe",
	"lunge_windup", "lunge", "pulse", "cloak", "stagger", "react_crest", "react_sever", "plating_broken", "one_severed", "both_severed",
	"death", "trapped", "captured", "one_severed_walk", "both_severed_walk"]
## Final frames: canvas size and the feet point inside it (tools/cut_hexstalker_sheets.py), and
## the scale from frame pixels to rig units.
const FRAME_CANVAS := Vector2(440, 400)
const FRAME_FEET := Vector2(200, 388)
const FRAME_SCALE := 0.5
const FINAL_DIR := "res://art/hexstalker/"
const CLOAK_ALPHA := 0.06
const BODY_ORIGIN := Vector2(70, 112)
const CREST_ANCHOR := Vector2(23, -65)
const BLADE_PIVOT := Vector2(22, -50)
const BLADE_TEX_PIVOT := Vector2(6, 10)
const FAR_BLADE_REST := -0.6
const PLATING_ANCHOR := Vector2(-38, -34)
const SURGE_SPEED := 150.0
const SURGE_MAX := 190.0
const SURGE_GAP_MS := 380.0

var body_img: Sprite2D
var crest: Sprite2D
var blade: Sprite2D
var far_blade: Sprite2D
var plating: Sprite2D
var glow: Sprite2D
var frames: AnimatedSprite2D
var cloak_cooldown := 6000.0
var ripple_ms := 0.0
var cloak_target := Vector2.ZERO
var chained := false
var chaining := false
var rings: Array = []
var ring_tele: TeleDraw
var surge_cd := 3000.0
var react_name := ""
var react_ms := 0.0
var life_ms := 0.0

func _init() -> void:
	reveal_dist = 70
	reveal_ms = 1300
	stagger_ms = 1100
	enraged_speed_mul = 1.3
	enraged_tele_mul = 0.8
	retreat_speed_mul = 2.2
	backs_off = false
	approach_slack = 0

func build_sprites() -> void:
	shadow.scale = Vector2(2.8, 2.2)
	far_blade = _part("hx-blade-far", BLADE_PIVOT - Vector2(5, 3), BLADE_TEX_PIVOT)
	far_blade.rotation = FAR_BLADE_REST
	body_img = _part("hx-body-0", Vector2.ZERO, BODY_ORIGIN)
	plating = _part("hx-plating", PLATING_ANCHOR, Vector2(15, 12))
	crest = _part("hx-crest", CREST_ANCHOR + Vector2(0, 2), Vector2(15, 30))
	blade = _part("hx-blade", BLADE_PIVOT, BLADE_TEX_PIVOT)
	glow = Art.glow_sprite(Pal.VIOLET, 0.45, 0.0)
	glow.position = CREST_ANCHOR + Vector2(0, -14)
	rig.add_child(glow)
	if ResourceLoader.exists(FINAL_FRAMES):
		frames = AnimatedSprite2D.new()
		frames.sprite_frames = load(FINAL_FRAMES)
		frames.scale = Vector2.ONE * FRAME_SCALE
		frames.offset = FRAME_CANVAS / 2 - FRAME_FEET
		# ChatGPT art is painted, not 1:1 pixels: smooth scaling reads better than nearest.
		frames.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
		rig.add_child(frames)
		rig.move_child(frames, glow.get_index())
		glow.position = _region("crest") + Vector2(0, -6)
		for s in [far_blade, body_img, plating, crest, blade]:
			s.visible = false

## A rig piece whose texture `pivot` (in texture pixels) sits at `at` in the alien's local space.
func _part(key: String, at: Vector2, pivot: Vector2) -> Sprite2D:
	var s := Sprite2D.new()
	s.texture = Art.tex(key)
	s.centered = false
	# Code-drawn final pieces (tools/draw_hexstalker.py) are 2x detail: show them at half size.
	var k := _tex_k(s.texture)
	s.set_meta("tex_inv", 1.0 / k)
	s.scale = Vector2.ONE / k
	s.offset = -pivot * k
	s.position = at
	s.set_meta("pivot_frac", pivot * k / Vector2(s.texture.get_size()))
	rig.add_child(s)
	return s

## Detail factor of a rig texture: art/final pieces are drawn at 2x the placeholder layout.
static func _tex_k(t: Texture2D) -> float:
	return 2.0 if t != null and t.resource_path.begins_with("res://art/final/") else 1.0

## Scale that shows a rig piece at layout size (1 for placeholders, 0.5 for 2x art).
func _ts(n: Node) -> float:
	return float(n.get_meta("tex_inv", 1.0))

## Swaps a rig texture, keeping the pivot at the same fraction of its size (as Phaser's origin did).
func _swap(s: Sprite2D, key: String) -> void:
	var t := Art.tex(key)
	if t == null or s.texture == t:
		return
	s.texture = t
	s.offset = -(s.get_meta("pivot_frac") as Vector2) * Vector2(t.get_size())

func apply_hidden_visual() -> void:
	var reveal_cloak: bool = sight["revealCloak"]
	rig.modulate.a = 0.4 if reveal_cloak else CLOAK_ALPHA
	shadow.modulate.a = 0.4 if reveal_cloak else 0.15

func decloak_fx() -> void:
	FX.burst(fx_layer, position + Vector2(0, float(def["bodyRegion"]["y"])) * S, Pal.CYAN, 16, 120)

func warn_at() -> Vector2:
	var c := _region("crest")
	return position + Vector2(c.x * facing, c.y - 22) * S

func hunter_behind(h: Hunter) -> bool:
	var top := -_region("crest").y + 20
	return h.position.y < position.y - 4 * S and h.position.y > position.y - top * S and absf(h.position.x - (position.x - 10 * S * facing)) < 70 * S

## A part's hurtbox centre in rig units (aliens.json region).
func _region(id: String) -> Vector2:
	var r: Dictionary = AlienState.part_def(def, id)["region"]
	return Vector2(float(r["x"]), float(r["y"]))

func _at_part(id: String) -> Vector2:
	var r := _region(id)
	return position + Vector2(r.x * facing, r.y) * S

func show_part_broken(id: String) -> void:
	match id:
		"crest":
			_swap(crest, "hx-crest-broken")
			FX.burst(fx_layer, _at_part("crest"), Color("#7ff8ea"), 24, 160)
			if frames:
				_drop_piece("hx-crest-shard", _at_part("crest"), false)
			_react("react_crest")
		"scythe_r", "scythe_l":
			var far := id == "scythe_l"
			var img := far_blade if far else blade
			_swap(img, "hx-blade-stump-far" if far else "hx-blade-stump")
			img.rotation = 0
			var at := _at_part(id)
			FX.burst(fx_layer, at, Pal.LIME, 24, 160)
			_drop_scythe(at, far)
			_react("react_sever")
		"plating":
			_swap(plating, "hx-plating-broken")
			var at := _at_part("plating")
			FX.burst(fx_layer, at, Color("#7fb8bc"), 20, 150)
			FX.burst(fx_layer, at, Pal.MAGENTA, 10, 90)
			_react("plating_broken")
		"legs":
			# Placeholder: cracked plates over the hind legs, a dust burst, and it drops low (topple).
			if not frames:
				var cracked := _part("hx-plating-broken", Vector2(-30, -6), Vector2(15, 12))
				cracked.scale = Vector2(0.8, 0.6) * _ts(cracked)
			var at := _at_part("legs")
			FX.burst(fx_layer, at, Color("#7fb8bc"), 22, 150)
			FX.ring(fx_layer, position, Pal.AMBER, 30 * S, 600)
			Shake.add(5.0, 0.5)
			var tw := create_tween()
			tw.tween_property(rig, "rotation", 0.18 * facing, 0.25).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)
			tw.tween_interval(2.0)
			tw.tween_property(rig, "rotation", 0.0, 0.35)
			_react("stagger")
	crest.scale = _ts(crest) * Vector2.ONE

## The severed scythe spins off and lands on the floor, where it stays.
func _drop_scythe(at: Vector2, far: bool) -> void:
	_drop_piece("hx-blade-severed-far" if far else "hx-blade-severed", at, far)

## A broken piece flies off and stays on the floor. Final art pieces live next to the frames.
func _drop_piece(key: String, at: Vector2, far: bool) -> void:
	var s := Sprite2D.new()
	var final_path := FINAL_DIR + key + ".png"
	if frames and ResourceLoader.exists(final_path):
		s.texture = load(final_path)
		s.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
		s.scale = Vector2(S, S) * FRAME_SCALE * 0.8
	else:
		s.texture = Art.tex(key)
		s.scale = Vector2(S, S) / _tex_k(s.texture)
	s.position = at
	s.flip_h = facing < 0
	world.entities.add_child(s)
	var drop := Vector2(at.x + 30 * S * facing, position.y + (8 if far else 14) * S)
	var tw := s.create_tween().set_parallel(true)
	tw.tween_property(s, "position:x", drop.x, 0.55)
	tw.tween_property(s, "position:y", drop.y, 0.55).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)
	tw.tween_property(s, "rotation", TAU * facing, 0.55)
	tw.chain().tween_property(s, "rotation", 0.0, 0.0)

func _react(name: String) -> void:
	react_name = name
	react_ms = 650

func on_enraged() -> void:
	cloak_cooldown = 1500
	if not state["parts"]["crest"]["broken"]:
		_swap(crest, "hx-crest-rage")
	crest.scale = _ts(crest) * Vector2.ONE
	_react("pulse")

func on_retreat_start() -> void:
	crest.scale = _ts(crest) * Vector2.ONE

func on_death() -> void:
	glow.visible = false
	for b in [blade, far_blade]:
		create_tween().tween_property(b, "rotation", 1.4, 0.9).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)
	if frames:
		_frames_show("death", -1)

# ---------- moves ----------
func move_options(dist: float) -> Array:
	var m: Dictionary = def["moves"]
	var opts := []
	dist /= S  # distances below are for a size-1 Hexstalker
	if dist < 78:
		opts.append_array(_slash_options())
	if m.has("surge") and surge_cd <= 0 and rings.is_empty() and dist < 170:
		opts.append([m["surge"], 4 if enraged else 2])
	if dist < 70 and enraged:
		opts.append([m["crestPulse"], 3])
	if dist < 55:
		opts.append([m["crestPulse"], 1])
	if dist > 85 and dist < 210:
		opts.append([m["lunge"], 3])
	if enraged and cloak_cooldown <= 0 and dist > 50:
		opts.append([m["cloak"], 2])
	return opts

## Each severed scythe removes its own attack; both gone leaves the stump swipe.
func _slash_options() -> Array:
	var m: Dictionary = def["moves"]
	var out := []
	if not disabled_moves.has("slashR"):
		out.append([m["slashR"], 5])
	if not disabled_moves.has("slashL"):
		out.append([m["slashL"], 4])
	if out.is_empty():
		out.append([m["weakSlash"], 5])
	return out

func _slash_arm(id: String) -> Sprite2D:
	match id:
		"slashR": return blade
		"slashL": return far_blade
		"weakSlash": return blade if state["parts"]["scythe_r"]["broken"] else far_blade
	return null

func _arm_rest(img: Sprite2D) -> float:
	return FAR_BLADE_REST if img == far_blade and not state["parts"]["scythe_l"]["broken"] else 0.0

## Reach and half-angle of each scythe attack's wedge. The left chop is longer and narrower.
func _wedge(id: String) -> Vector2:
	if id == "slashL":
		return Vector2(76 * S, 0.55)
	if id == "weakSlash":
		return Vector2(60 * S, 0.95)
	return Vector2(82 * S, 0.95)

func aim_for(mv: Dictionary, h: Hunter) -> float:
	var a := (h.position - position).angle()
	if mv["id"] == "lunge":
		return a
	var base := 0.0 if facing > 0 else PI
	return base + clampf(wrapf(a - base, -PI, PI), -1.1, 1.1)

func _wedge_center() -> Vector2:
	return position + Vector2(cos(aim), sin(aim)) * 6 * S

func draw_telegraph(mv: Dictionary, k: float, _h: Hunter) -> void:
	var id: String = mv["id"]
	var arm := _slash_arm(id)
	if arm:
		arm.rotation = _arm_rest(arm) - (0.8 if id == "slashL" else 1.0) * k
		var w := _wedge(id)
		var c := _wedge_center()
		wedge_telegraph(c, w.x, w.y, k)
		if id == "slashL":
			# The chop gets a centre line so it reads differently from the wide sweep.
			tele.add(["line", c, c + Vector2(cos(aim), sin(aim)) * w.x, Color(Pal.AMBER, 0.5 + 0.5 * k), 2.0])
	elif id == "lunge":
		rig.scale = Vector2(facing, 1 - 0.08 * k)
		var L := 170.0 * S
		var W := 30.0 * S
		var u := Vector2(cos(aim), sin(aim))
		var n := Vector2(-u.y, u.x) * W / 2
		var quad := func(len: float) -> PackedVector2Array:
			return PackedVector2Array([position + n, position + u * len + n, position + u * len - n, position - n])
		tele.clear()
		tele.add(["poly", quad.call(L), Color(Pal.RED, 0.12)])
		if k > 0.02:
			tele.add(["poly", quad.call(L * k), Color(Pal.RED, 0.25 + 0.15 * k)])
		var outline: PackedVector2Array = quad.call(L)
		outline.append(outline[0])
		tele.add(["polyline", outline, Color(Pal.AMBER, 0.9), 1.0])
		for i in range(1, 5):
			var d := fmod(i * 40 * S + ai_ms * 0.12 * S, L)
			var p := position + u * d
			tele.add(["polyline", PackedVector2Array([p + n * 0.6 - u * 6 * S, p, p - n * 0.6 - u * 6 * S]), Color(Pal.AMBER, 0.8), 2.0])
	elif id == "crestPulse":
		crest.scale = _ts(crest) * Vector2.ONE * (1 + 0.25 * k)
		tele.clear()
		for i in range(0, 24, 2):
			var a0 := float(i) / 24 * TAU + ai_ms / 400.0
			var a1 := float(i + 1) / 24 * TAU + ai_ms / 400.0
			tele.add(["line", position + Vector2(cos(a0) * 96, sin(a0) * 53) * S, position + Vector2(cos(a1) * 96, sin(a1) * 53) * S, Color(Pal.MAGENTA, 0.9), 1.0])
		tele.add(["ellipse", position, 96 * k * S, 53 * k * S, Color(Pal.MAGENTA, 0.1 + 0.2 * k), 1.0, true])
	elif id == "cloak":
		rig.modulate.a = 1 - k * (1 - CLOAK_ALPHA)
	elif id == "surge":
		crest.scale = _ts(crest) * Vector2.ONE * (1 + 0.3 * k)
		tele.clear()
		for i in 3:
			var r := fmod(ai_ms / 6 + i * 22, 66) + 10
			tele.add(["ellipse", position, r * S, r * 0.55 * S, Color(Pal.VIOLET, 0.8 * (1 - r / 76)), 2.0])
		tele.add(["ellipse", position, 20 * k * S, 11 * k * S, Color(Pal.MAGENTA, 0.1 + 0.25 * k), 1.0, true])

func on_telegraph_start(_mv: Dictionary, _h: Hunter) -> void:
	chained = chaining
	chaining = false

func on_active_start(mv: Dictionary, h: Hunter) -> void:
	var id: String = mv["id"]
	if id == "crestPulse":
		Sfx.play("pulse")
	if _slash_arm(id):
		Sfx.play("slash")
	if id == "lunge":
		Sfx.play("roar")
	if id == "surge":
		Sfx.play("pulse")
		crest.scale = _ts(crest) * Vector2.ONE
		surge_cd = 5000 if enraged else 7000
		for i in 3:
			rings.append({"c": position, "delay": i * SURGE_GAP_MS, "r": 0.0, "hit": false})
	if id == "cloak":
		cloaked = true
		apply_hidden_visual()
		var side := 1.0 if h.position.x > position.x else -1.0
		cloak_target = Vector2(h.position.x + side * 60 * S, h.position.y + (-20 + floor(rng.next() * 41)) * S)

func active_step(mv: Dictionary, k: float, h: Hunter, _ms: float) -> Dictionary:
	var id: String = mv["id"]
	var arm := _slash_arm(id)
	if arm:
		var rest := _arm_rest(arm)
		var lift_a := 0.8 if id == "slashL" else 1.0
		arm.rotation = rest - lift_a + (lift_a + 1.2) * (1.0 - pow(1.0 - k, 3))
		_draw_slash_arc(mv, k)
		var w := _wedge(id)
		if k > 0.3 and in_wedge(h, _wedge_center(), w.x, w.y, 20):
			strike(h, float(mv["damage"]))
		# Alpha Twin Reap: the right sweep flows into the left chop while both scythes are on.
		if k >= 1 and id == "slashR" and is_alpha and not chained and not disabled_moves.has("slashL") and h.state != "down":
			chaining = true
			var nxt: Dictionary = def["moves"]["slashL"].duplicate()
			nxt["telegraphMs"] = 320
			start_move(nxt, h)
	elif id == "lunge":
		rig.scale = Vector2(facing, 1)
		blade.rotation = 0.5
		tele.clear()
		if h.position.distance_to(position) < 30 * S:
			strike(h, float(mv["damage"]))
		if k >= 1 and is_alpha and not chained and h.state != "down":
			chaining = true
			var nxt: Dictionary = def["moves"]["lunge"].duplicate()
			nxt["telegraphMs"] = 450
			start_move(nxt, h)
			return still()
		return {"v": Vector2(cos(aim), sin(aim)) * 310 * S, "walking": false}
	elif id == "crestPulse":
		var r := 96 * k * S
		tele.clear()
		tele.add(["ellipse", position, r, r * 0.55, Color(Pal.MAGENTA, 1 - k * 0.5), 3.0])
		tele.add(["ellipse", position, r - 2, r * 0.55 - 1, Color(1, 1, 1, 0.8), 1.0])
		var hd := Vector2(h.position.x - position.x, (h.position.y - position.y) / 0.55).length()
		if absf(hd - r) < 12 * S:
			strike(h, float(mv["damage"]))
	elif id == "cloak":
		var td := cloak_target - position
		face_to(h.position.x - position.x)
		if td.length() <= 8 or ai_ms >= float(mv["activeMs"]):
			# Ambush from cloak with a quick slash.
			decloak()
			var slash: Dictionary = _slash_options()[0][0].duplicate()
			slash["telegraphMs"] = 420
			start_move(slash, h)
			cloak_cooldown = 7000
			return still()
		return {"v": steer_to(cloak_target, 130 * sqrt(S)), "walking": true}
	return still()

func on_active_end(_mv: Dictionary) -> void:
	crest.scale = _ts(crest) * Vector2.ONE

func _draw_slash_arc(mv: Dictionary, k: float) -> void:
	var w := _wedge(mv["id"])
	var c := _wedge_center()
	var a0 := aim - w.y * facing
	var sweep := 2 * w.y * k * facing
	tele.clear()
	if absf(sweep) > 0.01:
		tele.add(["arc", c, w.x * 0.85, minf(a0, a0 + sweep), maxf(a0, a0 + sweep), Color("#e8f4f6", 0.9 * (1 - k * 0.6)), 4.0])

# ---------- per step ----------
func tick(ms: float, h: Hunter) -> void:
	cloak_cooldown = maxf(0, cloak_cooldown - ms)
	surge_cd = maxf(0, surge_cd - ms)
	_update_rings(ms, h)
	if ai == "trapped" or ai == "captured":
		glow.visible = false
	if frames:
		if ai == "trapped" or ai == "captured":
			_frames_show(ai, -1)
		elif not alive:
			_frames_show("death", -1)
	# Heat-shimmer flicker while cloaked.
	if cloaked and alive and not sight["revealCloak"]:
		rig.modulate.a = CLOAK_ALPHA + (0.12 if randf() < 0.06 else 0.0)

## Neural Surge rings (Mutated variant): each rolls outward once and hits a hunter it crosses.
func _update_rings(ms: float, h: Hunter) -> void:
	if ring_tele == null:
		ring_tele = TeleDraw.new()
		world.ground_fx.add_child(ring_tele)
	ring_tele.clear()
	if rings.is_empty():
		return
	if not alive:
		rings.clear()
		return
	var dmg := float(def["moves"].get("surge", {}).get("damage", 0))
	for r in rings:
		if r["delay"] > 0:
			r["delay"] -= ms
			continue
		r["r"] += SURGE_SPEED * S * ms / 1000.0
		var fade: float = 1.0 - r["r"] / (SURGE_MAX * S)
		ring_tele.add(["ellipse", r["c"], r["r"], r["r"] * 0.55, Color(Pal.VIOLET, 0.9 * fade), 4.0])
		var hd := Vector2(h.position.x - r["c"].x, (h.position.y - r["c"].y) / 0.55).length()
		if not r["hit"] and absf(hd - r["r"]) < 8 and hurt_by(h, dmg, r["c"]):
			r["hit"] = true
	rings = rings.filter(func(r): return r["r"] < SURGE_MAX * S)

func on_park() -> void:
	rings.clear()

func animate(walking: bool, ms: float) -> void:
	life_ms += ms
	if ai == "reveal":
		blade.rotation = -0.9 * sin(minf(1.0, ai_ms / 400.0) * PI)
	if ai == "pursue":
		blade.rotation = _arm_rest(blade) + sin(ai_ms / 300.0) * 0.06
		far_blade.rotation = _arm_rest(far_blade) + sin(ai_ms / 340.0 + 1) * 0.05
	if ai == "recover":
		for arm in [blade, far_blade]:
			arm.rotation = lerpf(arm.rotation, _arm_rest(arm), 0.08)
	var rage := "rage-" if enraged else ""
	if walking:
		var f := int(walk_ms / 140) % 4
		_swap(body_img, "hx-body-%s%d" % [rage, [0, 1, 0, 2][f]])
		ripple_ms -= ms
		if cloaked and ripple_ms <= 0:
			ripple_ms = 260
			FX.ring(fx_layer, position + Vector2(randf_range(-30, 30) * S, 0), Pal.CYAN, 10, 500)
	else:
		_swap(body_img, "hx-body-%s0" % rage)
	# Crest glow: a slow pulse, brighter while it charges a crest move or is enraged.
	var charging: bool = not move.is_empty() and (move["id"] == "crestPulse" or move["id"] == "surge") and (ai == "telegraph" or ai == "active")
	glow.visible = not state["parts"]["crest"]["broken"] and not cloaked
	glow.modulate.a = 0.55 + 0.35 * sin(life_ms / 60.0) if charging else (0.45 if enraged else 0.28) + 0.15 * sin(life_ms / 380.0)
	glow.scale = Vector2.ONE * (0.7 if charging else 0.45)
	if react_ms > 0:
		react_ms -= ms
	if frames:
		_frames_animate(walking)

# ---------- final art (SpriteFrames) ----------
func _frames_animate(walking: bool) -> void:
	if react_ms > 0:
		_frames_show(react_name, -1)
		return
	if not move.is_empty() and (ai == "telegraph" or ai == "active"):
		var tele_phase := ai == "telegraph"
		var k := minf(0.999, ai_ms / maxf(1.0, float(move["telegraphMs"] if tele_phase else move["activeMs"])))
		var names := {"slashR": "slash_r", "slashL": "slash_l", "weakSlash": "stump_swipe", "lunge": "lunge", "crestPulse": "pulse", "surge": "pulse", "cloak": "cloak"}
		var n: String = names.get(move["id"], "idle")
		if n == "pulse" or n == "cloak":
			_frames_show(n, k)
		else:
			_frames_show(n + "_windup" if tele_phase else n, k)
		return
	if cloaked:
		_frames_show("cloak", -1)
	elif ai == "stagger":
		_frames_show("stagger", -1)
	elif state["parts"]["scythe_r"]["broken"] and state["parts"]["scythe_l"]["broken"]:
		_frames_show("both_severed_walk" if walking else "both_severed", -1)
	elif state["parts"]["scythe_r"]["broken"] or state["parts"]["scythe_l"]["broken"]:
		_frames_show("one_severed_walk" if walking else "one_severed", -1)
	else:
		_frames_show("walk" if walking else "idle", -1)

## Plays a named animation; with progress >= 0 the frame follows the move's timing instead.
func _frames_show(name: String, progress: float) -> void:
	var sf := frames.sprite_frames
	if not sf.has_animation(name):
		name = "idle" if sf.has_animation("idle") else String(sf.get_animation_names()[0])
	if frames.animation != StringName(name):
		frames.play(name)
	if progress >= 0:
		frames.pause()
		frames.frame = mini(sf.get_frame_count(name) - 1, int(progress * sf.get_frame_count(name)))
	elif not frames.is_playing():
		frames.play(name)
