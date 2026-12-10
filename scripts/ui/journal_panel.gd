class_name JournalPanel
extends Overlay
## Journal (port of scenes/JournalScene.ts): story progress, choices made, faction standing and
## side quests with their objectives.

func _ready() -> void:
	var s: Dictionary = Game.save
	var st: Dictionary = Content.story
	var left := UI.panel(16, 16, 452, 508, Pal.MAGENTA)
	add_child(left)
	var right := UI.panel(480, 16, 464, 508, Pal.CYAN)
	add_child(right)
	left.add_child(UI.place(UI.label("STORY", 14, Pal.MAGENTA, true), 16, 14))
	left.add_child(UI.place(UI.para(Story.objective_line(s), 420, 19), 16, 38))
	var y := 92.0
	for c in Story.chapters():
		var done: bool = s["flags"].has(Story.chapter_flag(c["n"]))
		var status := "DONE" if done else ("NOT YET BUILT" if c.get("blocked", false) else "IN PROGRESS")
		var col := Pal.LIME if done else (Pal.STEEL_LIGHT if c.get("blocked", false) else Pal.AMBER)
		left.add_child(UI.place(UI.label("%s %s" % ["PROLOGUE" if int(c["n"]) == 0 else "CH%d" % int(c["n"]), c["title"]], 8, col, true), 16, y))
		var sl := UI.label(status, 16, col)
		sl.size.x = 120
		sl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		left.add_child(UI.place(sl, 316, y - 4))
		y += 18
	y += 6
	left.add_child(UI.place(UI.label("CHOICES", 9, Pal.MAGENTA, true), 16, y))
	y += 16
	var choices: Dictionary = s["story"]["choices"]
	if choices.is_empty():
		left.add_child(UI.place(UI.label("None made yet.", 18, Pal.MUTED), 16, y))
		y += 20
	for cid in choices:
		var prompt: String = cid
		var label: String = choices[cid]
		for k in st["CUTSCENES"]:
			var ch = st["CUTSCENES"][k].get("choice")
			if ch != null and ch["id"] == cid:
				prompt = ch["prompt"]
				for o in ch["options"]:
					if o["id"] == choices[cid]:
						label = o["label"]
		left.add_child(UI.place(UI.para("%s  %s" % [prompt, label], 420, 17), 16, y))
		y += 18
	y += 6
	left.add_child(UI.place(UI.label("STANDING", 9, Pal.MAGENTA, true), 16, y))
	y += 16
	for f in st["FACTIONS"]:
		var n := int(s["standing"].get(f, 0))
		left.add_child(UI.place(UI.label(st["FACTIONS"][f]["name"], 17, Color(st["FACTIONS"][f]["color"])), 16, y))
		var nl := UI.label(("+%d" % n) if n > 0 else str(n), 17, Pal.LIME if n > 0 else (Pal.RED if n < 0 else Pal.MUTED))
		left.add_child(UI.place(nl, 400, y))
		y += 18
	right.add_child(UI.place(UI.label("SIDE QUESTS", 14, Pal.CYAN, true), 16, 14))
	var qy := 40.0
	var hidden := 0
	for q in Content.side_quests:
		var qs := SideQuests.status(s, q["id"])
		if qs == "locked":
			hidden += 1
			continue
		var giver: String = st["NPCS"][q["giver"]]["name"]
		var tag: String = {"available": "OFFERED BY " + giver, "active": "ACTIVE", "ready": "READY: SEE " + giver, "done": "DONE"}[qs]
		var col := Pal.LIME if qs == "done" else (Pal.AMBER if qs == "ready" else (Pal.MUTED if qs == "available" else Pal.CYAN))
		right.add_child(UI.place(UI.label(q["title"].to_upper(), 8, col, true), 16, qy))
		var tl := UI.label(tag, 15, col)
		tl.size.x = 220
		tl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		right.add_child(UI.place(tl, 228, qy - 4))
		qy += 14
		if qs == "active" or qs == "ready":
			for i in q["objectives"].size():
				var o: Dictionary = q["objectives"][i]
				var n := SideQuests.objective_progress(s, q, i)
				var full := n >= int(o["count"])
				right.add_child(UI.place(UI.label("%s %s  %d/%d" % ["[x]" if full else "[ ]", o["text"], n, int(o["count"])], 17, Pal.LIME if full else Pal.PAPER), 28, qy))
				qy += 18
		elif qs == "available":
			right.add_child(UI.place(UI.para(q["summary"], 420, 17, Pal.MUTED), 28, qy))
			qy += 34
		qy += 6
	if hidden > 0:
		right.add_child(UI.place(UI.para("%d more side quest%s open up as the story goes on." % [hidden, "s" if hidden > 1 else ""], 430, 17, Pal.MUTED), 16, qy + 4))
	var b := UI.button("BACK", close, 200, 30, 11)
	add_child(UI.place(b, UI.W / 2.0 - 210, 486))
	var ach := UI.button("ACHIEVEMENTS %d/%d" % [Game.save.get("achievements", {}).size(), Achievements.all().size()],
		func(): get_parent().add_child(AchievementsPanel.new()), 260, 30, 11, Pal.AMBER)
	add_child(UI.place(ach, UI.W / 2.0 + 10, 486))
	b.call_deferred("grab_focus")
