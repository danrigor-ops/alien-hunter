extends CanvasLayer
## On-screen touch controls (port of the web build's TouchScene). Appears once the player touches
## the screen (or on a touchscreen device) and only in play scenes with no menu open.
## Left half: a floating move stick. Right side: buttons that send the same input actions as the
## keyboard and gamepad, so every scene reads them unchanged.

const STICK_R := 56.0
const BTNS := [
	# id, x, y, radius, label, colour, modes (hub/explore/hunt)
	["attack", -92, -96, 54, "ATK", "cyan", "hunt"],
	["dodge", -210, -62, 40, "DGE", "lime", "hunt explore"],
	["interact", -196, -170, 36, "USE", "amber", "hunt explore hub"],
	["item", -74, -210, 32, "MED", "green", "hunt"],
	["skill", -300, -112, 34, "SKL", "magenta", "hunt"],
	["trap", -300, -206, 30, "TRP", "violet", "hunt"],
	["pause", -40, -300, 24, "II", "paper", "hunt explore hub"],
]
const COLORS := {"cyan": Color("3ef2ff"), "lime": Color("b6ff3a"), "amber": Color("ffb43a"), "green": Color("5cff9d"),
	"magenta": Color("ff3ad6"), "violet": Color("a26bff"), "paper": Color("e8e6f0")}

var enabled := false          # a touch has been seen (or the device is a touchscreen)
## Last input device used: "kb", "pad" or "touch" (prompts name keys for it).
var device := "kb"
var visible_now := false
var mode := ""
var stick_finger := -1
var stick_origin := Vector2.ZERO
var stick_pos := Vector2.ZERO
var held := {}                # finger index -> button id
var canvas: Control

func _ready() -> void:
	layer = 50
	process_mode = Node.PROCESS_MODE_ALWAYS
	canvas = Control.new()
	canvas.size = Vector2(UI.W, UI.H)
	canvas.mouse_filter = Control.MOUSE_FILTER_IGNORE
	canvas.draw.connect(_draw_controls)
	add_child(canvas)
	enabled = DisplayServer.is_touchscreen_available() or OS.has_feature("mobile") or OS.has_feature("web_android") or OS.has_feature("web_ios")
	if enabled:
		device = "touch"

func _mode() -> String:
	var s := get_tree().current_scene
	if s == null or get_tree().paused:
		return ""
	for m in get_tree().get_nodes_in_group(&"modal"):
		if m is CanvasItem and (m as CanvasItem).is_visible_in_tree():
			return ""
	if s is HuntScene:
		return "hunt"
	if s is ExploreScene:
		return "explore"
	if s is HubScene:
		return "hub"
	return ""

func _process(_dt: float) -> void:
	var m := _mode() if enabled else ""
	if m != mode:
		if m == "":
			release_all()
		mode = m
	canvas.queue_redraw()

func btn_center(b: Array) -> Vector2:
	return Vector2(UI.W + float(b[1]), UI.H + float(b[2]))

func _shown(b: Array) -> bool:
	return mode != "" and mode in str(b[6]).split(" ")

func _send(action: String, pressed: bool, strength := 1.0) -> void:
	var ev := InputEventAction.new()
	ev.action = action
	ev.pressed = pressed
	ev.strength = strength if pressed else 0.0
	Input.parse_input_event(ev)

func _set_stick(v: Vector2) -> void:
	var pairs := [["move_left", -v.x], ["move_right", v.x], ["move_up", -v.y], ["move_down", v.y]]
	for p in pairs:
		var s: float = p[1]
		if s > 0.05:
			Input.action_press(p[0], clampf(s, 0, 1))
		else:
			Input.action_release(p[0])

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_APPLICATION_PAUSED:
		release_all()

func release_all() -> void:
	for f in held:
		_send(held[f], false)
	held.clear()
	stick_finger = -1
	_set_stick(Vector2.ZERO)

func _input(e: InputEvent) -> void:
	if e is InputEventScreenTouch or e is InputEventScreenDrag:
		if not enabled:
			enabled = true
		device = "touch"
	elif e is InputEventJoypadButton or (e is InputEventJoypadMotion and absf(e.axis_value) > 0.5):
		device = "pad"
	elif e is InputEventKey:
		device = "kb"
	if mode == "":
		return
	if e is InputEventScreenTouch:
		var t := e as InputEventScreenTouch
		if t.pressed:
			for b in BTNS:
				if _shown(b) and t.position.distance_to(btn_center(b)) <= float(b[3]) + 10:
					held[t.index] = b[0]
					_send(b[0], true)
					get_viewport().set_input_as_handled()
					return
			if t.position.x < UI.W * 0.5 and stick_finger == -1:
				stick_finger = t.index
				stick_origin = t.position
				stick_pos = t.position
				get_viewport().set_input_as_handled()
		else:
			if held.has(t.index):
				_send(held[t.index], false)
				held.erase(t.index)
				get_viewport().set_input_as_handled()
			if t.index == stick_finger:
				stick_finger = -1
				_set_stick(Vector2.ZERO)
				get_viewport().set_input_as_handled()
	elif e is InputEventScreenDrag:
		var d := e as InputEventScreenDrag
		if d.index == stick_finger:
			var off := d.position - stick_origin
			if off.length() > STICK_R:
				# The base follows a finger that drifts too far, so the stick never "sticks".
				stick_origin = d.position - off.normalized() * STICK_R
				off = d.position - stick_origin
			stick_pos = d.position
			var v := off / STICK_R
			_set_stick(v if v.length() > 0.18 else Vector2.ZERO)
			get_viewport().set_input_as_handled()

func _draw_controls() -> void:
	if mode == "":
		return
	var font := UI.head_font()
	for b in BTNS:
		if not _shown(b):
			continue
		var c: Vector2 = btn_center(b)
		var r := float(b[3])
		var col: Color = COLORS[b[5]]
		var down: bool = b[0] in held.values()
		canvas.draw_circle(c, r, Color(col, 0.28 if down else 0.12))
		canvas.draw_arc(c, r, 0, TAU, 40, Color(col, 0.75), 2.0)
		var label: String = b[4]
		var w := font.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, 12).x
		canvas.draw_string(font, c + Vector2(-w / 2, 6), label, HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(col, 0.95))
	if stick_finger != -1:
		canvas.draw_circle(stick_origin, STICK_R, Color(1, 1, 1, 0.08))
		canvas.draw_arc(stick_origin, STICK_R, 0, TAU, 40, Color(1, 1, 1, 0.35), 2.0)
		var k := stick_origin + (stick_pos - stick_origin).limit_length(STICK_R)
		canvas.draw_circle(k, 22, Color(1, 1, 1, 0.3))
	else:
		# hint where the stick lives
		var hc := Vector2(110, UI.H - 110)
		canvas.draw_arc(hc, STICK_R, 0, TAU, 40, Color(1, 1, 1, 0.12), 2.0)
		canvas.draw_circle(hc, 20, Color(1, 1, 1, 0.08))
