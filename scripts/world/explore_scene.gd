class_name ExploreScene
extends Node2D
## Free roam (port of scenes/ExploreScene.ts): walk an unlocked region with no contract and no
## target, gather resources, and extract at the Guild beacon to bank them. Leaving any other way
## loses the unbanked pack. Hazards still bite, but cannot down you.

const ZOOM := 2.0

var region_id := ""
var world: TileWorld
var overlay: Node2D
var hunter: Hunter
var stage: AreaStage
var camera: Camera2D
var stats: Dictionary
var elapsed_ms := 0.0
var transit := false
var ended := false
var near_node := {}
var near_seal := {}
var near_beacon := false
var look := Vector2.ZERO
var ui: CanvasLayer
var root: Control
var top: Label
var objective_l: Label
var prompt_l: Label
var banner_t: Label
var banner_s: Label
var mapc: Control
var minimap: ImageTexture
var _fade: ColorRect
var _btw: Tween
var bot: RefCounted

func _ready() -> void:
	region_id = Game.explore.get("regionId", "")
	if region_id == "":
		Game.goto("res://scenes/hub.tscn")
		return
	Music.play("explore")
	# A trip counts as an expedition, so spent nodes move toward respawning.
	Game.update(func(s): return Gathering.start_expedition(s))
	Game.field = {}
	Game.field_result = {"banked": {}, "lost": {}}
	stats = Game.stats()
	world = TileWorld.new()
	add_child(world)
	overlay = Node2D.new()
	overlay.z_index = 50
	world.add_child(overlay)
	stage = AreaStage.new()
	stage.setup(Content.regions[region_id], 1, world, overlay)
	add_child(stage)
	var start: String = Content.regions[region_id]["startArea"]
	world.build(stage.area_map(start))
	hunter = Hunter.new()
	hunter.setup(stats, world, overlay)
	hunter.combat_enabled = false
	world.entities.add_child(hunter)
	if Iso.FIELD:
		Iso.enter(world, hunter)
	camera = Camera2D.new()
	camera.zoom = Vector2(ZOOM, ZOOM)
	add_child(camera)
	camera.make_current()
	add_child(Rain.new())
	Mood.attach(self, hunter)
	_build_ui()
	_load_area(start)
	create_tween().tween_property(_fade, "modulate:a", 0.0, 0.5)
	get_tree().create_timer(0.6).timeout.connect(func():
		_banner("FREE ROAM: %s" % Content.regions[region_id]["name"].to_upper(), "Gather what you find. Only what you bank at the Guild beacon is kept.", Pal.CYAN))
	Dev.on_explore_ready(self)

func _build_ui() -> void:
	ui = CanvasLayer.new()
	ui.layer = 10
	add_child(ui)
	root = Control.new()
	root.size = Vector2(UI.W, UI.H)
	root.theme = UI.theme()
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui.add_child(root)
	var p := UI.panel(10, 10, 360, 70, Pal.LIME, 0.85)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(p)
	top = UI.label("", 20)
	p.add_child(UI.place(top, 14, 8))
	objective_l = UI.para("", 300, 20, Pal.PAPER)
	root.add_child(UI.place(objective_l, UI.W - 320, 130))
	objective_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	root.add_child(UI.place(UI.label(UI.key_for("pause") + ": leave (unbanked pack is lost)", 16, Pal.MUTED, false, 4), 14, UI.H - 26))
	prompt_l = UI.label("", 12, Color.WHITE, true, 4)
	prompt_l.size = Vector2(UI.W, 20)
	prompt_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(UI.place(prompt_l, 0, UI.H - 56))
	banner_t = UI.label("", 16, Pal.CYAN, true, 5)
	banner_t.size.x = UI.W
	banner_t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(UI.place(banner_t, 0, Hud.BANNER_Y))
	banner_s = UI.para("", 520, 22)
	banner_s.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(UI.place(banner_s, 220, Hud.BANNER_Y + 24))
	mapc = Control.new()
	mapc.size = root.size
	mapc.mouse_filter = Control.MOUSE_FILTER_IGNORE
	mapc.draw.connect(_draw_map)
	root.add_child(mapc)
	_fade = ColorRect.new()
	_fade.color = Pal.VOID
	_fade.size = Vector2(UI.W, UI.H)
	_fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var fl := CanvasLayer.new()
	fl.layer = 20
	fl.add_child(_fade)
	add_child(fl)

func _banner(t: String, s: String, c: Color) -> void:
	banner_t.text = t
	banner_t.add_theme_color_override(&"font_color", c)
	banner_s.text = s
	banner_t.modulate.a = 1
	banner_s.modulate.a = 1
	if _btw:
		_btw.kill()
	_btw = create_tween()
	_btw.tween_interval(2.6)
	_btw.tween_property(banner_t, "modulate:a", 0.0, 0.5)
	_btw.parallel().tween_property(banner_s, "modulate:a", 0.0, 0.5)

func _load_area(id: String, via := "") -> void:
	hunter.position = stage.load_area(id, via)
	hunter.snap_drawn()
	hunter.velocity = Vector2.ZERO
	camera.limit_right = int(world.pixel_size().x)
	camera.limit_bottom = int(world.pixel_size().y)
	camera.position = hunter.position
	if Iso.active:
		world.iso_blocks()
		Iso.limit_camera(camera, world)
		camera.position = world.to_global(hunter.position)
	camera.reset_smoothing()
	var img := Image.create(world.w, world.h, false, Image.FORMAT_RGBA8)
	for y in world.h:
		for x in world.w:
			img.set_pixel(x, y, Color("#2a2650") if world.astar.is_point_solid(Vector2i(x, y)) else Color("#12102a"))
	minimap = ImageTexture.create_from_image(img)
	_update_objective()

func _update_objective() -> void:
	var b = Content.regions[region_id].get("beacon")
	objective_l.text = ("Bank your pack at the Guild beacon in %s" % stage.area_name(b["area"]) if b != null else "the start area") \
		if Gathering.pack_count(Game.field) > 0 else "Explore and gather. Nodes refill after two more trips."

func _take_exit(e: Dictionary) -> void:
	if transit or ended:
		return
	transit = true
	var tw := create_tween()
	tw.tween_property(_fade, "modulate:a", 1.0, 0.2)
	tw.tween_callback(func():
		_load_area(e["to"], e["toExit"])
		transit = false)
	tw.tween_property(_fade, "modulate:a", 0.0, 0.26)

## Banks the pack at the beacon and returns to the hub.
func extract() -> void:
	if ended:
		return
	ended = true
	var banked := stage.bank()
	Game.field_result = {"banked": banked, "lost": {}}
	_banner("EXTRACTED", ("Banked: " + Gathering.pack_line(banked)) if not banked.is_empty() else "Nothing gathered this trip.", Pal.LIME)
	get_tree().create_timer(2.0).timeout.connect(func(): leave(false))

## Returns to the hub. Without extracting, the unbanked pack is lost.
func leave(lose := true) -> void:
	ended = true
	if lose:
		Game.field_result = {"banked": {}, "lost": Game.field}
		Game.field = {}
	Game.explore = {}
	var tw := create_tween()
	tw.tween_property(_fade, "modulate:a", 1.0, 0.4)
	tw.tween_callback(func(): Game.goto("res://scenes/hub.tscn"))

func _unhandled_input(e: InputEvent) -> void:
	if e.is_action_pressed("pause") and not ended:
		leave(true)

func _physics_process(dt: float) -> void:
	if transit:
		return
	var v := Input.get_vector("move_left", "move_right", "move_up", "move_down")
	if Iso.active:
		v = Iso.screen_dir_to_flat(v)
	var f := {"moveX": v.x, "moveY": v.y, "interact": Input.is_action_just_pressed("interact"), "dodge": Input.is_action_just_pressed("dodge")}
	if bot != null:
		f = bot.frame(self, f)
	if ended:
		f = {"moveX": 0.0, "moveY": 0.0}
	elapsed_ms += dt * 1000
	hunter.step(dt, f, func(): return false)
	if ended:
		return
	var ex := stage.exit_at(hunter.position)
	if not ex.is_empty():
		_take_exit(ex)
		return
	near_node = stage.near_node(hunter.position)
	near_beacon = stage.near_beacon(hunter.position)
	near_seal = stage.near_seal(hunter.position)
	# Hazards still bite in free roam, but cannot down you: there is nothing to fail.
	var hz := stage.update_hazards(elapsed_ms, hunter.position)
	if not hz.is_empty() and hunter.hp > 1:
		var dmg := mini(hunter.hp - 1, Combat.incoming_damage(float(hz["damage"]), float(stats["defense"])))
		if hunter.take_hit(dmg, AreaStage._hz_rect(hz).get_center()):
			FX.damage_number(overlay, hunter.position + Vector2(0, -36), dmg, Pal.RED)
	if not near_node.is_empty():
		prompt_l.text = UI.use_key() + ": GATHER %s" % Content.gathering["GATHER_KINDS"][near_node["kind"]]["label"]
	elif not near_seal.is_empty():
		prompt_l.text = UI.use_key() + ": OPEN SHORTCUT" if near_seal["canOpen"] else "SEALED. OPENS FROM THE OTHER SIDE"
	elif near_beacon:
		prompt_l.text = UI.use_key() + ": BANK AND EXTRACT" if Gathering.pack_count(Game.field) > 0 else UI.use_key() + ": EXTRACT TO THE HUB"
	else:
		prompt_l.text = ""
	if not f.get("interact", false):
		return
	if not near_node.is_empty():
		stage.gather(near_node)
		_update_objective()
	elif not near_seal.is_empty() and near_seal["canOpen"]:
		var e: Dictionary = near_seal["exit"]
		stage.open_seal(e)
		_banner("SHORTCUT OPENED", "A direct way to %s. It stays open from now on." % stage.area_name(e["to"]), Pal.AMBER)
	elif near_beacon:
		extract()

func _process(dt: float) -> void:
	if hunter == null:
		return
	var lw := Iso.follow(0.04, dt)
	look.x += (-hunter.fx * 28 - look.x) * lw
	look.y += (-hunter.fy * 18 + 18 - look.y) * lw
	var target := Iso.drawn_flat(world, hunter) - look * 0.5 + Vector2(0, -12)
	if Iso.active:
		target = world.to_global(target)
		Iso.sort(world.entities)
		Iso.fade_occluders(world, hunter)
	camera.position = camera.position.lerp(target, Iso.follow(0.1, dt))
	camera.offset = Shake.offset(dt)
	top.text = "%s // %s\nHP %d/%d   PACK %d" % [Content.regions[region_id]["name"].to_upper(), stage.area_name().to_upper(), hunter.hp, int(stats["maxHp"]), Gathering.pack_count(Game.field)]
	mapc.queue_redraw()

func _draw_map() -> void:
	if minimap == null:
		return
	var mw := 200.0
	var mh := mw * world.h / world.w
	var mx := UI.W - 14 - mw
	var my := 12.0
	mapc.draw_rect(Rect2(mx - 4, my - 4, mw + 8, mh + 8), Color(Pal.INK, 0.85))
	mapc.draw_texture_rect(minimap, Rect2(mx, my, mw, mh), false, Color(1, 1, 1, 0.9))
	mapc.draw_rect(Rect2(mx - 4, my - 4, mw + 8, mh + 8), Color(Pal.LIME_DIM, 0.8), false, 2)
	var sc := mw / (world.w * TileWorld.TILE)
	for n in stage.nodes:
		if n["ready"]:
			mapc.draw_rect(Rect2(mx + n["pos"].x * sc - 1.5, my + n["pos"].y * sc - 1.5, 3, 3), Color(Content.gathering["GATHER_KINDS"][n["kind"]]["color"]))
	if stage.beacon != Vector2.INF:
		mapc.draw_rect(Rect2(mx + stage.beacon.x * sc - 2, my + stage.beacon.y * sc - 3, 4, 6), Pal.CYAN)
	mapc.draw_rect(Rect2(mx + hunter.position.x * sc - 2, my + hunter.position.y * sc - 2, 4, 4), Pal.CYAN)
	objective_l.position.y = 24 + mh + 8

func _exit_tree() -> void:
	Iso.active = false
