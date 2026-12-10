class_name PauseMenu
## Pause overlay for hunts: resume, options, abandon.

static func make(scene) -> Control:
	var root := Control.new()
	root.process_mode = Node.PROCESS_MODE_ALWAYS
	root.add_to_group(&"modal")
	root.size = Vector2(UI.W, UI.H)
	root.theme = UI.theme()
	var shade := ColorRect.new()
	shade.color = Color(0, 0, 0, 0.6)
	shade.size = root.size
	root.add_child(shade)
	var p := UI.panel(UI.W / 2.0 - 180, 120, 360, 300, Pal.CYAN)
	root.add_child(p)
	var t := UI.label("PAUSED", 18, Pal.CYAN, true)
	t.position = Vector2(0, 22)
	t.size.x = 360
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	p.add_child(t)
	var box := VBoxContainer.new()
	box.position = Vector2(50, 70)
	box.add_theme_constant_override(&"separation", 10)
	p.add_child(box)
	var resume := UI.button("RESUME", func(): scene._toggle_pause(), 260, 34)
	box.add_child(resume)
	var hb := UI.button("", func(): pass, 260, 34)
	var sync := func(): hb.text = "HITBOXES: %s" % ("ON" if Game.options["showHitboxes"] else "OFF")
	sync.call()
	hb.pressed.connect(func():
		Game.options["showHitboxes"] = not Game.options["showHitboxes"]
		Game.save_options()
		sync.call())
	box.add_child(hb)
	var sh := UI.button("", func(): pass, 260, 34)
	var sync2 := func(): sh.text = "SCREEN SHAKE: %s" % ("ON" if Game.options["screenShake"] else "OFF")
	sync2.call()
	sh.pressed.connect(func():
		Game.options["screenShake"] = not Game.options["screenShake"]
		Shake.enabled = Game.options["screenShake"]
		Game.save_options()
		sync2.call())
	box.add_child(sh)
	box.add_child(UI.button("ABANDON HUNT", func(): scene.abandon(), 260, 34, 12, Pal.RED))
	var hint := UI.para("Abandoning fails the contract. Medgels used are gone.", 300, 20, Pal.MUTED)
	hint.position = Vector2(30, 240)
	p.add_child(hint)
	resume.call_deferred("grab_focus")
	return root
