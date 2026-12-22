class_name BoardPanel
extends Overlay
## The Guild contract board (port of scenes/BoardScene.ts): pick a contract, read the briefing,
## record and drop odds, check the loadout, deploy.

## Mission modifiers picked per contract. Kept while the game runs so a retry keeps the same setup.
static var chosen_mods := {}

var detail: Control
var contracts: Array = []
var selected := -1
var deploy_btn: Button
var list_sc: ScrollContainer

func _ready() -> void:
	var left := UI.panel(18, 16, 300, 508, Pal.AMBER)
	add_child(left)
	left.add_child(UI.place(UI.label("CONTRACTS", 14, Pal.AMBER, true), 16, 14))
	# Open contracts first, then locked ones, then finished story missions (v0.71.1), so the first
	# screen shows what you can play instead of a wall of LOCKED rows.
	var order := func(c: Dictionary) -> int:
		if Hunt.storymission_done(Game.save, c):
			return 2
		return 0 if _playable(c) else 1
	contracts = []
	for k in 3:
		for c in Content.contracts:
			if order.call(c) == k:
				contracts.append(c)
	var rows := []
	for c in contracts:
		rows.append({"text": "%s  %s" % [c["id"], _status(c)], "color": _status_color(c)})
	list_sc = Overlay.list(rows, _select, 276, 262, 30)
	list_sc.position = Vector2(12, 44)
	left.add_child(list_sc)
	var roam := UI.button("FREE ROAM", _show_roam, 130, 30, 9, Pal.LIME)
	left.add_child(UI.place(roam, 16, 314))
	var modb := UI.button("MODIFIERS", func(): _show_mods(contracts[maxi(0, selected)]), 130, 30, 9, Pal.MAGENTA)
	left.add_child(UI.place(modb, 154, 314))
	var rank: Dictionary = Game.save["progression"]
	left.add_child(UI.place(UI.label("HUNTER RANK %d" % int(rank["hunterRank"]), 12, Pal.CYAN, true), 16, 354))
	var next := Rank.threshold(int(rank["hunterRank"]) + 1)
	left.add_child(UI.place(UI.label("%d / %d HRXP" % [int(rank["hrXp"]), next], 20, Pal.PAPER), 16, 372))
	var pend := Rank.pending_promotion(Game.save)
	if not pend.is_empty() and not pend["assignment"].is_empty() and int(rank["hrXp"]) >= Rank.threshold(int(rank["hunterRank"]) + 1):
		var t := UI.para("PROMOTION: %s. %s" % [pend["assignment"]["title"], pend["assignment"]["text"]], 270, 18, Pal.AMBER)
		left.add_child(UI.place(t, 16, 404))
	else:
		# The story's next step, so the board always says what to do next (v0.71.1).
		left.add_child(UI.place(UI.label("NEXT GOAL", 9, Pal.LIME, true), 16, 400))
		left.add_child(UI.place(UI.para(Story.objective_line(Game.save), 270, 17, Pal.PAPER), 16, 412))
	left.add_child(UI.place(UI.button("BACK", close, 268, 32), 16, 462))
	detail = UI.panel(334, 16, 608, 508, Pal.CYAN)
	add_child(detail)
	var b := Overlay.first_button(list_sc)
	if b:
		b.call_deferred("grab_focus")
	_select(0)

func _ported(c: Dictionary) -> bool:
	return not c.get("comingSoon", false)

func mods_for(c: Dictionary) -> Array:
	var allowed: Array = c.get("modifiers", [])
	return Content.modifiers["MODIFIER_IDS"].filter(func(m): return chosen_mods.get(c["id"], []).has(m) and allowed.has(m))

func _status(c: Dictionary) -> String:
	if Hunt.storymission_done(Game.save, c):
		return "(DONE)"
	if not _ported(c):
		return "(PORT SLICE 2+)"
	if not Hunt.is_contract_unlocked(Game.save, c):
		return "(LOCKED)"
	return "STORY" if c.get("story", false) else "OPEN"

func _status_color(c: Dictionary) -> Color:
	if not _ported(c):
		return Pal.STEEL_LIGHT
	return Pal.PAPER if Hunt.is_contract_unlocked(Game.save, c) else Pal.STEEL_LIGHT

func _playable(c: Dictionary) -> bool:
	return _ported(c) and Hunt.is_contract_unlocked(Game.save, c)

func _select(i: int) -> void:
	if i == selected:
		return
	selected = i
	Sfx.play("ui")
	for ch in detail.get_children():
		ch.queue_free()
	var c: Dictionary = contracts[i]
	var alien: Dictionary = Content.aliens[c["targetAlienId"]]
	var foe: String = alien["species"].to_upper()
	if c.has("second"):
		foe += " + " + Content.aliens[c["second"]["alienId"]]["species"].to_upper()
	var y := 14.0
	detail.add_child(UI.place(UI.label("%s: %s" % [c["id"], c["title"].to_upper()], 14, Pal.CYAN, true), 18, y))
	y += 26
	detail.add_child(UI.place(UI.label("%s // Threat %s // HR %d+ // %s" % [c["zoneName"], "*".repeat(int(c["threatTier"])), int(c["recommendedHr"]), foe], 20, Pal.AMBER), 18, y))
	y += 26
	var brief := UI.para(c["briefing"], 570, 20)
	detail.add_child(UI.place(brief, 18, y))
	y += 22 * 5
	detail.add_child(UI.place(UI.label("OBJECTIVE", 10, Pal.LIME, true), 18, y))
	detail.add_child(UI.place(UI.label("RECORD", 10, Pal.LIME, true), 330, y))
	y += 16
	detail.add_child(UI.place(UI.label(c["objective"], 20), 18, y))
	var clears := int(Game.save["clears"].get(c["id"], 0))
	var best = Game.save["bestHunts"].get(c["id"])
	var rl: int = Research.research_of(Game.save, Content.species_key(alien))["rl"]
	detail.add_child(UI.place(UI.label("Clears %d   Best %s   RL %d" % [clears, UI.fmt_time(int(best)) if best != null else "--:--", rl], 20), 330, y))
	y += 28
	detail.add_child(UI.place(UI.label("BONUSES", 10, Pal.LIME, true), 18, y))
	y += 16
	var bonuses := []
	for bn in c["bonuses"]:
		bonuses.append(bn["label"])
	var bl := UI.para(" // ".join(bonuses), 570, 20)
	detail.add_child(UI.place(bl, 18, y))
	y += 54
	var why := Hunt.lock_reasons(Game.save, c) if _ported(c) else []
	if not why.is_empty():
		detail.add_child(UI.place(UI.label("TO UNLOCK", 10, Pal.AMBER, true), 18, y))
		y += 16
		detail.add_child(UI.place(UI.para("\n".join(why.map(func(w): return "> " + w)), 570, 18, Pal.AMBER), 18, y))
	else:
		detail.add_child(UI.place(UI.label("HUNTER NOTEBOOK // DROP ODDS", 10, Pal.LIME, true), 18, y))
		y += 16
		var odds := UI.para(_odds(c) if clears > 0 else "Clear this contract once to record drop odds in your notebook.", 570, 18, Pal.MUTED if clears == 0 else Pal.PAPER)
		detail.add_child(UI.place(odds, 18, y))
	# Loadout
	var st := Game.stats()
	var names := []
	for slot in ["weapon", "head", "body"]:
		var id = Game.save["equipped"].get(slot)
		if id != null:
			names.append(Content.item_name(id))
	detail.add_child(UI.place(UI.label("LOADOUT  %s" % Content.weapon_class(st["weaponClass"])["name"].to_upper(), 10, Pal.LIME, true), 18, 418))
	detail.add_child(UI.place(UI.label(" / ".join(names), 20), 18, 434))
	detail.add_child(UI.place(UI.label("ATK %d  DEF %d  HP %d  Medgels %d/%d" % [int(st["attack"]), int(st["defense"]), int(st["maxHp"]), mini(Game.MAX_MEDGELS, int(Game.save["inventory"].get("medgel", 0))), Game.MAX_MEDGELS], 20), 18, 456))
	var mods := mods_for(c)
	if not mods.is_empty():
		detail.add_child(UI.place(UI.label("MODIFIERS: %s  (+%d%% credits and HRXP)" % [", ".join(mods.map(func(m): return Content.modifiers["MODIFIERS"][m]["name"])), Rng.jsround(Hunt.modifier_bonus(mods) * 100)], 18, Pal.MAGENTA), 18, 396))
	var ok := _playable(c)
	var label := "DEPLOY" if ok else ("NOT PORTED YET" if not _ported(c) else "LOCKED")
	deploy_btn = UI.button(label, func(): _deploy(c), 190, 36, 12, Pal.CYAN if ok else Pal.STEEL)
	deploy_btn.disabled = not ok
	detail.add_child(UI.place(deploy_btn, 400, 452))
	deploy_btn.focus_neighbor_left = list_sc.get_child(0).get_child(i).get_path()
	list_sc.get_child(0).get_child(i).focus_neighbor_right = deploy_btn.get_path()

func _odds(c: Dictionary) -> String:
	var parts := []
	for tid in c["rewardTableIds"]:
		var t: Dictionary = Content.reward_tables_by_id.get(tid, {})
		if t.is_empty():
			continue
		var drops := []
		for r in t["rolls"]:
			drops.append("%s %d%%" % [Content.item_name(r["itemId"]), Rng.jsround(float(r["chance"]) * 100)])
		parts.append("%s: %s" % [t["label"], ", ".join(drops)])
	return "\n".join(parts.slice(0, 6))

func _deploy(c: Dictionary) -> void:
	Sfx.play("ui")
	var r := Hunt.start(Game.save, c["id"], "%x" % (randi() & 0xffffff), mods_for(c))
	Game.save = r["save"]
	Game.write_save()
	Game.hunt = r["hunt"]
	Game.load_supplies()
	Game.goto("res://scenes/hunt.tscn")


func _clear_detail() -> void:
	for ch in detail.get_children():
		ch.queue_free()

## Mission modifiers: opt-in toggles for the selected contract.
func _show_mods(c: Dictionary) -> void:
	_clear_detail()
	selected = -1
	detail.add_child(UI.place(UI.label("MISSION MODIFIERS: %s" % c["id"], 14, Color.WHITE, true), 18, 14))
	var allowed: Array = c.get("modifiers", [])
	if allowed.is_empty() or not _playable(c):
		detail.add_child(UI.place(UI.para("This contract takes no modifiers." if allowed.is_empty() else "Unlock this contract first.", 570, 22, Pal.MUTED), 18, 48))
		return
	detail.add_child(UI.place(UI.para("Optional rules that make the hunt harder for more credits and HRXP. Drops do not change.", 570, 20, Pal.MUTED), 18, 44))
	var y := 96.0
	var first: Button = null
	for m in Content.modifiers["MODIFIER_IDS"]:
		if not allowed.has(m):
			continue
		var md: Dictionary = Content.modifiers["MODIFIERS"][m]
		var on: bool = mods_for(c).has(m)
		var mid: String = m
		var b := UI.button("[%s] %s  +%d%%" % ["x" if on else " ", md["name"].to_upper(), Rng.jsround(float(md["bonus"]) * 100)], func():
			var cur: Array = chosen_mods.get(c["id"], []).duplicate()
			if cur.has(mid):
				cur.erase(mid)
			else:
				cur.append(mid)
			chosen_mods[c["id"]] = cur
			Sfx.play("ui")
			_show_mods(c), 300, 30, 10, Pal.MAGENTA if on else Pal.STEEL_LIGHT)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		detail.add_child(UI.place(b, 18, y))
		detail.add_child(UI.place(UI.para(md["text"], 250, 18, Pal.PAPER), 330, y - 2))
		if first == null:
			first = b
		y += 58
	var total := Hunt.modifier_bonus(mods_for(c))
	detail.add_child(UI.place(UI.label(("TOTAL BONUS +%d%% credits and HRXP" % Rng.jsround(total * 100)) if total > 0 else "No modifiers: a standard hunt.", 20, Pal.LIME if total > 0 else Pal.MUTED), 18, y + 6))
	deploy_btn = UI.button("DEPLOY", func(): _deploy(c), 190, 36, 12, Pal.CYAN)
	detail.add_child(UI.place(deploy_btn, 400, 452))
	if first:
		first.call_deferred("grab_focus")

static func region_explorable(r: Dictionary) -> bool:
	var ex = r.get("explore")
	if ex == null:
		return false
	for f in ex["unlockFlags"]:
		if not Game.save["flags"].has(f):
			return false
	return true

## Free roam: each region, whether it is open, and what is gathered there.
func _show_roam() -> void:
	_clear_detail()
	selected = -1
	detail.add_child(UI.place(UI.label("FREE ROAM", 14, Color.WHITE, true), 18, 14))
	detail.add_child(UI.place(UI.para("No contract, no target. Explore, gather, and bank at the Guild beacon.", 570, 22, Pal.AMBER), 18, 38))
	var y := 72.0
	var first: Button = null
	for rid in Content.regions:
		var r: Dictionary = Content.regions[rid]
		if r.get("explore") == null:
			continue
		var open := region_explorable(r)
		detail.add_child(UI.place(UI.label(r["name"].to_upper(), 11, Pal.CYAN if open else Pal.STEEL_LIGHT, true), 18, y))
		if open:
			var id: String = rid
			var b := UI.button("EXPLORE", func(): _explore(id), 110, 24, 9, Pal.LIME)
			detail.add_child(UI.place(b, 470, y - 4))
			if first == null:
				first = b
		var bl := UI.para(r["explore"]["blurb"] if open else r["explore"]["locked"], 440, 18, Pal.PAPER if open else Pal.RED)
		detail.add_child(UI.place(bl, 18, y + 16))
		y += 64
		if open:
			var ready := 0
			var total := 0
			for aid in r["areas"]:
				for n in Content.area_map(rid, aid).get("nodes", []):
					total += 1
					if Gathering.node_ready(Game.save, Gathering.node_key(rid, aid, n["id"])):
						ready += 1
			detail.add_child(UI.place(UI.label("Gathering nodes ready: %d / %d." % [ready, total], 18, Pal.MUTED), 18, y - 8))
			y += 16
	detail.add_child(UI.place(UI.para("A gathered node refills after two more hunts or trips. The Ghost Rail training sector (HX-017) stays contract-only.", 570, 17, Pal.MUTED), 18, y))
	if first:
		first.call_deferred("grab_focus")

func _explore(region_id: String) -> void:
	if not region_explorable(Content.regions[region_id]):
		Sfx.play("denied")
		return
	Game.explore = {"regionId": region_id}
	Game.hunt = {}
	Sfx.play("craft")
	Game.goto("res://scenes/explore.tscn")
