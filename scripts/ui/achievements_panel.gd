class_name AchievementsPanel
extends Overlay
## Journal > ACHIEVEMENTS: every achievement with its progress, 16 to a page.

const PER_PAGE := 16
var page := 0
var body: Control

func _ready() -> void:
	var p := UI.panel(16, 16, 928, 508, Pal.AMBER)
	add_child(p)
	var all := Achievements.all()
	var got := all.filter(func(a): return Achievements.unlocked(Game.save, a["id"])).size()
	p.add_child(UI.place(UI.label("ACHIEVEMENTS", 14, Pal.AMBER, true), 16, 14))
	var cl := UI.label("%d / %d" % [got, all.size()], 20, Pal.PAPER)
	cl.size.x = 200
	cl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	p.add_child(UI.place(cl, 712, 8))
	body = Control.new()
	p.add_child(body)
	var pages := ceili(all.size() / float(PER_PAGE))
	var prev := UI.button("< PREV", func(): _turn(-1, pages), 140, 30, 11)
	var nxt := UI.button("NEXT >", func(): _turn(1, pages), 140, 30, 11)
	var back := UI.button("BACK", close, 200, 30, 11)
	add_child(UI.place(prev, UI.W / 2.0 - 260, 486))
	add_child(UI.place(back, UI.W / 2.0 - 100, 486))
	add_child(UI.place(nxt, UI.W / 2.0 + 120, 486))
	_draw_page()
	back.call_deferred("grab_focus")

func _turn(d: int, pages: int) -> void:
	page = posmod(page + d, maxi(1, pages))
	Sfx.play("ui")
	_draw_page()

func _draw_page() -> void:
	for c in body.get_children():
		c.queue_free()
	var all := Achievements.all()
	var s: Dictionary = Game.save
	for i in PER_PAGE:
		var k := page * PER_PAGE + i
		if k >= all.size():
			break
		var a: Dictionary = all[k]
		var x := 16.0 + (i % 2) * 456.0
		var y := 44.0 + (i / 2) * 54.0
		var done := Achievements.unlocked(s, a["id"])
		var secret: bool = a.get("hidden", false) and not done
		var col := Pal.LIME if done else Pal.STEEL_LIGHT
		body.add_child(UI.place(UI.label("[x]" if done else "[ ]", 18, col), x, y))
		body.add_child(UI.place(UI.label("???" if secret else str(a["name"]).to_upper(), 8, col, true), x + 30, y + 4))
		body.add_child(UI.place(UI.label("A hidden achievement." if secret else str(a["desc"]), 17, Pal.PAPER if done else Pal.MUTED), x + 30, y + 18))
		if not done and not secret and int(a["goal"]) > 1:
			var pr := Achievements.progress(s, a)
			var pl := UI.label("%d / %d" % [pr[0], pr[1]], 16, Pal.AMBER)
			pl.size.x = 120
			pl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
			body.add_child(UI.place(pl, x + 300, y))
	var pages := ceili(all.size() / float(PER_PAGE))
	var pg := UI.label("PAGE %d / %d" % [page + 1, pages], 16, Pal.MUTED)
	body.add_child(UI.place(pg, 400, 10))
