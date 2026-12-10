class_name StudioSplash
extends Control
## The Cybernetic Gorilla studio splash (brand kit v1). Plays the approved startup animation
## (art/brand/splash, cut from tcg_splash.gif) once, then opens `next_scene`.
## Any key, button, click or touch skips it. Sound follows the game volume (0 = mute).
## Reduce motion or fewer flashes shows the finished logo as a still frame instead.
## Reusable: copy scripts/brand + art/brand into another game and set next_scene.

const FRAMES_DIR := "res://art/brand/splash/"
const CHARCOAL := Color("171b20")
const CREAM := Color("f2e8d5")
const HOLD_MS := 700      # hold on the finished logo (the GIF holds 1000 ms; trimmed to stay within 3 s)
const STILL_MS := 1500    # reduced-motion still frame
const FADE := 0.2

@export_file("*.tscn") var next_scene := "res://scenes/title.tscn"
var frames: Array[Texture2D] = []
var times: Array[int] = []
var view: TextureRect
var idx := 0
var left_ms := 0.0
var leaving := false
var still := false

func _ready() -> void:
	size = Vector2(UI.W, UI.H)
	var bg := ColorRect.new()
	bg.color = CHARCOAL
	bg.size = size
	add_child(bg)
	if Dev.active:
		call_deferred("_leave", false)
		return
	view = TextureRect.new()
	view.size = size
	view.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	view.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	view.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	add_child(view)
	_load_frames()
	if frames.is_empty():
		# Fallback when the animation is missing: plain studio-name text.
		var l := Label.new()
		l.text = "THE CYBERNETIC GORILLA"
		l.add_theme_font_override(&"font", UI.head_font())
		l.add_theme_font_size_override(&"font_size", 20)
		l.add_theme_color_override(&"font_color", CREAM)
		l.size = size
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		add_child(l)
		left_ms = STILL_MS
		still = true
		return
	still = bool(Game.options.get("reduceMotion", false)) or bool(Game.options.get("reduceFlash", false))
	if still:
		idx = frames.size() - 1
		left_ms = STILL_MS
	else:
		left_ms = times[0]
		Sfx.play("studio")
	view.texture = frames[idx]

func _load_frames() -> void:
	var f := FileAccess.open(FRAMES_DIR + "frames.json", FileAccess.READ)
	if f == null:
		return
	var list = JSON.parse_string(f.get_as_text())
	if not (list is Array):
		return
	for e in list:
		var path: String = FRAMES_DIR + str(e["file"])
		if not ResourceLoader.exists(path):
			frames.clear()
			times.clear()
			return
		frames.append(load(path))
		times.append(int(e["ms"]))
	if not times.is_empty():
		times[times.size() - 1] = mini(times[times.size() - 1], HOLD_MS)

func _process(dt: float) -> void:
	if leaving or Dev.active:
		return
	left_ms -= dt * 1000.0
	if left_ms > 0:
		return
	if still or idx >= frames.size() - 1:
		_leave(not still)
		return
	idx += 1
	left_ms += times[idx]
	view.texture = frames[idx]

func _unhandled_input(e: InputEvent) -> void:
	if leaving:
		return
	if (e is InputEventKey or e is InputEventJoypadButton or e is InputEventMouseButton or e is InputEventScreenTouch) and e.is_pressed() and not e.is_echo():
		get_viewport().set_input_as_handled()
		_leave(false)

func _leave(fade: bool) -> void:
	if leaving:
		return
	leaving = true
	if fade and view:
		var tw := create_tween()
		tw.tween_property(view, "modulate:a", 0.0, FADE)
		tw.tween_callback(func(): Game.goto(next_scene))
	else:
		Game.goto(next_scene)
