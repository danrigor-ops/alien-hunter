class_name BoardPanel
extends Overlay
## The Guild contract board (port of scenes/BoardScene.ts): pick a contract, read the briefing,
## record and drop odds, check the loadout, deploy.

## Species whose hunts run in this build. Later slices add the rest.
const PORTED := ["hexstalker", "rifthound", "glasswraith", "voltshrike", "mirebelcher", "sporemother", "guttermaw", "ironmaw", "ashcrawler"]

var detail: Control
var contracts: Array = []
var selected := -1
var deploy_btn: Button
var list_sc: ScrollContainer

func _ready() -> void:
	var left := UI.panel(18, 16, 300, 508, Pal.AMBER)
	add_child(left)
	left.add_child(UI.place(UI.label("CONTRACTS", 14, Pal.AMBER, true), 16, 14))
	contracts = Content.contracts.duplicate()
	var rows := []
	for c in contracts:
		rows.append({"text": "%s  %s" % [c["id"], _status(c)], "color": _status_color(c)})
	list_sc = Overlay.list(rows, _select, 276, 300, 30)
	list_sc.position = Vector2(12, 44)
	left.add_child(list_sc)
	var rank: Dictionary = Game.save["progression"]
	left.add_child(UI.place(UI.label("HUNTER RANK %d" % int(rank["hunterRank"]), 12, Pal.CYAN, true), 16, 360))
	var next := Rank.threshold(int(rank["hunterRank"]) + 1)
	left.add_child(UI.place(UI.label("%d / %d HRXP" % [int(rank["hrXp"]), next], 20, Pal.PAPER), 16, 380))
	var pend := Rank.pending_promotion(Game.save)
	if not pend.is_empty() and not pend["assignment"].is_empty() and int(rank["hrXp"]) >= Rank.threshold(int(rank["hunterRank"]) + 1):
		var t := UI.para("PROMOTION: %s. %s" % [pend["assignment"]["title"], pend["assignment"]["text"]], 270, 18, Pal.AMBER)
		left.add_child(UI.place(t, 16, 404))
	left.add_child(UI.place(UI.button("BACK", close, 268, 32), 16, 462))
	detail = UI.panel(334, 16, 608, 508, Pal.CYAN)
	add_child(detail)
	var b := Overlay.first_button(list_sc)
	if b:
		b.call_deferred("grab_focus")
	_select(0)

func _ported(c: Dictionary) -> bool:
	var def: Dictionary = Content.aliens.get(c["targetAlienId"], {})
	return PORTED.has(Content.species_key(def)) and not c.has("second") and not c.get("story", false)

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
	var y := 14.0
	detail.add_child(UI.place(UI.label("%s: %s" % [c["id"], c["title"].to_upper()], 14, Pal.CYAN, true), 18, y))
	y += 26
	detail.add_child(UI.place(UI.label("%s // Threat %s // HR %d+ // %s" % [c["zoneName"], "*".repeat(int(c["threatTier"])), int(c["recommendedHr"]), alien["species"].to_upper()], 20, Pal.AMBER), 18, y))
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
	y += 46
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
	var r := Hunt.start(Game.save, c["id"], "%x" % (randi() & 0xffffff))
	Game.save = r["save"]
	Game.write_save()
	Game.hunt = r["hunt"]
	Game.load_supplies()
	Game.goto("res://scenes/hunt.tscn")
