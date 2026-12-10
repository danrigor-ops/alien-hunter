class_name Voltshrike
extends AlienBase
## Voltshrike, the Chapter 1 storm bird (port of entities/Voltshrike.ts), now huge. It holds the
## middle distance and throws lightning: Arc Bolt tracks then locks late, Lightning Call marks circles
## round the hunter, Storm Dive rakes a straight corridor, and Overcharge discharges the tail capacitor
## in a wide ring. Up close it hooks with its beak and rakes with its talons. Breaking the capacitor
## exposes the Charge Core (weak zone). Distances are for a size-1 Voltshrike and multiply by S.

const BODY_ORIGIN := Vector2(56, 70)
const CREST_AT := Vector2(34, -68)
const WINGS_AT := Vector2(-8, -62)
const TALONS_AT := Vector2(8, -10)
const CAP_AT := Vector2(-40, -30)
const DIVE_LEN := 170.0
const DIVE_HALF_WIDTH := 14.0
const DIVE_LIFT := 30.0
const BOLT_LEN := 230.0
const BOLT_HALF_WIDTH := 8.0
const STRIKE_R := 22.0
const OVERCHARGE_R := 95.0

var body_img: Sprite2D
var wings: Sprite2D
var crest: Sprite2D
var talons: Sprite2D
var cap: Sprite2D
var strikes: Array = []
var flap_ms := 0.0
var bolt_pts := PackedVector2Array()

func _init() -> void:
	reveal_dist = 110
	reveal_ms = 1300
	stagger_ms = 1100

func build_sprites() -> void:
	wings = rig_img("vs-wings-0", WINGS_AT)
	cap = rig_img("vs-cap-0", CAP_AT)
	body_img = rig_img("vs-body-0", Vector2.ZERO, BODY_ORIGIN)
	talons = rig_img("vs-talons", TALONS_AT)
	crest = rig_img("vs-crest", CREST_AT)
	shadow.scale *= 1.2

func warn_at() -> Vector2:
	return position - Vector2(0, 86 * S + lift)

func hunter_behind(h: Hunter) -> bool:
	return h.position.y < position.y - 2 * S and h.position.y > position.y - 60 * S and absf(h.position.x - position.x) < 50 * S

func move_options(dist: float) -> Array:
	var m: Dictionary = def["moves"]
	var out := []
	dist /= S
	if dist < 52:
		out.append([m["peck"], 3])
	if dist < 62:
		out.append([m["rake"], 4])
	if dist < 110:
		out.append([m["overcharge"], 5 if enraged else 2])
	if dist > 50 and dist < 260:
		out.append([m["arcBolt"], 4])
	if dist > 80 and dist < 230:
		out.append([m["dive"], 3])
	if dist < 240:
		out.append([m["stormCall"], 4 if enraged else 3])
	return out

func on_telegraph_start(mv: Dictionary, h: Hunter) -> void:
	if mv["id"] == "stormCall":
		# One circle on the hunter, the rest scattered round them.
		var n := 5 if enraged else 3
		strikes = [h.position]
		for i in range(1, n):
			var a := rng.next() * TAU
			var r := (36 + rng.next() * 44) * S
			strikes.append(h.position + Vector2(cos(a) * r, sin(a) * r * 0.7))

func draw_telegraph(mv: Dictionary, k: float, h: Hunter) -> void:
	var id: String = mv["id"]
	tele.clear()
	if id == "peck" or id == "rake":
		aim = (h.position - position).angle()
		wedge_telegraph(position, (58 if id == "rake" else 48) * S, 1.0 if id == "rake" else 0.6, k)
	elif id == "arcBolt" or id == "dive":
		# Tracks for the first 70%, then locks: dodge after the line turns white.
		if k < 0.7:
			aim += clampf(wrapf((h.position - position).angle() - aim, -PI, PI), -0.03, 0.03)
		var length := (DIVE_LEN if id == "dive" else BOLT_LEN) * S
		var half := (DIVE_HALF_WIDTH if id == "dive" else BOLT_HALF_WIDTH) * S
		var e := position + Vector2(cos(aim), sin(aim)) * length
		tele.add(["line", position, e, Color(Pal.RED, 0.1 + 0.15 * k), half * 2])
		tele.add(["line", position, e, Color(Pal.AMBER, 0.9) if k < 0.7 else Color(1, 1, 1, 0.9), 1.5])
		if id == "dive":
			lift = DIVE_LIFT * S * k
		elif int(ai_ms / 70) % 2 == 0:
			FX.burst(fx_layer, position + Vector2(34 * facing, -66) * S, Color("#e8fbff"), 1, 30)
	elif id == "stormCall":
		var R := STRIKE_R * S
		for p in strikes:
			tele.add(["ellipse", p, R * k, R * 0.55 * k, Color(Pal.RED, 0.08 + 0.22 * k), 1.0, true])
			tele.add(["ellipse", p, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
		crest.scale = Vector2.ONE * (1 + 0.25 * k)
	elif id == "overcharge":
		var R := OVERCHARGE_R * S
		tele.add(["ellipse", position, R * k, R * 0.55 * k, Color(Pal.RED, 0.06 + 0.16 * k), 1.0, true])
		tele.add(["ellipse", position, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
		tele.add(["ellipse", position, R * k, R * 0.55 * k, Color(Pal.CYAN, 0.6), 1.0])
		swap_tex(cap, "vs-cap-%s%d" % ["rage-" if enraged else "", mini(2, int(k * 3))])

func on_active_start(mv: Dictionary, _h: Hunter) -> void:
	crest.scale = Vector2.ONE
	var id: String = mv["id"]
	if id == "peck" or id == "rake":
		Sfx.play("slash")
	if id == "arcBolt" or id == "dive":
		Sfx.play("pulse")
	if id == "arcBolt":
		# A jagged bolt along the locked line, from the crest.
		var e := position + Vector2(cos(aim), sin(aim)) * BOLT_LEN * S
		bolt_pts = PackedVector2Array([position + Vector2(34 * facing, -66) * S])
		for i in range(1, 7):
			var t := float(i) / 6
			var j := Vector2((rng.next() - 0.5) * 12, (rng.next() - 0.5) * 12) * S if i < 6 else Vector2.ZERO
			bolt_pts.append(position.lerp(e, t) + j)
	if id == "stormCall":
		Sfx.play("pulse")
		Shake.add(2.0, 0.16)
		for p in strikes:
			FX.burst(fx_layer, p - Vector2(0, 6), Color("#e8fbff"), 10, 110)
			FX.ring(fx_layer, p, Pal.CYAN, STRIKE_R * S, 260)
	if id == "overcharge":
		Sfx.play("roar")
		Shake.add(4.0, 0.3)
		FX.ring(fx_layer, position, Pal.CYAN, OVERCHARGE_R * S, 320)

func active_step(mv: Dictionary, k: float, h: Hunter, _ms: float) -> Dictionary:
	var id: String = mv["id"]
	if id == "peck" or id == "rake":
		if k > 0.3 and in_wedge(h, position, (58 if id == "rake" else 48) * S, 1.0 if id == "rake" else 0.6):
			strike(h, float(mv["damage"]))
	elif id == "arcBolt":
		var e := position + Vector2(cos(aim), sin(aim)) * BOLT_LEN * S
		tele.clear()
		tele.add(["polyline", bolt_pts, Color("#e8fbff"), 3.0])
		tele.add(["line", position, e, Pal.CYAN, 1.0])
		if seg_dist(h.position, position, e) < (BOLT_HALF_WIDTH + 4) * S:
			strike(h, float(mv["damage"]))
	elif id == "dive":
		lift = DIVE_LIFT * S * (1 - k)
		if h.position.distance_to(position) < (DIVE_HALF_WIDTH + 10) * S:
			strike(h, float(mv["damage"]))
		if int(ai_ms / 50) % 2 == 0:
			FX.burst(fx_layer, position - Vector2(0, 30 * S), Color("#e8fbff"), 2, 50)
		var v := DIVE_LEN * S / (float(mv["activeMs"]) / 1000.0)
		return {"v": Vector2(cos(aim), sin(aim)) * v, "walking": false}
	elif id == "stormCall":
		tele.clear()
		var R := STRIKE_R * S
		for p in strikes:
			tele.add(["line", p + Vector2((rng.next() - 0.5) * 6, -120 * S), p, Color("#e8fbff", 1 - k), 3.0])
			tele.add(["ellipse", p, R, R * 0.55, Color(Pal.CYAN, 0.4 * (1 - k)), 1.0, true])
			if in_ground_circle(h.position, p, R):
				strike(h, float(mv["damage"]))
	elif id == "overcharge":
		var r := OVERCHARGE_R * S * (0.4 + 0.6 * k)
		tele.clear()
		tele.add(["ellipse", position, r, r * 0.55, Color("#e8fbff", 1 - k * 0.6), 4.0])
		tele.add(["ellipse", position, r - 6, r * 0.55 - 4, Pal.CYAN, 2.0])
		if in_ground_circle(h.position, position, OVERCHARGE_R * S):
			strike(h, float(mv["damage"]))
	return still()

func on_active_end(mv: Dictionary) -> void:
	if mv["id"] == "dive":
		lift = 0
	if mv["id"] == "overcharge" and not state["parts"]["capacitor"]["broken"]:
		swap_tex(cap, "vs-cap-rage-0" if enraged else "vs-cap-0")

func tick(ms: float, _h: Hunter) -> void:
	flap_ms += ms
	# A dive cut short (stagger, break, area change) lands it.
	var diving: bool = move.get("id", "") == "dive" and (ai == "telegraph" or ai == "active")
	if not diving and lift > 0:
		lift = maxf(0, lift - ms * 0.12 * S)

func show_part_broken(id: String) -> void:
	var r: Dictionary = AlienState.part_def(def, id)["region"]
	FX.burst(fx_layer, position + Vector2(float(r["x"]) * facing, float(r["y"])) * S - Vector2(0, lift), Color("#e8fbff"), 22, 150)
	match id:
		"crest":
			swap_tex(crest, "vs-crest-broken")
			crest.scale = Vector2.ONE
		"wings": swap_tex(wings, "vs-wings-broken")
		"talons": swap_tex(talons, "vs-talons-broken")
		"capacitor":
			swap_tex(cap, "vs-cap-broken")
			Shake.add(4.0, 0.35)

func animate(walking: bool, _ms: float) -> void:
	var f := int((walk_ms if walking else flap_ms) / 260) % 2
	swap_tex(body_img, "vs-body-%s%d" % ["rage-" if enraged else "", f])
	if not state["parts"]["wings"]["broken"]:
		swap_tex(wings, "vs-wings-%d" % (int(flap_ms / 400) % 2))
	if not state["parts"]["crest"]["broken"]:
		swap_tex(crest, "vs-crest-rage" if enraged else "vs-crest")
	if not state["parts"]["talons"]["broken"]:
		swap_tex(talons, "vs-talons-rage" if enraged else "vs-talons")
	if not state["parts"]["capacitor"]["broken"] and ai != "telegraph":
		swap_tex(cap, "vs-cap-rage-0" if enraged else "vs-cap-0")

func on_park() -> void:
	lift = 0
	strikes.clear()
