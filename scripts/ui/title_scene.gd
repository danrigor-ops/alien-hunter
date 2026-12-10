class_name TitleScene
extends Control
## Title screen: Dennis's key art and logo (kept from the Phaser build), rain, and the menu.

const MENU_X := 230.0
var started := false
var shown_at := 0
var press: Label
var menu: VBoxContainer
var drops := []
var rain: Control

func _ready() -> void:
	size = Vector2(UI.W, UI.H)
	theme = UI.theme()
	var bg := TextureRect.new()
	bg.texture = load("res://art/title/title-bg.jpg")
	bg.size = size
	bg.stretch_mode = TextureRect.STRETCH_SCALE
	bg.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	add_child(bg)
	rain = Control.new()
	rain.size = size
	rain.mouse_filter = Control.MOUSE_FILTER_IGNORE
	rain.draw.connect(_draw_rain)
	add_child(rain)
	for i in 140:
		drops.append(Vector3(randf() * UI.W, randf() * UI.H, 0.5 + randf()))
	var logo := TextureRect.new()
	logo.texture = load("res://art/title/title-logo.png")
	logo.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	logo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	logo.size = logo.texture.get_size() * 0.8
	logo.position = Vector2(UI.W / 2.0 - logo.size.x / 2, 84 - logo.size.y / 2)
	add_child(logo)
	if not Game.options["reduceFlash"]:
		var tw := logo.create_tween().set_loops()
		tw.tween_interval(2.6)
		tw.tween_property(logo, "modulate:a", 0.86, 0.09)
		tw.tween_property(logo, "modulate:a", 1.0, 0.09)
	press = UI.label("> PRESS START <", 16, Color.WHITE, true, 6)
	press.size = Vector2(400, 20)
	press.position = Vector2(MENU_X - 200, 400)
	press.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(press)
	press.create_tween().set_loops().tween_property(press, "modulate:a", 0.2, 0.6).from(1.0)
	add_child(UI.place(UI.label("%s  //  in-game art is placeholder" % Game.VERSION_LABEL, 18, Pal.MUTED, false, 4), 12, UI.H - 30))
	_attribution()
	menu = VBoxContainer.new()
	menu.position = Vector2(MENU_X - 130, 318)
	menu.add_theme_constant_override(&"separation", 8)
	menu.visible = false
	add_child(menu)
	menu.add_child(UI.button("NEW GAME", _new_game, 260, 34, 13))
	var cont := UI.button("CONTINUE", _continue, 260, 34, 13)
	cont.disabled = not Game.has_save()
	menu.add_child(cont)
	menu.add_child(UI.button("OPTIONS", _options, 260, 34, 13))
	menu.add_child(UI.button("CREDITS", _credits, 260, 34, 13))
	Music.play("title")
	Dev.on_title_ready(self)

func _process(dt: float) -> void:
	for i in drops.size():
		var d: Vector3 = drops[i]
		d.y += 520 * d.z * dt
		d.x -= 90 * d.z * dt
		if d.y > UI.H:
			d.y -= UI.H + 20
			d.x = randf() * (UI.W + 100)
		drops[i] = d
	rain.queue_redraw()

func _draw_rain() -> void:
	for d in drops:
		rain.draw_line(Vector2(d.x, d.y), Vector2(d.x + 3 * d.z, d.y - 12 * d.z), Color(0.6, 0.7, 1.0, 0.15 + 0.15 * d.z), 1)

func _input(e: InputEvent) -> void:
	# The tap that opened the menu also arrives as a mouse click: don't let it press a button.
	if started and Time.get_ticks_msec() - shown_at < 300 and (e is InputEventMouseButton or e is InputEventScreenTouch):
		get_viewport().set_input_as_handled()
		return
	if not started and (e is InputEventKey or e is InputEventJoypadButton or e is InputEventMouseButton or e is InputEventScreenTouch) and e.is_pressed():
		get_viewport().set_input_as_handled()
		show_menu()

func show_menu() -> void:
	if started:
		return
	started = true
	shown_at = Time.get_ticks_msec()
	Sfx.play("ui")
	press.visible = false
	menu.visible = true
	var cont: Button = menu.get_child(1)
	(cont if not cont.disabled else menu.get_child(0)).call_deferred("grab_focus")

func _new_game() -> void:
	if Game.has_save():
		var c := ConfirmPanel.new("Start over? Your current hunter, gear and materials will be erased.", "ERASE", func():
			Game.new_game()
			Game.goto("res://scenes/hub.tscn"))
		add_child(c)
		return
	Game.new_game()
	Game.goto("res://scenes/hub.tscn")

func _continue() -> void:
	var pr = Game.save.get("pendingRewards")
	if pr != null and not pr["claimed"]:
		Game.goto("res://scenes/results.tscn")
	else:
		Game.goto("res://scenes/hub.tscn")

## Studio attribution (brand kit v1): emblem + "A Cybernetic Gorilla Game", bottom right.
func _attribution() -> void:
	var icon := TextureRect.new()
	icon.texture = load("res://art/brand/tcg_emblem_48.png")
	icon.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	icon.position = Vector2(UI.W - 12 - 48, UI.H - 10 - 48)
	add_child(icon)
	var l := UI.label("A CYBERNETIC GORILLA GAME", 9, Color("f2e8d5"), true, 4)
	l.size = Vector2(300, 14)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	l.position = Vector2(UI.W - 12 - 48 - 8 - 300, UI.H - 10 - 24 - 7)
	add_child(l)

func _credits() -> void:
	add_child(CreditsPanel.new())

func _options() -> void:
	add_child(OptionsPanel.new())
