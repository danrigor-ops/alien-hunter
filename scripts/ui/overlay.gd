class_name Overlay
extends Control
## Full-screen modal panel base: dims the world, closes on Esc / gamepad B.

signal closed

func _init() -> void:
	size = Vector2(UI.W, UI.H)
	theme = UI.theme()
	mouse_filter = Control.MOUSE_FILTER_STOP
	add_to_group(&"modal")
	var shade := ColorRect.new()
	shade.color = Color(0.01, 0.0, 0.05, 0.55)
	shade.size = size
	add_child(shade)

func _unhandled_input(e: InputEvent) -> void:
	if e.is_action_pressed("ui_cancel") or e.is_action_pressed("pause"):
		get_viewport().set_input_as_handled()
		close()

func close() -> void:
	Sfx.play("uiBack")
	closed.emit()
	queue_free()

## A scrolling list of selectable rows. `on_select(i)` fires on focus or click.
static func list(rows: Array, on_select: Callable, w: float, h: float, row_h := 30.0) -> ScrollContainer:
	var sc := ScrollContainer.new()
	sc.size = Vector2(w, h)
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	var box := VBoxContainer.new()
	box.add_theme_constant_override(&"separation", 4)
	box.custom_minimum_size.x = w - 14
	sc.add_child(box)
	for i in rows.size():
		var r: Dictionary = rows[i]
		var b := Button.new()
		b.text = r["text"]
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.custom_minimum_size = Vector2(w - 14, row_h)
		b.add_theme_font_override(&"font", UI.body_font())
		b.add_theme_font_size_override(&"font_size", 20)
		if r.has("color"):
			b.add_theme_color_override(&"font_color", r["color"])
		b.focus_entered.connect(func(): on_select.call(i))
		b.pressed.connect(func(): on_select.call(i))
		box.add_child(b)
	return sc

static func first_button(sc: ScrollContainer) -> Button:
	var box := sc.get_child(0)
	return box.get_child(0) if box.get_child_count() > 0 else null
