class_name OptionsPanel
extends Overlay
## Options in two columns: display and comfort on the left, sound, controls and the rest on the right.

var left: VBoxContainer
var right: VBoxContainer
var box: VBoxContainer  # the column _toggle adds to

func _ready() -> void:
	var p := UI.panel(UI.W / 2.0 - 340, 60, 680, 400, Pal.CYAN)
	add_child(p)
	p.add_child(UI.place(UI.label("OPTIONS", 14, Pal.CYAN, true), 24, 18))
	left = _col(p, 30)
	right = _col(p, 350)
	box = left
	_toggle("SCREEN SHAKE", "screenShake")
	_toggle("FEWER FLASHES", "reduceFlash")
	_toggle("REDUCE MOTION", "reduceMotion")
	_toggle("LARGE TEXT", "largeText")
	_toggle("VIBRATION", "vibration")
	_toggle("TIPS", "tips")
	_toggle("SHOW HITBOXES (F3)", "showHitboxes")
	box = right
	var dif := UI.button("", func(): pass, 300, 32, 11)
	var dsync := func(): dif.text = "DIFFICULTY: %s" % Difficulty.level(Game.options.get("difficulty", "normal"))["name"]
	dsync.call()
	dif.pressed.connect(func():
		var i := Difficulty.ORDER.find(str(Game.options.get("difficulty", "normal")))
		Game.options["difficulty"] = Difficulty.ORDER[(i + 1) % Difficulty.ORDER.size()]
		Game.save_options()
		dsync.call()
		Sfx.play("ui"))
	right.add_child(dif)
	_slider("SFX VOLUME", func(): return Sfx.volume, func(v: float):
		Sfx.volume = v
		Game.options["volume"] = v)
	_slider("MUSIC VOLUME", func(): return Music.volume(), func(v: float):
		Game.options["music"] = v
		Music.refresh_volume())
	right.add_child(UI.button("CONTROLS", func():
		Sfx.play("ui")
		add_child(ControlsPanel.new()), 300, 32, 11))
	right.add_child(UI.button("DEV: GRANT TEST MATERIALS", func():
		Game.grant_test_materials()
		Sfx.play("craft"), 300, 32, 11, Pal.AMBER))
	right.add_child(UI.button("BACK", close, 300, 32, 11))
	left.get_child(0).call_deferred("grab_focus")

func _col(p: Control, x: float) -> VBoxContainer:
	var c := VBoxContainer.new()
	c.position = Vector2(x, 56)
	c.add_theme_constant_override(&"separation", 8)
	p.add_child(c)
	return c

## A volume row with a kit slider: press to step up (wraps), left / right to adjust.
func _slider(label: String, get_v: Callable, set_v: Callable) -> void:
	var b := UI.button(label, func(): pass, 300, 32, 9)
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	var bar := Control.new()
	bar.size = Vector2(120, 32)
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bar.draw.connect(func():
		var v: float = get_v.call()
		Bars.draw_bar(bar, 6, 12, 104, 8, v, Pal.CYAN)
		bar.draw_circle(Vector2(6 + 104 * v, 16), 7, Pal.INK)
		bar.draw_circle(Vector2(6 + 104 * v, 16), 6, Pal.CYAN)
		bar.draw_circle(Vector2(6 + 104 * v, 16), 3, Color.WHITE))
	b.add_child(UI.place(bar, 172, 0))
	var apply := func(v: float):
		set_v.call(clampf(snappedf(v, 0.1), 0.0, 1.0))
		Game.save_options()
		bar.queue_redraw()
		Sfx.play("ui")
	b.pressed.connect(func():
		var v: float = get_v.call() + 0.1
		apply.call(0.0 if v > 1.05 else v))
	b.gui_input.connect(func(e: InputEvent):
		if e.is_action_pressed("ui_left") or e.is_action_pressed("ui_right"):
			apply.call(float(get_v.call()) + (0.1 if e.is_action_pressed("ui_right") else -0.1))
			b.accept_event())
	box.add_child(b)

func _toggle(label: String, key: String) -> void:
	var b := UI.button(label, func(): pass, 300, 32, 9)
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	var chk := TextureRect.new()
	chk.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(UI.place(chk, 268, 5))
	var on_t: Texture2D = load("res://art/ui/check_on.png") if UIKit.has("check_on") else null
	var off_t: Texture2D = load("res://art/ui/check_off.png") if UIKit.has("check_off") else null
	var sync := func():
		if on_t:
			chk.texture = on_t if Game.options[key] else off_t
		else:
			b.text = "%s: %s" % [label, "ON" if Game.options[key] else "OFF"]
	sync.call()
	b.pressed.connect(func():
		Game.options[key] = not Game.options[key]
		Game.save_options()
		Shake.enabled = Game.options["screenShake"]
		if key == "largeText":
			UI._theme = null  # rebuilt with the new size; screens opened after this use it
		sync.call()
		Sfx.play("ui"))
	box.add_child(b)
