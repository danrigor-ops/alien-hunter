class_name ControlsPanel
extends Overlay
## Key remapping: pick an action, then press the new key (or gamepad button). Esc cancels a pick.

var rows: Array = []
var waiting := ""
var note: Label

func _ready() -> void:
	var p := UI.panel(UI.W / 2.0 - 330, 30, 660, 480, Pal.CYAN)
	add_child(p)
	p.add_child(UI.place(UI.label("CONTROLS", 14, Pal.CYAN, true), 24, 18))
	note = UI.label("Pick an action, then press a key or a gamepad button.", 18, Pal.MUTED)
	p.add_child(UI.place(note, 24, 40))
	var grid := GridContainer.new()
	grid.columns = 2
	grid.position = Vector2(24, 70)
	grid.add_theme_constant_override(&"h_separation", 12)
	grid.add_theme_constant_override(&"v_separation", 6)
	p.add_child(grid)
	for a in Bindings.ACTIONS:
		var b := UI.button("", func(): _pick(a[0]), 300, 30, 10)
		b.set_meta("action", a[0])
		b.set_meta("label", a[1])
		rows.append(b)
		grid.add_child(b)
	var reset := UI.button("RESET TO DEFAULTS", func():
		Bindings.reset()
		_sync()
		Sfx.play("ui"), 300, 30, 10, Pal.AMBER)
	grid.add_child(reset)
	var back := UI.button("BACK", close, 200, 32, 11)
	back.position = Vector2(230, 432)
	p.add_child(back)
	_sync()
	rows[0].call_deferred("grab_focus")

func _sync() -> void:
	for b in rows:
		var act: String = b.get_meta("action")
		b.text = "%s: %s / %s" % [b.get_meta("label"), Bindings.key_name(act), Bindings.pad_name(act)]
		if act == waiting:
			b.text = "%s: PRESS A KEY..." % b.get_meta("label")

func _pick(action: String) -> void:
	waiting = action
	Sfx.play("ui")
	_sync()

func _input(e: InputEvent) -> void:
	if waiting == "":
		return
	if e is InputEventKey and e.pressed and not e.echo:
		get_viewport().set_input_as_handled()
		if e.physical_keycode == KEY_ESCAPE:
			waiting = ""
		else:
			Bindings.set_key(waiting, e.physical_keycode)
			waiting = ""
			Sfx.play("craft")
		_sync()
	elif e is InputEventJoypadButton and e.pressed:
		get_viewport().set_input_as_handled()
		Bindings.set_pad(waiting, e.button_index)
		waiting = ""
		Sfx.play("craft")
		_sync()
