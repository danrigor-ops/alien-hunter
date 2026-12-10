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
	var snd := UI.button("", func(): pass, 300, 32, 11)
	var sync := func(): snd.text = "SOUND: %d" % Rng.jsround(Sfx.volume * 10)
	sync.call()
	snd.pressed.connect(func():
		Sfx.volume = fmod(Sfx.volume + 0.1, 1.05)
		if Sfx.volume > 1.0:
			Sfx.volume = 0.0
		Game.options["volume"] = Sfx.volume
		Game.save_options()
		sync.call()
		Sfx.play("ui"))
	right.add_child(snd)
	var mus := UI.button("", func(): pass, 300, 32, 11)
	var msync := func(): mus.text = "MUSIC: %d" % Rng.jsround(Music.volume() * 10)
	msync.call()
	mus.pressed.connect(func():
		var v := fmod(Music.volume() + 0.1, 1.05)
		Game.options["music"] = 0.0 if v > 1.0 else v
		Game.save_options()
		Music.refresh_volume()
		msync.call()
		Sfx.play("ui"))
	right.add_child(mus)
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

func _toggle(label: String, key: String) -> void:
	var b := UI.button("", func(): pass, 300, 32, 11)
	var sync := func(): b.text = "%s: %s" % [label, "ON" if Game.options[key] else "OFF"]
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
