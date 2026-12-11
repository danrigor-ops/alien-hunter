class_name Hunter
extends CharacterBody2D
## The player hunter (port of entities/Hunter.ts): 8-way movement, dodge roll with i-frames,
## stamina, data-driven weapon combos and the seven weapon-class skills, ranged shots that stop
## at walls, medgels and status effects. Gameplay runs in fixed 60 Hz steps from the scene.

signal countered(label: String)
signal burned(amount: int)

const SPEED := 92.0
const DODGE := {"cost": 25, "ms": 300.0, "iframes": 240.0, "speed": 230.0, "cooldown": 220.0}
const WEAPON_COLOR := {
	"salvage": "#d8deec", "talon": "#ffb03b", "phase": "#ff4fd8", "razors": "#d8deec", "rift_razors": "#ffb03b",
	"hammer": "#ffb03b", "guild_hammer": "#7ff8ea", "lance": "#ffb03b", "guild_lance": "#7ff8ea",
	"greatsword": "#d8deec", "guild_greatsword": "#7ff8ea", "rifle": "#7ff8ea", "wraith_rifle": "#e8fbff",
	"caster": "#9dff4a", "guild_caster": "#9dff4a",
}

var stats: Dictionary
var cls: Dictionary
var world: TileWorld
var fx_layer: Node
var visual: HunterVisual

var state := "normal"
var fx := 0.0
var fy := 1.0
var hp := 100
var stamina := 100.0
var max_stamina := 100.0
var state_ms := 0.0
var combo_step := 0
var cur: Dictionary
var thrust_boost := false
var last_damage_taken := 0
var slam_fired := false
var queued := false
var swing_counter := 0
var rush_base := 0
var iframe_ms := 0.0
var dodge_cooldown := 0.0
var stamina_delay := 0.0
var dodge_dir := Vector2(0, 1)
var walk_ms := 0.0
var heal_amount := 0
var combat_enabled := true
var ammo := 0
var ammo_ms := 0.0
var shots: Array = []
var clouds: Array = []
var fired := false
var last_moving := false
var flash_ms := 0.0
## Optional soft lock for ranged aim: returns the nearest target point in the facing cone, or null.
var lock_target: Callable
## Touch aim assist (set by the hunt): returns the nearest target point within reach, or null.
var aim_assist: Callable
## Statuses (Rust Warrens and The Spill species use these in later slices).
var corroded_ms := 0.0
var spored_ms := 0.0
var stunned_ms := 0.0
var burning_ms := 0.0
var burn_tick_ms := 0.0
var _now := 0.0

func setup(s: Dictionary, w: TileWorld, fx_parent: Node) -> void:
	world = w
	fx_layer = fx_parent
	collision_layer = 2
	collision_mask = 1 | 4
	motion_mode = CharacterBody2D.MOTION_MODE_FLOATING
	var cs := CollisionShape2D.new()
	var rs := RectangleShape2D.new()
	rs.size = Vector2(12, 8)
	cs.shape = rs
	cs.position = Vector2(0, -3)
	add_child(cs)
	visual = HunterVisual.new()
	add_child(visual)
	# Physics interpolation (on for the hunter only; the root turns it off for everything else):
	# he moves at 60 Hz ticks but draws smoothly at any refresh rate. The visual is posed per frame.
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_ON
	visual.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	set_stats(s)
	hp = int(stats["maxHp"])

func set_stats(s: Dictionary) -> void:
	stats = s
	cls = Content.weapon_class(s["weaponClass"])
	combo_step = 0
	cur = cls["combo"][0]
	_refill_ammo()
	hp = mini(hp, int(stats["maxHp"]))
	visual.set_looks(s["looks"], cls["id"], s.get("gear", {}))

func _refill_ammo() -> void:
	var a = cls.get("ranged", {}).get("ammo")
	ammo = 0 if a == null else (int(a["size"]) if a["kind"] == "magazine" else int(a["max"]))
	ammo_ms = 0.0

func ammo_label() -> String:
	var a = cls.get("ranged", {}).get("ammo")
	if a == null:
		return ""
	if a["kind"] == "magazine":
		return "RELOADING %.1fs" % maxf(0.1, ammo_ms / 1000.0) if ammo == 0 else "AMMO %d/%d" % [ammo, int(a["size"])]
	return "CHARGES " + "#".repeat(ammo) + "-".repeat(int(a["max"]) - ammo)

var speed: float:
	get: return SPEED * float(stats["moveSpeedMult"])
var dodge_cost: int:
	get: return Rng.jsround(DODGE["cost"] * float(stats["dodgeCostMult"]))
var skill_cost: int:
	get: return Rng.jsround(float(cls["skill"]["staminaCost"]) * float(stats["skillCostMult"]))
var invulnerable: bool:
	get: return iframe_ms > 0 or state == "down"
var is_dodging: bool:
	get: return state == "dodge"
var stunned: bool:
	get: return stunned_ms > 0

func dir4() -> String:
	if absf(fy) > absf(fx) + 0.05:
		return "up" if fy < 0 else "down"
	return "side"

func _set_state(s: String) -> void:
	state = s
	state_ms = 0.0

## Every damaging area this step: the melee swing, shots in flight, and cloud ticks.
func hitboxes() -> Array:
	var out := []
	var m := hitbox()
	if not m.is_empty():
		out.append(m)
	for s in shots:
		if not s["done"]:
			out.append({"x": s["x"], "y": s["y"], "r": s["burstR"] if s["bursting"] else s["r"], "swingId": s["swingId"], "mult": s["mult"], "pierce": s["pierce"]})
	for c in clouds:
		if not c["spent"]:
			out.append({"x": c["x"], "y": c["y"], "r": c["r"], "swingId": c["tickId"], "mult": c["mult"], "pierce": false})
	return out

func hit_landed(swing_id: int, extra_target: bool) -> void:
	for s in shots:
		if s["swingId"] == swing_id and not (s["pierce"] and extra_target):
			s["done"] = true
	for c in clouds:
		if c["tickId"] == swing_id:
			c["spent"] = true

## The active melee or skill hit area, if any.
func hitbox() -> Dictionary:
	var sk: Dictionary = cls["skill"]
	var x := position.x
	var y := position.y
	var t := state_ms
	if state == "skill":
		match sk["kind"]:
			"rush":
				var seg := mini(int(sk["hits"]) - 1, int(floor(t / (float(sk["ms"]) / int(sk["hits"])))))
				return {"x": x + fx * 8, "y": y - 16 + fy * 6, "r": float(sk["r"]), "swingId": rush_base + seg, "mult": float(sk["mult"]), "pierce": false}
			"slam":
				if t < float(sk["windupMs"]) or t > float(sk["windupMs"]) + float(sk["activeMs"]):
					return {}
				return {"x": x + fx * float(sk["offset"]), "y": y - 10 + fy * float(sk["offset"]) * 0.7, "r": float(sk["r"]), "swingId": swing_counter, "mult": float(sk["mult"]), "pierce": false}
			"charge":
				if t < float(sk["chargeMs"]) or t > float(sk["chargeMs"]) + float(sk["activeMs"]):
					return {}
				return {"x": x + fx * float(sk["reach"]), "y": y - 16 + fy * float(sk["reach"]), "r": float(sk["r"]), "swingId": swing_counter, "mult": float(sk["mult"]), "pierce": false}
			"guardThrust":
				if t < float(sk["guardMs"]) or t > float(sk["guardMs"]) + float(sk["thrustMs"]):
					return {}
				return {"x": x + fx * float(sk["reach"]), "y": y - 16 + fy * float(sk["reach"]), "r": float(sk["r"]), "swingId": swing_counter,
					"mult": float(sk["counterMult"]) if thrust_boost else float(sk["mult"]), "pierce": false}
		return {}
	if state != "attack" or cls["swing"] == "shot":
		return {}
	var st := cur
	if t < float(st["windup"]) or t > float(st["windup"]) + float(st["active"]):
		return {}
	return {"x": x + fx * float(st["reach"]), "y": y - 16 + fy * float(st["reach"]), "r": float(st["r"]), "swingId": swing_counter, "mult": float(st["mult"]), "pierce": false}

## One fixed step. `input` has moveX, moveY, attack, dodge, item, skill. `use_item` returns true
## if a medgel may be used now.
## Position at the start of the last physics step, for drawing between ticks (see drawn_position).
var _prev_pos := Vector2.INF
var _prev_tick := -10

## Where the hunter is drawn this frame: between the last two physics positions (2D has no
## get_global_transform_interpolated, so the camera uses this).
func drawn_position() -> Vector2:
	if _prev_pos == Vector2.INF or Engine.get_physics_frames() - _prev_tick > 1:
		return position  # not stepped last tick (paused, cinematic): it stands where it is
	return _prev_pos.lerp(position, Engine.get_physics_interpolation_fraction())

## After a teleport (spawn, area change): no interpolation from the old spot.
func snap_drawn() -> void:
	_prev_pos = position
	reset_physics_interpolation()

func step(dt: float, input: Dictionary, use_item: Callable = Callable()) -> void:
	_prev_pos = position
	_prev_tick = Engine.get_physics_frames()
	var ms := dt * 1000.0
	_now += ms
	if stunned_ms > 0:
		var before := stunned_ms
		stunned_ms = maxf(0, stunned_ms - ms)
		input = {"moveX": 0.0, "moveY": 0.0}
		if int(before / 180) != int(stunned_ms / 180):
			FX.burst(fx_layer, position + Vector2(randf_range(-8, 8), -46), Color("#fff2c0"), 2, 30)
	state_ms += ms
	iframe_ms = maxf(0, iframe_ms - ms)
	flash_ms = maxf(0, flash_ms - ms)
	if spored_ms > 0:
		spored_ms = maxf(0, spored_ms - ms)
	if corroded_ms > 0:
		corroded_ms = maxf(0, corroded_ms - ms)
	if burning_ms > 0:
		burning_ms = maxf(0, burning_ms - ms)
		burn_tick_ms += ms
		var env: Dictionary = Content.environment
		if burn_tick_ms >= float(env.get("BURN_TICK_MS", 800)) and state != "down":
			burn_tick_ms -= float(env.get("BURN_TICK_MS", 800))
			_burn_for(int(env.get("BURN_DAMAGE", 3)))
	dodge_cooldown = maxf(0, dodge_cooldown - ms)
	stamina_delay = maxf(0, stamina_delay - ms)
	if stamina_delay <= 0 and state != "dodge":
		var regen := 34.0 * float(stats["staminaRegenMult"]) * (float(Content.environment.get("SPORED_REGEN", 0.35)) if spored_ms > 0 else 1.0)
		stamina = minf(max_stamina, stamina + regen * dt)
	_update_ammo(ms)
	_update_shots(ms)

	var mx: float = input.get("moveX", 0.0)
	var my: float = input.get("moveY", 0.0)
	var moving := mx != 0.0 or my != 0.0
	if moving and state == "normal":
		var len := Vector2(mx, my).length()
		fx = mx / len
		fy = my / len

	var can_act := state == "normal" or (state == "attack" and _in_recover())
	var can_roll: bool = can_act or (state == "attack" and cls["dodgeCancel"])
	if combat_enabled and input.get("dodge", false) and can_roll and dodge_cooldown <= 0:
		if stamina >= dodge_cost:
			stamina -= dodge_cost
			stamina_delay = 600
			var len := Vector2(mx, my).length()
			dodge_dir = Vector2(mx / len, my / len) if len > 0 else Vector2(fx, fy)
			fx = dodge_dir.x
			fy = dodge_dir.y
			# Iso keys send a flat move sized for equal on-screen speed: roll the same screen distance too.
			if Iso.active and len > 0:
				dodge_dir = Vector2(mx, my)
			iframe_ms = DODGE["iframes"] + float(stats["dodgeIframeMs"])
			_set_state("dodge")
			Sfx.play("dodge")
			Feel.rumble(0.18, 0.0, 0.06)
			if burning_ms > 0:
				burning_ms = 0
				FX.burst(fx_layer, position + Vector2(0, -10), Color("#7a8090"), 10, 80)
		else:
			Sfx.play("denied")
	if combat_enabled and input.get("skill", false) and can_act and state != "dodge":
		if stamina >= skill_cost:
			_start_skill(input)
		else:
			Sfx.play("denied")
	if combat_enabled and input.get("attack", false):
		if state == "normal":
			_start_swing(0, input)
		elif state == "attack":
			queued = true
	if combat_enabled and input.get("item", false) and state == "normal" and use_item.is_valid() and use_item.call():
		heal_amount = Rng.jsround(45 * float(stats["healMult"]))
		_set_state("heal")

	var v := Vector2.ZERO
	match state:
		"normal":
			last_moving = moving
			if moving:
				v = Vector2(mx, my) * speed
				walk_ms += ms
		"attack":
			var st := cur
			var t := state_ms
			var wu := float(st["windup"])
			var ac := float(st["active"])
			var rc := float(st["recover"])
			if t >= wu and t <= wu + ac:
				v = Vector2(fx, fy) * float(cls["stepSpeed"])
			elif moving:
				v = Vector2(mx, my) * speed * 0.2
			if cls["swing"] == "shot" and not fired and t >= wu:
				_fire_shot()
			if cls["swing"] == "shot" and queued and t >= wu + ac + rc:
				_start_swing(0, input)
			elif queued and combo_step < cls["combo"].size() - 1 and t >= wu + ac + rc * 0.35:
				_start_swing(combo_step + 1, input)
			elif t >= wu + ac + rc:
				combo_step = 0
				_set_state("normal")
		"skill":
			v = _skill_step()
		"dodge":
			var k := 1.0 - state_ms / DODGE["ms"]
			v = dodge_dir * DODGE["speed"] * (0.4 + 0.6 * k)
			if state_ms >= DODGE["ms"]:
				dodge_cooldown = DODGE["cooldown"]
				_set_state("normal")
		"hurt":
			var k := maxf(0, 1.0 - state_ms / 220.0)
			v = dodge_dir * 150.0 * k
			if state_ms >= 260:
				_set_state("normal")
		"heal":
			if moving:
				v = Vector2(mx, my) * speed * 0.3
			if state_ms >= 700:
				hp = mini(int(stats["maxHp"]), hp + heal_amount)
				Sfx.play("heal")
				for i in 8:
					FX.burst(fx_layer, position + Vector2(randf_range(-8, 8), -10 - i * 2), Pal.LIME, 1, 30)
				_set_state("normal")
		"down":
			pass
	velocity = v
	move_and_slide()
	visual.refresh(self)

func _skill_step() -> Vector2:
	var sk: Dictionary = cls["skill"]
	var t := state_ms
	var v := Vector2.ZERO
	match sk["kind"]:
		"counter":
			if t >= float(sk["windowMs"]) + float(sk["recoverMs"]):
				_set_state("normal")
		"slam":
			if t >= float(sk["windupMs"]) and not slam_fired:
				slam_fired = true
				Sfx.play("break")
				Shake.add(6.0, 0.18)
			if t >= float(sk["windupMs"]) + float(sk["activeMs"]) + float(sk["recoverMs"]):
				_set_state("normal")
		"charge":
			if t >= float(sk["chargeMs"]) and not slam_fired:
				slam_fired = true
				Sfx.play("slash")
				Shake.add(5.0, 0.14)
			if t >= float(sk["chargeMs"]) + float(sk["activeMs"]) + float(sk["recoverMs"]):
				_set_state("normal")
		"guardThrust":
			if t >= float(sk["guardMs"]) and t < float(sk["guardMs"]) + float(sk["thrustMs"]):
				var k := 1.0 - (t - float(sk["guardMs"])) / float(sk["thrustMs"])
				v = Vector2(fx, fy) * float(sk["speed"]) * (0.4 + 0.6 * k)
			if t >= float(sk["guardMs"]) + float(sk["thrustMs"]) + float(sk["recoverMs"]):
				_set_state("normal")
		"snipe":
			if t >= float(sk["chargeMs"]) and not fired:
				fired = true
				_spend_ammo()
				_spawn_shot({"speed": sk["speed"], "range": sk["range"], "r": sk["r"], "color": "#ffffff", "lob": false, "burstR": 0}, float(sk["mult"]), true)
				Sfx.play("break")
				Shake.add(4.0, 0.12)
			if t >= float(sk["chargeMs"]) + float(sk["recoverMs"]):
				_set_state("normal")
		"cloud":
			if t >= float(sk["castMs"]) and not fired:
				fired = true
				var lock = lock_target.call(float(sk["distance"]) + 40) if lock_target.is_valid() else null
				var at: Vector2 = lock if lock != null else position + Vector2(fx * float(sk["distance"]), -10 + fy * float(sk["distance"]) * 0.7)
				swing_counter += 1
				clouds.append({"x": at.x, "y": at.y, "r": float(sk["r"]), "mult": float(sk["mult"]), "ms": 0.0, "durationMs": float(sk["durationMs"]),
					"tickMs": float(sk["tickMs"]), "tickId": swing_counter, "spent": false})
				Sfx.play("pulse")
			if t >= float(sk["castMs"]) + float(sk["recoverMs"]):
				_set_state("normal")
		"rush":
			var k := 1.0 - t / float(sk["ms"])
			v = Vector2(fx, fy) * float(sk["speed"]) * (0.5 + 0.5 * k)
			if t >= float(sk["ms"]):
				_set_state("normal")
	return v

func _in_recover() -> bool:
	return state_ms > float(cur["windup"]) + float(cur["active"])

func _aim(input: Dictionary, rng: float) -> void:
	var v := Vector2(input.get("moveX", 0.0), input.get("moveY", 0.0))
	if v.length() > 0.3:
		v = v.normalized()
		fx = v.x
		fy = v.y
	# Touch players get a light assist: with the stick idle, or pushed within ~40 degrees of a
	# target point in reach, the swing turns to it.
	if aim_assist.is_valid():
		var t = aim_assist.call(rng + 40.0)
		if t != null:
			var d: Vector2 = (t as Vector2) - Vector2(position.x, position.y - 16)
			if d.length() > 0 and (v.length() <= 0.3 or absf(v.angle_to(d)) < 0.7):
				d = d.normalized()
				fx = d.x
				fy = d.y

func _aim_ranged(input: Dictionary, rng: float) -> void:
	_aim(input, rng)
	if lock_target.is_valid():
		var t = lock_target.call(rng)
		if t != null:
			var d: Vector2 = (t as Vector2) - Vector2(position.x, position.y - 16)
			if d.length() > 0:
				d = d.normalized()
				fx = d.x
				fy = d.y

func _can_fire() -> bool:
	return not cls.has("ranged") or ammo > 0

func _spend_ammo() -> void:
	if not cls.has("ranged"):
		return
	var a: Dictionary = cls["ranged"]["ammo"]
	ammo = maxi(0, ammo - 1)
	if a["kind"] == "magazine" and ammo == 0:
		ammo_ms = float(a["reloadMs"])
		Sfx.play("telegraph")
	if a["kind"] == "charges" and ammo_ms <= 0:
		ammo_ms = float(a["regenMs"])

func _update_ammo(ms: float) -> void:
	if not cls.has("ranged") or ammo_ms <= 0:
		return
	var a: Dictionary = cls["ranged"]["ammo"]
	ammo_ms -= ms
	if ammo_ms > 0:
		return
	if a["kind"] == "magazine":
		ammo = int(a["size"])
		ammo_ms = 0
	else:
		ammo = mini(int(a["max"]), ammo + 1)
		ammo_ms = float(a["regenMs"]) if ammo < int(a["max"]) else 0.0

func _fire_shot() -> void:
	fired = true
	if not cls.has("ranged") or not _can_fire():
		return
	_spend_ammo()
	var shot: Dictionary = cls["ranged"]["shot"]
	_spawn_shot(shot, float(cur["mult"]), false)
	Sfx.play("pulse" if shot["lob"] else "slash")

func _spawn_shot(d: Dictionary, mult: float, pierce: bool) -> void:
	swing_counter += 1
	shots.append({"x": position.x + fx * 10, "y": position.y - 16 + fy * 8, "vx": fx * float(d["speed"]), "vy": fy * float(d["speed"]),
		"travelled": 0.0, "range": float(d["range"]), "r": float(d["r"]), "mult": mult, "swingId": swing_counter, "color": d["color"],
		"lob": d["lob"], "burstR": float(d["burstR"]), "pierce": pierce, "bursting": false, "done": false})

## Shots stop at walls: a lobbed shot bursts there, a straight one is gone (the Phaser build let them pass).
func _update_shots(ms: float) -> void:
	var dt := ms / 1000.0
	for s in shots:
		if s["done"]:
			continue
		if s["bursting"]:
			s["done"] = true
			continue
		s["x"] += s["vx"] * dt
		s["y"] += s["vy"] * dt
		s["travelled"] += Vector2(s["vx"], s["vy"]).length() * dt
		var hit_wall := world != null and world.is_solid_at(Vector2(s["x"], s["y"] + 12))
		if s["travelled"] >= s["range"] or hit_wall:
			if s["lob"]:
				s["bursting"] = true
				Sfx.play("hit")
			else:
				s["done"] = true
				if hit_wall:
					FX.burst(fx_layer, Vector2(s["x"], s["y"]), Color(s["color"]), 4, 50)
	shots = shots.filter(func(s): return not s["done"])
	for c in clouds:
		var before := int(c["ms"] / c["tickMs"])
		c["ms"] += ms
		if int(c["ms"] / c["tickMs"]) != before:
			swing_counter += 1
			c["tickId"] = swing_counter
			c["spent"] = false
	clouds = clouds.filter(func(c): return c["ms"] < c["durationMs"])

func _start_swing(step_i: int, input: Dictionary) -> void:
	if cls["swing"] == "shot":
		if not _can_fire():
			Sfx.play("denied")
			queued = false
			if state == "attack":
				_set_state("normal")
			return
		_aim_ranged(input, float(cls["ranged"]["shot"]["range"]))
		fired = false
		combo_step = 0
		cur = cls["combo"][0]
		queued = false
		_set_state("attack")
		return
	_aim(input, 70)
	combo_step = step_i
	cur = cls["combo"][step_i]
	queued = false
	swing_counter += 1
	_set_state("attack")
	Sfx.play("slash")

func _start_skill(input: Dictionary) -> void:
	var sk: Dictionary = cls["skill"]
	if sk["kind"] == "snipe" and not _can_fire():
		Sfx.play("denied")
		return
	stamina -= skill_cost
	stamina_delay = 600
	combo_step = 0
	queued = false
	if sk["kind"] == "rush":
		_aim(input, 140)
		rush_base = swing_counter + 1
		swing_counter += int(sk["hits"])
		iframe_ms = maxf(iframe_ms, float(sk["iframeMs"]))
		Sfx.play("dodge")
	elif sk["kind"] == "snipe" or sk["kind"] == "cloud":
		_aim_ranged(input, float(sk["range"]) if sk["kind"] == "snipe" else float(sk["distance"]) + 40)
		fired = false
		Sfx.play("telegraph")
	else:
		_aim(input, 90)
		swing_counter += 1
		slam_fired = false
		thrust_boost = false
		Sfx.play("telegraph")
	_set_state("skill")

## True while a Phase Counter would catch an incoming hit.
var countering: bool:
	get:
		var sk: Dictionary = cls["skill"]
		return state == "skill" and sk["kind"] == "counter" and state_ms <= float(sk["windowMs"])

func _guards(from: Vector2) -> bool:
	var sk: Dictionary = cls["skill"]
	if state != "skill" or sk["kind"] != "guardThrust" or state_ms >= float(sk["guardMs"]):
		return false
	var a := (from - position).angle()
	return absf(wrapf(a - atan2(fy, fx), -PI, PI)) <= float(sk["guardArc"])

func _riposte() -> void:
	var sk: Dictionary = cls["skill"]
	iframe_ms = maxf(iframe_ms, 300)
	combo_step = cls["combo"].size() - 1
	cur = sk["riposte"]
	queued = false
	swing_counter += 1
	_set_state("attack")
	Sfx.play("break")
	countered.emit("COUNTER")

## Returns true if damage was applied.
func take_hit(amount: int, from: Vector2) -> bool:
	if invulnerable:
		return false
	if corroded_ms > 0:
		amount = Rng.jsround(amount * float(Content.environment.get("CORRODE_MULT", 1.33)))
	var sk: Dictionary = cls["skill"]
	if state == "skill" and sk["kind"] == "charge" and state_ms < float(sk["chargeMs"]):
		# Charged Cleave: hits land at reduced strength and cannot stop the swing.
		var taken := maxi(1, Rng.jsround(amount * float(sk["armor"])))
		last_damage_taken = taken
		hp = maxi(0, hp - taken)
		iframe_ms = 300
		flash_ms = 70
		Sfx.play("hurt")
		if hp <= 0:
			_set_state("down")
			velocity = Vector2.ZERO
		return true
	if _guards(from):
		var d := (from - position).normalized()
		fx = d.x
		fy = d.y
		thrust_boost = true
		state_ms = float(sk["guardMs"])
		iframe_ms = maxf(iframe_ms, 250)
		Sfx.play("break")
		countered.emit("GUARD")
		return false
	if countering:
		var d := (from - position).normalized()
		fx = d.x
		fy = d.y
		_riposte()
		return false
	last_damage_taken = amount
	hp = maxi(0, hp - amount)
	flash_ms = 70
	if stats["steadfast"] and hp > 0:
		iframe_ms = 900
		Sfx.play("hurt")
		return true
	var away := position - from
	dodge_dir = away.normalized() if away.length() > 0 else Vector2(0, 1)
	iframe_ms = 900
	combo_step = 0
	queued = false
	Sfx.play("hurt")
	if hp <= 0:
		_set_state("down")
		velocity = Vector2.ZERO
	else:
		_set_state("hurt")
	return true

func _burn_for(amount: int) -> void:
	hp = maxi(0, hp - amount)
	last_damage_taken = amount
	burned.emit(amount)
	if hp <= 0:
		burning_ms = 0
		_set_state("down")

# ---------- statuses (Ch2-3 species) ----------
## A status lasts half as long with a status guard (Sporeveil Hood).
func _status_ms(ms: float) -> float:
	return ms * (float(Content.environment.get("STATUS_GUARD_MULT", 0.5)) if stats["statusGuard"] else 1.0)

## Corroded: takes more damage until it wears off. Mire Waders block it.
func corrode(ms: float) -> bool:
	if stats["corrosionResist"] or state == "down":
		return false
	corroded_ms = maxf(corroded_ms, _status_ms(ms))
	return true

## Spored: stamina recovers slowly until this runs out.
func spore(ms: float) -> bool:
	if state == "down":
		return false
	spored_ms = maxf(spored_ms, _status_ms(ms))
	return true

## Stunned by a bellow: no moving or acting. Sonic dampers (Maw Hauberk) ignore it.
func stun(ms: float) -> bool:
	if stats["stunResist"] or state == "down":
		return false
	stunned_ms = maxf(stunned_ms, _status_ms(ms))
	return true

## Burning: a few points every tick until it runs out or a roll puts it out.
func ignite(ms: float) -> bool:
	if stats["burnResist"] or state == "down":
		return false
	if burning_ms <= 0:
		burn_tick_ms = 0
	burning_ms = maxf(burning_ms, _status_ms(ms))
	return true

func revive(at: Vector2) -> void:
	position = at
	hp = int(stats["maxHp"])
	stamina = max_stamina
	corroded_ms = 0
	spored_ms = 0
	stunned_ms = 0
	burning_ms = 0
	iframe_ms = 1500
	fx = 0
	fy = 1
	shots.clear()
	clouds.clear()
	_set_state("normal")
