class_name OptionsPanel
extends Overlay
## Options: shake, flashes, motion, tips, hitboxes, sound, and a dev materials grant.

var box: VBoxContainer

func _ready() -> void:
	var p := UI.panel(UI.W / 2.0 - 220, 40, 440, 466, Pal.CYAN)
	add_child(p)
	p.add_child(UI.place(UI.label("OPTIONS", 14, Pal.CYAN, true), 24, 18))
	box = VBoxContainer.new()
	box.position = Vector2(40, 50)
	box.add_theme_constant_override(&"separation", 8)
	p.add_child(box)
	_toggle("SCREEN SHAKE", "screenShake")
	_toggle("FEWER FLASHES", "reduceFlash")
	_toggle("REDUCE MOTION", "reduceMotion")
	_toggle("TIPS", "tips")
	_toggle("SHOW HITBOXES (F3)", "showHitboxes")
	var snd := UI.button("", func(): pass, 360, 32, 11)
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
	box.add_child(snd)
	var mus := UI.button("", func(): pass, 360, 32, 11)
	var msync := func(): mus.text = "MUSIC: %d" % Rng.jsround(Music.volume() * 10)
	msync.call()
	mus.pressed.connect(func():
		var v := fmod(Music.volume() + 0.1, 1.05)
		Game.options["music"] = 0.0 if v > 1.0 else v
		Game.save_options()
		Music.refresh_volume()
		msync.call()
		Sfx.play("ui"))
	box.add_child(mus)
	box.add_child(UI.button("DEV: GRANT TEST MATERIALS", func():
		Game.grant_test_materials()
		Sfx.play("craft"), 360, 32, 11, Pal.AMBER))
	box.add_child(UI.button("BACK", close, 360, 32, 11))
	box.get_child(0).call_deferred("grab_focus")

func _toggle(label: String, key: String) -> void:
	var b := UI.button("", func(): pass, 360, 32, 11)
	var sync := func(): b.text = "%s: %s" % [label, "ON" if Game.options[key] else "OFF"]
	sync.call()
	b.pressed.connect(func():
		Game.options[key] = not Game.options[key]
		Game.save_options()
		Shake.enabled = Game.options["screenShake"]
		sync.call()
		Sfx.play("ui"))
	box.add_child(b)
