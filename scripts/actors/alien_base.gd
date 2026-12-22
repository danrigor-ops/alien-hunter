class_name AlienBase
extends CharacterBody2D
## Shared alien behaviour from Spec 01 (port of entities/AlienBase.ts): hurtbox regions, part
## breaks, enrage, one damage path, limited retreat and rest, death. Combat runs a common cycle
## (pursue, telegraph, active, recover); a species fills in its moves, telegraphs and look.
## New in the port: pursuit and retreat follow an A* path around walls when the way is blocked.

signal part_broken(part_id: String)
signal enraged_now
signal retreated
signal returned

const RETREAT_MAX_MS := 7000.0
const REST_MAX_MS := 20000.0
const REST_WAKE_DIST := 120.0
const HIDDEN_ALPHA := 0.08
const TRAPPABLE_AI := ["pursue", "telegraph", "active", "recover", "stagger", "rest"]
## States in which it is fighting the hunter, and follows them through an exit.
const ENGAGED := ["reveal", "pursue", "telegraph", "active", "recover", "stagger", "cloak"]

var def: Dictionary
var state: Dictionary
var world: TileWorld
var fx_layer: Node
## Iso view: the "!" warning sits in an upright holder so it isn't sheared.
var warn_holder: Node2D
var rig: Node2D
## Size: species base scale (aliens.json "sizeScale") x this hunt's roll (AlienSize). The rig and its
## hurtboxes sit under `sizer`, so they grow together; gameplay distances multiply by S.
var S := 1.0
var size_mult := 1.0
var sizer: Node2D
var shadow: Sprite2D
var tele: TeleDraw
var warn: Label
var hurtboxes: Array[Hurtbox] = []

var ai := "hidden"
var ai_ms := 0.0
var facing := -1
var enraged := false
var cloaked := true
var move: Dictionary = {}
var aim := 0.0
var hit_done := false
var cooldown_ms := 0.0
var walk_ms := 0.0
var rng: Rng.Mulberry32
var power := {"speed": 1.0, "damage": 1.0}
var last_hit_swing := -1
var disabled_moves := {}
var sight := {"revealCloak": false, "revealDecoys": false}
var retreat_points: Array = []
var retreats_used := 0
var retreat_target := Vector2.ZERO
var last_hunter := Vector2.ZERO
var lift := 0.0  # height off the ground, world pixels
var flash_ms := 0.0
var stagger_for := 0.0
var slow_ms := 0.0
var trap_ms := 0.0
var parked := false
var hunter_defense := 0
var on_hurt: Callable
var _path := PackedVector2Array()
var _path_ms := 0.0
var _path_goal := Vector2.INF
## Time spent asking to walk without getting anywhere (forces a fresh path).
var _stuck_ms := 0.0
var warn_base := 0.5

# Species tuning; defaults suit a mid-sized target.
var reveal_dist := 80.0
var reveal_ms := 1100.0
var stagger_ms := 1000.0
var enraged_speed_mul := 1.25
var enraged_tele_mul := 0.85
var retreat_speed_mul := 2.0
var backs_off := true
var approach_slack := 6.0
## Telegraph time multiplier for variants (under 1 = faster wind-ups).
var variant_tele := 1.0

func setup(d: Dictionary, w: TileWorld, fx_parent: Node, seed_rng: Rng.Mulberry32) -> void:
	def = d
	world = w
	fx_layer = fx_parent
	rng = seed_rng
	state = AlienState.create(d)
	# Alpha and Mutated variants hit harder and wind up faster (aliens.json "variantPower").
	var vp: Dictionary = d.get("variantPower", {})
	power["damage"] = float(power["damage"]) * float(vp.get("damage", 1.0))
	variant_tele = float(vp.get("tele", 1.0))
	collision_layer = 4
	collision_mask = 1
	motion_mode = CharacterBody2D.MOTION_MODE_FLOATING
	S = float(d.get("sizeScale", 1.0)) * size_mult
	var fp := footprint()
	var cs := CollisionShape2D.new()
	var rs := RectangleShape2D.new()
	rs.size = fp
	cs.shape = rs
	cs.position = Vector2(0, -fp.y / 2.0)
	add_child(cs)
	sizer = Node2D.new()
	sizer.name = "Size"
	sizer.scale = Vector2(S, S)
	if Iso.active:
		sizer.transform = Transform2D(Iso.UPRIGHT.x * S, Iso.UPRIGHT.y * S, Vector2.ZERO)
	add_child(sizer)
	shadow = Sprite2D.new()
	shadow.texture = HunterVisual._shadow_tex()
	shadow.scale = Vector2(float(d["footprint"]["w"]) / 22.0, float(d["footprint"]["h"]) / 7.0)
	shadow.z_index = -1
	sizer.add_child(shadow)
	rig = Node2D.new()
	rig.name = "Rig"
	sizer.add_child(rig)
	build_sprites()
	for p in d["parts"]:
		_add_hurtbox(p["id"], p["region"], Color(Pal.AMBER, 0.9))
	for z in d.get("weakZones", []):
		_add_hurtbox(z["id"], z["region"], Color(Pal.MAGENTA, 0.9))
	_add_hurtbox("body", d["bodyRegion"], Color(1, 1, 1, 0.9))
	apply_glow()
	tele = TeleDraw.new()
	tele.width_mul = clampf(sqrt(S) * 1.15, 1.0, 2.6)
	tele.fill_mul = clampf(0.8 + S * 0.25, 1.0, 1.8)
	world.ground_fx.add_child(tele)
	warn = UI.label("!", 16, Pal.AMBER, true, 6)
	warn.visible = false
	warn.z_index = 70
	warn.size = Vector2(20, 20)
	warn_base = 0.5 * clampf(sqrt(S), 1.0, 2.0)
	warn.scale = Vector2(warn_base, warn_base)
	if Iso.active:
		warn_holder = Node2D.new()
		warn_holder.transform = Iso.UPRIGHT
		warn_holder.z_index = 70
		fx_parent.add_child(warn_holder)
		warn_holder.add_child(warn)
	else:
		fx_parent.add_child(warn)
	rig.scale.x = facing
	apply_hidden_visual()

## Collision footprint in world pixels (grows with size).
func footprint() -> Vector2:
	return Vector2(float(def["footprint"]["w"]), float(def["footprint"]["h"])) * S

func _add_hurtbox(id: String, r: Dictionary, col: Color) -> void:
	var hb := Hurtbox.new()
	hb.region_id = id
	hb.radius = float(r["r"])
	hb.position = Vector2(float(r["x"]), float(r["y"]))
	hb.color = col
	hb.name = "Hurtbox_%s" % id
	rig.add_child(hb)
	hurtboxes.append(hb)
	if state["parts"].has(id):
		var pm := PartMark.new(hb.radius, glow_color().lightened(0.2), hash(str(def["id"]) + id))
		pm.name = "Mark"
		hb.add_child(pm)
		part_marks[id] = pm

# ---------- species glow (v0.71) ----------
const GLOW_SHADER := preload("res://shaders/alien_glow.gdshader")
var glow_mat: ShaderMaterial
var part_marks := {}

## The species colour: a variant's aura, else the species' "glow" in aliens.json.
func glow_color() -> Color:
	var look: Dictionary = def.get("look", {})
	if look.has("aura"):
		return Color(look["aura"])
	if def.has("glow"):
		return Color(def["glow"])
	var base: Dictionary = Content.aliens.get(Content.species_key(def), {})
	return Color(base.get("glow", "#b46bff"))

## Puts the neon glow material on every sprite of the rig (call again after adding sprites).
func apply_glow() -> void:
	if glow_mat == null:
		glow_mat = ShaderMaterial.new()
		glow_mat.shader = GLOW_SHADER
		glow_mat.set_shader_parameter("glow_color", glow_color())
	var stack: Array = [rig]
	while not stack.is_empty():
		var n: Node = stack.pop_back()
		if (n is Sprite2D or n is AnimatedSprite2D) and n.material == null:
			(n as CanvasItem).material = glow_mat
		stack.append_array(n.get_children())

func _update_glow() -> void:
	if glow_mat == null:
		return
	var on := not cloaked and ai != "dead" and ai != "captured" and not parked
	glow_mat.set_shader_parameter("intensity", (1.35 if enraged else 1.0) * rig.modulate.a if on else 0.0)
	glow_mat.set_shader_parameter("pulse_speed", 3.2 if enraged else 1.6)

# ---------- species hooks ----------
func build_sprites() -> void: pass
func move_options(_dist: float) -> Array: return []
func draw_telegraph(_mv: Dictionary, _k: float, _h: Hunter) -> void: pass
## Runs while a move is active; returns the motion this step: {v: Vector2, walking: bool}.
func active_step(_mv: Dictionary, _k: float, _h: Hunter, _ms: float) -> Dictionary: return still()
func on_telegraph_start(_mv: Dictionary, _h: Hunter) -> void: pass
func on_active_start(_mv: Dictionary, _h: Hunter) -> void: pass
func on_active_end(_mv: Dictionary) -> void: pass
func show_part_broken(_id: String) -> void: pass
func animate(_walking: bool, _ms: float) -> void: pass
func tick(_ms: float, _h: Hunter) -> void: pass
func aim_for(_mv: Dictionary, h: Hunter) -> float: return (h.position - position).angle()
func warn_at() -> Vector2: return position + Vector2(0, -60) * S
func hunter_behind(h: Hunter) -> bool:
	return h.position.y < position.y - 2 and h.position.y > position.y - 60 * S and absf(h.position.x - position.x) < 40 * S
func decloak_fx() -> void: FX.burst(fx_layer, position + Vector2(0, -20) * S, Pal.CYAN, 14, 110)
func on_enraged() -> void: pass
func on_retreat_start() -> void: pass
func on_park() -> void: pass
func on_death() -> void: pass
func damage_scale() -> float: return 1.0
## Extra hit regions (decoys, pack members), in world space, each with "extra": true. Hitting one
## calls on_extra_hit and deals no damage to this alien.
func extra_regions() -> Array: return []
## Returns the damage dealt to the extra target, for the damage number.
func on_extra_hit(_region: Dictionary, _base: float) -> int: return 0

## A rig sprite centred at `at`, or with its texture pixel `origin` at `at` when given.
func rig_img(key: String, at: Vector2, origin := Vector2.INF) -> Sprite2D:
	var sp := Sprite2D.new()
	sp.texture = Art.tex(key)
	sp.position = at
	if origin != Vector2.INF:
		sp.centered = false
		sp.offset = -origin
	rig.add_child(sp)
	return sp

static func swap_tex(sp: Sprite2D, key: String) -> void:
	var t := Art.tex(key)
	if t != null and sp.texture != t:
		sp.texture = t

## Distance from p to the segment a-b.
static func seg_dist(p: Vector2, a: Vector2, b: Vector2) -> float:
	return Geometry2D.get_closest_point_to_segment(p, a, b).distance_to(p)

## Inside an ellipse of radius r on the ground (y squashed to 0.55).
static func in_ground_circle(p: Vector2, c: Vector2, r: float) -> bool:
	return Vector2(p.x - c.x, (p.y - c.y) / 0.55).length() < r

static func still() -> Dictionary:
	return {"v": Vector2.ZERO, "walking": false}

# ---------- shared ----------
var alive: bool:
	get: return state["hp"] > 0
var revealed: bool:
	get: return ai != "hidden"
var hp_frac: float:
	get: return float(state["hp"]) / float(state["maxHp"])
var trapped: bool:
	get: return ai == "trapped"
var is_alpha: bool:
	get: return def.get("variant") == "alpha"

func set_sight(s: Dictionary) -> void:
	sight = s.duplicate()
	if cloaked:
		apply_hidden_visual()

## Hittable regions now, in world space: intact parts, exposed weak zones, the body.
func regions() -> Array:
	var out := []
	for hb in hurtboxes:
		var id := hb.region_id
		if id == "body":
			pass
		elif state["parts"].has(id):
			if state["parts"][id]["broken"]:
				continue
		elif not AlienState.is_zone_exposed(def, state, id):
			continue
		# World-local, so in the iso view a part is hit where it is drawn on screen.
		var gp := world.to_local(hb.global_position)
		if Iso.active:
			gp = position + Iso.ROT.basis_xform(Iso.BASIS.basis_xform(gp - position))
		out.append({"id": id, "x": gp.x, "y": gp.y, "r": hb.radius * S})
	out.append_array(extra_regions())
	# Huge bodies can always be struck at the base (legs / underside), so one standing against a top
	# wall, with its upper hurtboxes inside the wall, never becomes unhittable.
	if S >= 1.3 and not out.is_empty():
		var fp := footprint()
		out.append({"id": "body", "x": position.x, "y": position.y - fp.y * 0.5, "r": maxf(10.0, minf(fp.x, fp.y) * 0.5), "base": true})
	return out

## Parts first when overlapping; the nearest centre wins.
func resolve_hit(hx: float, hy: float, hr: float) -> Dictionary:
	var best := {}
	var best_score := INF
	for r in regions():
		var d := Vector2(hx - r["x"], hy - r["y"]).length()
		if d > hr + r["r"]:
			continue
		var score: float = d / r["r"] - (0.0 if r["id"] == "body" else 0.5)
		if score < best_score:
			best_score = score
			best = r
	return best

func can_be_hit_by(swing_id: int) -> bool:
	return alive and ai != "hidden" and ai != "reveal" and swing_id != last_hit_swing and not parked

func receive_hit(swing_id: int, region: Dictionary, base: float, part_mult: float) -> Dictionary:
	last_hit_swing = swing_id
	if region.get("extra", false):
		return {"mainDamage": on_extra_hit(region, base), "partDamage": 0, "killed": false, "brokePart": ""}
	var out := AlienState.apply_hit(def, state, region["id"], base * damage_scale(), part_mult)
	flash_ms = 60
	var pm: PartMark = part_marks.get(region["id"])
	if pm != null:
		var ps: Dictionary = state["parts"][region["id"]]
		pm.visible = not ps["broken"]
		pm.hit(1.0 - float(ps["hp"]) / float(ps["maxHp"]))
	if out["brokePart"] != "":
		_break_part(out["brokePart"])
	_after_damage(out["killed"])
	return out

func _after_damage(killed: bool) -> void:
	if killed:
		_die()
		return
	if not enraged and hp_frac <= float(def["phaseTwoAt"]):
		_enrage()
	if ai != "trapped" and AlienState.should_retreat(def, retreats_used, hp_frac):
		_start_retreat()

func reveal() -> void:
	if ai != "hidden":
		return
	_set_ai("reveal")
	decloak()
	Sfx.play("roar")
	Shake.add(2.4, 0.4)

func decloak() -> void:
	cloaked = false
	apply_visible_visual()
	decloak_fx()

func _set_ai(s: String) -> void:
	ai = s
	ai_ms = 0.0
	stagger_for = 0.0

func apply_hidden_visual() -> void:
	rig.modulate.a = 0.4 if sight["revealCloak"] else HIDDEN_ALPHA
	shadow.modulate.a = 0.4 if sight["revealCloak"] else 0.15

func apply_visible_visual() -> void:
	rig.modulate.a = 1.0
	shadow.modulate.a = 0.8

func face_to(dx: float) -> void:
	if absf(dx) < 6:
		return
	var f := 1 if dx > 0 else -1
	if f != facing:
		facing = f
		rig.scale.x = facing * absf(rig.scale.x)

func _break_part(id: String) -> void:
	Sfx.play("partBreak")
	if part_marks.has(id):
		part_marks[id].visible = false
	Shake.add(3.4, 0.22)
	for m in AlienState.part_def(def, id).get("onBreakDisableMoves", []):
		disabled_moves[m] = true
	show_part_broken(id)
	apply_glow()  # broken-part art may add sprites
	var pd := AlienState.part_def(def, id)
	power["speed"] = float(power["speed"]) * float(pd.get("breakSlow", 1.0))
	if ai != "retreat" and ai != "rest" and ai != "trapped":
		_set_ai("stagger")
		stagger_for = float(pd.get("toppleMs", 0))  # legs: a long topple instead of a short flinch
		move = {}
		tele.clear()
		warn.visible = false
	part_broken.emit(id)

func _enrage() -> void:
	enraged = true
	if ai != "retreat" and ai != "rest" and ai != "trapped":
		_set_ai("stagger")
		move = {}
		tele.clear()
	on_enraged()
	Sfx.play("roar")
	Shake.add(3.4, 0.5)
	enraged_now.emit()

func _start_retreat() -> void:
	retreats_used += 1
	if retreat_points.is_empty():
		return
	var best: Vector2 = retreat_points[0]
	var bd := -1.0
	for p in retreat_points:
		var d: float = (p as Vector2).distance_to(last_hunter)
		if d > bd:
			bd = d
			best = p
	retreat_target = best
	move = {}
	tele.clear()
	warn.visible = false
	rig.scale.y = 1
	if cloaked:
		decloak()
	on_retreat_start()
	_set_ai("retreat")
	_path = PackedVector2Array()
	Sfx.play("roar")
	retreated.emit()

func _die() -> void:
	_set_ai("dying")
	move = {}
	tele.clear()
	warn.visible = false
	velocity = Vector2.ZERO
	collision_layer = 0
	Sfx.play("roar")
	Shake.add(4.3, 0.7)
	on_death()
	var tw := create_tween()
	tw.tween_property(rig, "scale:y", 0.6, 1.0).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_QUAD)
	for i in 9:
		get_tree().create_timer(0.12 * i).timeout.connect(func():
			FX.burst(fx_layer, position + Vector2(randf_range(-20, 20), -randf_range(6, 30)), Pal.LIME, 5, 70))
	get_tree().create_timer(1.2).timeout.connect(func():
		_set_ai("dead")
		rig.modulate = Color("#5a6a80"))

func park() -> void:
	parked = true
	if ai == "telegraph" or ai == "active" or ai == "recover" or ai == "stagger":
		_set_ai("pursue")
	if cloaked and ai != "hidden":
		decloak()
	lift = 0
	rig.scale = Vector2(facing, 1)
	move = {}
	tele.clear()
	warn.visible = false
	on_park()
	visible = false
	velocity = Vector2.ZERO
	collision_layer = 0

## Back in play at `p` (the hunter entered its area, or it followed them through a door).
func unpark(p: Vector2) -> void:
	parked = false
	position = p
	visible = true
	velocity = Vector2.ZERO
	_path = PackedVector2Array()
	if alive:
		collision_layer = 4

func trap(ms: float) -> bool:
	if ms <= 0 or not alive or parked or not TRAPPABLE_AI.has(ai):
		return false
	move = {}
	tele.clear()
	warn.visible = false
	if cloaked:
		decloak()
	lift = 0
	trap_ms = ms
	_set_ai("trapped")
	Sfx.play("break")
	return true

## A hazard pulse: body damage rounded once, no part damage, plus its status. A stun interrupts
## what it was doing unless it is fleeing, held or down. Returns {dealt, killed, stunned}.
func env_hit(damage: int, stun_ms: int, scald_ms: int) -> Dictionary:
	if not alive or parked or ai == "hidden" or ai == "reveal":
		return {"dealt": 0, "killed": false, "stunned": false}
	var dealt := mini(int(state["hp"]), damage)
	state["hp"] = int(state["hp"]) - dealt
	flash_ms = 60
	if scald_ms > 0:
		slow_ms = maxf(slow_ms, scald_ms)
	var stunned := false
	if stun_ms > 0 and ["pursue", "telegraph", "active", "recover", "stagger", "cloak"].has(ai) and int(state["hp"]) > 0:
		if ai == "active" and not move.is_empty():
			on_active_end(move)
		move = {}
		tele.clear()
		warn.visible = false
		if cloaked:
			decloak()
		_set_ai("stagger")
		stagger_for = stun_ms
		stunned = true
	_after_damage(int(state["hp"]) <= 0)
	return {"dealt": dealt, "killed": int(state["hp"]) <= 0, "stunned": stunned}

var scalded: bool:
	get: return slow_ms > 0

## Contained alive: it slumps, frozen in a cyan field, and stays where it is.
func capture() -> void:
	if not alive or ai == "captured":
		return
	_set_ai("captured")
	move = {}
	tele.clear()
	warn.visible = false
	velocity = Vector2.ZERO
	collision_layer = 0
	on_park()
	Sfx.play("break")
	Shake.add(3.0, 0.3)
	rig.modulate = Color("#8fd3e8")
	create_tween().tween_property(rig, "scale:y", 0.85, 0.6).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_QUAD)
	for i in 7:
		get_tree().create_timer(0.14 * i).timeout.connect(func():
			FX.burst(fx_layer, position + Vector2(randf_range(-18, 18), -randf_range(4, 28)) * S, Pal.CYAN, 5, 60))

func _pick_move(dist: float) -> Dictionary:
	var opts := []
	for o in move_options(dist):
		if not disabled_moves.has(o[0]["id"]):
			opts.append(o)
	if opts.is_empty():
		return {}
	var total := 0.0
	for o in opts:
		total += o[1]
	var r := rng.next() * total
	for o in opts:
		r -= o[1]
		if r <= 0:
			return o[0]
	return opts[0][0]

func start_move(mv: Dictionary, h: Hunter) -> void:
	move = mv
	face_to(h.position.x - position.x)
	aim = aim_for(mv, h)
	_set_ai("telegraph")
	on_telegraph_start(mv, h)
	if float(mv["damage"]) > 0:
		Sfx.play("telegraph")

## Deals a move's damage to the hunter once per move.
func strike(h: Hunter, damage: float) -> void:
	if hit_done:
		return
	hit_done = true
	var dmg := Combat.incoming_damage(damage * (1.15 if enraged else 1.0) * power["damage"], hunter_defense)
	if h.take_hit(dmg, position):
		on_hit_status(h)
		if on_hurt.is_valid():
			on_hurt.call(dmg)

## Damage from things that are not the current move (projectiles, rings), not limited to once.
func hurt_by(h: Hunter, damage: float, from: Vector2) -> bool:
	var dmg := Combat.incoming_damage(damage * (1.15 if enraged else 1.0) * power["damage"], hunter_defense)
	if h.take_hit(dmg, from):
		if on_hurt.is_valid():
			on_hurt.call(dmg)
		return true
	return false

## Mutated variants: every move that lands (not trails or projectiles) carries a status (aliens.json "onHitStatus": [kind, ms]).
func on_hit_status(h: Hunter) -> void:
	var st: Array = def.get("onHitStatus", [])
	if st.is_empty():
		return
	var ms := float(st[1])
	match str(st[0]):
		"stun": h.stun(ms)
		"burn": h.ignite(ms)
		"corrode": h.corrode(ms)
		"spore": h.spore(ms)

## Heads for `goal` at `spd`: straight when the way is open, else along an A* path.
## Big bodies plan from their centre with a clearance of half their narrow side, so they go around
## pillars and out of corners instead of grinding against them.
func steer_to(goal: Vector2, spd: float) -> Vector2:
	var fp := footprint()
	var off := Vector2(0, -fp.y / 2.0)
	var clr := int(floor(minf(fp.x, fp.y) / 2.0 / TileWorld.TILE))
	var c := position + off
	if world == null or world.line_clear_sized(c, goal + off, clr):
		_path = PackedVector2Array()
		var d := goal - position
		return d.normalized() * spd if d.length() > 0.5 else Vector2.ZERO
	var stuck := _stuck_ms > 600
	if _path.is_empty() or _path_ms <= 0 or _path_goal.distance_to(goal) > 24 or stuck:
		_path = world.path_sized(c, goal + off, clr)
		_path_ms = 400
		_path_goal = goal
		_stuck_ms = 0
	while _path.size() > 1 and c.distance_to(_path[0]) < maxf(8.0, TileWorld.TILE * 0.75):
		_path.remove_at(0)
	if _path.is_empty():
		return (goal - position).normalized() * spd
	return (_path[0] - c).normalized() * spd

# ---------- unpinning (v0.74) ----------
## Where a cornered alien is heading to get room, and how long until it picks again.
var _open_spot := Vector2.INF
var _open_ms := 0.0

func _clearance_tiles() -> int:
	var fp := footprint()
	return int(floor(minf(fp.x, fp.y) / 2.0 / TileWorld.TILE))

## Backing away from the hunter without walking into a wall: tries straight away first, then
## directions turned further and further aside, and stands still if all are blocked.
func _back_off(delta: Vector2, spd: float) -> Vector2:
	if world == null:
		return -delta.normalized() * spd
	var away := -delta.normalized()
	var c := position + Vector2(0, -footprint().y / 2.0)
	var reach := maxf(40.0, footprint().x * 0.6)
	for deg in [0, 35, -35, 70, -70, 105, -105]:
		var d := away.rotated(deg_to_rad(deg))
		if world.line_clear_sized(c, c + d * reach, _clearance_tiles()):
			return d * spd
	return Vector2.ZERO

## True when the alien is boxed in by walls with the hunter close: it then walks to the most open
## spot nearby (away from the hunter where it can), so it can't be pinned in a corner or on a wall.
func _cornered(dist: float, want: float) -> bool:
	if world == null or dist > want + approach_slack + 40:
		_open_spot = Vector2.INF
		return false
	var c := position + Vector2(0, -footprint().y / 2.0)
	var clr := _clearance_tiles()
	if world.clearance_at(c) > clr + 1 and _open_spot == Vector2.INF:
		return false
	if _open_spot != Vector2.INF and (_open_ms > 0 and c.distance_to(_open_spot + Vector2(0, -footprint().y / 2.0)) > 12):
		return true
	if _open_spot != Vector2.INF:
		_open_spot = Vector2.INF  # arrived or timed out
		return false
	var best := Vector2.INF
	var best_score := -INF
	var away := (position - last_hunter).normalized()
	var reach := maxf(TileWorld.TILE * 5, footprint().x * 1.2)
	for i in 12:
		var d := Vector2.RIGHT.rotated(TAU * i / 12.0)
		var p := c + d * reach
		var room := world.clearance_at(p)
		if room <= clr or not world.line_clear_sized(c, p, maxi(0, clr - 1)):
			continue
		var score := float(room) + d.dot(away) * 1.5
		if score > best_score:
			best_score = score
			best = p + Vector2(0, footprint().y / 2.0)
	if best == Vector2.INF:
		return false
	_open_spot = best
	_open_ms = 1600
	return true

func step(dt: float, h: Hunter, defense: int, hurt_cb: Callable) -> void:
	if parked:
		return
	var ms := dt * 1000.0
	hunter_defense = defense
	on_hurt = hurt_cb
	last_hunter = h.position
	ai_ms += ms
	cooldown_ms = maxf(0, cooldown_ms - ms)
	_open_ms = maxf(0, _open_ms - ms)
	slow_ms = maxf(0, slow_ms - ms)
	_path_ms -= ms
	flash_ms = maxf(0, flash_ms - ms)
	var delta := h.position - position
	var dist := delta.length()
	var speed_mul: float = (enraged_speed_mul if enraged else 1.0) * (float(Content.environment.get("SCALD_SPEED", 0.6)) if slow_ms > 0 else 1.0) * power["speed"]
	var tele_mul := (enraged_tele_mul if enraged else 1.0) * variant_tele
	var spd := float(def["speed"]) * sqrt(S)  # bigger strides, but not fully proportional
	var m := still()
	match ai:
		"hidden":
			if dist < reveal_dist * S:
				reveal()
		"reveal":
			face_to(delta.x)
			if ai_ms > reveal_ms:
				_set_ai("pursue")
		"pursue":
			face_to(delta.x)
			if cooldown_ms <= 0 and h.state != "down":
				var mv := _pick_move(dist)
				if not mv.is_empty():
					start_move(mv, h)
			if ai == "pursue" and h.state != "down":
				var want := float(def["keepDistance"]) * S
				if dist > want + approach_slack:
					m = {"v": steer_to(h.position, spd * speed_mul), "walking": true}
				elif backs_off and dist < want - 24 and _back_off(delta, spd * 0.8) != Vector2.ZERO and _open_spot == Vector2.INF:
					m = {"v": _back_off(delta, spd * 0.8), "walking": true}
				elif _cornered(dist, want):
					m = {"v": steer_to(_open_spot, spd * 0.9), "walking": true}
		"telegraph":
			var mv := move
			var T := float(mv["telegraphMs"]) * tele_mul
			var k := minf(1.0, ai_ms / T)
			draw_telegraph(mv, k, h)
			if float(mv["damage"]) > 0:
				warn.visible = int(ai_ms / 90) % 2 == 0
				var pop := warn_base * (1.0 + 0.35 * (1.0 - k))
				warn.scale = Vector2(pop, pop)
				if warn_holder != null:
					warn_holder.position = position
					warn.position = (warn_at() - position) - Vector2(10, 32) * pop
				else:
					warn.position = warn_at() - Vector2(10, 32) * pop
			if ai_ms >= T:
				warn.visible = false
				hit_done = false
				_set_ai("active")
				on_active_start(mv, h)
		"active":
			var mv := move
			var k := minf(1.0, ai_ms / float(mv["activeMs"]))
			m = active_step(mv, k, h, ms)
			if ai == "active" and move == mv and ai_ms >= float(mv["activeMs"]):
				tele.clear()
				on_active_end(mv)
				_set_ai("recover")
		"recover":
			if ai_ms >= float(move["recoverMs"]) * (0.75 if enraged else 1.0):
				_set_ai("pursue")
				cooldown_ms = (250 + floor(rng.next() * 451)) * (0.6 if enraged else 1.0)
				move = {}
		"stagger":
			rig.position.x = sin(ai_ms / 30.0) * 1.5
			if ai_ms >= (stagger_for if stagger_for > 0 else stagger_ms):
				_set_ai("pursue")
				cooldown_ms = 300
		"retreat":
			var td := retreat_target - position
			face_to(td.x)
			if td.length() > 10 and ai_ms < RETREAT_MAX_MS:
				var sp := spd * retreat_speed_mul * (float(Content.environment.get("SCALD_SPEED", 0.6)) if slow_ms > 0 else 1.0)
				m = {"v": steer_to(retreat_target, sp), "walking": true}
			else:
				_set_ai("rest")
		"rest":
			face_to(delta.x)
			if dist < REST_WAKE_DIST * S or ai_ms >= REST_MAX_MS:
				Sfx.play("roar")
				Shake.add(2.4, 0.3)
				_set_ai("pursue")
				cooldown_ms = 500
				returned.emit()
		"trapped":
			rig.position.x = sin(ai_ms / 25.0) * 1.2
			var r := footprint().x * 0.75
			tele.clear().add(["ellipse", position, r, r * 0.4, Color(Pal.CYAN, 0.5 + 0.4 * sin(ai_ms / 70.0)), 2.0])
			if ai_ms >= trap_ms:
				tele.clear()
				_set_ai("pursue")
				cooldown_ms = 400
				if AlienState.should_retreat(def, retreats_used, hp_frac):
					_start_retreat()
	tick(ms, h)
	if ai != "dying" and ai != "dead" and ai != "captured":
		velocity = m["v"]
		var before := position
		move_and_slide()
		if m["walking"] and velocity.length() > 1.0 and position.distance_to(before) < velocity.length() * dt * 0.25:
			_stuck_ms += ms
		else:
			_stuck_ms = maxf(0.0, _stuck_ms - ms)
	if m["walking"]:
		walk_ms += ms
	if ai != "dying" and ai != "dead" and ai != "captured" and ai != "trapped":
		animate(m["walking"], ms)
	if ai != "stagger" and ai != "trapped":
		rig.position.x = 0
	rig.position.y = -lift / S  # lift is in world pixels; the rig sits under the size scale
	if not cloaked and ai != "dead":
		var target := 0.6 if hunter_behind(h) else 1.0
		rig.modulate.a += (target - rig.modulate.a) * 0.2
	_apply_flash()

func _apply_flash() -> void:
	_update_glow()
	if ai == "dead" or ai == "captured":
		return
	var a := rig.modulate.a
	if flash_ms > 0:
		rig.modulate = Color(4, 4, 4, a)
	else:
		var tint: Color = Color.hex((int(def["look"]["tint"]) << 8) | 0xff) if def.has("look") else Color.WHITE
		rig.modulate = Color(tint.r, tint.g, tint.b, a)

## Red wedge from the alien toward `aim`, with an amber outline.
func wedge_telegraph(c: Vector2, radius: float, half: float, k: float) -> void:
	tele.clear()
	tele.add(["slice", c, radius, aim - half, aim + half, Color(Pal.RED, 0.12)])
	tele.add(["slice", c, radius * k, aim - half, aim + half, Color(Pal.RED, 0.22 + 0.2 * k)])
	tele.add(["slice_outline", c, radius, aim - half, aim + half, Color(Pal.AMBER, 0.9), 1.0])

func in_wedge(h: Hunter, c: Vector2, radius: float, half: float, close := 14.0) -> bool:
	close *= S
	var d := h.position.distance_to(c)
	if d > radius:
		return false
	var diff := absf(wrapf((h.position - c).angle() - aim, -PI, PI))
	return diff <= half or d < close

func set_debug(on: bool) -> void:
	for hb in hurtboxes:
		hb.set_debug(on and alive)

func _exit_tree() -> void:
	if is_instance_valid(tele):
		tele.queue_free()
	if is_instance_valid(warn):
		warn.queue_free()
	if is_instance_valid(warn_holder):
		warn_holder.queue_free()
