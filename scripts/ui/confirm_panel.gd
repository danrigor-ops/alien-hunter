class_name ConfirmPanel
extends Overlay
## Yes/cancel question.

var msg: String
var yes_label: String
var on_yes: Callable

func _init(m: String, yes: String, cb: Callable) -> void:
	super._init()
	msg = m
	yes_label = yes
	on_yes = cb

func _ready() -> void:
	var p := UI.panel(UI.W / 2.0 - 230, 190, 460, 160, Pal.RED)
	add_child(p)
	var t := UI.para(msg, 420, 24)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	p.add_child(UI.place(t, 20, 20))
	p.add_child(UI.place(UI.button(yes_label, func():
		queue_free()
		on_yes.call(), 160, 32, 12, Pal.RED), 50, 108))
	var no := UI.button("CANCEL", close, 160, 32)
	p.add_child(UI.place(no, 250, 108))
	no.call_deferred("grab_focus")
