class_name ResultsScene
extends Control
## Contract results (port of scenes/ResultsScene.ts): outcome, parts, every reward opportunity
## earned with the drops rolled for it, Hunter Rank and research. Rewards were rolled and saved
## when the hunt ended; leaving this screen moves them into the stash.

func _ready() -> void:
	Music.play("hub", 2.0)
	size = Vector2(UI.W, UI.H)
	theme = UI.theme()
	var bg := ColorRect.new()
	bg.color = Pal.VOID
	bg.size = size
	add_child(bg)
	var pr = Game.save.get("pendingRewards")
	if pr == null:
		Game.goto("res://scenes/hub.tscn")
		return
	var c: Dictionary = Content.contracts_by_id[pr["contractId"]]
	var ok: bool = pr["success"]
	var col := Pal.LIME if ok else Pal.RED
	var p := UI.panel(18, 14, 924, 512, col)
	add_child(p)
	p.add_child(UI.place(UI.label(("CONTRACT COMPLETE" if ok else "CONTRACT FAILED") + "   " + c["id"], 16, col, true), 20, 18))
	var best = Game.save["bestHunts"].get(c["id"])
	var new_best: bool = ok and best != null and int(best) == int(pr["elapsedMs"])
	var tl := UI.label("TIME %s%s" % [UI.fmt_time(int(pr["elapsedMs"])), "   NEW BEST" if new_best else ""], 10, Pal.AMBER, true)
	tl.size.x = 300
	tl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	p.add_child(UI.place(tl, 600, 22))
	var alien: Dictionary = Content.aliens[c["targetAlienId"]]
	var y := 46.0
	var alien2: Dictionary = Content.aliens[c["second"]["alienId"]] if c.has("second") else {}
	var ended := func(o) -> String: return "CAPTURED" if o == "capture" else "ELIMINATED"
	var head := "TARGET %s: %s" % [ended.call(pr.get("outcome")), alien["species"].to_upper()] if ok else "The %s got away." % alien["species"]
	if ok and not alien2.is_empty():
		head = "%s %s, %s %s" % [alien["species"].to_upper(), ended.call(pr.get("outcome")), alien2["species"].to_upper(), ended.call(pr.get("secondOutcome"))]
	p.add_child(UI.place(UI.label(head, 22), 20, y))
	p.add_child(UI.place(UI.label("Incapacitations: %d" % int(pr["downs"]), 20), 700, y))
	if pr.has("size"):
		var sz: Dictionary = pr["size"]
		var crown: String = sz.get("crown", "")
		var size_col := Pal.AMBER if crown == "giant" else (Pal.CYAN if crown == "mini" else Pal.MUTED)
		var size_txt := "SIZE " + AlienSize.label(sz) + ("   NEW SIZE RECORD" if sz.get("newRecord", false) else "")
		p.add_child(UI.place(UI.label(size_txt, 20, size_col), 330, y))
	y += 24
	var rk: Dictionary = pr.get("rank", {})
	var rs: Dictionary = pr.get("research", {})
	var rank_line := "+%d HRXP   HR %d > %d%s" % [int(rk.get("xp", 0)), int(rk.get("before", 1)), int(rk.get("after", 1)), "   RANK UP!" if int(rk.get("after", 1)) > int(rk.get("before", 1)) else ""]
	p.add_child(UI.place(UI.label(rank_line, 20, Pal.LIME), 20, y))
	var rl_line := "+%d RLXP  +%d SRC   %s RL %d > %d" % [int(rs.get("total", 0)), int(rs.get("src", 0)), String(rs.get("species", "")).capitalize(), int(rs.get("before", 1)), int(rs.get("after", 1))]
	p.add_child(UI.place(UI.label(rl_line, 20, Pal.CYAN), 520, y))
	var r2: Dictionary = pr.get("research2", {})
	if not r2.is_empty():
		y += 20
		p.add_child(UI.place(UI.label("+%d RLXP  +%d SRC   %s RL %d > %d" % [int(r2["total"]), int(r2["src"]), String(r2["species"]).capitalize(), int(r2["before"]), int(r2["after"])], 20, Pal.CYAN), 520, y))
	y += 30
	# Parts
	var parts := []
	var outs: Dictionary = pr.get("partOutcomes", {})
	for part in alien["parts"] + alien2.get("parts", []):
		parts.append("%s: %s" % [part["name"].to_upper(), String(outs.get(part["id"], "intact")).to_upper()])
	p.add_child(UI.place(UI.label("PARTS", 10, Pal.LIME, true), 20, y + 4))
	p.add_child(UI.place(UI.para("   ".join(parts), 800, 20, Pal.AMBER), 90, y))
	y += 50 if parts.size() <= 4 else 64
	p.add_child(UI.place(UI.label("REWARD OPPORTUNITIES EARNED", 10, Pal.LIME, true), 20, y))
	y += 22
	var result: Dictionary = pr["result"]
	if result["opportunities"].is_empty():
		p.add_child(UI.place(UI.label("None. Failed contracts pay nothing; HRXP for broken parts still counts.", 20, Pal.MUTED), 20, y))
		y += 26
	for o in result["opportunities"]:
		p.add_child(UI.place(UI.label(o["label"], 20), 20, y))
		if int(o["credits"]) > 0:  # a row worth only items shows no "+0 cr" (v0.71.1)
			p.add_child(UI.place(UI.label("+%d cr" % int(o["credits"]), 20, Pal.AMBER), 300, y))
		var x := 400.0
		for id in o["items"]:
			var ic := Art.icon_rect(id, 20)
			p.add_child(UI.place(ic, x, y + 2))
			var def: Dictionary = Content.items.get(id, {})
			var lbl := UI.label("%s x%d" % [def.get("name", id), int(o["items"][id])], 20, UI.rarity_color(def.get("rarity", "common")))
			p.add_child(UI.place(lbl, x + 24, y))
			x += 30 + lbl.get_minimum_size().x + 16
		if o["items"].is_empty():
			p.add_child(UI.place(UI.label("credit bonus" if o.get("tableId", "") == "modifiers" else "no drop this time", 20, Pal.MUTED), 400, y))
		y += 26
	y += 6
	p.add_child(UI.place(UI.label("TOTAL  +%d CREDITS" % int(result["credits"]), 12, Pal.LIME, true), 20, y))
	var env: Dictionary = pr.get("env", {})
	var extra := []
	if not env.is_empty() and int(env["arc"]) + int(env["thermal"]) > 0:
		var hz := []
		if int(env["arc"]) > 0: hz.append("Arc x%d" % int(env["arc"]))
		if int(env["thermal"]) > 0: hz.append("Thermal x%d" % int(env["thermal"]))
		extra.append(["HAZARDS HIT THE TARGET: %s  //  %d damage%s" % [", ".join(hz), int(env["damage"]), (", %d stuns" % int(env["stuns"])) if int(env["stuns"]) > 0 else ""], Pal.CYAN])
	var fr: Dictionary = Game.field_result
	Game.field_result = {"banked": {}, "lost": {}}
	if not fr["banked"].is_empty():
		extra.append(["GATHERED, BANKED: " + Gathering.pack_line(fr["banked"]), Pal.CYAN])
	elif not fr["lost"].is_empty():
		extra.append(["UNBANKED GATHERING LOST: " + Gathering.pack_line(fr["lost"]), Pal.RED])
	var ey := 438.0 - 22 * extra.size()
	for e in extra:
		p.add_child(UI.place(UI.label(e[0], 18, e[1]), 20, ey))
		ey += 22
	p.add_child(UI.place(UI.label("Rewards are added to your stash when you leave this screen.", 18, Pal.MUTED), 20, 438))
	var replay := UI.button("REPLAY CONTRACT", _replay, 260, 38, 12, Pal.AMBER)
	var back := UI.button("RETURN TO GUILD", _back, 260, 38, 12)
	p.add_child(UI.place(replay, 170, 462))
	p.add_child(UI.place(back, 480, 462))
	replay.disabled = not Hunt.is_contract_unlocked(Game.save, c) or (c.get("story", false) and ok)
	(back if replay.disabled else replay).call_deferred("grab_focus")
	Dev.on_results_ready(self)

func _claim() -> void:
	Game.update(Hunt.claim_pending)

func _replay() -> void:
	_claim()
	var cid: String = Game.save["pendingRewards"]["contractId"]
	var r := Hunt.start(Game.save, cid, "%x" % (randi() & 0xffffff))
	Game.save = r["save"]
	Game.write_save()
	Game.hunt = r["hunt"]
	Game.load_supplies()
	Game.goto("res://scenes/hunt.tscn")

func _back() -> void:
	_claim()
	Game.goto("res://scenes/hub.tscn")
