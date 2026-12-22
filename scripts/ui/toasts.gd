extends CanvasLayer
## Achievement toasts (autoload Toasts): a compact banner slides in at the bottom right, one at a
## time. v0.70 moved it down from the middle right, where it covered the objective in hunts and
## item descriptions in the Forge.

const SIZE := Vector2(232, 46)
var _queue: Array = []
var _busy := false

func _ready() -> void:
	layer = 90
	process_mode = Node.PROCESS_MODE_ALWAYS

func achievement(id: String) -> void:
	var a := Achievements.by_id(id)
	if a.is_empty():
		return
	_queue.append({"title": "ACHIEVEMENT", "name": a["name"], "icon": ""})
	if not _busy:
		_next()

## "ITEM ACQUIRED" banner with the item's icon (gathering), as in the UI concept.
func item(id: String, qty: int) -> void:
	_queue.append({"title": "ITEM ACQUIRED", "name": "%s x%d" % [Content.item_name(id), qty], "icon": id})
	if not _busy:
		_next()

## An older save catching up on many at once gets one banner.
func summary(n: int) -> void:
	_queue.append({"title": "ACHIEVEMENTS", "name": "%d unlocked. See the Journal." % n, "icon": ""})
	if not _busy:
		_next()

func _next() -> void:
	if _queue.is_empty():
		_busy = false
		return
	_busy = true
	var a: Dictionary = _queue.pop_front()
	var p: Control
	if UIKit.has("toast_kit"):
		p = Panel.new()
		p.add_theme_stylebox_override(&"panel", UIKit.box("toast_kit"))
		p.size = Vector2(SIZE)
		p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	else:
		p = UI.panel(0, 0, SIZE.x, SIZE.y, Pal.AMBER)
	p.theme = UI.theme()
	if str(a.get("icon", "")) != "":
		p.add_child(UI.place(Art.icon_rect(a["icon"], 24), 12, 11))
	else:
		var star := Control.new()
		star.size = Vector2(24, 24)
		star.draw.connect(func():
			var pts := PackedVector2Array()
			for k in 10:
				var rr := 11.0 if k % 2 == 0 else 5.0
				var an := -PI / 2 + k * PI / 5
				pts.append(Vector2(12, 12) + Vector2(cos(an), sin(an)) * rr)
			star.draw_colored_polygon(pts, Pal.AMBER))
		p.add_child(UI.place(star, 10, 11))
	p.add_child(UI.place(UI.label(str(a.get("title", "ACHIEVEMENT")), 8, Pal.AMBER, true), 46, 8))
	var nl := UI.label(str(a["name"]), 16, Pal.PAPER)
	nl.clip_text = true
	nl.size.x = SIZE.x - 56
	p.add_child(UI.place(nl, 46, 20))
	add_child(p)
	var x0 := float(UI.W) + 8.0
	var x1 := float(UI.W) - SIZE.x - 8.0
	p.position = Vector2(x0, UI.H - SIZE.y - 8.0)
	Sfx.play("ui")
	var t := create_tween()
	if Game.options.get("reduceMotion", false):
		p.position.x = x1
		t.tween_interval(2.8)
	else:
		t.tween_property(p, "position:x", x1, 0.25).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		t.tween_interval(2.6)
		t.tween_property(p, "position:x", x0, 0.2)
	t.tween_callback(func():
		p.queue_free()
		_next())
