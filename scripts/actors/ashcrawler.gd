class_name Ashcrawler
extends AlienBase
## Ashcrawler, the Smelter Yard salamander (port of entities/Ashcrawler.ts), now huge. Quick and
## close: Ember Claw and Cinder Spit set the hunter Burning, Ember Dash runs a short line and leaves a
## burning trail, Ash Veil vanishes into smoke and comes out on the hunter's flank, and Slag Lash spins
## the tail round it. Breaking the vents bares the Ember Heart.
## New in the port: Ember Claws, breakable, which end the claw swipe.
## Distances are for a size-1 Ashcrawler and multiply by S.

const BODY_ORIGIN := Vector2(40, 38)
const GLANDS_AT := Vector2(20, -12)
const VENTS_AT := Vector2(-6, -26)
const TAIL_AT := Vector2(-30, -10)
const CLAWS_AT := Vector2(26, -4)
const CLAW_R := 54.0
const CLAW_HALF := 0.5
const LASH_R := 56.0
const DASH_LEN := 170.0
const DASH_HALF_WIDTH := 14.0
const CINDER_SPEED := 230.0
const CINDER_LIFE_MS := 1100.0
const CINDER_SPREAD := 0.28
const CINDER_HIT_R := 10.0
const TRAIL_EVERY := 14.0
const TRAIL_R := 12.0
const TRAIL_MS := 3000.0
const STEP_DIST := 80.0

var body_img: Sprite2D
var glands: Sprite2D
var vents: Sprite2D
var tail: Sprite2D
var claws: Polygon2D
var cinders: Array = []
var embers: Array = []
var ember_tele: TeleDraw
var last_drop := Vector2.ZERO
var veil_to := Vector2.INF
var veil_cd := 3000.0
var anim_ms := 0.0
var burn_ms := 4000.0

func _init() -> void:
	reveal_dist = 100
	reveal_ms = 1000
	stagger_ms = 900
	enraged_speed_mul = 1.25

func build_sprites() -> void:
	burn_ms = float(Content.environment.get("BURN_MS", 4000))
	tail = rig_img("ac-tail-0", TAIL_AT)
	body_img = rig_img("ac-body-0", Vector2.ZERO, BODY_ORIGIN)
	vents = rig_img("ac-vents-0", VENTS_AT)
	glands = rig_img("ac-glands-0", GLANDS_AT)
	# Three glowing claws on the forefoot.
	claws = Polygon2D.new()
	claws.color = Color("#ffb03b")
	claws.polygon = PackedVector2Array([Vector2(22, -2), Vector2(30, 0), Vector2(23, 0), Vector2(24, -4), Vector2(32, -3), Vector2(25, -2), Vector2(25, -6), Vector2(31, -7), Vector2(26, -4)])
	claws.polygons = [PackedInt32Array([0, 1, 2]), PackedInt32Array([3, 4, 5]), PackedInt32Array([6, 7, 8])]
	rig.add_child(claws)

func warn_at() -> Vector2:
	return position - Vector2(0, 46 * S)

## Burning trail patches and cinders in flight, for tests.
var trail: Array:
	get: return embers.duplicate(true)
var cinders_in_flight: int:
	get: return cinders.size()

func move_options(dist: float) -> Array:
	var m: Dictionary = def["moves"]
	var out := []
	dist /= S
	if dist < 64:
		out.append([m["claw"], 4])
	if dist < 60:
		out.append([m["lash"], 2])
	if dist > 70 and dist < 230:
		out.append([m["spit"], 4 if enraged else 3])
	if dist > 60 and dist < 200:
		out.append([m["dash"], 3])
	if veil_cd <= 0 and dist < 200:
		out.append([m["veil"], 2])
	return out

## A clear spot beside the hunter, off to one flank.
func _pick_flank(h: Hunter) -> Vector2:
	var sz := world.pixel_size()
	var base := (position - h.position).angle() + PI / 2 * (1 if rng.next() < 0.5 else -1)
	var half := footprint().x / 2
	for i in 10:
		var a: float = base + (1 if i % 2 == 0 else -1) * floor((i + 1) / 2.0) * 0.45
		var p := h.position + Vector2(cos(a), sin(a) * 0.7) * STEP_DIST * S
		if p.x < 40 + half or p.x > sz.x - 40 - half or p.y < 40 * S or p.y > sz.y - 40:
			continue
		if not (world.is_solid_at(p) or world.is_solid_at(p + Vector2(-half, 0)) or world.is_solid_at(p + Vector2(half, 0)) or world.is_solid_at(p - Vector2(0, footprint().y))):
			return p
	return Vector2.INF

func on_telegraph_start(mv: Dictionary, h: Hunter) -> void:
	if mv["id"] == "veil":
		veil_to = _pick_flank(h)

func _fan() -> Array:
	var n := 5 if enraged else 3
	var out := []
	for i in n:
		out.append(aim + (i - (n - 1) / 2.0) * CINDER_SPREAD)
	return out

func draw_telegraph(mv: Dictionary, k: float, h: Hunter) -> void:
	var id: String = mv["id"]
	tele.clear()
	if id == "claw":
		aim = (h.position - position).angle()
		wedge_telegraph(position, CLAW_R * S, CLAW_HALF, k)
	elif id == "lash":
		var R := LASH_R * S
		tele.add(["ellipse", position, R * k, R * 0.55 * k, Color(Pal.RED, 0.08 + 0.2 * k), 1.0, true])
		tele.add(["ellipse", position, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
	elif id == "spit":
		if k < 0.75:
			aim = (h.position - position).angle()
		var from := position - Vector2(0, 10 * S)
		for a in _fan():
			tele.add(["line", from, from + Vector2(cos(a), sin(a)) * 120 * S, Color(Pal.AMBER, 0.5 + 0.4 * k) if k < 0.75 else Color(1, 1, 1, 0.5 + 0.4 * k), 1.5])
		if not state["parts"]["glands"]["broken"]:
			swap_tex(glands, "ac-glands-%s%d" % ["rage-" if enraged else "", mini(2, int(k * 3))])
	elif id == "dash":
		if k < 0.7:
			aim += clampf(wrapf((h.position - position).angle() - aim, -PI, PI), -0.05, 0.05)
		var e := position + Vector2(cos(aim), sin(aim)) * DASH_LEN * S
		tele.add(["line", position, e, Color(Pal.RED, 0.1 + 0.15 * k), DASH_HALF_WIDTH * 2 * S])
		tele.add(["line", position, e, Color(Pal.AMBER, 0.9) if k < 0.7 else Color(1, 1, 1, 0.9), 1.5])
	elif id == "veil":
		rig.modulate.a = 1 - 0.9 * k
		if int(ai_ms / 80) % 2 == 0:
			FX.burst(fx_layer, position + Vector2(randf_range(-16, 16), -12) * S, Color("#6a666e"), 2, 40)

func on_active_start(mv: Dictionary, _h: Hunter) -> void:
	var id: String = mv["id"]
	match id:
		"claw", "lash": Sfx.play("slash")
		"dash":
			Sfx.play("dodge")
			last_drop = position
		"spit":
			Sfx.play("pulse")
			var from := position + Vector2(GLANDS_AT.x * facing, -10) * S
			for a in _fan():
				var img := Sprite2D.new()
				img.texture = Art.tex("ac-cinder")
				img.rotation = a
				img.scale = Vector2.ONE * sqrt(S)
				img.position = from
				fx_layer.add_child(img)
				# Ground position travels; the sprite rides 10*S above it.
				cinders.append({"img": img, "p": position + Vector2(GLANDS_AT.x * facing * S, 0), "v": Vector2(cos(a), sin(a)) * CINDER_SPEED * sqrt(S), "ms": 0.0})
		"veil":
			# A puff of ash where it stood, and it is somewhere else.
			FX.burst(fx_layer, position - Vector2(0, 14 * S), Color("#6a666e"), 22, 110)
			FX.ring(fx_layer, position, Color("#6a666e"), 30 * S, 300)
			if veil_to != Vector2.INF:
				position = veil_to
				FX.burst(fx_layer, veil_to - Vector2(0, 14 * S), Color("#6a666e"), 14, 90)
			veil_cd = 5000.0 if enraged else 7000.0

func active_step(mv: Dictionary, k: float, h: Hunter, _ms: float) -> Dictionary:
	var id: String = mv["id"]
	if id == "claw":
		if k > 0.3 and not hit_done and in_wedge(h, position, CLAW_R * S, CLAW_HALF):
			strike(h, float(mv["damage"]))
			h.ignite(burn_ms)
		return {"v": Vector2(cos(aim), sin(aim)) * 70 * sqrt(S) * (1 - k), "walking": false}
	if id == "lash":
		tail.rotation = sin(k * TAU) * 0.9
		if k > 0.3 and in_ground_circle(h.position, position, LASH_R * S):
			strike(h, float(mv["damage"]))
	elif id == "dash":
		if not hit_done and h.position.distance_to(position) < (DASH_HALF_WIDTH + 10) * S:
			strike(h, float(mv["damage"]))
			h.ignite(burn_ms)
		# Burning footprints behind it.
		if position.distance_to(last_drop) >= TRAIL_EVERY * S:
			last_drop = position
			var mx := TRAIL_MS * (1.5 if enraged else 1.0)
			embers.append({"p": position, "ms": mx, "max": mx})
		var v := DASH_LEN * S / (float(mv["activeMs"]) / 1000.0)
		return {"v": Vector2(cos(aim), sin(aim)) * v, "walking": true}
	elif id == "veil":
		rig.modulate.a = 0.1 + 0.9 * k
		face_to(h.position.x - position.x)
	return still()

func on_active_end(mv: Dictionary) -> void:
	var id: String = mv["id"]
	if id == "lash":
		tail.rotation = 0
	if id == "veil":
		rig.modulate.a = 1
		veil_to = Vector2.INF
	if id == "spit" and not state["parts"]["glands"]["broken"]:
		swap_tex(glands, "ac-glands-rage-0" if enraged else "ac-glands-0")

func tick(ms: float, h: Hunter) -> void:
	veil_cd = maxf(0, veil_cd - ms)
	anim_ms += ms
	var keep := []
	for c in cinders:
		c["ms"] += ms
		c["p"] += c["v"] * ms / 1000.0
		c["img"].position = c["p"] - Vector2(0, 10 * S)
		var hit: bool = h.position.distance_to(c["p"]) < (CINDER_HIT_R + 6) * sqrt(S)
		if hit and h.state != "down":
			if hurt_by(h, float(def["moves"]["spit"]["damage"]), c["p"]):
				h.ignite(burn_ms)
		if hit or c["ms"] > CINDER_LIFE_MS * sqrt(S) or world.is_solid_at(c["p"]):
			FX.burst(fx_layer, c["img"].position, Pal.AMBER, 5, 60)
			c["img"].queue_free()
		else:
			keep.append(c)
	cinders = keep
	if ember_tele == null:
		ember_tele = TeleDraw.new()
		ember_tele.z_index = -1
		world.ground_fx.add_child(ember_tele)
	ember_tele.clear()
	var live := []
	var R := TRAIL_R * S
	for e in embers:
		e["ms"] -= ms
		if e["ms"] <= 0:
			continue
		live.append(e)
		var fade := minf(1.0, e["ms"] / 500.0)
		var flick := 0.75 + 0.25 * sin((anim_ms + e["p"].x) / 70.0)
		ember_tele.add(["ellipse", e["p"], R, R * 0.55, Color(Pal.AMBER, 0.35 * fade * flick), 1.0, true])
		ember_tele.add(["ellipse", e["p"], R * 0.5, R * 0.28, Color("#fff2c0", 0.4 * fade * flick), 1.0, true])
		if h.state != "down" and not h.is_dodging and in_ground_circle(h.position, e["p"], R):
			h.ignite(burn_ms)
	embers = live

func show_part_broken(id: String) -> void:
	var r: Dictionary = AlienState.part_def(def, id)["region"]
	FX.burst(fx_layer, position + Vector2(float(r["x"]) * facing, float(r["y"])) * S, Pal.AMBER, 18, 140)
	match id:
		"glands": swap_tex(glands, "ac-glands-broken")
		"vents": swap_tex(vents, "ac-vents-broken")
		"tail": swap_tex(tail, "ac-tail-broken")
		"claws":
			claws.color = Color("#5a4a40")
			claws.scale = Vector2(0.6, 0.6)
			claws.position = Vector2(10, -2)

func animate(walking: bool, _ms: float) -> void:
	var f := int(walk_ms / 120) % 2 if walking else 0
	swap_tex(body_img, "ac-body-%s%d" % ["rage-" if enraged else "", f])
	if not state["parts"]["vents"]["broken"]:
		swap_tex(vents, "ac-vents-%d" % (int(anim_ms / 400) % 2))
	if not state["parts"]["tail"]["broken"] and move.get("id", "") != "lash":
		swap_tex(tail, "ac-tail-%d" % f)
	var busy: bool = ai == "telegraph" and move.get("id", "") == "spit"
	if not state["parts"]["glands"]["broken"] and not busy:
		swap_tex(glands, "ac-glands-rage-0" if enraged else "ac-glands-0")
	if not state["parts"]["claws"]["broken"]:
		claws.color = Color("#fff2c0") if enraged else Color("#ffb03b")

func on_park() -> void:
	rig.modulate.a = 1
	veil_to = Vector2.INF
	for c in cinders:
		c["img"].queue_free()
	cinders.clear()
	embers.clear()
	if ember_tele:
		ember_tele.clear()

func _exit_tree() -> void:
	super._exit_tree()
	for c in cinders:
		if is_instance_valid(c["img"]):
			c["img"].queue_free()
	if is_instance_valid(ember_tele):
		ember_tele.queue_free()
