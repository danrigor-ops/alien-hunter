class_name KitAlien
extends AlienBase
## Data-driven alien for the Chapter 3-6 species (Gravemolt onward). aliens.json "kit" gives the rig
## (art prefix, body origin, part sprite positions), and each move a kind with its numbers:
##   wedge   melee arc in front (r, half, lunge)
##   ring    ground slam round itself (r)
##   charge  straight run that tracks then locks (len, width, daze: stunned if it hits a wall)
##   marks   lobbed shots onto marked circles round the hunter (n, nRage, r, spread, flight)
##   beam    a line that tracks then fires (len, width, track)
##   pull    magnetic or gravity pull toward it, then a crush round it (reach, pull, hit)
##   nova    a ring that expands outward from it; roll through the band (r, band)
##   blink   phases out and reappears behind the hunter, then strikes (dist, r, half)
##   volley  straight bolts in a fan (n, spread, speed, r)
##   homing  slow orbs or drones that steer toward the hunter (n, speed, turn, life, r)
##   trail   eruptions that run along the ground toward the hunter (len, n, r)
## A move may name the "part" that winds it up, a "status" it inflicts [kind, ms], a "phase" it
## needs (apex bosses step up a phase at each kit "phases" HP threshold), a cooldown "cd" in ms.
## Distances are for a size-1 body and multiply by S.

signal phase_changed(n: int, text: String)

var kit: Dictionary
var art := ""
var body_img: Sprite2D
var part_imgs := {}
var part_home := {}
var phase := 0
var marks: Array = []
var lobs: Array = []
var bolts: Array = []
var trail_pts: Array = []
var trail_done: Array = []
var nova_r := -1.0
var nova_hit := false
var blink_to := Vector2.INF
var pull_fired := false
var cds := {}
var bob_ms := 0.0
var hover := 0.0

func build_sprites() -> void:
	kit = def["kit"]
	art = str(kit["art"])
	reveal_dist = float(kit.get("reveal", 110))
	reveal_ms = float(kit.get("revealMs", 1300))
	stagger_ms = float(kit.get("staggerMs", 1100))
	enraged_speed_mul = float(kit.get("rageSpeed", 1.15))
	hover = float(kit.get("hover", 0))
	var parts: Dictionary = kit["parts"]
	for front in [false, true]:
		if front:
			var o: Array = kit["origin"]
			body_img = rig_img("%s-body-0" % art, Vector2.ZERO, Vector2(float(o[0]), float(o[1])))
		for pid in parts:
			var p: Dictionary = parts[pid]
			if bool(p.get("back", false)) == front:
				continue
			var at := Vector2(float(p["at"][0]), float(p["at"][1]))
			part_imgs[pid] = rig_img("%s-%s" % [art, pid], at)
			part_home[pid] = at
	shadow.scale *= float(kit.get("shadow", 1.1))

func km(mv: Dictionary) -> Dictionary:
	return kit["moves"][mv["id"]]

func warn_at() -> Vector2:
	return position + Vector2(0, float(kit.get("warnY", -70))) * S - Vector2(0, lift)

func hunter_behind(h: Hunter) -> bool:
	var top := float(kit.get("warnY", -70)) * 0.8
	return h.position.y < position.y - 2 * S and h.position.y > position.y + top * S and absf(h.position.x - position.x) < float(def["footprint"]["w"]) * 0.8 * S

# ---------- armor and phases ----------
var armored: bool:
	get:
		var ar: Dictionary = kit.get("armor", {})
		return not ar.is_empty() and not state["parts"][ar["part"]]["broken"]

func receive_hit(swing_id: int, region: Dictionary, base: float, part_mult: float) -> Dictionary:
	if region["id"] == "body" and armored:
		base *= float(kit["armor"].get("mult", 0.5))
	var out := super.receive_hit(swing_id, region, base, part_mult)
	_check_phase()
	return out

func env_hit(damage: int, stun_ms: int, scald_ms: int) -> Dictionary:
	var out := super.env_hit(damage, stun_ms, scald_ms)
	_check_phase()
	return out

func _check_phase() -> void:
	if not alive:
		return
	var ph: Array = kit.get("phases", [])
	var n := 0
	for t in ph:
		if hp_frac <= float(t):
			n += 1
	if n <= phase:
		return
	phase = n
	power["speed"] = float(power["speed"]) * 1.06
	if ai != "retreat" and ai != "rest" and ai != "trapped":
		if ai == "active" and not move.is_empty():
			on_active_end(move)
		_set_ai("stagger")
		stagger_for = 1500
		move = {}
		tele.clear()
		warn.visible = false
	Sfx.play("roar")
	Shake.add(5.0, 0.6)
	FX.ring(fx_layer, position, Pal.MAGENTA, 90 * S, 600)
	FX.burst(fx_layer, position + Vector2(0, -30) * S, Pal.MAGENTA, 24, 160)
	var texts: Array = kit.get("phaseText", [])
	phase_changed.emit(phase, str(texts[phase - 1]) if phase - 1 < texts.size() else "")

# ---------- move choice ----------
func move_options(dist: float) -> Array:
	var out := []
	dist /= S
	for id in def["moves"]:
		var k: Dictionary = kit["moves"][id]
		if int(k.get("phase", 0)) > phase or float(cds.get(id, 0)) > 0:
			continue
		if dist < float(k.get("min", 0)) or dist > float(k.get("max", 9999)):
			continue
		var w := float(k.get("w", 2))
		if enraged:
			w *= float(k.get("rageW", 1))
		out.append([def["moves"][id], w])
	return out

func _boost() -> int:
	return int(def.get("kitBoost", {}).get("n", 0))

func on_telegraph_start(mv: Dictionary, h: Hunter) -> void:
	var k := km(mv)
	marks.clear()
	match str(k["kind"]):
		"marks":
			var n := int(k.get("n", 3)) + (int(k.get("nRage", 0)) if enraged else 0) + _boost()
			var sp: Array = k.get("spread", [36, 80])
			marks.append(h.position)
			for i in range(1, n):
				var a := rng.next() * TAU
				var r := (float(sp[0]) + rng.next() * (float(sp[1]) - float(sp[0]))) * S
				marks.append(h.position + Vector2(cos(a) * r, sin(a) * r * 0.7))
		"blink":
			var d := h.position - position
			var dir := d.normalized() if d.length() > 1 else Vector2(1, 0)
			var dist := float(k.get("dist", 50)) * S
			blink_to = h.position + dir * dist
			if world != null and (world.is_solid_at(blink_to) or not world.line_clear(h.position, blink_to)):
				var side := Vector2(-dir.y, dir.x)
				blink_to = h.position + side * dist
				if world.is_solid_at(blink_to) or not world.line_clear(h.position, blink_to):
					blink_to = h.position - side * dist
					if world.is_solid_at(blink_to) or not world.line_clear(h.position, blink_to):
						blink_to = position
		"trail":
			trail_pts.clear()
			trail_done.clear()

func _track(k: Dictionary, kk: float, h: Hunter, rate := 0.04) -> void:
	if kk < float(k.get("track", 0.7)):
		aim += clampf(wrapf((h.position - position).angle() - aim, -PI, PI), -rate, rate)

func _muzzle() -> Vector2:
	var m: Array = kit.get("muzzle", [30, -30])
	return position + Vector2(float(m[0]) * facing, float(m[1])) * S - Vector2(0, lift)

func draw_telegraph(mv: Dictionary, kk: float, h: Hunter) -> void:
	var k := km(mv)
	tele.clear()
	_wind_up(k, kk)
	match str(k["kind"]):
		"wedge":
			if kk < 0.6:
				aim = (h.position - position).angle()
			wedge_telegraph(position, float(k["r"]) * S, float(k.get("half", 0.6)), kk)
		"ring":
			var R := float(k["r"]) * S
			tele.add(["ellipse", position, R * kk, R * 0.55 * kk, Color(Pal.RED, 0.08 + 0.2 * kk), 1.0, true])
			tele.add(["ellipse", position, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
			if bool(k.get("jump", true)):
				lift = hover * S + 10 * S * sin(kk * PI / 2)
		"charge":
			_track(k, kk, h, 0.035)
			var e := position + Vector2(cos(aim), sin(aim)) * _charge_len(k)
			tele.add(["line", position, e, Color(Pal.RED, 0.1 + 0.15 * kk), float(k.get("width", 20)) * 2 * S])
			tele.add(["line", position, e, Color(Pal.AMBER, 0.9) if kk < float(k.get("track", 0.7)) else Color(1, 1, 1, 0.9), 1.5])
		"marks":
			var R := float(k.get("r", 20)) * S
			for p in marks:
				tele.add(["ellipse", p, R * kk, R * 0.55 * kk, Color(Pal.RED, 0.08 + 0.22 * kk), 1.0, true])
				tele.add(["ellipse", p, R, R * 0.55, Color(Pal.AMBER, 0.9), 1.0])
		"beam":
			_track(k, kk, h, 0.03)
			var s := _muzzle()
			var e := s + Vector2(cos(aim), sin(aim)) * float(k.get("len", 260)) * S
			tele.add(["line", s, e, Color(Pal.RED, 0.08 + 0.18 * kk), float(k.get("width", 12)) * S])
			tele.add(["line", s, e, Color(Pal.AMBER, 0.9) if kk < float(k.get("track", 0.7)) else Color(1, 1, 1, 0.95), 1.5])
		"pull":
			var R := float(k.get("reach", 200)) * S
			var hit := float(k.get("hit", 60)) * S
			tele.add(["ellipse", position, R, R * 0.55, Color(Pal.CYAN, 0.35), 1.0])
			var w := R * (1.0 - fmod(kk * 2.0, 1.0))
			tele.add(["ellipse", position, w, w * 0.55, Color(Pal.CYAN, 0.6), 1.5])
			tele.add(["ellipse", position, hit, hit * 0.55, Color(Pal.RED, 0.1 + 0.2 * kk), 1.0, true])
			tele.add(["ellipse", position, hit, hit * 0.55, Color(Pal.AMBER, 0.9), 1.0])
		"nova":
			var R := float(k["r"]) * S
			tele.add(["ellipse", position, R, R * 0.55, Color(Pal.MAGENTA, 0.5 + 0.4 * kk), 1.5])
			tele.add(["ellipse", position, R * 0.2 * kk, R * 0.11 * kk, Color(Pal.MAGENTA, 0.35), 1.0, true])
		"blink":
			var R := float(k.get("r", 60)) * S
			tele.add(["ellipse", blink_to, R * 0.6, R * 0.33, Color(Pal.MAGENTA, 0.2 + 0.4 * kk), 1.0, true])
			tele.add(["ellipse", blink_to, R, R * 0.55, Color(Pal.AMBER, 0.8), 1.0])
			sizer.modulate.a = 1.0 - 0.75 * kk
		"volley":
			if kk < 0.7:
				aim = (h.position - position).angle()
			var n := int(k.get("n", 3)) + _boost()
			var spread := float(k.get("spread", 0.5))
			var s := _muzzle()
			for i in n:
				var a := aim + (0.0 if n == 1 else spread * (float(i) / (n - 1) - 0.5) * 2.0)
				tele.add(["line", s, s + Vector2(cos(a), sin(a)) * 70 * S * kk, Color(Pal.AMBER, 0.7), 1.0])
		"homing":
			tele.add(["ellipse", _muzzle(), 10 * S * kk, 6 * S * kk, Color(k.get("color", "#ff4fd8"), 0.6), 1.0, true])
		"trail":
			if kk < 0.6:
				aim = (h.position - position).angle()
			var n := int(k.get("n", 6))
			var L := float(k.get("len", 240)) * S
			var R := float(k.get("r", 18)) * S
			for i in n:
				var p := position + Vector2(cos(aim), sin(aim)) * (L * (i + 1) / n)
				tele.add(["ellipse", p, R, R * 0.55, Color(Pal.RED, 0.06 + 0.16 * kk), 1.0, true])
				tele.add(["ellipse", p, R, R * 0.55, Color(Pal.AMBER, 0.7), 1.0])

func _wind_up(k: Dictionary, kk: float) -> void:
	var pid := str(k.get("part", ""))
	if pid == "" or not part_imgs.has(pid) or state["parts"].get(pid, {}).get("broken", false):
		return
	var sp: Sprite2D = part_imgs[pid]
	sp.scale = Vector2.ONE * (1.0 + 0.2 * kk)
	sp.self_modulate = Color(1 + kk, 1 + kk * 0.6, 1 + kk * 0.3)

func _charge_len(k: Dictionary) -> float:
	return float(k.get("len", 220)) * S * (1.2 if enraged else 1.0)

func on_active_start(mv: Dictionary, h: Hunter) -> void:
	var k := km(mv)
	cds[mv["id"]] = float(k.get("cd", 0))
	pull_fired = false
	match str(k["kind"]):
		"wedge": Sfx.play("slash")
		"ring":
			lift = hover * S
			Sfx.play("break")
			Shake.add(4.0, 0.3)
			FX.ring(fx_layer, position, Pal.AMBER, float(k["r"]) * S, 320)
		"charge": Sfx.play("roar")
		"marks":
			Sfx.play("pulse")
			var from := _muzzle()
			var col := Color(k.get("color", "#ffb03b"))
			for p in marks:
				var img := Art.glow_sprite(col, 0.35 * sqrt(S), 0.9)
				img.position = from
				fx_layer.add_child(img)
				lobs.append({"img": img, "from": from, "to": p, "ms": 0.0, "k": k, "dmg": float(mv["damage"])})
			marks.clear()
		"beam":
			Sfx.play("pulse")
			Shake.add(2.0, 0.2)
		"pull": Sfx.play("pulse")
		"nova":
			nova_r = 0.0
			nova_hit = false
			Sfx.play("roar")
		"blink":
			FX.burst(fx_layer, position + Vector2(0, -20) * S, Pal.MAGENTA, 14, 120)
			if blink_to != Vector2.INF:
				position = blink_to
			sizer.modulate.a = 1.0
			face_to(h.position.x - position.x)
			aim = (h.position - position).angle()
			FX.burst(fx_layer, position + Vector2(0, -20) * S, Pal.MAGENTA, 14, 120)
			Sfx.play("slash")
		"volley":
			Sfx.play("pulse")
			var n := int(k.get("n", 3)) + _boost()
			var spread := float(k.get("spread", 0.5))
			for i in n:
				var a := aim + (0.0 if n == 1 else spread * (float(i) / (n - 1) - 0.5) * 2.0)
				_spawn_bolt(k, float(mv["damage"]), Vector2(cos(a), sin(a)) * float(k.get("speed", 200)) * sqrt(S), false)
		"homing":
			Sfx.play("pulse")
			var n := int(k.get("n", 3)) + (int(k.get("nRage", 0)) if enraged else 0) + _boost()
			for i in n:
				var a := aim + (float(i) - (n - 1) / 2.0) * 0.6
				_spawn_bolt(k, float(mv["damage"]), Vector2(cos(a), sin(a)) * float(k.get("speed", 90)) * sqrt(S), true)
		"trail":
			Sfx.play("break")
			var n := int(k.get("n", 6))
			var L := float(k.get("len", 240)) * S
			for i in n:
				trail_pts.append(position + Vector2(cos(aim), sin(aim)) * (L * (i + 1) / n))
				trail_done.append(false)

func _spawn_bolt(k: Dictionary, dmg: float, v: Vector2, homing: bool) -> void:
	var img := Art.glow_sprite(Color(k.get("color", "#ff4fd8")), float(k.get("size", 0.3)) * sqrt(S), 0.95)
	var from := _muzzle()
	img.position = from
	fx_layer.add_child(img)
	bolts.append({"img": img, "p": from, "v": v, "k": k, "dmg": dmg, "homing": homing,
		"life": float(k.get("life", 2400 if not homing else 4200))})

## A move's hit on the hunter: once per move, plus its status.
func _strike(h: Hunter, mv: Dictionary) -> void:
	if hit_done:
		return
	var before := h.hp
	strike(h, float(mv["damage"]))
	if h.hp < before:
		_status(h, km(mv))

func _status(h: Hunter, k: Dictionary) -> void:
	var st: Array = k.get("status", [])
	if st.is_empty():
		return
	var ms := float(st[1])
	match str(st[0]):
		"stun": h.stun(ms)
		"burn": h.ignite(ms)
		"corrode": h.corrode(ms)
		"spore": h.spore(ms)

func active_step(mv: Dictionary, kk: float, h: Hunter, ms: float) -> Dictionary:
	var k := km(mv)
	match str(k["kind"]):
		"wedge", "blink":
			if kk > 0.3 and in_wedge(h, position, float(k.get("r", 60)) * S, float(k.get("half", 0.6))):
				_strike(h, mv)
			return {"v": Vector2(cos(aim), sin(aim)) * float(k.get("lunge", 50)) * sqrt(S) * (1 - kk), "walking": false}
		"ring":
			if in_ground_circle(h.position, position, float(k["r"]) * S):
				_strike(h, mv)
		"charge":
			if bool(k.get("daze", false)) and kk > 0.12 and _hit_wall():
				Sfx.play("break")
				Shake.add(6.0, 0.45)
				FX.burst(fx_layer, position + Vector2(cos(aim) * 30, -16) * S, Color("#c8ccd8"), 22, 150)
				tele.clear()
				on_active_end(mv)
				move = {}
				_set_ai("stagger")
				stagger_for = float(k.get("dazeMs", 1800))
				return still()
			if h.position.distance_to(position) < (float(k.get("width", 20)) + 14) * S:
				_strike(h, mv)
			if int(ai_ms / 60) % 2 == 0:
				FX.burst(fx_layer, position - Vector2(cos(aim) * 24 * S, 2), Color(k.get("dust", "#7a6050")), 2, 40)
			var v := _charge_len(k) / (float(mv["activeMs"]) / 1000.0)
			return {"v": Vector2(cos(aim), sin(aim)) * v, "walking": true}
		"beam":
			var s := _muzzle()
			var e := s + Vector2(cos(aim), sin(aim)) * float(k.get("len", 260)) * S
			tele.clear()
			var w := float(k.get("width", 12)) * S
			tele.add(["line", s, e, Color(k.get("color", "#7ff8ea"), 0.5), w * (1.0 - 0.5 * kk)])
			tele.add(["line", s, e, Color(1, 1, 1, 0.9), maxf(1.5, w * 0.3)])
			if seg_dist(h.position + Vector2(0, -10), s, e) < w * 0.5 + 6:
				_strike(h, mv)
		"pull":
			var d := h.position - position
			var reach := float(k.get("reach", 200)) * S
			if kk < 0.8 and d.length() < reach and d.length() > 8 and h.state != "down":
				var f := float(k.get("pull", 80)) * sqrt(S) * ms / 1000.0 * (0.35 if h.is_dodging else 1.0) * (0.5 if h.stats.get("pullResist", false) else 1.0)
				h.move_and_collide(-d.normalized() * f)
				if int(ai_ms / 90) % 2 == 0:
					FX.burst(fx_layer, h.position + Vector2(0, -12), Pal.CYAN, 1, 30)
			if kk >= 0.8 and not pull_fired:
				pull_fired = true
				Shake.add(4.0, 0.3)
				FX.ring(fx_layer, position, Pal.CYAN, float(k.get("hit", 60)) * S, 300)
				Sfx.play("break")
			if pull_fired and in_ground_circle(h.position, position, float(k.get("hit", 60)) * S):
				_strike(h, mv)
		"nova":
			var R := float(k["r"]) * S
			nova_r = kk * R
			var band := float(k.get("band", 16)) * S
			tele.clear()
			tele.add(["ellipse", position, nova_r, nova_r * 0.55, Color(Pal.MAGENTA, 0.85), maxf(2.0, band * 0.5)])
			var dd := Vector2(h.position.x - position.x, (h.position.y - position.y) / 0.55).length()
			if absf(dd - nova_r) < band:
				_strike(h, mv)
		"trail":
			var n := trail_pts.size()
			for i in n:
				if trail_done[i] or kk < float(i) / n:
					continue
				trail_done[i] = true
				var p: Vector2 = trail_pts[i]
				FX.burst(fx_layer, p - Vector2(0, 4), Color(k.get("color", "#ffb03b")), 8, 90)
				FX.ring(fx_layer, p, Pal.AMBER, float(k.get("r", 18)) * S, 220)
				if in_ground_circle(h.position, p, float(k.get("r", 18)) * S):
					_strike(h, mv)
	return still()

func _hit_wall() -> bool:
	for i in get_slide_collision_count():
		var c := get_slide_collision(i).get_collider()
		if not (c is Hunter):
			return true
	return false

func on_active_end(mv: Dictionary) -> void:
	if mv.is_empty():
		return
	var k: Dictionary = kit["moves"].get(mv.get("id", ""), {})
	match str(k.get("kind", "")):
		"ring": lift = hover * S
		"nova": nova_r = -1.0
		"blink":
			sizer.modulate.a = 1.0
			blink_to = Vector2.INF
		"trail":
			trail_pts.clear()
			trail_done.clear()
	_relax_parts()

func _relax_parts() -> void:
	for pid in part_imgs:
		var sp: Sprite2D = part_imgs[pid]
		sp.scale = Vector2.ONE
		sp.self_modulate = Color.WHITE

func tick(ms: float, h: Hunter) -> void:
	for id in cds.keys():
		cds[id] = maxf(0, float(cds[id]) - ms)
	bob_ms += ms
	if ai == "stagger" or ai == "trapped" or ai == "retreat":
		sizer.modulate.a = 1.0
	var jumping := ai == "telegraph" and not move.is_empty() and str(km(move).get("kind", "")) == "ring"
	if not jumping:
		var want := hover * S + (sin(bob_ms / 380.0) * 3.0 * S if hover > 0 else 0.0)
		lift += (want - lift) * minf(1.0, ms * 0.01)
	_update_lobs(ms, h)
	_update_bolts(ms, h)

func _update_lobs(ms: float, h: Hunter) -> void:
	var keep := []
	for b in lobs:
		b["ms"] += ms
		var k: Dictionary = b["k"]
		var t := minf(1.0, b["ms"] / float(k.get("flight", 560)))
		b["img"].position = (b["from"] as Vector2).lerp(b["to"], t) - Vector2(0, sin(t * PI) * 54 * S)
		if t < 1:
			keep.append(b)
			continue
		b["img"].queue_free()
		var to: Vector2 = b["to"]
		var R := float(k.get("r", 20)) * S
		FX.burst(fx_layer, to - Vector2(0, 4), Color(k.get("color", "#ffb03b")), 10, 90)
		FX.ring(fx_layer, to, Pal.AMBER, R, 240)
		if in_ground_circle(h.position, to, R) and hurt_by(h, float(b["dmg"]), to):
			_status(h, k)
	lobs = keep

func _update_bolts(ms: float, h: Hunter) -> void:
	var keep := []
	for b in bolts:
		var k: Dictionary = b["k"]
		b["life"] -= ms
		if b["homing"]:
			var v: Vector2 = b["v"]
			var want: float = (h.position + Vector2(0, -12) - (b["p"] as Vector2)).angle()
			var turn := float(k.get("turn", 1.6)) * ms / 1000.0
			var ang := v.angle() + clampf(wrapf(want - v.angle(), -PI, PI), -turn, turn)
			b["v"] = Vector2(cos(ang), sin(ang)) * v.length()
		var np: Vector2 = b["p"] + b["v"] * ms / 1000.0
		var dead: bool = float(b["life"]) <= 0 or (world != null and world.is_solid_at(np))
		if not dead and np.distance_to(h.position + Vector2(0, -12)) < (float(k.get("r", 8)) * sqrt(S) + 8):
			dead = true
			if hurt_by(h, float(b["dmg"]), np):
				_status(h, k)
		if dead:
			FX.burst(fx_layer, np, Color(k.get("color", "#ff4fd8")), 6, 70)
			b["img"].queue_free()
			continue
		b["p"] = np
		b["img"].position = np
		keep.append(b)
	bolts = keep

func show_part_broken(id: String) -> void:
	var r: Dictionary = AlienState.part_def(def, id)["region"]
	FX.burst(fx_layer, position + Vector2(float(r["x"]) * facing, float(r["y"])) * S - Vector2(0, lift), Color(kit.get("blood", "#c8ccd8")), 22, 150)
	if part_imgs.has(id):
		swap_tex(part_imgs[id], "%s-%s-broken" % [art, id])
		part_imgs[id].scale = Vector2.ONE
		part_imgs[id].self_modulate = Color.WHITE
	if kit.get("armor", {}).get("part", "") == id:
		Shake.add(4.0, 0.3)

func animate(walking: bool, ms: float) -> void:
	var f := int(walk_ms / float(kit.get("stepMs", 220))) % 2 if walking else 0
	swap_tex(body_img, "%s-body-%s%d" % [art, "rage-" if enraged else "", f])
	var busy := ai == "telegraph" or ai == "active"
	var i := 0
	for pid in part_imgs:
		i += 1
		var sp: Sprite2D = part_imgs[pid]
		var home: Vector2 = part_home[pid]
		var sway := float(kit["parts"][pid].get("sway", 1.5))
		sp.position = home + Vector2(0, sin(bob_ms / 300.0 + i) * sway * (2.0 if walking else 1.0))
		if not busy and sp.scale != Vector2.ONE:
			sp.scale = sp.scale.lerp(Vector2.ONE, minf(1.0, ms * 0.01))
			sp.self_modulate = Color.WHITE

func on_park() -> void:
	lift = hover * S
	marks.clear()
	trail_pts.clear()
	trail_done.clear()
	sizer.modulate.a = 1.0
	_relax_parts()
	_clear_shots()

func on_death() -> void:
	_clear_shots()

func _clear_shots() -> void:
	for b in lobs + bolts:
		if is_instance_valid(b["img"]):
			b["img"].queue_free()
	lobs.clear()
	bolts.clear()

func _exit_tree() -> void:
	super._exit_tree()
	_clear_shots()

## For the autopilot: is the hunter in this move's danger zone, and which way is out.
func bot_threat(h: Hunter) -> Dictionary:
	var to_a := position - h.position
	var side := Vector2(-to_a.normalized().y, to_a.normalized().x)
	for b in bolts:
		if (b["p"] as Vector2).distance_to(h.position) < 70 * sqrt(S):
			var bv: Vector2 = b["v"]
			return {"in": true, "away": Vector2(-bv.normalized().y, bv.normalized().x)}
	if move.is_empty():
		return {"in": false, "away": side}
	var k := km(move)
	var kind := str(k["kind"])
	match kind:
		"wedge", "ring":
			return {"in": to_a.length() < (float(k.get("r", 60)) + 26) * S, "away": -to_a.normalized()}
		"pull":
			return {"in": to_a.length() < (float(k.get("reach", 200)) + 10) * S, "away": -to_a.normalized()}
		"nova":
			return {"in": to_a.length() < (float(k["r"]) + 10) * S and to_a.length() > 30 * S, "away": -to_a.normalized()}
		"blink":
			var off := h.position - (blink_to if blink_to != Vector2.INF else position)
			return {"in": true, "away": off.normalized() if off.length() > 1 else side}
		"marks":
			var near := Vector2.INF
			var pts: Array = marks if not marks.is_empty() else lobs.map(func(b): return b["to"])
			for m in pts:
				if (m as Vector2).distance_to(h.position) < near.distance_to(h.position):
					near = m
			if near == Vector2.INF:
				return {"in": false, "away": side}
			var off2 := h.position - near
			return {"in": off2.length() < (float(k.get("r", 20)) + 22) * S, "away": off2.normalized() if off2.length() > 1 else side}
		"charge", "beam", "trail", "volley":
			var L := float(k.get("len", 260)) * S
			var e := position + Vector2(cos(aim), sin(aim)) * L
			var near_line := seg_dist(h.position, position, e) < (float(k.get("width", k.get("r", 20))) + 30) * S
			var perp := Vector2(-sin(aim), cos(aim))
			if perp.dot(h.position - position) < 0:
				perp = -perp
			return {"in": near_line, "away": perp}
		"homing":
			return {"in": false, "away": side}
	return {"in": to_a.length() < 100 * S, "away": -to_a.normalized()}

## For the autopilot, while a move is live: run from a pull, roll through a ring or away from bolts.
func bot_active(h: Hunter) -> Dictionary:
	var to_a := position - h.position
	for b in bolts:
		var bp: Vector2 = b["p"]
		if bp.distance_to(h.position + Vector2(0, -12)) < 46 * sqrt(S):
			var bv: Vector2 = b["v"]
			return {"dodge": true, "away": Vector2(-bv.normalized().y, bv.normalized().x)}
	if ai != "active" or move.is_empty():
		return {}
	var k := km(move)
	match str(k["kind"]):
		"pull":
			if to_a.length() < (float(k.get("reach", 200)) + 30) * S:
				return {"run": true, "away": -to_a.normalized()}
		"nova":
			var dd := Vector2(h.position.x - position.x, (h.position.y - position.y) / 0.55).length()
			if nova_r < dd and dd - nova_r < float(k.get("band", 16)) * S + 26:
				return {"dodge": true, "away": to_a.normalized()}
		"trail":
			for i in trail_pts.size():
				if not trail_done[i] and (trail_pts[i] as Vector2).distance_to(h.position) < (float(k.get("r", 18)) + 16) * S:
					var perp := Vector2(-sin(aim), cos(aim))
					if perp.dot(h.position - position) < 0:
						perp = -perp
					return {"run": true, "away": perp}
	return {}
