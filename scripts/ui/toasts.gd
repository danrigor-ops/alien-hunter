extends CanvasLayer
## Achievement toasts (autoload Toasts): a banner slides in at the top right, one at a time.

var _queue: Array = []
var _busy := false

func _ready() -> void:
	layer = 90
	process_mode = Node.PROCESS_MODE_ALWAYS

func achievement(id: String) -> void:
	var a := Achievements.by_id(id)
	if a.is_empty():
		return
	_queue.append(a)
	if not _busy:
		_next()

## An older save catching up on many at once gets one banner.
func summary(n: int) -> void:
	_queue.append({"name": "%d unlocked. See the Journal." % n})
	if not _busy:
		_next()

func _next() -> void:
	if _queue.is_empty():
		_busy = false
		return
	_busy = true
	var a: Dictionary = _queue.pop_front()
	var p := UI.panel(0, 0, 300, 58, Pal.AMBER)
	p.theme = UI.theme()
	p.add_child(UI.place(UI.label("ACHIEVEMENT", 8, Pal.AMBER, true), 12, 9))
	p.add_child(UI.place(UI.label(str(a["name"]), 20, Pal.PAPER), 12, 22))
	add_child(p)
	var x0 := float(UI.W) + 8.0
	var x1 := float(UI.W) - 312.0
	p.position = Vector2(x0, 12)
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
