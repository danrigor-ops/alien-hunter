class_name HubScene
extends Node2D
## Nexus District hub (port of scenes/HubScene.ts): walk the plaza and use the six facilities, the
## gate out, and the story cast. Amber markers point at the next story step, cyan ones at side quests.

const ZOOM := 2.0
## Isometric view prototype (Dennis picked the isometric look, 2026-12-11). Flat view if false.
const ISO := false
const ISO_ZOOM := 1.6
## Which panel, and which tab of it, each station opens.
const FACILITIES := {"board": ["board", ""], "gate": ["board", ""], "forge": ["forge", "craft"], "clinic": ["forge", "augment"],
	"quarters": ["forge", "equip"], "kiosk": ["kiosk", "supplies"], "institute": ["kiosk", "exchange"]}
## Story cast looks reuse hunter pieces until real sprites arrive.
const CAST_LOOKS := {"mara": "npcB-npcA", "jax": "chitin-npcA", "sera": "glass-npcB", "nyx": "riftfang-npcB"}
const STATIONS := {
	"board": ["CONTRACT BOARD", Pal.AMBER], "gate": ["DEPLOY (CONTRACTS, FREE ROAM)", Pal.CYAN], "forge": ["BIOFORGE", Color("#ff6a2a")],
	"kiosk": ["SUPPLY MARKET", Pal.MAGENTA], "quarters": ["LOCKER", Pal.AMBER], "clinic": ["AUGMENT CLINIC", Pal.LIME],
	"institute": ["XENOBIOLOGY INSTITUTE: SRC EXCHANGE", Pal.CYAN],
}

var world: TileWorld
var overlay: Node2D
var hunter: Hunter
var camera: Camera2D
var ui_layer: CanvasLayer
var ui_root: Control
var info: Label
var prompt_label: Label
var hint_label: Label
var goal_panel: NeonPanel
var goal_label: Label
var near := ""
var panel: Overlay
var npcs: Array = []
## Story cast: {npc, pos, marker}.
var cast: Array = []
var line_idx := {}
var talk_name := ""
var bot: RefCounted  # optional autopilot (Dev)

func _ready() -> void:
	Music.play("hub")
	var map: Dictionary = Content.maps["hub"]
	world = TileWorld.new()
	add_child(world)
	world.build(map)
	overlay = Node2D.new()
	overlay.z_index = 50
	world.add_child(overlay)
	hunter = Hunter.new()
	hunter.position = Vector2(float(map["spawn"]["x"]), float(map["spawn"]["y"]) + 20)
	hunter.snap_drawn()
	hunter.setup(Game.stats(), world, overlay)
	hunter.combat_enabled = false
	world.entities.add_child(hunter)
	Mood.attach(self, hunter)
	var pts: Dictionary = map["points"]
	_npc("npcA", pts["npcA"], "Dex: Ghost Rail eats rookies. Read the tracks before you swing.")
	_npc("npcB", pts["npcB"], "Ivo: Break the crest and it can't vanish on you. Trust me.")
	for c in Content.story["HUB_CAST"]:
		var at: Dictionary = pts[c["point"]]
		var look: String = CAST_LOOKS.get(c["npc"], "npcB-npcA")
		var parts := look.split("-")
		var n := _npc_body(parts[0], parts[1], at, c["npc"])
		var m := Polygon2D.new()
		m.polygon = PackedVector2Array([Vector2(-4, 0), Vector2(4, 0), Vector2(0, 6)])
		m.position = Vector2(0, -56)
		m.visible = false
		n.add_child(m)
		cast.append({"npc": c["npc"], "pos": n.position + Vector2(0, 22 if c["point"] == "clerk" else 0), "marker": m})
	camera = Camera2D.new()
	camera.zoom = Vector2(ZOOM, ZOOM)
	camera.limit_right = int(world.pixel_size().x)
	camera.limit_bottom = int(world.pixel_size().y)
	camera.position = hunter.position
	add_child(camera)
	camera.make_current()
	ui_layer = CanvasLayer.new()
	ui_layer.layer = 10
	add_child(ui_layer)
	ui_root = Control.new()
	ui_root.size = Vector2(UI.W, UI.H)
	ui_root.theme = UI.theme()
	ui_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui_layer.add_child(ui_root)
	var p := UI.panel(10, 10, 330, 92, Pal.AMBER, 0.85)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui_root.add_child(p)
	p.add_child(UI.place(UI.label("NEXUS DISTRICT // HUNTER GUILD", 9, Pal.AMBER, true), 14, 12))
	info = UI.label("", 22)
	p.add_child(UI.place(info, 14, 30))
	# Next goal: the story's next step, always on screen in the hub (v0.71.1).
	goal_panel = UI.panel(10, 106, 330, 62, Pal.LIME, 0.85)
	goal_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui_root.add_child(goal_panel)
	goal_panel.add_child(UI.place(UI.label("NEXT GOAL", 8, Pal.LIME, true), 14, 9))
	goal_label = UI.para("", 304, 17)
	goal_panel.add_child(UI.place(goal_label, 14, 20))
	hint_label = UI.label(_hint_text(), 18, Pal.MUTED, false, 4)
	hint_label.size = Vector2(370, 20)
	hint_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	ui_root.add_child(UI.place(hint_label, UI.W - 380, 10))
	prompt_label = UI.label("", 12, Color.WHITE, true, 4)
	prompt_label.size = Vector2(UI.W, 20)
	prompt_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ui_root.add_child(UI.place(prompt_label, 0, UI.H - 50))
	if Game.save.get("pendingRewards") != null and not Game.save["pendingRewards"]["claimed"]:
		Game.update(Hunt.claim_pending)
	# Story steps finished elsewhere (a contract cleared) play their scenes on arrival.
	var story := Story.advance(Game.save)
	if not story["scenes"].is_empty():
		Game.update(func(_s): return story["save"])
		get_tree().create_timer(0.7).timeout.connect(func(): play_story(story["scenes"]))
	# A free-roam trip's result.
	var fr: Dictionary = Game.field_result
	if not fr["banked"].is_empty() or not fr["lost"].is_empty():
		Game.field_result = {"banked": {}, "lost": {}}
		get_tree().create_timer(0.4).timeout.connect(func():
			prompt_label.text = ("BANKED: " + Gathering.pack_line(fr["banked"])) if not fr["banked"].is_empty() else ("UNBANKED PACK LOST: " + Gathering.pack_line(fr["lost"])))
	if ISO:
		_go_iso()
	Dev.on_hub_ready(self)

func _go_iso() -> void:
	Iso.active = true
	world.transform = Iso.BASIS
	world.entities.y_sort_enabled = false
	overlay.z_index = 4050
	hunter.visual.transform = Iso.UPRIGHT
	for n in world.entities.get_children():
		# Shop signs live on the building faces: bring them in front of the wall and lift them up it.
		if n is Node2D and n.position.y < 72 and not (n is CharacterBody2D):
			n.set_meta("iso_bias", 12)
	world.iso_floor()
	world.iso_blocks()
	for n in world.entities.get_children():
		if not n.has_node("Upright"):
			continue
		if n.has_meta("iso_bias") and n.position.y < 40:
			n.position.y = 66
			n.get_node("Upright").position = Iso.UPRIGHT.basis_xform(Vector2(0, -34))
		else:
			_lift(n, n.get_node("Upright"))
	var px := world.pixel_size()
	camera.zoom = Vector2(ISO_ZOOM, ISO_ZOOM)
	camera.limit_left = int(-px.y) - 16
	camera.limit_right = int(px.x) + 16
	camera.limit_top = -80
	camera.limit_bottom = int((px.x + px.y) * 0.5) + 16
	camera.position = world.to_global(hunter.position)
	camera.reset_smoothing()

## Raises (or lowers) an upright holder to the floor height under its node.
func _lift(n: Node2D, up: Node2D) -> void:
	var hh := world.height_at(n.position)
	up.position = Iso.UPRIGHT.basis_xform(Vector2(0, -hh))
	if hh > 0.0:
		n.set_meta("iso_bias", int(hh / 2.0) + 1)
	elif n.has_meta("iso_bias") and int(n.get_meta("iso_bias")) > 0:
		n.remove_meta("iso_bias")

func _exit_tree() -> void:
	Iso.active = false

## Plays story cutscenes over the hub.
func play_story(scenes: Array) -> void:
	if scenes.is_empty() or panel != null:
		return
	panel = DialoguePanel.new(scenes)
	panel.closed.connect(func(): panel = null)
	ui_root.add_child(panel)

func _npc(look: String, at: Dictionary, line: String) -> void:
	var n := _npc_body(look, look, at, look)
	npcs.append({"pos": n.position, "line": line})

## cast_id picks the knight-style sheet art/hunter/chibi/cast-<id>.png (tools/draw_hunter_chibi.py CAST);
## without it the old placeholder look (body, head) is used.
func _npc_body(body: String, head: String, at: Dictionary, cast_id := "") -> Node2D:
	var s := AnimatedSprite2D.new()
	var knight := Art.CHIBI_DIR + "cast-%s.png" % cast_id
	var chibi := cast_id != "" and ResourceLoader.exists(knight)
	if chibi:
		s.sprite_frames = HunterVisual.sheet_frames(load(knight), Art.CHIBI_FRAME)
		s.offset = Vector2(-Art.CHIBI_FRAME.x / 2.0, -Art.CHIBI_FOOT)
	else:
		s.sprite_frames = HunterVisual.placeholder_frames("hunter-%s-%s-guild-guild-guild" % [body, head])
		s.offset = Vector2(-16, -46)
	s.centered = false
	s.play("idle_down")
	s.speed_scale = 0.6
	var n := Node2D.new()
	n.position = Vector2(float(at["x"]), float(at["y"]))
	# same size as the hunter (v0.71, v0.73)
	n.scale = Vector2.ONE * (HunterVisual.CHIBI_SCALE if chibi else HunterVisual.PLACEHOLDER_SCALE)
	n.add_child(s)
	world.entities.add_child(n)
	return n

func _physics_process(dt: float) -> void:
	if panel != null:
		hunter.step(dt, {"moveX": 0.0, "moveY": 0.0})
		return
	var v := Input.get_vector("move_left", "move_right", "move_up", "move_down")
	if Iso.active:
		v = Iso.screen_dir_to_flat(v)
	var f := {"moveX": v.x, "moveY": v.y, "interact": Input.is_action_just_pressed("interact")}
	if bot != null:
		f = bot.frame(self, f)
	hunter.step(dt, f)
	near = ""
	var best := 30.0
	var pts: Dictionary = world.map["points"]
	for id in STATIONS:
		if not pts.has(id):
			continue
		var d := hunter.position.distance_to(Vector2(float(pts[id]["x"]), float(pts[id]["y"])))
		if d < best:
			best = d
			near = id
	var talk := ""
	for n in npcs:
		if hunter.position.distance_to(n["pos"]) < 26:
			talk = n["line"]
	for c in cast:
		var d: float = hunter.position.distance_to(c["pos"])
		if d < 24 and d < best:
			best = d
			near = c["npc"]
	if near != "" and STATIONS.has(near):
		prompt_label.text = "%s: %s" % [UI.use_key(), STATIONS[near][0]]
	elif near != "":
		prompt_label.text = "%s: TALK: %s" % [UI.use_key(), Content.story["NPCS"][near]["name"]]
	elif talk != "" or prompt_label.text.begins_with(UI.use_key() + ":"):
		prompt_label.text = talk
	if f.get("interact", false) and near != "":
		open(near)

func _hint_text() -> String:
	return "Move: %s   Interact: %s   Menu: %s" % [UI.move_keys().replace(" or the arrows", "").replace("your ", "").replace("the ", ""), UI.key_for("interact"), UI.key_for("pause")]

func _process(dt: float) -> void:
	hint_label.text = _hint_text()
	var bob := roundf(sin(Time.get_ticks_msec() / 220.0) * 2)
	for c in cast:
		var story := Story.has_story_for(Game.save, c["npc"])
		var quest := not story and not SideQuests.quest_for(Game.save, c["npc"]).is_empty()
		c["marker"].visible = (story or quest) and panel == null
		c["marker"].color = Pal.AMBER if story else Pal.CYAN
		c["marker"].position.y = -56 + bob
	if Iso.active:
		_lift(hunter, hunter.visual)
		hunter.visual.transform = Transform2D(Iso.UPRIGHT.x, Iso.UPRIGHT.y, hunter.visual.position)
		Iso.sort(world.entities)
		camera.position = camera.position.lerp(world.to_global(Iso.drawn_flat(world, hunter)) + Vector2(0, -20), Iso.follow(0.12, dt))
	else:
		camera.position = camera.position.lerp(Iso.drawn_flat(world, hunter) + Vector2(0, -12), Iso.follow(0.12, dt))
	var st: Dictionary = Game.save
	goal_label.text = Story.objective_line(st)
	goal_panel.size.y = 28.0 + goal_label.get_line_height() * maxf(1.0, goal_label.get_line_count())
	info.text = "CREDITS %d   MEDGELS %d\nHR %d   %d HRXP" % [int(st["credits"]), int(st["inventory"].get("medgel", 0)), int(st["progression"]["hunterRank"]), int(st["progression"]["hrXp"])]

func _unhandled_input(e: InputEvent) -> void:
	if panel == null and e.is_action_pressed("pause"):
		get_viewport().set_input_as_handled()
		_menu()

## Esc in the hub: journal, research notes, or back to the title.
func _menu() -> void:
	var m := Overlay.new()
	var p := UI.panel(UI.W / 2.0 - 170, 130, 340, 270, Pal.AMBER)
	m.add_child(p)
	p.add_child(UI.place(UI.label("NEXUS DISTRICT", 14, Pal.AMBER, true), 24, 18))
	var box := VBoxContainer.new()
	box.position = Vector2(40, 60)
	box.add_theme_constant_override(&"separation", 10)
	p.add_child(box)
	var res := UI.button("RESUME", func(): m.close(), 260, 34)
	box.add_child(res)
	box.add_child(UI.button("JOURNAL", func():
		m.queue_free()
		_show(JournalPanel.new()), 260, 34, 12, Pal.MAGENTA))
	box.add_child(UI.button("FIELD RESEARCH", func():
		m.queue_free()
		_show(NoticePanel.new("XENOBIOLOGY // FIELD RESEARCH", _notice("institute"))), 260, 34, 12, Pal.CYAN))
	box.add_child(UI.button("TITLE SCREEN", func(): Game.goto("res://scenes/title.tscn"), 260, 34, 12, Pal.RED))
	res.call_deferred("grab_focus")
	_show(m)

func _show(o: Overlay) -> void:
	panel = o
	panel.closed.connect(func():
		panel = null
		hunter.set_stats(Game.stats()))
	ui_root.add_child(panel)

func open(id: String) -> void:
	Sfx.play("ui")
	if Content.story["NPCS"].has(id):
		_talk(id)
		return
	var fac: Array = FACILITIES.get(id, ["", ""])
	match fac[0]:
		"board": panel = BoardPanel.new()
		"forge": panel = ForgePanel.new(fac[1])
		"kiosk": panel = KioskPanel.new(fac[1])
		_: panel = NoticePanel.new(STATIONS[id][0], _notice(id))
	panel.closed.connect(func():
		panel = null
		hunter.set_stats(Game.stats()))
	ui_root.add_child(panel)

## A cast member: the story step if it is theirs, then a quest to hand in or offer, then small talk.
func _talk(npc: String) -> void:
	var r := Story.talk_to(Game.save, npc)
	if not r.is_empty():
		Game.update(func(_s): return r["save"])
		play_story(r["scenes"])
		return
	var q := SideQuests.quest_for(Game.save, npc)
	if not q.is_empty():
		var cid := "sq:%s" % q["quest"]["id"]
		if q["action"] == "turnIn":
			Game.update(func(s): return SideQuests.turn_in(s, q["quest"]["id"]))
			play_story([cid + ":done"])
		else:
			play_story([cid + ":offer"])
		return
	var lines: Array = Content.story["IDLE_LINES"].get(npc, [])
	if lines.is_empty():
		return
	var i: int = line_idx.get(npc, 0)
	line_idx[npc] = (i + 1) % lines.size()
	prompt_label.text = "%s: %s" % [Content.story["NPCS"][npc]["name"], lines[i]]

func _notice(id: String) -> String:
	var lines := []
	for sp in Game.save["research"]:
		var r := Research.research_of(Game.save, sp)
		lines.append("%s: RL %d (%d RLXP, %d SRC)" % [sp.capitalize(), r["rl"], r["rlXp"], r["src"]])
		for n in Content.research["RESEARCH_NOTES"].get(sp, []):
			if int(n["rl"]) <= r["rl"]:
				lines.append("  - " + n["text"])
	if lines.is_empty():
		return "No field research yet. Hunt something and the institute will start a file on it."
	return "\n".join(lines)
