class_name Sporemother
extends AlienBase
## Sporemother, the Spore Nursery matriarch (port of entities/Sporemother.ts), now huge. Slow and
## rooted, it makes the floor the threat: Spore Burst and Spore Mines leave clouds that keep the
## hunter Spored (stamina recovers slowly), Root Spears erupt along a line that tracks then locks,
## Tendril Sweep covers a wide arc in front, and Veil Step fades it out and back in somewhere else.
## Up close it bites. Breaking the veil exposes the Mycelial Heart.
## Distances are for a size-1 Sporemother and multiply by S.

const BODY_ORIGIN := Vector2(50, 70)
const CROWN_AT := Vector2(4, -56)
const PODS_AT := Vector2(-22, -31)
const TENDRILS_AT := Vector2(31, -14)
const VEIL_AT := Vector2(-4, -12)
const BITE_R := 50.0
const BITE_HALF := 0.55
const SWEEP_R := 70.0
const SWEEP_HALF := 1.15
const ROOTS_LEN := 190.0
const ROOTS_HALF_WIDTH := 12.0
const BURST_R := 72.0
const MINE_SPEED := 46.0
const MINE_LIFE_MS := 4200.0
const MINE_POP_R := 24.0
const STEP_DIST := 110.0
const CLOUD_MS := 4500.0

var body_img: Sprite2D
var crown: Sprite2D
var pods: Sprite2D
var tendrils: Sprite2D
var veil: Sprite2D
var mines: Array = []
var clouds: Array = []
var cloud_tele: TeleDraw
var step_to := Vector2.INF
var step_cd := 3000.0
var breathe_ms := 0.0
var spored_ms := 5000.0

func _init() -> void:
	reveal_dist = 110
	reveal_ms = 1300
	stagger_ms = 1100
	enraged_speed_mul = 1.15

func build_sprites() -> void:
	spored_ms = float(Content.environment.get("SPORED_MS", 5000))
	veil = rig_img("sm-veil-0", VEIL_AT)
	body_img = rig_img("sm-body-0", Vector2.ZERO, BODY_ORIGIN)
	pods = rig_img("sm-pods", PODS_AT)
	tendrils = rig_img("sm-tendrils-0", TENDRILS_AT)
	crown = rig_img("sm-crown-0", CROWN_AT)
	shadow.scale *= 1.2

func warn_at() -> Vector2:
	return position - Vector2(0, 84 * S)

func hunter_behind(h: Hunter) -> bool:
	return h.position.y < position.y - 2 * S and h.position.y > position.y - 60 * S and absf(h.position.x - position.x) < 50 * S

func move_options(dist: float) -> Array:
	var m: Dictionary = def["moves"]
	var out := []
	dist /= S
	if dist < 54:
		out.append([m["bite"], 3])
	if dist < 74:
		out.append([m["sweep"], 4])
	if dist < 100:
		out.append([m["burst"], 4 if enraged else 2])
	if dist > 60 and dist < 230:
		out.append([m["roots"], 4])
	if dist > 70 and dist < 260:
		out.append([m["mines"], 3])
	if step_cd <= 0 and (dist < 60 or dist > 180):
		out.append([m["veilStep"], 3])
	return out

func on_telegraph_start(mv: Dictionary, h: Hunter) -> void:
	if mv["id"] == "veilStep":
		step_to = _pick_step(h)

## A clear spot about STEP_DIST from the hunter, on the far side from where it stands now.
func _pick_step(h: Hunter) -> Vector2:
	var sz := world.pixel_size()
	var base := (position - h.position).angle() + PI
	var half := footprint().x / 2
	for i in 10:
		var a: float = base + (1 if i % 2 == 0 else -1) * floor((i + 1) / 2.0) * 0.5
		var p := h.position + Vector2(cos(a), sin(a) * 0.7) * STEP_DIST * S
		if p.x < 40 + half or p.x > sz.x - 40 - half or p.y < 40 * S or p.y > sz.y - 40:
			continue
		if not (world.is_solid_at(p) or world.is_solid_at(p + Vector2(-half, 0)) or world.is_solid_at(p + Vector2(half, 0)) or world.is_solid_at(p - Vector2(0, footprint().y))):
			return p
	return Vector2.INF

func draw_telegraph(mv: Dictionary, k: float, h: Hunter) -> void:
	var id: String = mv["id"]
	tele.clear()
	if id == "bite" or id == "sweep":
		aim = (h.position - position).angle()
		wedge_telegraph(position, (SWEEP_R if id == "sweep" else BITE_R) * S, SWEEP_HALF if id == "sweep" else BITE_HALF, k)
	elif id == "roots":
		if k < 0.7:
			aim += clampf(wrapf((h.position - position).angle() - aim, -PI, PI), -0.035, 0.035)
		var e := position + Vector2(cos(aim), sin(aim)) * ROOTS_LEN * S
		tele.add(["line", position, e, Color(Pal.RED, 0.1 + 0.15 * k), ROOTS_HALF_WIDTH * 2 * S])
		tele.add(["line", position, e, Color(Pal.AMBER, 0.9) if k < 0.7 else Color(1, 1, 1, 0.9), 1.5])
	elif id == "burst":
		var R := BURST_R * S
		tele.add(["ellipse", position, R * k, R * 0.55 * k, Color(Pal.RED, 0.06 + 0.16 * k), 1.0, true])
		tele.add(["ellipse", position, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
		if not state["parts"]["crown"]["broken"]:
			swap_tex(crown, "sm-crown-%s%d" % ["rage-" if enraged else "", mini(2, int(k * 3))])
	elif id == "mines":
		pods.scale = Vector2.ONE * (1 + 0.15 * k)
	elif id == "veilStep":
		rig.modulate.a = 1 - 0.85 * k
		if step_to != Vector2.INF:
			tele.add(["ellipse", step_to, 25 * k * S, 10 * k * S, Color(Pal.VIOLET, 0.4 + 0.5 * k), 1.0])

func on_active_start(mv: Dictionary, h: Hunter) -> void:
	pods.scale = Vector2.ONE
	var id: String = mv["id"]
	if id == "bite" or id == "sweep":
		Sfx.play("slash")
	if id == "roots":
		Sfx.play("break")
		Shake.add(2.4, 0.16)
	if id == "burst":
		Sfx.play("roar")
		Shake.add(3.0, 0.26)
		FX.ring(fx_layer, position, Pal.VIOLET, BURST_R * S, 320)
		_add_cloud(position, BURST_R * 0.8 * S)
	if id == "mines":
		Sfx.play("pulse")
		var n := 4 if enraged else 3
		for i in n:
			var a := (h.position - position).angle() + (i - (n - 1) / 2.0) * 0.6
			var p := position + Vector2(PODS_AT.x * facing + cos(a) * 14, -6 + sin(a) * 10) * S
			var img := Sprite2D.new()
			img.texture = Art.tex("sm-mine-0")
			img.scale = Vector2.ONE * sqrt(S)
			fx_layer.add_child(img)
			mines.append({"img": img, "p": p, "ms": 0.0})
	if id == "veilStep":
		FX.burst(fx_layer, position - Vector2(0, 28 * S), Pal.VIOLET, 16, 120)
		if step_to != Vector2.INF:
			position = step_to
			FX.burst(fx_layer, step_to - Vector2(0, 28 * S), Pal.VIOLET, 16, 120)
		step_cd = 7000

func active_step(mv: Dictionary, k: float, h: Hunter, _ms: float) -> Dictionary:
	var id: String = mv["id"]
	if id == "bite" or id == "sweep":
		if id == "sweep":
			tendrils.rotation = -0.8 + 1.6 * k
		if k > 0.25 and in_wedge(h, position, (SWEEP_R if id == "sweep" else BITE_R) * S, SWEEP_HALF if id == "sweep" else BITE_HALF):
			strike(h, float(mv["damage"]))
	elif id == "roots":
		# Spears burst up along the line, nearest first.
		tele.clear()
		var n := 8
		var u := Vector2(cos(aim), sin(aim))
		for i in range(1, int(ceil(n * minf(1.0, k * 1.6))) + 1):
			var p := position + u * ROOTS_LEN * S * float(i) / n
			tele.add(["poly", PackedVector2Array([p + Vector2(-4, 0) * S, p + Vector2(4, 0) * S, p + Vector2(0, -14) * S]), Color("#6a4a30")])
			tele.add(["poly", PackedVector2Array([p + Vector2(-1, -8) * S, p + Vector2(1, -8) * S, p + Vector2(0, -14) * S]), Color("#e8c8a0")])
		if seg_dist(h.position, position, position + u * ROOTS_LEN * S) < (ROOTS_HALF_WIDTH + 4) * S:
			strike(h, float(mv["damage"]))
	elif id == "burst":
		var r := BURST_R * S * (0.4 + 0.6 * k)
		tele.clear()
		tele.add(["ellipse", position, r, r * 0.55, Color("#d8c8ff", 1 - k * 0.6), 4.0])
		if in_ground_circle(h.position, position, BURST_R * S):
			if not hit_done:
				h.spore(spored_ms)
			strike(h, float(mv["damage"]))
	elif id == "veilStep":
		rig.modulate.a = 0.15 + 0.85 * k
		face_to(h.position.x - position.x)
	return still()

func on_active_end(mv: Dictionary) -> void:
	var id: String = mv["id"]
	if id == "sweep":
		tendrils.rotation = 0
	if id == "roots":
		tele.clear()
	if id == "veilStep":
		rig.modulate.a = 1
		step_to = Vector2.INF
	if id == "burst" and not state["parts"]["crown"]["broken"]:
		swap_tex(crown, "sm-crown-rage-0" if enraged else "sm-crown-0")

func _add_cloud(p: Vector2, r: float) -> void:
	var ms := CLOUD_MS * (1.4 if enraged else 1.0)
	clouds.append({"p": p, "r": r, "ms": ms, "max": ms})

## Spore clouds on the floor and mines in the air, for tests.
var spore_clouds: Array:
	get: return clouds.duplicate(true)
var spore_mines: int:
	get: return mines.size()

func tick(ms: float, h: Hunter) -> void:
	step_cd = maxf(0, step_cd - ms)
	breathe_ms += ms
	var dt := ms / 1000.0
	var keep := []
	var pop_r := MINE_POP_R * sqrt(S)
	for m in mines:
		m["ms"] += ms
		var d: Vector2 = h.position - m["p"]
		var dl := maxf(d.length(), 1.0)
		m["p"] += d / dl * MINE_SPEED * sqrt(S) * dt
		m["img"].position = m["p"] - Vector2(0, 14 * sqrt(S) + sin(m["ms"] / 200.0) * 3)
		m["img"].texture = Art.tex("sm-mine-%d" % (int(m["ms"] / 300) % 2))
		if dl > 16 and m["ms"] < MINE_LIFE_MS:
			keep.append(m)
			continue
		# Pops: a puff of spores and a lingering cloud.
		m["img"].queue_free()
		FX.burst(fx_layer, m["p"] - Vector2(0, 10), Pal.VIOLET, 10, 90)
		FX.ring(fx_layer, m["p"], Pal.VIOLET, pop_r, 240)
		if in_ground_circle(h.position, m["p"], pop_r) and hurt_by(h, float(def["moves"]["mines"]["damage"]), m["p"]):
			h.spore(spored_ms)
		_add_cloud(m["p"], pop_r)
	mines = keep
	if cloud_tele == null:
		cloud_tele = TeleDraw.new()
		cloud_tele.z_index = -1
		world.ground_fx.add_child(cloud_tele)
	cloud_tele.clear()
	var col := Pal.MAGENTA if enraged else Pal.VIOLET
	var live := []
	for c in clouds:
		c["ms"] -= ms
		if c["ms"] <= 0:
			continue
		live.append(c)
		var fade := minf(1.0, minf(c["ms"] / 700.0, (c["max"] - c["ms"]) / 300.0))
		var wob := sin((breathe_ms + c["p"].x) / 300.0) * 2
		var p: Vector2 = c["p"]
		cloud_tele.add(["ellipse", p, c["r"] + wob, (c["r"] + wob) * 0.55, Color(col, 0.22 * fade), 1.0, true])
		cloud_tele.add(["ellipse", p + Vector2(-c["r"] * 0.3, -4), c["r"] * 0.6, c["r"] * 0.35, Color(col, 0.14 * fade), 1.0, true])
		if h.state != "down" and in_ground_circle(h.position, p, c["r"]):
			h.spore(spored_ms)
	clouds = live

func show_part_broken(id: String) -> void:
	var r: Dictionary = AlienState.part_def(def, id)["region"]
	FX.burst(fx_layer, position + Vector2(float(r["x"]) * facing, float(r["y"])) * S, Pal.VIOLET, 22, 150)
	match id:
		"crown": swap_tex(crown, "sm-crown-broken")
		"pods":
			swap_tex(pods, "sm-pods-broken")
			_add_cloud(position + Vector2(PODS_AT.x * facing * S, 0), 30 * S)
		"tendrils":
			swap_tex(tendrils, "sm-tendrils-broken")
			tendrils.rotation = 0
		"veil": swap_tex(veil, "sm-veil-broken")

func animate(walking: bool, _ms: float) -> void:
	var f := int((walk_ms if walking else breathe_ms) / (220.0 if walking else 500.0)) % 2
	swap_tex(body_img, "sm-body-%s%d" % ["rage-" if enraged else "", f])
	if not state["parts"]["tendrils"]["broken"]:
		swap_tex(tendrils, "sm-tendrils-%d" % f)
	if not state["parts"]["veil"]["broken"]:
		swap_tex(veil, "sm-veil-%d" % f)
	if not state["parts"]["pods"]["broken"]:
		swap_tex(pods, "sm-pods-rage" if enraged else "sm-pods")
	if not state["parts"]["crown"]["broken"] and not (ai == "telegraph" and move.get("id", "") == "burst"):
		swap_tex(crown, "sm-crown-rage-0" if enraged else "sm-crown-0")

func on_park() -> void:
	for m in mines:
		m["img"].queue_free()
	mines.clear()
	clouds.clear()
	if cloud_tele:
		cloud_tele.clear()
	rig.modulate.a = 1
	step_to = Vector2.INF

func _exit_tree() -> void:
	super._exit_tree()
	for m in mines:
		if is_instance_valid(m["img"]):
			m["img"].queue_free()
	if is_instance_valid(cloud_tele):
		cloud_tele.queue_free()
