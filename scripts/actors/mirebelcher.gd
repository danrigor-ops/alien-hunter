class_name Mirebelcher
extends AlienBase
## Mirebelcher, the Drainage Canal toad (port of entities/Mirebelcher.ts), now huge. It squats at
## middle range: Acid Spray is a cone that corrodes, Bile Mortar lobs globs onto marked circles that
## leave acid puddles, Shell Roll barrels down a locked line, and up close it lashes its tongue or
## belly-flops. Corroded hunters take more damage until it wears off. Breaking the shell exposes the gut.
## New in the port: the Barbed Tongue, severable, which ends the lash.
## Distances are for a size-1 Mirebelcher and multiply by S.

const BODY_ORIGIN := Vector2(38, 44)
const SACS_AT := Vector2(-10, -31)
const THROAT_AT := Vector2(20, -15)
const SHELL_AT := Vector2(-21, -19)
const LASH_LEN := 72.0
const LASH_HALF := 0.22
const FLOP_R := 42.0
const FLOP_HEIGHT := 22.0
const SPRAY_LEN := 96.0
const SPRAY_HALF := 0.45
const GLOB_R := 20.0
const GLOB_FLIGHT_MS := 520.0
const ROLL_LEN := 160.0
const ROLL_HALF_WIDTH := 16.0
const PUDDLE_R := 20.0
const PUDDLE_MS := 5000.0
const PUDDLE_DAMAGE := 6.0
const PUDDLE_HIT_EVERY_MS := 1100.0

var body_img: Sprite2D
var sacs: Sprite2D
var throat: Sprite2D
var shell: Sprite2D
var tongue: Line2D
var marks: Array = []
var globs: Array = []
var puddles: Array = []
var puddle_tele: TeleDraw
var puddle_hit_cd := 0.0
var corrode_ms := 6000.0

func _init() -> void:
	reveal_dist = 90
	stagger_ms = 1000

func build_sprites() -> void:
	corrode_ms = float(Content.environment.get("CORRODE_MS", 6000))
	body_img = rig_img("mb-body-0", Vector2.ZERO, BODY_ORIGIN)
	shell = rig_img("mb-shell", SHELL_AT)
	throat = rig_img("mb-throat-0", THROAT_AT)
	sacs = rig_img("mb-sacs-0", SACS_AT)
	# The tongue tip rests just out of the mouth, barbed, so it reads as a target.
	tongue = Line2D.new()
	tongue.width = 3
	tongue.default_color = Color("#d87a8a")
	tongue.points = PackedVector2Array([Vector2(24, -12), Vector2(31, -10), Vector2(34, -13)])
	rig.add_child(tongue)
	shadow.scale *= 1.1

func warn_at() -> Vector2:
	return position - Vector2(0, 52 * S + lift)

func move_options(dist: float) -> Array:
	var m: Dictionary = def["moves"]
	var out := []
	dist /= S
	if dist < 46:
		out.append([m["flop"], 3])
	if dist < 80:
		out.append([m["lash"], 2 if dist < 46 else 4])
	if dist > 36 and dist < 110:
		out.append([m["spray"], 4])
	if dist > 70 and dist < 240:
		out.append([m["mortar"], 4 if enraged else 3])
	if dist > 70 and dist < 200:
		out.append([m["roll"], 2])
	return out

func on_telegraph_start(mv: Dictionary, h: Hunter) -> void:
	if mv["id"] == "mortar":
		# One glob on the hunter, the rest scattered round them.
		var n := 5 if enraged else 3
		marks = [h.position]
		for i in range(1, n):
			var a := rng.next() * TAU
			var r := (34 + rng.next() * 40) * S
			marks.append(h.position + Vector2(cos(a) * r, sin(a) * r * 0.7))

func draw_telegraph(mv: Dictionary, k: float, h: Hunter) -> void:
	var id: String = mv["id"]
	tele.clear()
	if id == "lash":
		aim = (h.position - position).angle()
		wedge_telegraph(position, LASH_LEN * S, LASH_HALF, k)
	elif id == "flop":
		lift = FLOP_HEIGHT * S * sin(k * PI / 2)
		var R := FLOP_R * S
		tele.add(["ellipse", position, R * k, R * 0.55 * k, Color(Pal.RED, 0.1 + 0.2 * k), 1.0, true])
		tele.add(["ellipse", position, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
	elif id == "spray":
		# Aims through most of the wind-up, then holds.
		if k < 0.75:
			aim = (h.position - position).angle()
		wedge_telegraph(position, SPRAY_LEN * S, SPRAY_HALF, k)
		if not state["parts"]["sacs"]["broken"]:
			swap_tex(sacs, "mb-sacs-%s%d" % ["rage-" if enraged else "", mini(2, int(k * 3))])
	elif id == "mortar":
		var R := GLOB_R * S
		for p in marks:
			tele.add(["ellipse", p, R * k, R * 0.55 * k, Color(Pal.RED, 0.08 + 0.22 * k), 1.0, true])
			tele.add(["ellipse", p, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
		if not state["parts"]["throat"]["broken"]:
			swap_tex(throat, "mb-throat-%d" % mini(2, int(k * 3)))
	elif id == "roll":
		# Tracks for the first 70%, then locks: roll aside after the line turns white.
		if k < 0.7:
			aim += clampf(wrapf((h.position - position).angle() - aim, -PI, PI), -0.04, 0.04)
		var e := position + Vector2(cos(aim), sin(aim)) * ROLL_LEN * S
		tele.add(["line", position, e, Color(Pal.RED, 0.1 + 0.15 * k), ROLL_HALF_WIDTH * 2 * S])
		tele.add(["line", position, e, Color(Pal.AMBER, 0.9) if k < 0.7 else Color(1, 1, 1, 0.9), 1.5])
		rig.scale = Vector2(facing * (1 - 0.1 * k), 1 - 0.15 * k)

func on_active_start(mv: Dictionary, _h: Hunter) -> void:
	rig.scale = Vector2(facing, 1)
	var id: String = mv["id"]
	match id:
		"lash": Sfx.play("slash")
		"spray": Sfx.play("pulse")
		"flop": Sfx.play("roar")
		"roll": Sfx.play("dodge")
		"mortar":
			Sfx.play("pulse")
			var from := position + Vector2(THROAT_AT.x * facing, -20) * S
			for p in marks:
				var img := Sprite2D.new()
				img.texture = Art.tex("mb-glob")
				img.scale = Vector2.ONE * sqrt(S)
				img.position = from
				fx_layer.add_child(img)
				globs.append({"img": img, "from": from, "to": p, "ms": 0.0})
			marks.clear()

func active_step(mv: Dictionary, k: float, h: Hunter, _ms: float) -> Dictionary:
	var id: String = mv["id"]
	if id == "lash":
		var reach := LASH_LEN * S * minf(1.0, k * 2)
		var tip := position + Vector2(cos(aim), sin(aim)) * reach - Vector2(0, 8 * S)
		tele.clear()
		tele.add(["line", position + Vector2(20 * facing, -16) * S, tip, Color("#d87a8a"), 3.0 * sqrt(S)])
		if k > 0.3 and in_wedge(h, position, LASH_LEN * S, LASH_HALF):
			strike(h, float(mv["damage"]))
	elif id == "flop":
		lift = FLOP_HEIGHT * S * (1 - minf(1.0, k * 2))
		if k >= 0.5 and not hit_done:
			FX.ring(fx_layer, position, Pal.LIME, FLOP_R * S, 300)
			Shake.add(3.0, 0.18)
			if in_ground_circle(h.position, position, FLOP_R * S):
				strike(h, float(mv["damage"]))
			hit_done = true
	elif id == "spray":
		tele.clear()
		# A spray of acid droplets through the cone.
		for i in 6:
			var a := aim + (rng.next() - 0.5) * SPRAY_HALF * 2
			var r := rng.next() * SPRAY_LEN * S
			var c := position + Vector2(cos(a) * r, sin(a) * r - 8 * S)
			tele.add(["ellipse", c, 2 * sqrt(S), 2 * sqrt(S), Color(Pal.MAGENTA if enraged else Pal.LIME, 0.8), 1.0, true])
		if not hit_done and k > 0.15 and in_wedge(h, position, SPRAY_LEN * S, SPRAY_HALF):
			hit_done = true
			if hurt_by(h, float(mv["damage"]), position):
				h.corrode(corrode_ms)
	elif id == "roll":
		if not hit_done and h.position.distance_to(position) < (ROLL_HALF_WIDTH + 10) * S:
			strike(h, float(mv["damage"]))
		if int(ai_ms / 60) % 2 == 0:
			FX.burst(fx_layer, position - Vector2(0, 4 * S), Color("#9a4c22"), 2, 40)
		var v := ROLL_LEN * S / (float(mv["activeMs"]) / 1000.0)
		return {"v": Vector2(cos(aim), sin(aim)) * v, "walking": true}
	return still()

func on_active_end(mv: Dictionary) -> void:
	var id: String = mv["id"]
	if id == "flop":
		lift = 0
	if id == "lash":
		tele.clear()
	if id == "spray":
		# The spray pools where it fell.
		_add_puddle(position + Vector2(cos(aim), sin(aim)) * SPRAY_LEN * 0.6 * S)
		if not state["parts"]["sacs"]["broken"]:
			swap_tex(sacs, "mb-sacs-rage-0" if enraged else "mb-sacs-0")
	if id == "mortar" and not state["parts"]["throat"]["broken"]:
		swap_tex(throat, "mb-throat-0")

func _add_puddle(p: Vector2) -> void:
	var sz := world.pixel_size()
	p = Vector2(clampf(p.x, 20, sz.x - 20), clampf(p.y, 40, sz.y - 20))
	puddles.append({"p": p, "r": PUDDLE_R * S * (1.3 if enraged else 1.0), "ms": PUDDLE_MS * (1.4 if enraged else 1.0)})

func tick(ms: float, h: Hunter) -> void:
	# A flop cut short (stagger, break, area change) lands it.
	if not (move.get("id", "") == "flop" and (ai == "telegraph" or ai == "active")) and lift > 0:
		lift = maxf(0, lift - ms * 0.1 * S)
	puddle_hit_cd = maxf(0, puddle_hit_cd - ms)
	var keep := []
	for b in globs:
		b["ms"] += ms
		var t := minf(1.0, b["ms"] / GLOB_FLIGHT_MS)
		b["img"].position = (b["from"] as Vector2).lerp(b["to"], t) - Vector2(0, sin(t * PI) * 50 * S)
		if t < 1:
			keep.append(b)
			continue
		b["img"].queue_free()
		var to: Vector2 = b["to"]
		FX.burst(fx_layer, to - Vector2(0, 4), Pal.MAGENTA if enraged else Pal.LIME, 10, 90)
		FX.ring(fx_layer, to, Pal.LIME, GLOB_R * S, 240)
		if in_ground_circle(h.position, to, GLOB_R * S) and hurt_by(h, float(def["moves"]["mortar"]["damage"]), to):
			h.corrode(corrode_ms)
		_add_puddle(to)
	globs = keep
	if puddle_tele == null:
		puddle_tele = TeleDraw.new()
		puddle_tele.z_index = -1
		world.ground_fx.add_child(puddle_tele)
	puddle_tele.clear()
	var live := []
	for p in puddles:
		p["ms"] -= ms
		if p["ms"] <= 0:
			continue
		live.append(p)
		var fade := minf(1.0, p["ms"] / 600.0)
		puddle_tele.add(["ellipse", p["p"], p["r"], p["r"] * 0.55, Color(Pal.MAGENTA if enraged else Pal.LIME, 0.28 * fade), 1.0, true])
		puddle_tele.add(["ellipse", p["p"], p["r"], p["r"] * 0.55, Color(Pal.LIME, 0.6 * fade), 1.0])
		if h.state != "down" and in_ground_circle(h.position, p["p"], p["r"]):
			h.corrode(corrode_ms)
			if puddle_hit_cd <= 0 and hurt_by(h, PUDDLE_DAMAGE, p["p"]):
				puddle_hit_cd = PUDDLE_HIT_EVERY_MS
	puddles = live
	tongue.visible = not state["parts"]["tongue"]["broken"] and not (move.get("id", "") == "lash" and ai == "active")

## Acid puddles on the floor, for tests.
var acid_puddles: Array:
	get: return puddles.duplicate(true)

func show_part_broken(id: String) -> void:
	var r: Dictionary = AlienState.part_def(def, id)["region"]
	var at := position + Vector2(float(r["x"]) * facing, float(r["y"])) * S - Vector2(0, lift)
	FX.burst(fx_layer, at, Pal.LIME, 20, 140)
	match id:
		"sacs":
			swap_tex(sacs, "mb-sacs-broken")
			# The burst sacs spill where it stands.
			_add_puddle(position)
		"throat": swap_tex(throat, "mb-throat-broken")
		"shell": swap_tex(shell, "mb-shell-broken")
		"tongue":
			var piece := Line2D.new()
			piece.width = 3 * S
			piece.default_color = Color("#d87a8a")
			piece.points = PackedVector2Array([Vector2.ZERO, Vector2(8, 2) * S, Vector2(12, -1) * S])
			piece.position = at
			world.entities.add_child(piece)
			var tw := piece.create_tween().set_parallel(true)
			tw.tween_property(piece, "position", Vector2(at.x + 30 * S * facing, position.y + 6 * S), 0.5).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)
			tw.tween_property(piece, "rotation", TAU * facing, 0.5)

func animate(walking: bool, _ms: float) -> void:
	var f := int(walk_ms / 180) % 2 if walking else 0
	swap_tex(body_img, "mb-body-%s%d" % ["rage-" if enraged else "", f])
	if not state["parts"]["sacs"]["broken"] and not (ai == "telegraph" and move.get("id", "") == "spray"):
		swap_tex(sacs, "mb-sacs-rage-0" if enraged else "mb-sacs-0")

func on_park() -> void:
	lift = 0
	marks.clear()
	for b in globs:
		b["img"].queue_free()
	globs.clear()
	puddles.clear()
	if puddle_tele:
		puddle_tele.clear()

func _exit_tree() -> void:
	super._exit_tree()
	for b in globs:
		if is_instance_valid(b["img"]):
			b["img"].queue_free()
	if is_instance_valid(puddle_tele):
		puddle_tele.queue_free()
