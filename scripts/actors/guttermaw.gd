class_name Guttermaw
extends AlienBase
## Guttermaw, the sewer maw (port of entities/Guttermaw.ts), now huge. It hunts by vibration: Burrow
## Strike takes it under the floor, where it follows a moving hunter fast and a still one barely at
## all, then erupts under a marked circle. Bellow is a ring that stuns, Gulp Charge a line that tracks
## then locks, Body Slam a ring round it, and up close it chomps. Breaking the jaw opens the gullet.
## Distances are for a size-1 Guttermaw and multiply by S.

const BODY_ORIGIN := Vector2(56, 62)
const JAW_AT := Vector2(36, -22)
const SAC_AT := Vector2(20, -11)
const CLAWS_AT := Vector2(12, -6)
const HIDE_AT := Vector2(-16, -38)
const CHOMP_R := 64.0
const CHOMP_HALF := 0.6
const SLAM_R := 66.0
const ROAR_R := 125.0
const CHARGE_LEN := 180.0
const CHARGE_HALF_WIDTH := 18.0
const ERUPT_R := 36.0
## Underground: fraction of the burrow spent travelling; the rest is the eruption warning.
const DIG_SHARE := 0.7
const DIG_FAST := 125.0
const DIG_SLOW := 18.0
## Hunter speed (px/s) it can feel through the floor.
const FEEL_SPEED := 15.0

var body_img: Sprite2D
var jaw: Sprite2D
var sac: Sprite2D
var claws: Sprite2D
var hide: Sprite2D
var mound: Sprite2D
var burrowed := false
var burrow_cd := 3000.0
var roar_cd := 2000.0
var heave_ms := 0.0
var felt := Vector2.ZERO
var stun_ms := 1200.0

func _init() -> void:
	reveal_dist = 120
	reveal_ms = 1400
	stagger_ms = 1200
	enraged_speed_mul = 1.2

func build_sprites() -> void:
	stun_ms = float(Content.environment.get("STUN_MS", 1200))
	body_img = rig_img("gm-body-0", Vector2.ZERO, BODY_ORIGIN)
	hide = rig_img("gm-hide", HIDE_AT)
	sac = rig_img("gm-sac-0", SAC_AT)
	claws = rig_img("gm-claws", CLAWS_AT)
	jaw = rig_img("gm-jaw-0", JAW_AT)
	mound = Sprite2D.new()
	mound.texture = Art.tex("gm-mound-0")
	mound.offset = Vector2(0, -8)
	mound.position = Vector2(0, 4)
	mound.visible = false
	sizer.add_child(mound)
	shadow.scale *= 1.2

func warn_at() -> Vector2:
	return position - Vector2(0, 76 * S)

func hunter_behind(h: Hunter) -> bool:
	return h.position.y < position.y - 2 * S and h.position.y > position.y - 55 * S and absf(h.position.x - position.x) < 55 * S

## Underground it cannot be hit or trapped.
func can_be_hit_by(swing_id: int) -> bool:
	return not burrowed and super.can_be_hit_by(swing_id)

func trap(ms: float) -> bool:
	return not burrowed and super.trap(ms)

var underground: bool:
	get: return burrowed

func move_options(dist: float) -> Array:
	var m: Dictionary = def["moves"]
	var out := []
	dist /= S
	if dist < 70:
		out.append([m["chomp"], 4])
	if dist < 64:
		out.append([m["slam"], 2])
	if dist < 130 and roar_cd <= 0:
		out.append([m["roar"], 3 if enraged else 2])
	if dist > 90 and dist < 260:
		out.append([m["charge"], 3])
	if burrow_cd <= 0:
		out.append([m["burrow"], 3 if dist > 80 else 1])
	return out

func draw_telegraph(mv: Dictionary, k: float, h: Hunter) -> void:
	var id: String = mv["id"]
	tele.clear()
	if id == "chomp":
		aim = (h.position - position).angle()
		wedge_telegraph(position, CHOMP_R * S, CHOMP_HALF, k)
		if not state["parts"]["jaw"]["broken"]:
			swap_tex(jaw, "gm-jaw-%s%d" % ["rage-" if enraged else "", mini(2, int(k * 3))])
	elif id == "slam":
		var R := SLAM_R * S
		tele.add(["ellipse", position, R * k, R * 0.55 * k, Color(Pal.RED, 0.08 + 0.2 * k), 1.0, true])
		tele.add(["ellipse", position, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
		lift = 10 * S * sin(k * PI / 2)
	elif id == "roar":
		var R := ROAR_R * S
		tele.add(["ellipse", position, R * k, R * 0.55 * k, Color(Pal.RED, 0.05 + 0.12 * k), 1.0, true])
		tele.add(["ellipse", position, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
		if not state["parts"]["sac"]["broken"]:
			swap_tex(sac, "gm-sac-%d" % mini(2, int(k * 3)))
	elif id == "charge":
		if k < 0.7:
			aim += clampf(wrapf((h.position - position).angle() - aim, -PI, PI), -0.035, 0.035)
		var e := position + Vector2(cos(aim), sin(aim)) * CHARGE_LEN * S
		tele.add(["line", position, e, Color(Pal.RED, 0.1 + 0.15 * k), CHARGE_HALF_WIDTH * 2 * S])
		tele.add(["line", position, e, Color(Pal.AMBER, 0.9) if k < 0.7 else Color(1, 1, 1, 0.9), 1.5])
		if not state["parts"]["jaw"]["broken"]:
			swap_tex(jaw, "gm-jaw-%s%d" % ["rage-" if enraged else "", 2 if k > 0.5 else 1])
	elif id == "burrow":
		# Claws dig: the body sinks.
		rig.scale = Vector2(facing, 1 - 0.5 * k)
		if int(ai_ms / 90) % 2 == 0:
			FX.burst(fx_layer, position + Vector2(randf_range(-24, 24) * S, -2), Color("#7a8090"), 2, 50)

func on_active_start(mv: Dictionary, h: Hunter) -> void:
	rig.scale = Vector2(facing, 1)
	var id: String = mv["id"]
	match id:
		"chomp": Sfx.play("slash")
		"charge": Sfx.play("roar")
		"slam":
			lift = 0
			Sfx.play("break")
			Shake.add(4.0, 0.26)
			FX.ring(fx_layer, position, Pal.AMBER, SLAM_R * S, 300)
		"roar":
			Sfx.play("roar")
			Shake.add(3.0, 0.5)
			roar_cd = 7000
		"burrow":
			burrowed = true
			felt = h.position
			rig.visible = false
			shadow.visible = false
			mound.visible = true
			collision_layer = 0
			Sfx.play("break")

func active_step(mv: Dictionary, k: float, h: Hunter, _ms: float) -> Dictionary:
	var id: String = mv["id"]
	if id == "chomp":
		if k > 0.3 and in_wedge(h, position, CHOMP_R * S, CHOMP_HALF):
			strike(h, float(mv["damage"]))
		if k >= 1 and not state["parts"]["jaw"]["broken"]:
			swap_tex(jaw, "gm-jaw-rage-0" if enraged else "gm-jaw-0")
		return {"v": Vector2(cos(aim), sin(aim)) * 60 * sqrt(S) * (1 - k), "walking": false}
	if id == "slam":
		if in_ground_circle(h.position, position, SLAM_R * S):
			strike(h, float(mv["damage"]))
	elif id == "roar":
		var r := ROAR_R * S * minf(1.0, 0.2 + k)
		tele.clear()
		tele.add(["ellipse", position, r, r * 0.55, Color("#fff2c0", 0.9 * (1 - k)), 5.0])
		tele.add(["ellipse", position, r * 0.8, r * 0.44, Color(Pal.AMBER, 0.8 * (1 - k)), 2.0])
		if not hit_done and in_ground_circle(h.position, position, r):
			hit_done = true
			if hurt_by(h, float(mv["damage"]), position):
				h.stun(stun_ms)
	elif id == "charge":
		if not hit_done and h.position.distance_to(position) < (CHARGE_HALF_WIDTH + 12) * S:
			strike(h, float(mv["damage"]))
		if int(ai_ms / 60) % 2 == 0:
			FX.burst(fx_layer, position - Vector2(cos(aim) * 20 * S, 2), Color("#7a8090"), 2, 40)
		var v := CHARGE_LEN * S / (float(mv["activeMs"]) / 1000.0)
		return {"v": Vector2(cos(aim), sin(aim)) * v, "walking": true}
	elif id == "burrow":
		tele.clear()
		if k < DIG_SHARE:
			# It feels footsteps: a moving hunter is followed fast, a still one barely at all.
			var moving := h.velocity.length() > FEEL_SPEED or h.is_dodging
			if moving:
				felt = h.position
			var d := felt - position
			var sp := (DIG_FAST if moving else DIG_SLOW) * sqrt(S) * (1.15 if enraged else 1.0)
			mound.texture = Art.tex("gm-mound-%d" % (int(ai_ms / 120) % 2))
			if int(ai_ms / 100) % 2 == 0:
				FX.burst(fx_layer, position - Vector2(0, 4), Color("#7a8090"), 1, 40)
			if d.length() > 6:
				return {"v": steer_to(felt, sp), "walking": false}
			return still()
		# Eruption warning, then it bursts up.
		var w := (k - DIG_SHARE) / (1 - DIG_SHARE)
		var R := ERUPT_R * S
		tele.add(["ellipse", position, R, R * 0.55, Color(Pal.RED, 0.1 + 0.25 * w), 1.0, true])
		tele.add(["ellipse", position, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
		tele.add(["ellipse", position, R * (2 - w), R * 0.55 * (2 - w), Color(Pal.AMBER, 0.6), 1.0])
		if w >= 0.97 and burrowed:
			_surface()
			Shake.add(5.0, 0.4)
			FX.ring(fx_layer, position, Pal.AMBER, R + 10, 360)
			FX.burst(fx_layer, position - Vector2(0, 10), Color("#7a8090"), 24, 160)
			if in_ground_circle(h.position, position, R):
				strike(h, float(mv["damage"]))
	return still()

func _surface() -> void:
	burrowed = false
	rig.visible = true
	rig.scale = Vector2(facing, 1)
	shadow.visible = true
	mound.visible = false
	if alive:
		collision_layer = 4

func on_active_end(mv: Dictionary) -> void:
	var id: String = mv["id"]
	if id == "burrow":
		if burrowed:
			_surface()
		burrow_cd = 5000.0 if enraged else 7000.0
		tele.clear()
	if id == "roar":
		tele.clear()
		if not state["parts"]["sac"]["broken"]:
			swap_tex(sac, "gm-sac-0")
	if (id == "charge" or id == "chomp") and not state["parts"]["jaw"]["broken"]:
		swap_tex(jaw, "gm-jaw-rage-0" if enraged else "gm-jaw-0")

func tick(ms: float, _h: Hunter) -> void:
	burrow_cd = maxf(0, burrow_cd - ms)
	roar_cd = maxf(0, roar_cd - ms)
	heave_ms += ms
	# A burrow cut short for any reason brings it back up.
	if burrowed and not (ai == "active" and move.get("id", "") == "burrow"):
		_surface()
	if not (move.get("id", "") == "slam" and ai == "telegraph") and lift > 0:
		lift = maxf(0, lift - ms * 0.1 * S)

func show_part_broken(id: String) -> void:
	var r: Dictionary = AlienState.part_def(def, id)["region"]
	FX.burst(fx_layer, position + Vector2(float(r["x"]) * facing, float(r["y"])) * S, Pal.AMBER, 22, 150)
	match id:
		"jaw": swap_tex(jaw, "gm-jaw-broken")
		"sac": swap_tex(sac, "gm-sac-broken")
		"claws": swap_tex(claws, "gm-claws-broken")
		"hide": swap_tex(hide, "gm-hide-broken")

func animate(walking: bool, _ms: float) -> void:
	var f := int((walk_ms if walking else heave_ms) / (200.0 if walking else 600.0)) % 2
	swap_tex(body_img, "gm-body-%s%d" % ["rage-" if enraged else "", f])
	var busy := ai == "telegraph" or ai == "active"
	if not state["parts"]["jaw"]["broken"] and not busy:
		swap_tex(jaw, "gm-jaw-rage-0" if enraged else "gm-jaw-0")

func on_park() -> void:
	if burrowed:
		_surface()
	lift = 0
