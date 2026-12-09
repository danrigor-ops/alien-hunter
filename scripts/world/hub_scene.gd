class_name HubScene
extends Node2D
## Nexus District hub (port of scenes/HubScene.ts, slice 1): walk the plaza, use the contract
## board, the Bioforge, the supply market and your quarters' locker. Story cast arrives in slice 3.

const ZOOM := 2.0
const STATIONS := {
	"board": ["CONTRACT BOARD", Pal.AMBER], "gate": ["GHOST RAIL GATE", Pal.CYAN], "forge": ["BIOFORGE", Color("#ff6a2a")],
	"kiosk": ["SUPPLY MARKET", Pal.MAGENTA], "quarters": ["LOCKER", Pal.AMBER], "clinic": ["AUGMENT CLINIC", Pal.LIME],
	"institute": ["XENOBIOLOGY INSTITUTE", Pal.CYAN],
}

var world: TileWorld
var overlay: Node2D
var hunter: Hunter
var camera: Camera2D
var ui_layer: CanvasLayer
var ui_root: Control
var info: Label
var prompt_label: Label
var near := ""
var panel: Overlay
var npcs: Array = []
var bot: RefCounted  # optional autopilot (Dev)

func _ready() -> void:
	var map: Dictionary = Content.maps["hub"]
	world = TileWorld.new()
	add_child(world)
	world.build(map)
	overlay = Node2D.new()
	overlay.z_index = 50
	world.add_child(overlay)
	hunter = Hunter.new()
	hunter.position = Vector2(float(map["spawn"]["x"]), float(map["spawn"]["y"]) + 20)
	hunter.setup(Game.stats(), world, overlay)
	hunter.combat_enabled = false
	world.entities.add_child(hunter)
	var pts: Dictionary = map["points"]
	_npc("npcA", pts["npcA"], "Dex: Ghost Rail eats rookies. Read the tracks before you swing.")
	_npc("npcB", pts["npcB"], "Ivo: Break the crest and it can't vanish on you. Trust me.")
	_npc("npcB", pts["clerk"], "Clerk: The board's on your left. Contracts pay on completion.")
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
	var hint := UI.label("Move: WASD / Arrows   Interact: E   Title: Esc", 18, Pal.MUTED, false, 4)
	ui_root.add_child(UI.place(hint, UI.W - 380, 10))
	prompt_label = UI.label("", 12, Color.WHITE, true, 4)
	prompt_label.size = Vector2(UI.W, 20)
	prompt_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ui_root.add_child(UI.place(prompt_label, 0, UI.H - 50))
	if Game.save.get("pendingRewards") != null and not Game.save["pendingRewards"]["claimed"]:
		Game.update(Hunt.claim_pending)
	Dev.on_hub_ready(self)

func _npc(look: String, at: Dictionary, line: String) -> void:
	var s := AnimatedSprite2D.new()
	s.sprite_frames = HunterVisual.placeholder_frames("hunter-%s-%s-guild-guild-guild" % [look, look])
	s.centered = false
	s.offset = Vector2(-16, -46)
	s.play("idle_down")
	s.speed_scale = 0.6
	var n := Node2D.new()
	n.position = Vector2(float(at["x"]), float(at["y"]))
	n.add_child(s)
	world.entities.add_child(n)
	npcs.append({"pos": n.position, "line": line})

func _physics_process(dt: float) -> void:
	if panel != null:
		hunter.step(dt, {"moveX": 0.0, "moveY": 0.0})
		return
	var v := Input.get_vector("move_left", "move_right", "move_up", "move_down")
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
	prompt_label.text = ("E: %s" % STATIONS[near][0]) if near != "" else talk
	if f.get("interact", false) and near != "":
		open(near)

func _process(_dt: float) -> void:
	camera.position = camera.position.lerp(hunter.position + Vector2(0, -12), 0.12)
	var st: Dictionary = Game.save
	info.text = "CREDITS %d   MEDGELS %d\nHR %d   %d HRXP" % [int(st["credits"]), int(st["inventory"].get("medgel", 0)), int(st["progression"]["hunterRank"]), int(st["progression"]["hrXp"])]

func _unhandled_input(e: InputEvent) -> void:
	if panel == null and e.is_action_pressed("pause"):
		Game.goto("res://scenes/title.tscn")

func open(id: String) -> void:
	Sfx.play("ui")
	match id:
		"board", "gate": panel = BoardPanel.new()
		"forge": panel = ForgePanel.new("craft")
		"quarters": panel = ForgePanel.new("equip")
		"kiosk": panel = KioskPanel.new()
		_: panel = NoticePanel.new(STATIONS[id][0], _notice(id))
	panel.closed.connect(func():
		panel = null
		hunter.set_stats(Game.stats()))
	ui_root.add_child(panel)

func _notice(id: String) -> String:
	if id == "clinic":
		return "Augments install here. The Augment Clinic arrives in port slice 2 with the rest of the gear systems."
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
