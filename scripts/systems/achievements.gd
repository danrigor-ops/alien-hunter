class_name Achievements
## Achievements (v0.56). Each one reads a number from the save and unlocks at a goal, so old saves
## earn what they already did the first time they load. save["achievements"] keeps the unlock times;
## save["feats"] counts hunt feats the rest of the save does not record (no downs, hard clears...).

const FIXED := [
	{"id": "first_hunt", "name": "First Contract", "desc": "Clear any contract.", "stat": "clears", "goal": 1},
	{"id": "hunts_25", "name": "Regular", "desc": "Clear 25 contracts.", "stat": "clears", "goal": 25},
	{"id": "hunts_100", "name": "Guild Fixture", "desc": "Clear 100 contracts.", "stat": "clears", "goal": 100},
	{"id": "hex_5", "name": "Ghost Rail Regular", "desc": "Clear HX-017 five times.", "stat": "clear:HX-017", "goal": 5},
	{"id": "species_all", "name": "Full Field Guide", "desc": "Clear a contract on every species.", "stat": "species", "goal": -1},
	{"id": "variants_all", "name": "Odd Ones Out", "desc": "Clear every Alpha and Mutated variant.", "stat": "variants", "goal": -1},
	{"id": "double", "name": "Two At Once", "desc": "Clear the double threat DT-501.", "stat": "clear:DT-501", "goal": 1},
	{"id": "capture_1", "name": "Live Specimen", "desc": "Capture a target.", "stat": "feat:capture", "goal": 1},
	{"id": "capture_10", "name": "Containment Specialist", "desc": "Capture 10 targets.", "stat": "feat:capture", "goal": 10},
	{"id": "no_downs", "name": "Untouched", "desc": "Clear a contract without going down.", "stat": "feat:noDowns", "goal": 1},
	{"id": "no_downs_10", "name": "Clean Record", "desc": "Clear 10 contracts without going down.", "stat": "feat:noDowns", "goal": 10},
	{"id": "flawless_apex", "name": "Flawless Apex", "desc": "Bring down an apex without going down.", "stat": "feat:noDownsApex", "goal": 1},
	{"id": "full_break", "name": "Scrapyard", "desc": "Break every part of a target in one hunt.", "stat": "feat:fullBreak", "goal": 1},
	{"id": "fast", "name": "Clockwork", "desc": "Clear a contract in under 5 minutes.", "stat": "feat:fast", "goal": 1},
	{"id": "mods_3", "name": "Asking For It", "desc": "Clear a contract with 3 or more modifiers.", "stat": "feat:mods3", "goal": 1},
	{"id": "giant", "name": "Big Game", "desc": "Bring down a giant.", "stat": "feat:giant", "goal": 1},
	{"id": "runt", "name": "Pocket Sized", "desc": "Bring down a runt.", "stat": "feat:runt", "goal": 1},
	{"id": "hard", "name": "Hard Contract", "desc": "Clear a contract on Hard.", "stat": "feat:hard", "goal": 1},
	{"id": "hard_apex", "name": "Apex on Hard", "desc": "Bring down an apex on Hard.", "stat": "feat:hardApex", "goal": 1},
	{"id": "hr_10", "name": "Rank 10", "desc": "Reach Hunter Rank 10.", "stat": "hr", "goal": 10},
	{"id": "hr_20", "name": "Rank 20", "desc": "Reach Hunter Rank 20.", "stat": "hr", "goal": 20},
	{"id": "rl5", "name": "Expert Witness", "desc": "Reach research level 5 on any species.", "stat": "rl5", "goal": 1},
	{"id": "quests_all", "name": "Favours Owed", "desc": "Finish every side quest.", "stat": "quests", "goal": -1},
	{"id": "augments_3", "name": "Fully Wired", "desc": "Fill all three augment slots.", "stat": "augments", "goal": 3},
	{"id": "arsenal", "name": "Arsenal", "desc": "Own a rare or better weapon of every class.", "stat": "arsenal", "goal": 7},
	{"id": "legendary", "name": "Legend Forged", "desc": "Own a legendary piece of gear.", "stat": "legendary", "goal": 1},
	{"id": "rich", "name": "Deep Pockets", "desc": "Hold 50,000 credits.", "stat": "credits", "goal": 50000},
]

static var _list: Array = []

## Every achievement: the fixed ones, one per story chapter and one per ending (hidden).
static func all() -> Array:
	if not _list.is_empty():
		return _list
	var out := []
	for c in Story.chapters():
		var n := int(c["n"])
		if n == 0 or c.get("blocked", false):
			continue
		out.append({"id": "chapter_%d" % n, "name": str(c["title"]).capitalize() if str(c["title"]) == str(c["title"]).to_upper() else str(c["title"]),
			"desc": "Finish Chapter %d." % n, "stat": "flag:" + Story.chapter_flag(n), "goal": 1})
	for e in Content.story.get("ENDINGS", []):
		out.append({"id": "ending_" + str(e["id"]), "name": str(e["title"]).capitalize(), "desc": "Choose the %s ending." % str(e["title"]).capitalize(),
			"stat": "flag:" + str(e["flag"]), "goal": 1, "hidden": true})
	for a in FIXED:
		var d: Dictionary = a.duplicate()
		if int(d["goal"]) < 0:
			d["goal"] = _total(str(d["stat"]))
		out.append(d)
	_list = out
	return out

static func by_id(id: String) -> Dictionary:
	for a in all():
		if a["id"] == id:
			return a
	return {}

static func _total(stat: String) -> int:
	match stat:
		"species":
			return _bases().size()
		"variants":
			return Content.aliens.keys().filter(func(k): return str(Content.aliens[k].get("variant", "normal")) != "normal").size()
		"quests":
			return Content.side_quests.size()
	return 1

static func _bases() -> Array:
	return Content.aliens.keys().filter(func(k): return str(Content.aliens[k].get("variant", "normal")) == "normal")

## Aliens with at least one cleared contract that targets them.
static func _cleared_aliens(save: Dictionary) -> Dictionary:
	var out := {}
	for cid in save["clears"]:
		if int(save["clears"][cid]) <= 0 or not Content.contracts_by_id.has(cid):
			continue
		var c: Dictionary = Content.contracts_by_id[cid]
		out[c["targetAlienId"]] = true
		if c.has("second"):
			var sec = c["second"]
			out[sec["alienId"] if sec is Dictionary and sec.has("alienId") else str(sec)] = true
	return out

static func stat(save: Dictionary, s: String) -> int:
	if s.begins_with("feat:"):
		return int(save.get("feats", {}).get(s.substr(5), 0))
	if s.begins_with("flag:"):
		return 1 if save["flags"].has(s.substr(5)) else 0
	if s.begins_with("clear:"):
		return int(save["clears"].get(s.substr(6), 0))
	match s:
		"clears":
			var n := 0
			for k in save["clears"]:
				n += int(save["clears"][k])
			return n
		"species":
			var ca := _cleared_aliens(save)
			return _bases().filter(func(k): return ca.has(k)).size()
		"variants":
			var ca := _cleared_aliens(save)
			return ca.keys().filter(func(k): return Content.aliens.has(k) and str(Content.aliens[k].get("variant", "normal")) != "normal").size()
		"hr":
			return int(save["progression"]["hunterRank"])
		"rl5":
			var n := 0
			for sp in save["research"]:
				if Research.rl_for(int(save["research"][sp]["rlXp"])) >= 5:
					n += 1
			return n
		"quests":
			return Content.side_quests.filter(func(q): return SideQuests.status(save, q["id"]) == "done").size()
		"augments":
			return save.get("augments", []).filter(func(a): return a != null).size()
		"arsenal":
			var cls := {}
			for id in save["inventory"]:
				var it: Dictionary = Content.items.get(id, {})
				if int(save["inventory"][id]) > 0 and it.get("slot", "") == "weapon" and ["rare", "very_rare", "legendary"].has(it.get("rarity", "")):
					cls[it.get("weaponClass", "")] = true
			return cls.size()
		"legendary":
			var n := 0
			for id in save["inventory"]:
				var it: Dictionary = Content.items.get(id, {})
				if int(save["inventory"][id]) > 0 and it.get("kind", "") == "gear" and it.get("rarity", "") == "legendary":
					n += 1
			return n
		"credits":
			return int(save["credits"])
	return 0

static func progress(save: Dictionary, a: Dictionary) -> Array:
	return [mini(stat(save, a["stat"]), int(a["goal"])), int(a["goal"])]

static func unlocked(save: Dictionary, id: String) -> bool:
	return save.get("achievements", {}).has(id)

## Adds every achievement whose goal is met. Returns the ids that are new.
static func sync(save: Dictionary) -> Array:
	if not save.has("achievements") or not (save["achievements"] is Dictionary):
		save["achievements"] = {}
	var fresh := []
	var now := int(Time.get_unix_time_from_system() * 1000)
	for a in all():
		if save["achievements"].has(a["id"]):
			continue
		if stat(save, a["stat"]) >= int(a["goal"]):
			save["achievements"][a["id"]] = now
			fresh.append(a["id"])
	return fresh

## Counts the feats of a settled, successful hunt into save["feats"].
static func record_hunt(s: Dictionary, hunt: Dictionary, outcome: String) -> void:
	var c: Dictionary = Content.contracts_by_id[hunt["contractId"]]
	var al: Dictionary = Content.aliens.get(c["targetAlienId"], {})
	var apex := str(al.get("classification", "")) == "apex"
	var f: Dictionary = s.get("feats", {}).duplicate()
	var add := func(k: String): f[k] = int(f.get(k, 0)) + 1
	if outcome == "capture":
		add.call("capture")
	if int(hunt["downs"]) == 0:
		add.call("noDowns")
		if apex:
			add.call("noDownsApex")
	var parts: Array = al.get("parts", [])
	if not parts.is_empty() and hunt["brokenParts"].filter(func(p): return parts.any(func(q): return q["id"] == p)).size() >= parts.size():
		add.call("fullBreak")
	if int(hunt["elapsedMs"]) < 300000:
		add.call("fast")
	if hunt.get("modifiers", []).size() >= 3:
		add.call("mods3")
	var crown: String = hunt.get("size", {}).get("crown", "")
	if crown == "giant":
		add.call("giant")
	elif crown == "mini":
		add.call("runt")
	if str(hunt.get("difficulty", "normal")) == "hard":
		add.call("hard")
		if apex:
			add.call("hardApex")
	s["feats"] = f
