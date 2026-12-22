class_name HuntScene
extends Node2D
## A hunt (port of scenes/HuntScene.ts): read the tracks, find and fight the target (two on a
## double threat), break its parts, survive. Hazards hit both sides, nodes can be gathered and banked
## at the beacon, traps hold a weakened target for capture, and mission modifiers bend the rules.
## Gameplay runs in fixed 60 Hz physics steps.

const ZOOM := 2.0
const TRACK_VALUE := 50

var hunt: Dictionary
var contract: Dictionary
var stats: Dictionary
var world: TileWorld
var overlay: Node2D
var hunter: Hunter
## Every target of the hunt: {a, slot, area, spot, ended, revealHandled, weakHandled}. `area` is ""
## while it follows the hunter through a door; `ended` is "", "elimination" or "capture".
var quarries: Array = []
var camera: Camera2D
## Camera lean toward an apex boss during its phase-change push-in.
var phase_lean := Vector2.ZERO
var arena_k := 1  # map enlargement for huge aliens
var stage: AreaStage
var region_id := ""
var area_id := ""
var track_done: Array = []
var transit := false
var near_seal := {}
var near_node := {}
var near_beacon := false
var hud: Hud
var tracks: Array = []
var tracking := 0
var signature_locked := false
var objective := ""
var prompt := ""
var area_name := ""
var elapsed_ms := 0.0
var ended := false
var down_handled := false
var reveal_handled := false
var tips_shown := {}
var fight_ms := 0.0
var combat_rng: Rng.Mulberry32
var hitstop_ms := 0.0
var look := Vector2.ZERO
var spawn := Vector2.ZERO
var pause_menu: Control
var debug_draw: Node2D
var bot: RefCounted  # optional autopilot (Dev)
var _pressed := {}
var _fade: ColorRect
# Capture
var licensed := false
var laid := {}  # {kind, pos, armMs, gfx}
var contain_ms := -1.0
var containing := {}
# Environment and modifiers
var env_pulses := {}
var env_seen := {}
var mods: Array = []
var rush_warned := false
var cinematic_open := false

## The target the HUD and objective follow: one still standing in this area (revealed first, then
## nearest), else the first one still standing, else the first.
func focus() -> Dictionary:
	var live := quarries.filter(func(q): return q["ended"] == "" and q["a"].alive)
	var pool := live if not live.is_empty() else quarries
	var here := pool.filter(func(q): return q["area"] == area_id and not q["a"].parked)
	if not here.is_empty():
		var best: Dictionary = here[0]
		var bd := INF
		for q in here:
			var d: float = (0.0 if q["a"].revealed else 1e6) + q["a"].position.distance_to(hunter.position if hunter else Vector2.ZERO)
			if d < bd:
				bd = d
				best = q
		return best
	return pool[0]

var alien: AlienBase:
	get: return focus()["a"] if not quarries.is_empty() else null
var q_area: String:
	get: return focus()["area"]
	set(v): focus()["area"] = v
var q_spot: Vector2:
	get: return focus()["spot"]
	set(v): focus()["spot"] = v
var targets: Array:
	get: return quarries.map(func(q): return q["a"])

## Targets on screen with the hunter and still in the fight.
func in_play() -> Array:
	return quarries.filter(func(q): return q["ended"] == "" and not q["a"].parked and q["area"] == area_id)

## Rush Order: the hunt's time limit in ms, or 0.
var time_limit_ms: float:
	get: return float(Content.modifiers["RUSH_LIMIT_MS"]) if mods.has("rush") else 0.0
## Hazards run on a faster clock, and hit harder, under Storm Grid.
var hazard_ms: float:
	get: return elapsed_ms * (float(Content.modifiers["STORM_SPEED"]) if mods.has("storm") else 1.0)
var hazard_damage: float:
	get: return float(Content.modifiers["STORM_DAMAGE"]) if mods.has("storm") else 1.0

func _ready() -> void:
	if Game.hunt.is_empty():
		Game.goto("res://scenes/hub.tscn")
		return
	hunt = Game.hunt
	if not hunt.has("difficulty"):
		hunt["difficulty"] = "normal" if Dev.active else str(Game.options.get("difficulty", "normal"))
	contract = Content.contracts_by_id[hunt["contractId"]]
	Music.play("hunt")
	stats = Game.stats()
	combat_rng = Rng.make(Rng.hash_string("%s|combat" % hunt["huntId"]))
	region_id = contract["zoneId"]
	mods = hunt.get("modifiers", []).duplicate()
	licensed = Capture.unlocked(Game.save)
	# Lean Supplies: medgels stay in the stash.
	if mods.has("lean"):
		Game.supplies["carried"] = 0
	Game.field = {}
	Game.field_result = {"banked": {}, "lost": {}}
	var sites := [[contract["targetAlienId"], contract["lairSite"], "primary"]]
	if contract.has("second"):
		sites.append([contract["second"]["alienId"], contract["second"]["lairSite"], "second"])
	# Huge aliens get a wider arena: every area is doubled when a target is 1.3x its old size or more,
	# and wide bodies get a bigger scale so they still fit through 4-tile doors.
	for st in sites:
		var tdef: Dictionary = Content.aliens[st[0]]
		var size_s := float(tdef.get("sizeScale", 1.0)) * float(hunt.get("size", {}).get("mult", 1.0))
		var kk := 2 if size_s >= 1.3 else 1
		kk = maxi(kk, ceili((float(tdef["footprint"]["w"]) * size_s + 16.0) / 64.0))
		arena_k = maxi(arena_k, clampi(kk, 1, 3))
	track_done.resize(contract["trackSites"].size())
	track_done.fill(false)
	world = TileWorld.new()
	add_child(world)
	overlay = Node2D.new()
	overlay.z_index = 50
	world.add_child(overlay)
	stage = AreaStage.new()
	stage.setup(Content.regions[region_id], arena_k, world, overlay)
	add_child(stage)
	# Single-area grounds (the training sector) start at the lair; regions start at their entrance.
	var start_area: String = Content.regions[region_id].get("startArea", contract["lairSite"]["area"])
	world.build(stage.area_map(start_area))
	hunter = Hunter.new()
	hunter.setup(stats, world, overlay)
	world.entities.add_child(hunter)
	if Iso.FIELD:
		Iso.enter(world, hunter)
	hunter.countered.connect(_on_counter)
	hunter.burned.connect(func(n): FX.damage_number(overlay, hunter.position + Vector2(0, -36), n, Pal.AMBER))
	hunter.lock_target = _lock_target
	hunter.aim_assist = func(rng: float):
		if not Touch.enabled:
			return null
		var best = null
		var bd := rng
		for r in _live_regions():
			var d := (Vector2(r["x"], r["y"]) - (hunter.position + Vector2(0, -16))).length()
			if d < bd:
				bd = d
				best = Vector2(r["x"], r["y"])
		return best
	var max_s := 1.0
	for st in sites:
		var a := _make_alien(st[0])
		var lp: Dictionary = stage.area_map(st[1]["area"])["points"][st[1]["point"]]
		var spot := Vector2(float(lp["x"]), float(lp["y"]))
		a.position = spot
		world.entities.add_child(a)
		a.size_mult = float(hunt.get("size", {}).get("mult", 1.0))
		a.setup(Difficulty.apply(Content.aliens[st[0]], hunt["difficulty"]), world, overlay, Rng.make(Rng.hash_string("%s|alien%s" % [hunt["huntId"], "2" if st[2] == "second" else ""])))
		a.set_sight({"revealCloak": stats["revealCloak"], "revealDecoys": stats["revealDecoys"]})
		if mods.has("frenzy"):
			a.power["speed"] = float(a.power["speed"]) * float(Content.modifiers["FRENZY_SPEED"])
			a.power["damage"] = float(a.power["damage"]) * float(Content.modifiers["FRENZY_DAMAGE"])
		var q := {"a": a, "slot": st[2], "area": st[1]["area"], "spot": spot, "ended": "", "revealHandled": false, "weakHandled": false}
		quarries.append(q)
		_wire(q)
		max_s = maxf(max_s, a.S)
	camera = Camera2D.new()
	# Pull the camera back for bigger aliens so the whole body and its telegraphs stay on screen.
	var z := ZOOM / (1.0 + (max_s - 1.0) * 0.55)
	base_zoom = Vector2(z, z)
	camera.zoom = base_zoom
	add_child(camera)
	_load_area(start_area)
	camera.make_current()
	tracking = int(Research.research_of(Game.save, Content.species_key(quarries[0]["a"].def))["intel"])
	objective = _tracking_objective()
	debug_draw = Node2D.new()
	debug_draw.z_index = 80
	debug_draw.draw.connect(_draw_debug)
	world.add_child(debug_draw)
	add_child(Rain.new())
	Mood.attach(self, hunter)
	hud = Hud.new(self)
	add_child(hud)
	_fade = ColorRect.new()
	_fade.color = Pal.VOID
	_fade.size = Vector2(UI.W, UI.H)
	_fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var fl := CanvasLayer.new()
	fl.layer = 20
	fl.add_child(_fade)
	add_child(fl)
	create_tween().tween_property(_fade, "modulate:a", 0.0, 0.5)
	Shake.enabled = Game.options["screenShake"]
	var mod_names := mods.map(func(m): return Content.modifiers["MODIFIERS"][m]["name"])
	get_tree().create_timer(0.7).timeout.connect(func():
		hud.banner("%s: %s" % [contract["id"], contract["title"].to_upper()],
			contract["intro"] + ((" Modifiers: %s." % ", ".join(mod_names)) if not mod_names.is_empty() else ""), Pal.CYAN))
	get_tree().create_timer(3.6).timeout.connect(func():
		_tip("move", "Drag your left thumb to move. Walk to the glowing tracks and tap USE to inspect them." if Touch.device == "touch" else "Move with %s. Walk to the glowing tracks and press %s to inspect them." % [UI.move_keys(), UI.key_for("interact")]))
	Dev.on_hunt_ready(self)

## Banners and objective updates for one target's breaks, retreats and rage.
func _wire(q: Dictionary) -> void:
	var a: AlienBase = q["a"]
	var nm: String = a.def["species"]
	a.part_broken.connect(func(id): _on_break(a, id))
	a.enraged_now.connect(func(): hud.banner("%s ENRAGED" % nm.to_upper(), a.def["enrageText"], Pal.MAGENTA))
	if a is KitAlien:
		(a as KitAlien).phase_changed.connect(func(n, text):
			hud.banner("%s // PHASE %d" % [nm.to_upper(), n + 1], text, Pal.MAGENTA)
			_phase_push(a))
	a.retreated.connect(func():
		objective = "Pursue the %s" % nm
		hud.banner("TARGET RETREATING", "The %s is breaking off to cover. Follow it." % nm, Pal.AMBER))
	a.returned.connect(func():
		objective = _goal()
		hud.banner("TARGET RE-ENGAGING", "The %s is back, and it is still wounded." % nm, Pal.MAGENTA))

func _make_alien(id: String) -> AlienBase:
	var def: Dictionary = Content.aliens[id]
	if def.has("kit"):
		return KitAlien.new()
	match Content.species_key(def):
		"hexstalker": return Hexstalker.new()
		"rifthound": return Rifthound.new()
		"glasswraith": return Glasswraith.new()
		"voltshrike": return Voltshrike.new()
		"mirebelcher": return Mirebelcher.new()
		"sporemother": return Sporemother.new()
		"guttermaw": return Guttermaw.new()
		"ironmaw": return Ironmaw.new()
		"ashcrawler": return Ashcrawler.new()
	push_warning("No port yet for %s; using the Hexstalker body" % id)
	return Hexstalker.new()

## Builds an area of the region and puts the hunter in it, at an exit's far side or the spawn.
## Hunt state (targets, tracks, timer) carries over. A laid trap is lost.
func _load_area(id: String, via_exit := "") -> void:
	for t in tracks:
		if is_instance_valid(t["img"]):
			t["img"].queue_free()
		if is_instance_valid(t["glow"]):
			t["glow"].queue_free()
	tracks.clear()
	_clear_trap()
	contain_ms = -1
	containing = {}
	var at := stage.load_area(id, via_exit)
	area_id = id
	area_name = stage.area_name()
	hunter.position = at
	hunter.snap_drawn()
	hunter.velocity = Vector2.ZERO
	spawn = Vector2(float(stage.map["spawn"]["x"]), float(stage.map["spawn"]["y"]))
	for i in contract["trackSites"].size():
		var site: Dictionary = contract["trackSites"][i]
		if site["area"] != id:
			continue
		var tp: Dictionary = stage.map["points"][site["point"]]
		_add_track(i, Vector2(float(tp["x"]), float(tp["y"])), contract["tracks"][i])
		if track_done[i]:
			tracks[-1]["done"] = true
			tracks[-1]["glow"].queue_free()
			tracks[-1]["img"].modulate.a = 0.5
	_set_retreat_points()
	for q in quarries:
		var a: AlienBase = q["a"]
		if q["area"] == id:
			if a.parked and q["ended"] == "":
				a.unpark(q["spot"])
		elif not a.parked:
			a.park()
	camera.limit_left = 0
	camera.limit_top = 0
	camera.limit_right = int(world.pixel_size().x)
	camera.limit_bottom = int(world.pixel_size().y)
	camera.position = hunter.position
	if Iso.active:
		world.iso_blocks()
		Iso.limit_camera(camera, world)
		camera.position = world.to_global(hunter.position)
	camera.reset_smoothing()

## Targets flee through exits where there are any, otherwise to cover points.
func _set_retreat_points() -> void:
	var pts := []
	var exits := stage.open_exits()
	if not exits.is_empty():
		for e in exits:
			pts.append(AreaStage.entry_of(e))
	else:
		for kk in stage.map["points"]:
			if String(kk).begins_with("retreat"):
				var rp: Dictionary = stage.map["points"][kk]
				pts.append(Vector2(float(rp["x"]), float(rp["y"])))
	for q in quarries:
		q["a"].retreat_points = pts.duplicate()

## Walks the hunter through an exit. A target that is fighting them follows a moment later.
func _take_exit(e: Dictionary) -> void:
	if transit or ended:
		return
	transit = true
	var follows := in_play().filter(func(q): return q["a"].alive and AlienBase.ENGAGED.has(q["a"].ai))
	var tw := create_tween()
	tw.tween_property(_fade, "modulate:a", 1.0, 0.2)
	tw.tween_callback(func():
		for q in follows:
			q["a"].park()
			q["area"] = ""
		_load_area(e["to"], e["toExit"])
		transit = false
		var dest: String = e["to"]
		var door := Vector2.ZERO
		for x in stage.map["exits"]:
			if x["id"] == e["toExit"]:
				door = AreaStage.entry_of(x)
		for i in follows.size():
			var q: Dictionary = follows[i]
			get_tree().create_timer(1.4 + i * 0.7).timeout.connect(func():
				if ended or q["area"] != "":
					return
				q["area"] = dest
				# A second follower comes through a little to the side.
				q["spot"] = door + Vector2(i * 24, i * 12) * arena_k
				if area_id == dest:
					q["a"].unpark(q["spot"])
					hud.banner("IT FOLLOWED YOU", "The %s came through after you." % q["a"].def["species"], Pal.MAGENTA)))
	tw.tween_property(_fade, "modulate:a", 0.0, 0.26)

## A retreating target that reaches an exit leaves for the next area and rests there.
func _check_flight() -> void:
	for q in in_play():
		var a: AlienBase = q["a"]
		if a.ai != "rest":
			continue
		for e in stage.open_exits():
			if AreaStage.entry_of(e).distance_to(a.position) < 30 + a.footprint().x * 0.5:
				q["area"] = e["to"]
				q["spot"] = stage.den_of(q["area"])
				a.park()
				var dest := stage.area_name(q["area"])
				objective = "Pursue the %s into %s" % [a.def["species"], dest]
				hud.banner("TARGET FLED", "It went through to %s. Follow it." % dest, Pal.AMBER)
				break

func _add_track(i: int, p: Vector2, text: String) -> void:
	var s := Sprite2D.new()
	s.texture = Art.tex("tracks")
	s.position = p
	world.ground_fx.add_child(s)
	var g := Art.glow_sprite(Pal.LIME, 0.9, 0.5)
	g.position = p
	world.ground_fx.add_child(g)
	g.create_tween().set_loops().tween_property(g, "modulate:a", 0.15, 0.6).from(0.55)
	tracks.append({"i": i, "pos": p, "text": text, "done": false, "img": s, "glow": g})

func revealed_any() -> bool:
	return quarries.any(func(q): return q["a"].revealed)

func medgels_left() -> int:
	return int(Game.supplies["carried"]) - int(Game.supplies["used"])

func _use_medgel() -> bool:
	if medgels_left() <= 0 or hunter.hp >= int(stats["maxHp"]):
		Sfx.play("denied")
		return false
	Game.supplies["used"] = int(Game.supplies["used"]) + 1
	return true

## Traps not yet laid this hunt, per kind, and in all.
func traps_left_by_kind() -> Dictionary:
	var out := {}
	for k in Content.capture["TRAP_KINDS"]:
		out[k] = int(Game.supplies["traps"].get(k, 0)) - int(Game.supplies["trapsUsed"].get(k, 0))
	return out

func traps_left() -> int:
	var n := 0
	var t := traps_left_by_kind()
	for k in t:
		n += t[k]
	return n

## Whether capture is open on this hunt (the HUD marks the threshold on the target bar).
var capture_open: bool:
	get: return licensed and Capture.contract_allows(contract) and quarries.any(func(q): return not q["a"].def.get("captureTraps", []).is_empty())

func _tracking_objective() -> String:
	if contract.get("tutorialTracks", false):
		return "Read the tracks. Tracking %d%%" % tracking
	var names := " and the ".join(quarries.map(func(q): return q["a"].def["species"]))
	return "Find the %s. Tracking %d%% (tracks optional)" % [names, tracking]

## The contract's objective, naming capture when it is open on this hunt.
func _goal() -> String:
	var left := quarries.filter(func(q): return q["ended"] == "")
	var o: String = contract["objective"]
	if quarries.size() > 1 and left.size() == 1:
		o = "Eliminate the %s" % left[0]["a"].def["species"]
	if capture_open and o.begins_with("Eliminate the "):
		o = "Eliminate or capture the " + o.substr(14)
	return o

func _tip(id: String, msg: String) -> void:
	if tips_shown.has(id) or ended or not Game.options["tips"] or int(Game.save["clears"].get(contract["id"], 0)) >= 2:
		return
	tips_shown[id] = true
	hud.tip(msg)

func _inspect(t: Dictionary) -> void:
	t["done"] = true
	track_done[t["i"]] = true
	Hunt.register_clue(hunt, t["i"])
	tracking = mini(100, tracking + TRACK_VALUE)
	Sfx.play("inspect")
	FX.ring(overlay, t["pos"], Pal.LIME, 30, 600)
	t["glow"].queue_free()
	t["img"].modulate.a = 0.5
	if tracking < 100 or signature_locked:
		objective = _tracking_objective()
		hud.banner("TRACKS LOGGED", t["text"], Pal.LIME)
	else:
		signature_locked = true
		var first: Dictionary = quarries[0]
		var sp: String = first["a"].def["species"]
		if contract.get("tutorialTracks", false):
			objective = _goal()
		elif first["area"] == area_id:
			objective = "Signature locked. The %s's lair is on your map." % sp
		else:
			objective = "Signature locked. The %s is denning in %s." % [sp, stage.area_name(first["area"])]
		hud.banner("SIGNATURE LOCKED", t["text"], Pal.LIME)
		if contract.get("tutorialTracks", false):
			get_tree().create_timer(1.2).timeout.connect(_reveal_alien)

## It was stalking the hunter all along: it drops in nearby, off to one side.
func _reveal_alien() -> void:
	var a: AlienBase = quarries[0]["a"]
	if a.revealed:
		return
	var side := 1.0 if hunter.position.x < world.pixel_size().x / 2 else -1.0
	var at := hunter.position + Vector2(side * 110, -6)
	if world.is_solid_at(at):
		at = hunter.position + Vector2(-side * 110, -6)
	a.position = at
	a.reveal()

func _live_regions() -> Array:
	var out := []
	for q in in_play():
		if q["a"].alive and q["a"].revealed:
			out.append_array(q["a"].regions())
	return out

func _lock_target(rng: float):
	var face := atan2(hunter.fy, hunter.fx)
	var best = null
	var best_a := 0.7
	for r in _live_regions():
		var d := Vector2(r["x"], r["y"]) - (hunter.position + Vector2(0, -16))
		if d.length() > rng:
			continue
		var da := absf(wrapf(d.angle() - face, -PI, PI))
		if da < best_a:
			best_a = da
			best = Vector2(r["x"], r["y"])
	return best

func _on_counter(label: String) -> void:
	FX.ring(overlay, hunter.position + Vector2(0, -16), Pal.CYAN, 22, 260)
	FX.burst(overlay, hunter.position + Vector2(hunter.fx * 10, -18), Pal.CYAN, 12, 120)
	hitstop_ms = 90
	FX.float_text(overlay, hunter.position + Vector2(0, -44), label, Pal.CYAN)

func _on_break(a: AlienBase, part_id: String) -> void:
	var first := Hunt.register_part_break(hunt, part_id)
	var p := AlienState.part_def(a.def, part_id)
	var verb := "SEVERED" if p["breakKind"] == "partSever" else "BROKEN"
	var disabled: Array = p.get("onBreakDisableMoves", [])
	var sub := "Reward opportunity earned." if first else ""
	if not disabled.is_empty():
		var names := []
		for m in disabled:
			names.append(a.def["moves"][m]["name"])
		sub = "%s %s is gone." % [sub, " and ".join(names)]
	hud.banner("%s %s" % [p["name"].to_upper(), verb], sub.strip_edges(), Pal.AMBER)
	hitstop_ms = 160
	# The break lands: a ring and burst on the part, a hard shake, rumble, a white flash and a beat
	# of slow motion (skipped under Reduce Motion / Fewer Flashes and for the autopilot).
	var pos := a.position + Vector2(0, -a.footprint().y * 0.6)
	for r in a.regions():
		if r["id"] == part_id:
			pos = Vector2(r["x"], r["y"])
	FX.ring(overlay, pos, Pal.AMBER, 46 * a.S, 650)
	FX.burst(overlay, pos, Pal.AMBER, 26, 190)
	Feel.sparks(overlay, pos, Vector2.UP, Color.WHITE, 14, 34.0 * sqrt(a.S))
	Shake.add(4.2, 0.35)
	Feel.rumble(0.6, 0.9, 0.3)
	_flash(Color.WHITE, 0.25)
	if not Dev.active and not Game.options.get("reduceMotion", false):
		Engine.time_scale = 0.35
		get_tree().create_timer(0.3, true, false, true).timeout.connect(func(): Engine.time_scale = 1.0)

# --- Capture ---

## A held target next to the hunter that can be contained now, or {}.
func _containable() -> Dictionary:
	if ended:
		return {}
	for q in in_play():
		var a: AlienBase = q["a"]
		if a.position.distance_to(hunter.position) > float(Content.capture["CONTAIN_RANGE"]) + a.footprint().x * 0.5:
			continue
		if Capture.can_contain(a.hp_frac, a.trapped, Capture.contract_allows(contract), licensed):
			return q
	return {}

func _lay_trap() -> void:
	var def: Dictionary = alien.def
	if not licensed:
		Sfx.play("denied")
		hud.tip(Content.capture["CAPTURE_LOCKED_TEXT"])
		return
	if not laid.is_empty():
		Sfx.play("denied")
		hud.tip("One trap at a time. Lure the target onto the one you laid.")
		return
	var kind := Capture.pick_trap(traps_left_by_kind(), def)
	if kind == "":
		Sfx.play("denied")
		var need := " or ".join(def.get("captureTraps", []).map(func(k): return Content.capture["TRAPS"][k]["name"]))
		hud.tip("No traps left. Buy or craft them before the next hunt." if traps_left() == 0 else "Your traps cannot hold a %s. It needs a %s." % [def["species"], need])
		return
	Game.supplies["trapsUsed"][kind] = int(Game.supplies["trapsUsed"].get(kind, 0)) + 1
	var g := Node2D.new()
	world.ground_fx.add_child(g)
	laid = {"kind": kind, "pos": hunter.position, "armMs": float(Content.capture["TRAP_ARM_MS"]), "gfx": g}
	var col := Color(Content.capture["TRAPS"][kind]["color"])
	var R := float(Content.capture["TRAP_RADIUS"]) * arena_k
	g.position = hunter.position
	g.draw.connect(func():
		var armed: bool = not laid.is_empty() and laid["armMs"] <= 0
		var pulse := 0.55 + 0.35 * sin(elapsed_ms / 160.0) if armed else 0.3
		FX.ellipse(g, Vector2.ZERO, 9, 4, Color("#1a1830", 0.9), 1.0, true)
		FX.ellipse(g, Vector2.ZERO, R, R * 0.45, Color(col, pulse), 2.0, false)
		g.draw_rect(Rect2(-2, -2, 4, 4), Color(col, 1.0 if armed else 0.4)))
	Sfx.play("inspect")

func _clear_trap() -> void:
	if not laid.is_empty() and is_instance_valid(laid["gfx"]):
		laid["gfx"].queue_free()
	laid = {}

## Arms the laid trap and springs it when a target steps into it.
func _update_trap(dt: float) -> void:
	if laid.is_empty():
		return
	laid["armMs"] -= dt * 1000
	laid["gfx"].queue_redraw()
	if laid["armMs"] > 0:
		return
	var t: Dictionary = laid
	var R := float(Content.capture["TRAP_RADIUS"]) * arena_k
	var hit: AlienBase = null
	for q in in_play():
		var x: AlienBase = q["a"]
		if x.alive and AlienBase.TRAPPABLE_AI.has(x.ai):
			var d: Vector2 = x.position - t["pos"]
			if Vector2(d.x, d.y * 1.6).length() <= R + x.footprint().x / 2:
				hit = x
				break
	if hit == null:
		return
	var before := int(hunt.get("trapsSprung", 0))
	var hold := Capture.hold_ms(t["kind"], hit.def, before)
	var col := Color(Content.capture["TRAPS"][t["kind"]]["color"])
	_clear_trap()
	hunt["trapsSprung"] = before + 1
	if hold <= 0 or not hit.trap(hold):
		Sfx.play("denied")
		FX.burst(overlay, t["pos"] + Vector2(0, -8), col, 10, 90)
		hud.banner("IT TORE FREE", "The %s has learned your traps. It will not be held again this hunt." % hit.def["species"], Pal.AMBER)
		return
	FX.ring(overlay, t["pos"] + Vector2(0, -8), col, 34 * hit.S, 500)
	var weak := Capture.threshold_met(hit.hp_frac)
	hud.banner("TARGET TRAPPED", ("Held for %.1f s. Get close and contain it now." % (hold / 1000.0)) if weak
		else ("Held for %.1f s. It must be at 25%% health or less to capture. Hit it while it cannot move." % (hold / 1000.0)), Pal.CYAN)

func _update_containment(dt: float) -> void:
	if contain_ms < 0:
		return
	var now := _containable()
	if containing.is_empty() or now != containing or hunter.state == "hurt" or hunter.state == "down":
		contain_ms = -1
		containing = {}
		Sfx.play("denied")
		hud.tip("Containment broken. Stay next to the held target until it is done.")
		return
	contain_ms += dt * 1000
	if contain_ms >= float(Content.capture["CONTAIN_MS"]):
		_captured()

## Contained alive: the capture pool pays instead of the elimination carve.
func _captured() -> void:
	var q := containing
	if ended or q.is_empty():
		return
	contain_ms = -1
	containing = {}
	q["a"].capture()
	_quarry_down(q, "capture")

# --- Hazards against the targets ---

func _hazard_hit(q: Dictionary) -> void:
	var a: AlienBase = q["a"]
	if not a.alive or not a.revealed:
		return
	var z := stage.live_hazard_at(hazard_ms, a.position)
	if z.is_empty():
		return
	var key := "%s|%s|%s|%d" % [q["slot"], area_id, z["id"], AreaStage.hazard_pulse(z, hazard_ms)]
	if env_pulses.has(key):
		return
	env_pulses[key] = true
	var envc: Dictionary = Content.environment
	var el: String = envc["HAZARD_ELEMENT"][z["kind"]]
	if not hunt.has("env"):
		hunt["env"] = {"arc": 0, "thermal": 0, "damage": 0, "stuns": 0}
	var env: Dictionary = hunt["env"]
	var r := float(a.def.get("elements", {}).get(el, 1))
	var dmg := 0
	var stun := 0
	var scald := 0
	if r != 0:
		dmg = Rng.jsround(float(z["damage"]) * hazard_damage * float(envc["ENV_TARGET_DAMAGE_MULT"]) * r)
		if el == "arc":
			var dim: Array = envc["STUN_DIMINISH"]
			var kk: float = float(dim[int(env["stuns"])]) if int(env["stuns"]) < dim.size() else 0.0
			stun = Rng.jsround(float(envc["ARC_STUN_MS"]) * minf(1.0, r) * kk)
		else:
			scald = Rng.jsround(float(envc["SCALD_MS"]) * r)
	var out := a.env_hit(dmg, stun, scald)
	env[el] = int(env[el]) + 1
	env["damage"] = int(env["damage"]) + int(out["dealt"])
	if out["stunned"]:
		env["stuns"] = int(env["stuns"]) + 1
	var col := Pal.CYAN if el == "arc" else Color("#e8f0ff")
	if out["dealt"] > 0:
		FX.damage_number(overlay, a.position - Vector2(0, a.footprint().y + 10), out["dealt"], col, true)
		Shake.add(2.0, 0.14)
	FX.burst(overlay, a.position + Vector2(0, -16) * a.S, col, 14, 120)
	var ename: String = envc["ELEMENT_NAMES"][el]
	if not env_seen.has(el):
		env_seen[el] = true
		var what := ("It is stunned." if out["stunned"] else "It shrugs off the stun.") if el == "arc" else "Scalded, it slows down."
		hud.banner("%s %s" % [ename.to_upper(), "IGNORED" if r == 0 else "HIT"],
			("The %s is immune to %s." % [a.def["species"], ename]) if r == 0 else ("The %s is %s %s. %s" % [a.def["species"], _reaction_label(r), ename, what]), Pal.CYAN)
	elif el == "arc" and stun == 0 and r > 0 and not env_seen.has("arc-resist"):
		env_seen["arc-resist"] = true
		hud.banner("STUN RESISTED", "It has learned the arcs. They still burn, but no longer stun it this hunt.", Pal.AMBER)
	if out["killed"]:
		_quarry_down(q, "elimination")

static func _reaction_label(r: float) -> String:
	if r == 0:
		return "immune to"
	if r < 1:
		return "strongly resists" if r <= 0.5 else "resists"
	if r > 1:
		return "very weak to" if r >= 1.5 else "weak to"
	return "neutral to"

# --- Input and the step ---

func _input_frame() -> Dictionary:
	var v := Input.get_vector("move_left", "move_right", "move_up", "move_down")
	if Iso.active:
		v = Iso.screen_dir_to_flat(v)
	var f := {"moveX": v.x, "moveY": v.y}
	for a in ["attack", "dodge", "interact", "item", "skill", "trap"]:
		f[a] = Input.is_action_just_pressed(a)
	if bot != null:
		f = bot.frame(self, f)
	return f

func _unhandled_input(e: InputEvent) -> void:
	if e.is_action_pressed("pause") and not ended and not cinematic_open:
		_toggle_pause()
	if e.is_action_pressed("debug_hitboxes"):
		Game.options["showHitboxes"] = not Game.options["showHitboxes"]

func _physics_process(dt: float) -> void:
	if get_tree().paused or cinematic_open:
		return
	var f := _input_frame()
	if hitstop_ms > 0:
		hitstop_ms -= dt * 1000
		return
	_step(dt, f)

func _process(dt: float) -> void:
	if hunter == null:
		return
	var lw := Iso.follow(0.04, dt)
	look.x += (-hunter.fx * 28 - look.x) * lw
	look.y += (-hunter.fy * 18 + 18 - look.y) * lw
	var target := Iso.drawn_flat(world, hunter) - look * 0.5 + Vector2(0, -12) + phase_lean
	if Iso.active:
		target = world.to_global(target)
		Iso.sort(world.entities)
		Iso.fade_occluders(world, hunter)
	camera.position = camera.position.lerp(target, Iso.follow(0.1, dt))
	camera.offset = Shake.offset(dt)
	_update_fight_zoom(dt)
	for q in quarries:
		q["a"].set_debug(Game.options["showHitboxes"] and not q["a"].parked)
	debug_draw.queue_redraw()

func _prompt_text(near) -> String:
	if contain_ms >= 0:
		return "CONTAINING %d%%  STAY CLOSE" % int(contain_ms / float(Content.capture["CONTAIN_MS"]) * 100)
	var held := _containable()
	if not held.is_empty():
		return UI.use_key() + ": CONTAIN THE %s" % held["a"].def["species"].to_upper()
	if near != null:
		return UI.use_key() + ": INSPECT TRACKS"
	if not near_node.is_empty():
		return UI.use_key() + ": GATHER %s" % Content.gathering["GATHER_KINDS"][near_node["kind"]]["label"]
	if not near_seal.is_empty():
		return UI.use_key() + ": OPEN SHORTCUT" if near_seal["canOpen"] else "SEALED. OPENS FROM THE OTHER SIDE"
	if near_beacon and Gathering.pack_count(Game.field) > 0:
		return UI.use_key() + ": BANK YOUR PACK"
	return ""

func _step(dt: float, f: Dictionary) -> void:
	if not ended:
		elapsed_ms += dt * 1000
	if transit:
		return
	var input := f
	if ended:
		input = {"moveX": 0.0, "moveY": 0.0}
	# A target's body blocks the hunter, except mid-roll (roll through it) or while it is hidden.
	var solid := in_play().any(func(q): return q["a"].alive and q["a"].revealed)
	hunter.collision_mask = 1 | (4 if (not hunter.is_dodging and solid) else 0)
	hunter.step(dt, input, _use_medgel)
	# What the interact button would do here.
	var near = null
	for t in tracks:
		if not t["done"] and t["pos"].distance_to(hunter.position) < 26:
			near = t
	near_node = {} if near != null else stage.near_node(hunter.position)
	near_beacon = stage.near_beacon(hunter.position)
	near_seal = stage.near_seal(hunter.position)
	if f.get("trap", false) and not ended and hunter.state != "down":
		_lay_trap()
	if f.get("interact", false) and not ended:
		var held := _containable() if contain_ms < 0 else {}
		if not held.is_empty():
			contain_ms = 0
			containing = held
			Sfx.play("inspect")
		elif near != null:
			_inspect(near)
		elif not near_node.is_empty():
			stage.gather(near_node)
		elif not near_seal.is_empty() and near_seal["canOpen"]:
			var e: Dictionary = near_seal["exit"]
			stage.open_seal(e)
			_set_retreat_points()
			hud.banner("SHORTCUT OPENED", "A direct way to %s. It stays open from now on." % stage.area_name(e["to"]), Pal.AMBER)
		elif near_beacon and Gathering.pack_count(Game.field) > 0:
			var banked := stage.bank()
			_add_banked(banked)
			hud.banner("PACK BANKED", "%s sent to your stash. It is safe even if the hunt fails." % Gathering.pack_line(banked), Pal.CYAN)
	prompt = _prompt_text(near) if not ended else ""
	# Environmental hazards
	var hz := stage.update_hazards(hazard_ms, hunter.position)
	if not hz.is_empty() and not ended and hunter.state != "down":
		var dmg := Combat.incoming_damage(float(hz["damage"]) * hazard_damage, float(stats["defense"]))
		var hr := AreaStage._hz_rect(hz)
		if hunter.take_hit(dmg, hr.get_center()):
			FX.damage_number(overlay, hunter.position + Vector2(0, -36), dmg, Pal.RED)
			Shake.add(2.0, 0.12)
			Feel.rumble(0.4, 0.5, 0.14)
			_tip("hazard", "Live cables arc in turn. Cross when the amber warning is gone." if hz["kind"] == "arc" else "Vents blow steam on a cycle. Wait for the amber warning to pass.")
	# Exits
	if not ended and hunter.state != "down":
		var ex := stage.exit_at(hunter.position)
		if not ex.is_empty():
			_take_exit(ex)
			return
	# Targets in this area
	for q in quarries:
		if not q["a"].parked:
			q["a"].step(dt, hunter, int(stats["defense"]), func(dmg):
				FX.damage_number(overlay, hunter.position + Vector2(0, -36), hunter.last_damage_taken if hunter.last_damage_taken > 0 else dmg, Pal.RED)
				Shake.add(2.9, 0.16)
				Feel.rumble(0.5, 0.7, 0.18)
				_flash(Color(1, 0.3, 0.2), 0.12))
	if not ended:
		_update_trap(dt)
		_update_containment(dt)
		for q in in_play():
			_hazard_hit(q)
	for q in quarries:
		var a: AlienBase = q["a"]
		if q["weakHandled"] or q["ended"] != "" or not capture_open or not a.revealed or not a.alive or not Capture.threshold_met(a.hp_frac):
			continue
		q["weakHandled"] = true
		hud.banner("TARGET WEAKENED", ("The %s can be captured. Lay a trap (T), let it step in, then contain it." % a.def["species"])
			if (Capture.pick_trap(traps_left_by_kind(), a.def) != "" or not laid.is_empty())
			else ("The %s can be captured, but you carry no trap that holds it." % a.def["species"]), Pal.CYAN)
	for q in quarries:
		var a: AlienBase = q["a"]
		if not a.revealed or q["revealHandled"] or a.parked:
			continue
		q["revealHandled"] = true
		Hunt.register_sighting(hunt, q["slot"])
		var d := a.def
		var giant: bool = hunt.get("size", {}).get("crown", "") == "giant"
		hud.banner("GIANT TARGET SIGHTED" if giant else "TARGET SIGHTED", "%s // %s // Tier %d // %s" % [d["species"].to_upper(), d["faction"], int(d["tier"]), AlienSize.label(hunt.get("size", {}))], Pal.MAGENTA)
		objective = _goal()
		# Story missions cut to their boss scene once, the first time the target shows itself.
		var cine: String = contract.get("cinematic", "")
		if cine != "" and q["slot"] == "primary" and not Game.save["story"]["seen"].has(cine):
			_play_cinematic(cine)
	if quarries.any(func(q): return q["a"].revealed) and not reveal_handled:
		reveal_handled = true
		var apex := quarries.any(func(q): return str(q["a"].def.get("classification", "")) == "apex")
		Music.play("apex" if apex else "fight", 0.6)
		track_done.fill(true)
		for t in tracks:
			if not t["done"]:
				t["done"] = true
				t["glow"].queue_free()
		var n: int = hunter.cls["combo"].size()
		get_tree().create_timer(2.6).timeout.connect(func():
			_tip("attack", "%s %s to strike, up to %d times for a combo. %s %s to roll: you cannot be hit mid-roll." % [UI.verb(), UI.key_for("attack"), n, UI.verb(), UI.key_for("dodge")]))
		get_tree().create_timer(12.0).timeout.connect(func():
			_tip("skill", "%s %s: %s. Costs stamina." % [UI.verb(), UI.key_for("skill"), hunter.cls["skill"]["name"]]))
		if capture_open and traps_left() > 0:
			get_tree().create_timer(24.0).timeout.connect(func():
				_tip("trap", "Capture: %s %s to lay a trap. Once it is at 25%% health or less, hold it in the trap and %s %s beside it." % [UI.verb().to_lower(), UI.key_for("trap"), UI.verb().to_lower(), UI.key_for("interact")]))
	var fa := alien
	if fa.revealed and fa.alive and not fa.parked:
		fight_ms += dt * 1000
		if fa.ai == "telegraph":
			_tip("dodge", "Red and magenta shapes on the ground show where it will strike. Roll out, or straight through it.")
		if fight_ms > 16000:
			_tip("parts", fa.def["partsTip"])
		if hunter.hp < int(stats["maxHp"]) * 0.5 and medgels_left() > 0:
			_tip("medgel", "Running low. %s %s to use a medgel." % [UI.verb(), UI.key_for("item")])
	# Hunter strikes: the swing, shots in flight and cloud ticks.
	for hb in hunter.hitboxes():
		for q in in_play():
			var a: AlienBase = q["a"]
			if ended or not a.can_be_hit_by(hb["swingId"]):
				continue
			var region := a.resolve_hit(hb["x"], hb["y"], hb["r"])
			if region.is_empty():
				continue
			hunter.hit_landed(hb["swingId"], false)
			# Spec 01: attack x move x zone x defense factor. The zone is applied, and the hit rounded, by the alien.
			var base := Combat.physical_raw(float(stats["attack"]), float(hb["mult"]) * (0.92 + combat_rng.next() * 0.16), 1.0, float(a.def["defense"]))
			var out := a.receive_hit(hb["swingId"], region, base, float(stats["partDamageMult"]))
			var is_part: bool = region["id"] != "body" and not region.get("extra", false)
			Sfx.play("hitPart" if is_part else "hit")
			var rp := Vector2(region["x"], region["y"])
			var heavy := float(hb["mult"]) > 1.2
			var wf := Feel.weapon(str(hunter.cls["id"]))
			var at := (Vector2(hb["x"], hb["y"]) + rp) / 2
			FX.burst(overlay, at, Pal.AMBER if is_part else Pal.LIME, 12 if is_part else 8)
			Feel.sparks(overlay, at, Vector2(hunter.fx, hunter.fy), Color.WHITE if heavy else (Pal.AMBER if is_part else Pal.LIME), 9 if heavy else 6, 18.0 if heavy else 12.0)
			FX.damage_number(overlay, rp - Vector2(0, region["r"]), out["mainDamage"], Pal.AMBER if is_part else Color.WHITE, heavy)
			hitstop_ms = maxf(hitstop_ms, float(wf["heavy"] if heavy else wf["stop"]))
			Shake.add(float(wf["shake"]) * (1.7 if heavy else 1.0), 0.1)
			Feel.rumble(0.25 if heavy else 0.12, float(wf["shake"]) * (0.25 if heavy else 0.12), 0.09 if heavy else 0.05)
			if out["killed"]:
				_quarry_down(q, "elimination")
	_check_flight()
	# Rush Order
	var limit := time_limit_ms
	if limit > 0 and not ended:
		if not rush_warned and elapsed_ms >= limit - 60000:
			rush_warned = true
			hud.banner("ONE MINUTE LEFT", "The client is about to cancel. Finish it.", Pal.AMBER)
		if elapsed_ms >= limit:
			_failure("Out of time. The client cancelled the Rush Order.")
	if hunter.state == "down" and not down_handled and not ended:
		_on_down()

func _play_cinematic(id: String) -> void:
	cinematic_open = true
	var d := DialoguePanel.new([id], func():
		cinematic_open = false)
	hud.root.add_child(d)

## v0.71: the camera eases in a little while a revealed target is close, so the hunter and the part
## being hit read better, and back out when the fight moves away. The apex push multiplies on top.
const FIGHT_ZOOM := 1.15
const FIGHT_ZOOM_RANGE := 260.0
var fight_zoom := 1.0
var push_zoom := 1.0
var base_zoom := Vector2.ONE

func _update_fight_zoom(dt: float) -> void:
	var want := 1.0
	if not Game.options.get("reduceMotion", false):
		for q in quarries:
			var a: AlienBase = q["a"]
			if a.alive and a.revealed and not a.parked and a.position.distance_to(hunter.position) < FIGHT_ZOOM_RANGE * sqrt(a.S):
				want = FIGHT_ZOOM
	fight_zoom += (want - fight_zoom) * (1.0 - exp(-dt * 1.8))
	camera.zoom = base_zoom * fight_zoom * push_zoom

## Apex phase change: the camera leans toward the boss and pushes in, holds, then eases back.
func _phase_push(a: AlienBase) -> void:
	Shake.add(3.5, 0.5)
	Feel.rumble(0.5, 0.8, 0.45)
	_flash(Pal.MAGENTA, 0.35)
	if Game.options.get("reduceMotion", false) or Dev.active:
		return
	phase_lean = (a.position + Vector2(0, -a.footprint().y * 0.5) - hunter.position) * 0.45
	var tw := create_tween()
	tw.tween_property(self, "push_zoom", 1.22, 0.35).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	tw.tween_interval(0.9)
	tw.tween_property(self, "push_zoom", 1.0, 0.7).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	tw.parallel().tween_property(self, "phase_lean", Vector2.ZERO, 0.7)

func _flash(c: Color, secs: float) -> void:
	if Game.options["reduceFlash"]:
		return
	var r := ColorRect.new()
	r.color = Color(c, 0.18)
	r.size = Vector2(UI.W, UI.H)
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.root.add_child(r)
	var tw := r.create_tween()
	tw.tween_property(r, "modulate:a", 0.0, secs)
	tw.tween_callback(r.queue_free)

func _on_down() -> void:
	down_handled = true
	Hunt.register_down(hunt)
	Shake.add(4.8, 0.4)
	contain_ms = -1
	containing = {}
	var allowed := int(contract["maxDowns"])
	if hunt["downs"] > allowed:
		hud.banner("INCAPACITATED", "No revives left.", Pal.RED)
		get_tree().create_timer(1.5).timeout.connect(func(): _failure("Too many incapacitations."))
		return
	hud.banner("INCAPACITATED", "Guild medics are hauling you back. Revives left: %d" % (allowed - hunt["downs"]), Pal.RED)
	var tw := create_tween()
	tw.tween_property(_fade, "modulate:a", 1.0, 0.9)
	tw.tween_interval(0.9)
	tw.tween_callback(func():
		hunter.revive(spawn)
		camera.position = world.to_global(hunter.position)
		down_handled = false)
	tw.tween_property(_fade, "modulate:a", 0.0, 0.6)

func _add_banked(p: Dictionary) -> void:
	var b: Dictionary = Game.field_result["banked"].duplicate()
	for id in p:
		b[id] = int(b.get(id, 0)) + int(p[id])
	Game.field_result["banked"] = b

## Supplies spent this hunt, used or not: medgels taken and traps laid.
func _used() -> Dictionary:
	var u := {"medgel": int(Game.supplies["used"])}
	for k in Game.supplies["trapsUsed"]:
		u[k] = int(Game.supplies["trapsUsed"][k])
	return u

## One target is down. The hunt is won when every target is.
func _quarry_down(q: Dictionary, how: String) -> void:
	if ended or q["ended"] != "":
		return
	q["ended"] = how
	var left := quarries.filter(func(x): return x["ended"] == "")
	if left.is_empty():
		_victory()
		return
	var r: Dictionary = left[0]
	objective = _goal()
	Sfx.play("break")
	var where: String = ("One left. The %s is still here." % r["a"].def["species"]) if r["area"] == area_id \
		else ("One left. The %s is in %s." % [r["a"].def["species"], stage.area_name(r["area"]) if r["area"] != "" else "the next area"])
	hud.banner("%s %s" % [q["a"].def["species"].to_upper(), "CAPTURED" if how == "capture" else "DOWN"], where, Pal.LIME)

func _all_part_outcomes() -> Dictionary:
	var out := {}
	for q in quarries:
		out.merge(AlienState.part_outcomes(q["a"].def, q["a"].state), true)
	return out

func _victory() -> void:
	if ended:
		return
	for q in quarries:
		if q["ended"] == "":
			q["ended"] = "capture" if q["a"].ai == "captured" else "elimination"
	ended = true
	_clear_trap()
	hunt["partOutcomes"] = _all_part_outcomes()
	Hunt.complete(hunt, int(elapsed_ms), quarries[0]["ended"], quarries[1]["ended"] if quarries.size() > 1 else "")
	# A successful hunt banks whatever was gathered, in the same save write as the rewards.
	var pack: Dictionary = Game.field
	Game.field = {}
	_add_banked(pack)
	var used := _used()
	Game.update(func(s): return Hunt.finalize(Hunt.spend_supplies(Gathering.bank_pack(s, pack), used), hunt))
	Sfx.play("win")
	Music.stinger("win")
	if hunt.get("outcome", "") == "capture":
		hud.banner("TARGET CAPTURED", "Containment team inbound. The specimen is secured alive.", Pal.CYAN)
	else:
		hud.banner("TARGET ELIMINATED", "Extraction team inbound. Carve what you can.", Pal.LIME)
	get_tree().create_timer(3.2).timeout.connect(_to_results)

func _failure(reason: String) -> void:
	if ended:
		return
	ended = true
	_clear_trap()
	hunt["partOutcomes"] = _all_part_outcomes()
	Hunt.fail(hunt, int(elapsed_ms))
	# Unbanked gathering is lost with the hunt.
	Game.field_result["lost"] = Game.field
	Game.field = {}
	var used := _used()
	Game.update(func(s): return Hunt.finalize(Hunt.spend_supplies(s, used), hunt))
	Sfx.play("fail")
	Music.stinger("fail")
	hud.banner("CONTRACT FAILED", reason, Pal.RED)
	get_tree().create_timer(2.2).timeout.connect(_to_results)

func _to_results() -> void:
	var tw := create_tween()
	tw.tween_property(_fade, "modulate:a", 1.0, 0.5)
	tw.tween_callback(func():
		Game.hunt = {}
		Game.goto("res://scenes/results.tscn"))

## Leaving the app (phone home button, another tab or window) pauses the hunt.
func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_APPLICATION_PAUSED:
		if is_inside_tree() and not ended and pause_menu == null and not cinematic_open and not Dev.active and hunter != null:
			_toggle_pause()

func _toggle_pause() -> void:
	if pause_menu:
		pause_menu.queue_free()
		pause_menu = null
		get_tree().paused = false
		return
	get_tree().paused = true
	pause_menu = PauseMenu.make(self)
	hud.root.add_child(pause_menu)

func abandon() -> void:
	_toggle_pause()
	_failure("Hunt abandoned.")

func _draw_debug() -> void:
	if not Game.options["showHitboxes"]:
		return
	var hb := hunter.hitbox()
	if not hb.is_empty():
		debug_draw.draw_arc(Vector2(hb["x"], hb["y"]), hb["r"], 0, TAU, 24, Pal.CYAN, 1)
	debug_draw.draw_rect(Rect2(hunter.position + Vector2(-6, -7), Vector2(12, 8)), Pal.LIME, false, 1)
	for q in in_play():
		var fp: Vector2 = q["a"].footprint()
		debug_draw.draw_rect(Rect2(q["a"].position + Vector2(-fp.x / 2, -fp.y), fp), Pal.RED, false, 1)

func _exit_tree() -> void:
	Iso.active = false
