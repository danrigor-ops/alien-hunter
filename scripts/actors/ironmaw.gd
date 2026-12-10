class_name Ironmaw
extends AlienBase
## Ironmaw, the Spill siege organism (port of entities/Ironmaw.ts), now huge. Its body is armored
## (half damage) until the Siege Shell breaks. Siege Charge runs a long line that tracks then locks,
## and a charge that ends in a wall leaves it dazed. Shell Roll curls it up and homes on the hunter,
## Quake Stomp is a ring round it, Scrap Spit lobs scrap onto marked circles, and up close it
## crushes with its mandibles. The shell hides the Furnace Core.
## Distances are for a size-1 Ironmaw and multiply by S.

const BODY_ORIGIN := Vector2(54, 64)
const MANDIBLES_AT := Vector2(38, -14)
const RAM_AT := Vector2(30, -32)
const LEGS_AT := Vector2(4, -8)
const SHELL_AT := Vector2(-12, -40)
const CRUSH_R := 62.0
const CRUSH_HALF := 0.55
const STOMP_R := 72.0
const CHARGE_LEN := 220.0
const CHARGE_HALF_WIDTH := 20.0
const ROLL_SPEED := 150.0
const ROLL_TURN := 1.6
const ROLL_HIT_R := 24.0
const SCRAP_R := 20.0
const SCRAP_FLIGHT_MS := 560.0
## Body hits while the Siege Shell holds.
const IRON_ARMOR_MULT := 0.5
## A charge into a wall stuns it this long.
const IRON_DAZE_MS := 1800.0

var body_img: Sprite2D
var mandibles: Sprite2D
var ram: Sprite2D
var legs: Sprite2D
var shell: Sprite2D
var ball: Sprite2D
var scraps: Array = []
var marks: Array = []
var rolling := false
var charge_cd := 2500.0
var wall_hits := 0

func _init() -> void:
	reveal_dist = 110
	reveal_ms = 1300
	stagger_ms = 1200
	enraged_speed_mul = 1.2

func build_sprites() -> void:
	body_img = rig_img("im-body-0", Vector2.ZERO, BODY_ORIGIN)
	legs = rig_img("im-legs", LEGS_AT)
	shell = rig_img("im-shell", SHELL_AT)
	ram = rig_img("im-ram", RAM_AT)
	mandibles = rig_img("im-mandibles-0", MANDIBLES_AT)
	ball = Sprite2D.new()
	ball.texture = Art.tex("im-ball-0")
	ball.offset = Vector2(0, -24)
	ball.position = Vector2(0, 2)
	ball.visible = false
	sizer.add_child(ball)
	shadow.scale *= 1.2

func warn_at() -> Vector2:
	return position - Vector2(0, 74 * S)

func hunter_behind(h: Hunter) -> bool:
	return h.position.y < position.y - 2 * S and h.position.y > position.y - 55 * S and absf(h.position.x - position.x) < 55 * S

## True while the Siege Shell holds and body hits glance off.
var armored: bool:
	get: return not state["parts"]["shell"]["broken"]
var curled: bool:
	get: return rolling

func receive_hit(swing_id: int, region: Dictionary, base: float, part_mult: float) -> Dictionary:
	# Armored: body hits glance off for half while the shell holds; curled up, it is all shell.
	if region["id"] == "body" and armored:
		base *= IRON_ARMOR_MULT * (0.5 if rolling else 1.0)
	return super.receive_hit(swing_id, region, base, part_mult)

func move_options(dist: float) -> Array:
	var m: Dictionary = def["moves"]
	var out := []
	dist /= S
	if dist < 72:
		out.append([m["crush"], 4])
	if dist < 70:
		out.append([m["stomp"], 2])
	if dist > 100 and dist < 300 and charge_cd <= 0:
		out.append([m["charge"], 4 if enraged else 3])
	if dist > 80 and dist < 240:
		out.append([m["roll"], 2])
	if dist > 80 and dist < 260:
		out.append([m["spit"], 3])
	return out

func on_telegraph_start(mv: Dictionary, h: Hunter) -> void:
	if mv["id"] == "spit":
		var n := 5 if enraged else 3
		marks = [h.position]
		for i in range(1, n):
			var a := rng.next() * TAU
			var r := (36 + rng.next() * 44) * S
			marks.append(h.position + Vector2(cos(a) * r, sin(a) * r * 0.7))

func _charge_len() -> float:
	return CHARGE_LEN * S * (1.2 if enraged else 1.0)

func draw_telegraph(mv: Dictionary, k: float, h: Hunter) -> void:
	var id: String = mv["id"]
	tele.clear()
	if id == "crush":
		aim = (h.position - position).angle()
		wedge_telegraph(position, CRUSH_R * S, CRUSH_HALF, k)
		if not state["parts"]["mandibles"]["broken"]:
			swap_tex(mandibles, "im-mandibles-%d" % mini(2, int(k * 3)))
	elif id == "stomp":
		var R := STOMP_R * S
		tele.add(["ellipse", position, R * k, R * 0.55 * k, Color(Pal.RED, 0.08 + 0.2 * k), 1.0, true])
		tele.add(["ellipse", position, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
		lift = 8 * S * sin(k * PI / 2)
	elif id == "charge":
		if k < 0.7:
			aim += clampf(wrapf((h.position - position).angle() - aim, -PI, PI), -0.035, 0.035)
		var e := position + Vector2(cos(aim), sin(aim)) * _charge_len()
		tele.add(["line", position, e, Color(Pal.RED, 0.1 + 0.15 * k), CHARGE_HALF_WIDTH * 2 * S])
		tele.add(["line", position, e, Color(Pal.AMBER, 0.9) if k < 0.7 else Color(1, 1, 1, 0.9), 1.5])
		# Pawing the ground.
		if int(ai_ms / 120) % 2 == 0:
			FX.burst(fx_layer, position + Vector2(-20 * facing * S, -2), Color("#7a6050"), 2, 40)
	elif id == "roll":
		rig.scale = Vector2(facing * (1 - 0.2 * k), 1 - 0.3 * k)
		tele.add(["ellipse", position, ROLL_HIT_R * 1.2 * S, ROLL_HIT_R * 0.65 * S, Color(Pal.AMBER, 0.5 + 0.4 * k), 1.0])
	elif id == "spit":
		var R := SCRAP_R * S
		for p in marks:
			tele.add(["ellipse", p, R * k, R * 0.55 * k, Color(Pal.RED, 0.08 + 0.22 * k), 1.0, true])
			tele.add(["ellipse", p, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
		if not state["parts"]["mandibles"]["broken"]:
			swap_tex(mandibles, "im-mandibles-%d" % mini(2, int(k * 3)))

func on_active_start(mv: Dictionary, h: Hunter) -> void:
	rig.scale = Vector2(facing, 1)
	var id: String = mv["id"]
	match id:
		"crush": Sfx.play("slash")
		"charge":
			Sfx.play("roar")
			charge_cd = 4000.0 if enraged else 6000.0
		"stomp":
			lift = 0
			Sfx.play("break")
			Shake.add(4.5, 0.3)
			FX.ring(fx_layer, position, Pal.AMBER, STOMP_R * S, 320)
		"roll":
			Sfx.play("dodge")
			rolling = true
			tele.clear()
			aim = (h.position - position).angle()
			ball.visible = true
			rig.visible = false
		"spit":
			Sfx.play("pulse")
			var from := position + Vector2(MANDIBLES_AT.x * facing, -16) * S
			for p in marks:
				var img := Sprite2D.new()
				img.texture = Art.tex("im-scrap")
				img.scale = Vector2.ONE * sqrt(S)
				img.position = from
				fx_layer.add_child(img)
				scraps.append({"img": img, "from": from, "to": p, "ms": 0.0})
			marks.clear()

## Hit a wall (not the hunter) in the last move.
func _hit_wall() -> bool:
	for i in get_slide_collision_count():
		var c := get_slide_collision(i).get_collider()
		if not (c is Hunter):
			return true
	return false

func active_step(mv: Dictionary, k: float, h: Hunter, ms: float) -> Dictionary:
	var id: String = mv["id"]
	if id == "crush":
		if k > 0.3 and in_wedge(h, position, CRUSH_R * S, CRUSH_HALF):
			strike(h, float(mv["damage"]))
		return {"v": Vector2(cos(aim), sin(aim)) * 50 * sqrt(S) * (1 - k), "walking": false}
	if id == "stomp":
		if in_ground_circle(h.position, position, STOMP_R * S):
			strike(h, float(mv["damage"]))
	elif id == "charge":
		# A charge that runs into a wall stops dead and leaves it dazed.
		if k > 0.12 and _hit_wall():
			wall_hits += 1
			Sfx.play("break")
			Shake.add(6.0, 0.45)
			FX.burst(fx_layer, position + Vector2(cos(aim) * 30 * S, -16 * S), Color("#c8ccd8"), 22, 150)
			tele.clear()
			on_active_end(mv)
			move = {}
			_set_ai("stagger")
			stagger_for = IRON_DAZE_MS
			return still()
		if not hit_done and h.position.distance_to(position) < (CHARGE_HALF_WIDTH + 14) * S:
			strike(h, float(mv["damage"]))
		if int(ai_ms / 60) % 2 == 0:
			FX.burst(fx_layer, position - Vector2(cos(aim) * 24 * S, 2), Color("#7a6050"), 2, 40)
		var v := _charge_len() / (float(mv["activeMs"]) / 1000.0)
		return {"v": Vector2(cos(aim), sin(aim)) * v, "walking": true}
	elif id == "roll":
		# Homes on the hunter with a limited turn, so a late sidestep beats it.
		var want := (h.position - position).angle()
		var turn := ROLL_TURN * ms / 1000.0
		aim += clampf(wrapf(want - aim, -PI, PI), -turn, turn)
		ball.texture = Art.tex("im-ball-%s%d" % ["rage-" if enraged else "", int(ai_ms / 70) % 4])
		if not hit_done and h.position.distance_to(position) < (ROLL_HIT_R + 10) * S:
			strike(h, float(mv["damage"]))
		if int(ai_ms / 80) % 2 == 0:
			FX.burst(fx_layer, position - Vector2(0, 2), Color("#7a6050"), 1, 40)
		return {"v": Vector2(cos(aim), sin(aim)) * ROLL_SPEED * sqrt(S) * (1.15 if enraged else 1.0), "walking": false}
	return still()

func _uncurl() -> void:
	rolling = false
	ball.visible = false
	rig.visible = true
	rig.scale = Vector2(facing, 1)

func on_active_end(mv: Dictionary) -> void:
	var id: String = mv.get("id", "")
	if id == "roll":
		_uncurl()
	if id == "stomp":
		lift = 0
	if (id == "crush" or id == "spit") and not state["parts"]["mandibles"]["broken"]:
		swap_tex(mandibles, "im-mandibles-0")

func tick(ms: float, h: Hunter) -> void:
	charge_cd = maxf(0, charge_cd - ms)
	# A roll cut short (stagger, trap, area change) uncurls it.
	if rolling and not (ai == "active" and move.get("id", "") == "roll"):
		_uncurl()
	if not (move.get("id", "") == "stomp" and ai == "telegraph") and lift > 0:
		lift = maxf(0, lift - ms * 0.1 * S)
	var keep := []
	for b in scraps:
		b["ms"] += ms
		var t := minf(1.0, b["ms"] / SCRAP_FLIGHT_MS)
		b["img"].position = (b["from"] as Vector2).lerp(b["to"], t) - Vector2(0, sin(t * PI) * 54 * S)
		b["img"].rotation = t * 6
		if t < 1:
			keep.append(b)
			continue
		b["img"].queue_free()
		var to: Vector2 = b["to"]
		FX.burst(fx_layer, to - Vector2(0, 4), Color("#c8ccd8"), 10, 90)
		FX.ring(fx_layer, to, Pal.AMBER, SCRAP_R * S, 240)
		if in_ground_circle(h.position, to, SCRAP_R * S):
			hurt_by(h, float(def["moves"]["spit"]["damage"]), to)
	scraps = keep

func show_part_broken(id: String) -> void:
	var r: Dictionary = AlienState.part_def(def, id)["region"]
	FX.burst(fx_layer, position + Vector2(float(r["x"]) * facing, float(r["y"])) * S - Vector2(0, lift), Color("#c8ccd8"), 22, 150)
	match id:
		"mandibles": swap_tex(mandibles, "im-mandibles-broken")
		"ram": swap_tex(ram, "im-ram-broken")
		"legs": swap_tex(legs, "im-legs-broken")
		"shell":
			swap_tex(shell, "im-shell-broken-rage" if enraged else "im-shell-broken")
			Shake.add(4.0, 0.3)

func on_enraged() -> void:
	swap_tex(shell, "im-shell-broken-rage" if state["parts"]["shell"]["broken"] else "im-shell")

func animate(walking: bool, _ms: float) -> void:
	var f := int(walk_ms / 220) % 2 if walking else 0
	swap_tex(body_img, "im-body-%s%d" % ["rage-" if enraged else "", f])
	var busy := ai == "telegraph" or ai == "active"
	if not state["parts"]["mandibles"]["broken"] and not busy:
		swap_tex(mandibles, "im-mandibles-0")

func on_park() -> void:
	if rolling:
		_uncurl()
	lift = 0
	marks.clear()
	for b in scraps:
		b["img"].queue_free()
	scraps.clear()

func _exit_tree() -> void:
	super._exit_tree()
	for b in scraps:
		if is_instance_valid(b["img"]):
			b["img"].queue_free()
