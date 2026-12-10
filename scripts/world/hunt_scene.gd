class_name HuntScene
extends Node2D
## A hunt (port of scenes/HuntScene.ts, single-area contracts): read the tracks, find and fight
## the target, break its parts, survive. Gameplay runs in fixed 60 Hz physics steps.

const ZOOM := 2.0
const TRACK_VALUE := 50

var hunt: Dictionary
var contract: Dictionary
var stats: Dictionary
var world: TileWorld
var overlay: Node2D
var hunter: Hunter
var alien: AlienBase
var camera: Camera2D
var arena_k := 1  # map enlargement for huge aliens
var stage: AreaStage
var region_id := ""
var area_id := ""
## Where the target is: its area ("" while it follows the hunter through a door) and its spot there.
var q_area := ""
var q_spot := Vector2.ZERO
var track_done: Array = []
var transit := false
var near_seal := {}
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

func _ready() -> void:
	if Game.hunt.is_empty():
		Game.goto("res://scenes/hub.tscn")
		return
	hunt = Game.hunt
	contract = Content.contracts_by_id[hunt["contractId"]]
	stats = Game.stats()
	combat_rng = Rng.make(Rng.hash_string("%s|combat" % hunt["huntId"]))
	region_id = contract["zoneId"]
	var lair: Dictionary = contract["lairSite"]
	# Huge aliens get a wider arena: every area is doubled when the target is 1.3x its old size or more.
	var tdef: Dictionary = Content.aliens[contract["targetAlienId"]]
	var size_s := float(tdef.get("sizeScale", 1.0)) * float(hunt.get("size", {}).get("mult", 1.0))
	arena_k = 2 if size_s >= 1.3 else 1
	# Doors are 4 tiles wide: wide bodies get a bigger scale so they still fit through.
	arena_k = clampi(maxi(arena_k, ceili((float(tdef["footprint"]["w"]) * size_s + 16.0) / 64.0)), 1, 3)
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
	var start_area: String = Content.regions[region_id].get("startArea", lair["area"])
	world.build(stage.area_map(start_area))
	hunter = Hunter.new()
	hunter.setup(stats, world, overlay)
	world.entities.add_child(hunter)
	hunter.countered.connect(_on_counter)
	hunter.burned.connect(func(n): FX.damage_number(overlay, hunter.position + Vector2(0, -36), n, Pal.AMBER))
	hunter.lock_target = _lock_target
	alien = _make_alien(contract["targetAlienId"])
	q_area = lair["area"]
	var lp: Dictionary = stage.area_map(q_area)["points"][lair["point"]]
	q_spot = Vector2(float(lp["x"]), float(lp["y"]))
	alien.position = q_spot
	world.entities.add_child(alien)
	alien.size_mult = float(hunt.get("size", {}).get("mult", 1.0))
	alien.setup(Content.aliens[contract["targetAlienId"]], world, overlay, Rng.make(Rng.hash_string("%s|alien" % hunt["huntId"])))
	alien.set_sight({"revealCloak": stats["revealCloak"], "revealDecoys": stats["revealDecoys"]})
	alien.part_broken.connect(_on_break)
	alien.enraged_now.connect(func(): hud.banner("%s ENRAGED" % alien.def["species"].to_upper(), alien.def["enrageText"], Pal.MAGENTA))
	alien.retreated.connect(func():
		objective = "Pursue the %s" % alien.def["species"]
		hud.banner("TARGET RETREATING", "The %s is breaking off to cover. Follow it." % alien.def["species"], Pal.AMBER))
	alien.returned.connect(func():
		objective = _goal()
		hud.banner("TARGET RE-ENGAGING", "The %s is back, and it is still wounded." % alien.def["species"], Pal.MAGENTA))
	camera = Camera2D.new()
	# Pull the camera back for bigger aliens so the whole body and its telegraphs stay on screen.
	var z := ZOOM / (1.0 + (alien.S - 1.0) * 0.55)
	camera.zoom = Vector2(z, z)
	add_child(camera)
	_load_area(start_area)
	camera.make_current()
	tracking = int(Research.research_of(Game.save, Content.species_key(alien.def))["intel"])
	objective = _tracking_objective()
	debug_draw = Node2D.new()
	debug_draw.z_index = 80
	debug_draw.draw.connect(_draw_debug)
	world.add_child(debug_draw)
	add_child(Rain.new())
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
	get_tree().create_timer(0.7).timeout.connect(func():
		hud.banner("%s: %s" % [contract["id"], contract["title"].to_upper()], contract["intro"], Pal.CYAN))
	get_tree().create_timer(3.6).timeout.connect(func():
		_tip("move", "Move with WASD or the arrows. Walk to the glowing tracks and press E to inspect them."))
	Dev.on_hunt_ready(self)

func _make_alien(id: String) -> AlienBase:
	var def: Dictionary = Content.aliens[id]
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
## Hunt state (target, tracks, timer) carries over.
func _load_area(id: String, via_exit := "") -> void:
	for t in tracks:
		if is_instance_valid(t["img"]):
			t["img"].queue_free()
		if is_instance_valid(t["glow"]):
			t["glow"].queue_free()
	tracks.clear()
	var at := stage.load_area(id, via_exit)
	area_id = id
	area_name = stage.area_name()
	hunter.position = at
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
	# Targets flee through exits where there are any, otherwise to cover points.
	alien.retreat_points.clear()
	var exits := stage.open_exits()
	if not exits.is_empty():
		for e in exits:
			alien.retreat_points.append(AreaStage.entry_of(e))
	else:
		for kk in stage.map["points"]:
			if String(kk).begins_with("retreat"):
				var rp: Dictionary = stage.map["points"][kk]
				alien.retreat_points.append(Vector2(float(rp["x"]), float(rp["y"])))
	if q_area == id:
		if alien.parked:
			alien.unpark(q_spot)
	elif not alien.parked:
		alien.park()
	camera.limit_left = 0
	camera.limit_top = 0
	camera.limit_right = int(world.pixel_size().x)
	camera.limit_bottom = int(world.pixel_size().y)
	camera.position = hunter.position
	camera.reset_smoothing()

## Walks the hunter through an exit. A target that is fighting them follows a moment later.
func _take_exit(e: Dictionary) -> void:
	if transit or ended:
		return
	transit = true
	var follows: bool = alien.alive and not alien.parked and AlienBase.ENGAGED.has(alien.ai)
	var tw := create_tween()
	tw.tween_property(_fade, "modulate:a", 1.0, 0.2)
	tw.tween_callback(func():
		if follows:
			alien.park()
			q_area = ""
		_load_area(e["to"], e["toExit"])
		transit = false
		if follows:
			var dest: String = e["to"]
			var door := Vector2.ZERO
			for x in stage.map["exits"]:
				if x["id"] == e["toExit"]:
					door = AreaStage.entry_of(x)
			get_tree().create_timer(1.4).timeout.connect(func():
				if ended or q_area != "":
					return
				q_area = dest
				q_spot = door
				if area_id == dest:
					alien.unpark(q_spot)
					hud.banner("IT FOLLOWED YOU", "The %s came through after you." % alien.def["species"], Pal.MAGENTA)))
	tw.tween_property(_fade, "modulate:a", 0.0, 0.26)

## A retreating target that reaches an exit leaves for the next area and rests there.
func _check_flight() -> void:
	if alien.parked or alien.ai != "rest":
		return
	for e in stage.open_exits():
		if AreaStage.entry_of(e).distance_to(alien.position) < 30 + alien.footprint().x * 0.5:
			q_area = e["to"]
			q_spot = stage.den_of(q_area)
			alien.park()
			var dest := stage.area_name(q_area)
			objective = "Pursue the %s into %s" % [alien.def["species"], dest]
			hud.banner("TARGET FLED", "It went through to %s. Follow it." % dest, Pal.AMBER)
			return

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

func medgels_left() -> int:
	return int(Game.supplies["carried"]) - int(Game.supplies["used"])

func _use_medgel() -> bool:
	if medgels_left() <= 0 or hunter.hp >= int(stats["maxHp"]):
		Sfx.play("denied")
		return false
	Game.supplies["used"] = int(Game.supplies["used"]) + 1
	return true

func _tracking_objective() -> String:
	if contract.get("tutorialTracks", false):
		return "Read the tracks. Tracking %d%%" % tracking
	return "Find the %s. Tracking %d%% (tracks optional)" % [alien.def["species"], tracking]

func _goal() -> String:
	return "%s. Break its parts for extra loot." % contract["objective"]

func _tip(id: String, msg: String) -> void:
	if tips_shown.has(id) or not Game.options["tips"]:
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
		objective = _goal() if contract.get("tutorialTracks", false) else "Signature locked. The %s's lair is in %s." % [alien.def["species"], stage.area_name(contract["lairSite"]["area"])]
		hud.banner("SIGNATURE LOCKED", t["text"], Pal.LIME)
		if contract.get("tutorialTracks", false):
			get_tree().create_timer(1.2).timeout.connect(_reveal_alien)

## It was stalking the hunter all along: it drops in nearby, off to one side.
func _reveal_alien() -> void:
	if alien.revealed:
		return
	var side := 1.0 if hunter.position.x < world.pixel_size().x / 2 else -1.0
	var at := hunter.position + Vector2(side * 110, -6)
	if world.is_solid_at(at):
		at = hunter.position + Vector2(-side * 110, -6)
	alien.position = at
	alien.reveal()

func _lock_target(rng: float):
	var face := atan2(hunter.fy, hunter.fx)
	var best = null
	var best_a := 0.7
	if not alien.alive or not alien.revealed or alien.parked:
		return null
	for r in alien.regions():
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

func _on_break(part_id: String) -> void:
	var first := Hunt.register_part_break(hunt, part_id)
	var p := AlienState.part_def(alien.def, part_id)
	var verb := "SEVERED" if p["breakKind"] == "partSever" else "BROKEN"
	var disabled: Array = p.get("onBreakDisableMoves", [])
	var sub := "Reward opportunity earned." if first else ""
	if not disabled.is_empty():
		var names := []
		for m in disabled:
			names.append(alien.def["moves"][m]["name"])
		sub = "%s %s is gone." % [sub, " and ".join(names)]
	hud.banner("%s %s" % [p["name"].to_upper(), verb], sub.strip_edges(), Pal.AMBER)
	hitstop_ms = 120

func _input_frame() -> Dictionary:
	var v := Input.get_vector("move_left", "move_right", "move_up", "move_down")
	var f := {"moveX": v.x, "moveY": v.y}
	for a in ["attack", "dodge", "interact", "item", "skill", "trap"]:
		f[a] = Input.is_action_just_pressed(a)
	if bot != null:
		f = bot.frame(self, f)
	return f

func _unhandled_input(e: InputEvent) -> void:
	if e.is_action_pressed("pause") and not ended:
		_toggle_pause()
	if e.is_action_pressed("debug_hitboxes"):
		Game.options["showHitboxes"] = not Game.options["showHitboxes"]

func _physics_process(dt: float) -> void:
	if get_tree().paused:
		return
	var f := _input_frame()
	if hitstop_ms > 0:
		hitstop_ms -= dt * 1000
		return
	_step(dt, f)

func _process(dt: float) -> void:
	if hunter == null:
		return
	look.x += (-hunter.fx * 28 - look.x) * 0.04
	look.y += (-hunter.fy * 18 + 18 - look.y) * 0.04
	var target := hunter.position - look * 0.5 + Vector2(0, -12)
	camera.position = camera.position.lerp(target, 0.1)
	camera.offset = Shake.offset(dt)
	alien.set_debug(Game.options["showHitboxes"] and not alien.parked)
	debug_draw.queue_redraw()

func _step(dt: float, f: Dictionary) -> void:
	if not ended:
		elapsed_ms += dt * 1000
	var input := f
	if ended or transit:
		input = {"moveX": 0.0, "moveY": 0.0}
	# The alien's body blocks the hunter, except mid-roll (roll through it) or while it is hidden.
	hunter.collision_mask = 1 | (4 if (not hunter.is_dodging and alien.alive and alien.revealed) else 0)
	hunter.step(dt, input, _use_medgel)
	# Track inspection
	var near = null
	for t in tracks:
		if not t["done"] and t["pos"].distance_to(hunter.position) < 26:
			near = t
	near_seal = {} if near != null else stage.near_seal(hunter.position)
	if near != null and not ended:
		prompt = "E: INSPECT TRACKS"
	elif not near_seal.is_empty():
		prompt = "E: OPEN SHORTCUT" if near_seal["canOpen"] else "SEALED. OPENS FROM THE OTHER SIDE"
	else:
		prompt = ""
	if f.get("interact", false) and not ended:
		if near != null:
			_inspect(near)
		elif not near_seal.is_empty() and near_seal["canOpen"]:
			stage.open_seal(near_seal["exit"])
			alien.retreat_points.append(AreaStage.entry_of(near_seal["exit"]))
	if not transit and not ended and hunter.state != "down":
		var ex := stage.exit_at(hunter.position)
		if not ex.is_empty():
			_take_exit(ex)
	_check_flight()
	alien.step(dt, hunter, int(stats["defense"]), func(dmg):
		FX.damage_number(overlay, hunter.position + Vector2(0, -36), hunter.last_damage_taken if hunter.last_damage_taken > 0 else dmg, Pal.RED)
		Shake.add(2.9, 0.16)
		_flash(Color(1, 0.3, 0.2), 0.12))
	if alien.revealed and not reveal_handled and not alien.parked:
		reveal_handled = true
		Hunt.register_sighting(hunt)
		var d := alien.def
		hud.banner("GIANT TARGET SIGHTED" if hunt.get("size", {}).get("crown", "") == "giant" else "TARGET SIGHTED", "%s // %s // Tier %d // %s" % [d["species"].to_upper(), d["faction"], int(d["tier"]), AlienSize.label(hunt.get("size", {}))], Pal.MAGENTA)
		objective = _goal()
		track_done.fill(true)
		for t in tracks:
			if not t["done"]:
				t["done"] = true
				t["glow"].queue_free()
		var n: int = hunter.cls["combo"].size()
		get_tree().create_timer(2.6).timeout.connect(func():
			_tip("attack", "J or Space to strike, up to %d times for a combo. K or Shift to roll: you cannot be hit mid-roll." % n))
		get_tree().create_timer(12.0).timeout.connect(func():
			_tip("skill", "L or V: %s. Costs stamina." % hunter.cls["skill"]["name"]))
	if alien.revealed and alien.alive:
		fight_ms += dt * 1000
		if alien.ai == "telegraph":
			_tip("dodge", "Red and magenta shapes on the ground show where it will strike. Roll out, or straight through it.")
		if fight_ms > 16000:
			_tip("parts", alien.def["partsTip"])
		if hunter.hp < int(stats["maxHp"]) * 0.5 and medgels_left() > 0:
			_tip("medgel", "Running low. Press Q to use a medgel.")
	# Hunter strikes: the swing, shots in flight and cloud ticks.
	for hb in hunter.hitboxes():
		if ended or not alien.can_be_hit_by(hb["swingId"]):
			continue
		var region := alien.resolve_hit(hb["x"], hb["y"], hb["r"])
		if region.is_empty():
			continue
		hunter.hit_landed(hb["swingId"], false)
		# Spec 01: attack x move x zone x defense factor. The zone is applied, and the hit rounded, by the alien.
		var base := Combat.physical_raw(float(stats["attack"]), float(hb["mult"]) * (0.92 + combat_rng.next() * 0.16), 1.0, float(alien.def["defense"]))
		var out := alien.receive_hit(hb["swingId"], region, base, float(stats["partDamageMult"]))
		var is_part: bool = region["id"] != "body" and not region.get("extra", false)
		Sfx.play("hitPart" if is_part else "hit")
		var rp := Vector2(region["x"], region["y"])
		FX.burst(overlay, (Vector2(hb["x"], hb["y"]) + rp) / 2, Pal.AMBER if is_part else Pal.LIME, 12 if is_part else 8)
		FX.damage_number(overlay, rp - Vector2(0, region["r"]), out["mainDamage"], Pal.AMBER if is_part else Color.WHITE, float(hb["mult"]) > 1.2)
		hitstop_ms = maxf(hitstop_ms, 70 if float(hb["mult"]) > 1.2 else 35)
		if out["killed"]:
			_victory()
	if hunter.state == "down" and not down_handled and not ended:
		_on_down()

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
		camera.position = hunter.position
		down_handled = false)
	tw.tween_property(_fade, "modulate:a", 0.0, 0.6)

func _victory() -> void:
	if ended:
		return
	ended = true
	hunt["partOutcomes"] = AlienState.part_outcomes(alien.def, alien.state)
	Hunt.complete(hunt, int(elapsed_ms), "elimination")
	var used := {"medgel": int(Game.supplies["used"])}
	Game.update(func(s): return Hunt.finalize(Hunt.spend_supplies(s, used), hunt))
	Sfx.play("win")
	hud.banner("TARGET ELIMINATED", "Extraction team inbound. Carve what you can.", Pal.LIME)
	get_tree().create_timer(3.2).timeout.connect(_to_results)

func _failure(reason: String) -> void:
	if ended:
		return
	ended = true
	hunt["partOutcomes"] = AlienState.part_outcomes(alien.def, alien.state)
	Hunt.fail(hunt, int(elapsed_ms))
	var used := {"medgel": int(Game.supplies["used"])}
	Game.update(func(s): return Hunt.finalize(Hunt.spend_supplies(s, used), hunt))
	Sfx.play("fail")
	hud.banner("CONTRACT FAILED", reason, Pal.RED)
	get_tree().create_timer(2.2).timeout.connect(_to_results)

func _to_results() -> void:
	var tw := create_tween()
	tw.tween_property(_fade, "modulate:a", 1.0, 0.5)
	tw.tween_callback(func():
		Game.hunt = {}
		Game.goto("res://scenes/results.tscn"))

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
	if alien.parked:
		return
	var fp := alien.footprint()
	debug_draw.draw_rect(Rect2(alien.position + Vector2(-fp.x / 2, -fp.y), fp), Pal.RED, false, 1)
