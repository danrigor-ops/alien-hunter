class_name NoticePanel
extends Overlay
## A simple titled text panel with a BACK button.

var title: String
var text: String

func _init(t: String, body: String) -> void:
	super._init()
	title = t
	text = body

func _ready() -> void:
	var p := UI.panel(160, 70, 640, 400, Pal.CYAN)
	add_child(p)
	p.add_child(UI.place(UI.label(title, 14, Pal.CYAN, true), 20, 18))
	var sc := ScrollContainer.new()
	sc.position = Vector2(20, 50)
	sc.size = Vector2(600, 290)
	p.add_child(sc)
	sc.add_child(UI.para(text, 580, 22))
	var b := UI.button("BACK", close, 160, 34)
	p.add_child(UI.place(b, 460, 350))
	b.call_deferred("grab_focus")
