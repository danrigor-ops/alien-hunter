class_name DialoguePanel
extends Overlay
## Story conversations (port of scenes/DialogueScene.ts): plays a queue of cutscenes with typed
## lines and the speaker's portrait (art/portraits/<id>.png, code-drawn stand-in if missing). Any line can be skipped; SKIP jumps past the rest, but a choice
## always waits for an answer. Side quest offers end in ACCEPT / NOT NOW.

const CHAR_MS := 22.0
const BOX_Y := UI.H - 184

var queue: Array = []
var on_done: Callable
var lines: Array = []
var line_idx := 0
var scene_id := ""
var shown := 0
var type_ms := 0.0
var in_choice := false
var portrait: Control
var placeholder_l: Label
var who := "hunter"
var name_l: Label
var title_l: Label
var body: Label
var hint: Label
var choice_box: VBoxContainer
var prompt_l: Label

func _init(scenes: Array, done := Callable()) -> void:
	super._init()
	queue = scenes.duplicate()
	on_done = done
	process_mode = Node.PROCESS_MODE_ALWAYS

func _ready() -> void:
	var p := UI.panel(20, BOX_Y, UI.W - 40, 168, Pal.CYAN, 0.94)
	add_child(p)
	portrait = Control.new()
	portrait.position = Vector2(16, 14)
	portrait.size = Vector2(120, 132)
	portrait.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	portrait.draw.connect(_draw_portrait)
	p.add_child(portrait)
	placeholder_l = UI.label("PLACEHOLDER", 14, Pal.MUTED)
	p.add_child(UI.place(placeholder_l, 42, 146))
	name_l = UI.label("", 11, Pal.AMBER, true)
	p.add_child(UI.place(name_l, 164, 16))
	title_l = UI.label("", 18, Pal.MUTED)
	p.add_child(UI.place(title_l, 164, 32))
	body = UI.para("", UI.W - 240, 25)
	p.add_child(UI.place(body, 164, 54))
	hint = UI.label("", 16, Pal.MUTED)
	p.add_child(UI.place(hint, UI.W - 260, 142))
	prompt_l = UI.label("", 11, Pal.AMBER, true)
	p.add_child(UI.place(prompt_l, 164, 18))
	choice_box = VBoxContainer.new()
	choice_box.position = Vector2(164, 48)
	choice_box.add_theme_constant_override(&"separation", 6)
	p.add_child(choice_box)
	var skip := UI.button("SKIP", skip_all, 92, 28, 10, Pal.AMBER)
	add_child(UI.place(skip, UI.W - 116, BOX_Y - 36))
	skip.focus_mode = Control.FOCUS_NONE
	_next_scene()

func _cut(id: String) -> Dictionary:
	return Content.story["CUTSCENES"].get(id, {})

## Drops lines written for a choice the hunter did not make.
func _lines_for(ls: Array) -> Array:
	return ls.filter(func(l): return not l.has("if") or Game.save["story"]["choices"].get(l["if"]["choice"], "") == l["if"]["option"])

func _next_scene() -> void:
	if queue.is_empty():
		_finish()
		return
	var id: String = queue.pop_front()
	var cut := _cut(id)
	if cut.is_empty():
		_next_scene()
		return
	scene_id = id
	Game.update(func(s): return Story.mark_seen(s, id))
	lines = _lines_for(cut["lines"])
	line_idx = -1
	in_choice = false
	_next_line()

func _choice_pending(cut: Dictionary) -> bool:
	var ch = cut.get("choice")
	return ch != null and not Game.save["story"]["choices"].has(ch["id"])

func _next_line() -> void:
	line_idx += 1
	if line_idx < lines.size():
		_show_line(lines[line_idx])
		return
	if not in_choice and _choice_pending(_cut(scene_id)):
		_show_choice()
		return
	_next_scene()

func _show_line(l: Dictionary) -> void:
	who = l["who"]
	_speaker(who)
	body.text = ""
	shown = 0
	type_ms = 0
	hint.text = "TAP: NEXT   II: SKIP" if Touch.device == "touch" else "%s: NEXT   %s: SKIP" % [UI.key_for("interact"), UI.key_for("pause")]

func _speaker(w: String) -> void:
	var npc: Dictionary = Content.story["NPCS"].get(w, {})
	if npc.is_empty():
		name_l.text = "YOU"
		name_l.add_theme_color_override(&"font_color", Pal.CYAN)
		title_l.text = "Guild hunter"
	else:
		var fac: Dictionary = Content.story["FACTIONS"][npc["faction"]]
		name_l.text = npc["name"]
		name_l.add_theme_color_override(&"font_color", Color(fac["color"]))
		title_l.text = "%s // %s" % [npc["title"], fac["name"]]
	portrait.queue_redraw()

## Portrait art for a speaker id ("hunter" is the player), drawn at 2x into the 120x132 frame.
## Cached: a texture loaded inside _draw and dropped is freed before it renders (white square).
static var _portraits := {}
static func portrait_tex(id: String) -> Texture2D:
	if not _portraits.has(id):
		var p := "res://art/portraits/%s.png" % id
		_portraits[id] = load(p) if ResourceLoader.exists(p) else null
	return _portraits[id]

## The speaker's portrait on a tint of their faction colour; code-drawn stand-in when there is no art.
func _draw_portrait() -> void:
	var npc: Dictionary = Content.story["NPCS"].get(who, {})
	var accent: Color = Color(Content.story["FACTIONS"][npc["faction"]]["color"]) if not npc.is_empty() else Pal.CYAN
	var w := 120.0
	var h := 132.0
	portrait.draw_rect(Rect2(0, 0, w, h), Color(accent, 0.16))
	var art := portrait_tex(who if not npc.is_empty() else "hunter")
	placeholder_l.visible = art == null
	if art != null:
		portrait.draw_texture_rect(art, Rect2(0, 0, w, h), false)
		portrait.draw_rect(Rect2(0, 0, w, h), Color(accent, 0.8), false, 2)
		return
	portrait.draw_rect(Rect2(0, 0, w, h), Color(accent, 0.8), false, 2)
	var tone := Color(npc.get("tone", "#2a2c4a"))
	var hair := Color(npc.get("hair", "#1a1c34"))
	portrait.draw_rect(Rect2(18, 92, w - 36, h - 92), Color(accent, 0.55))
	portrait.draw_rect(Rect2(38, 34, 44, 54), tone)
	portrait.draw_rect(Rect2(34, 24, 52, 18), hair)
	portrait.draw_rect(Rect2(34, 24, 8, 40), hair)
	if npc.is_empty():
		portrait.draw_rect(Rect2(40, 52, 40, 8), Pal.CYAN)
	else:
		portrait.draw_rect(Rect2(48, 56, 6, 4), Color("#0b0a1c"))
		portrait.draw_rect(Rect2(66, 56, 6, 4), Color("#0b0a1c"))

func _show_choice() -> void:
	var ch: Dictionary = _cut(scene_id)["choice"]
	in_choice = true
	body.text = ""
	hint.text = ""
	prompt_l.text = ch["prompt"]
	who = "hunter"
	_speaker("hunter")
	name_l.text = ""
	title_l.text = ""
	for c in choice_box.get_children():
		c.queue_free()
	var first: Button = null
	for o in ch["options"]:
		var oid: String = o["id"]
		var b := UI.button(o["label"], func(): _pick(oid), 560, 30, 10)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		choice_box.add_child(b)
		if first == null:
			first = b
	if first:
		first.call_deferred("grab_focus")

func _pick(option_id: String) -> void:
	var ch: Dictionary = _cut(scene_id)["choice"]
	var cid: String = ch["id"]
	# A side quest offer is not a story choice: NOT NOW records nothing.
	if cid.begins_with("sq:"):
		if option_id == "accept":
			Game.update(func(s): return SideQuests.accept(s, cid.substr(3)))
	else:
		Game.update(func(s): return Story.choose(s, cid, option_id))
	Sfx.play("ui")
	for c in choice_box.get_children():
		c.queue_free()
	prompt_l.text = ""
	var reply: Array = []
	for o in ch["options"]:
		if o["id"] == option_id:
			reply = o.get("reply", [])
	lines = _lines_for(reply)
	line_idx = -1
	_next_line()

func _advance() -> void:
	if in_choice and choice_box.get_child_count() > 0:
		return
	var full: String = lines[line_idx]["text"] if line_idx >= 0 and line_idx < lines.size() else ""
	if shown < full.length():
		shown = full.length()
		body.text = full
		return
	Sfx.play("ui")
	_next_line()

## Skips to the choice if this cutscene has one unanswered, otherwise past the queue.
func skip_all() -> void:
	if in_choice and choice_box.get_child_count() > 0:
		return
	if not in_choice and _choice_pending(_cut(scene_id)):
		lines = []
		line_idx = 0
		_show_choice()
		return
	for id in queue:
		Game.update(func(s): return Story.mark_seen(s, id))
	while not queue.is_empty():
		var id: String = queue.pop_front()
		if _choice_pending(_cut(id)):
			scene_id = id
			in_choice = false
			lines = []
			line_idx = 0
			_show_choice()
			return
	_finish()

func _finish() -> void:
	closed.emit()
	if on_done.is_valid():
		on_done.call()
	queue_free()

func close() -> void:
	skip_all()

## Click or tap anywhere advances (the panel's own controls would swallow it before _unhandled_input).
## Choice buttons still take their own clicks.
func _input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT and not e.is_echo():
		if not (in_choice and choice_box.get_child_count() > 0):
			get_viewport().set_input_as_handled()
			_advance()

func _unhandled_input(e: InputEvent) -> void:
	if e.is_action_pressed("ui_cancel") or e.is_action_pressed("pause"):
		get_viewport().set_input_as_handled()
		skip_all()
	elif e.is_action_pressed("interact") or e.is_action_pressed("attack") or e.is_action_pressed("ui_accept"):
		if not (in_choice and choice_box.get_child_count() > 0):
			get_viewport().set_input_as_handled()
			_advance()

func _process(dt: float) -> void:
	if Dev.active:
		# The autopilot reads nothing: it takes the first answer and moves on.
		if in_choice and choice_box.get_child_count() > 0:
			_pick(_cut(scene_id)["choice"]["options"][0]["id"])
		else:
			skip_all()
		return
	if line_idx < 0 or line_idx >= lines.size():
		return
	var full: String = lines[line_idx]["text"]
	if shown < full.length():
		type_ms += dt * 1000
		var n := mini(full.length(), int(type_ms / CHAR_MS))
		if n != shown:
			shown = n
			body.text = full.substr(0, n)
