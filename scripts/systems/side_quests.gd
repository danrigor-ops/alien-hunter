class_name SideQuests
## Side quests and faction standing (port of systems/sidequests.ts).

static func all() -> Array:
	return Content.side_quests

static func by_id(id: String) -> Dictionary:
	for q in Content.side_quests:
		if q["id"] == id:
			return q
	return {}

static func _unlocked(save: Dictionary, q: Dictionary) -> bool:
	var u: Dictionary = q["unlock"]
	for f in u.get("flags", []):
		if not save["flags"].has(f):
			return false
	for st in u.get("steps", []):
		if not save["story"]["done"].has(st):
			return false
	return int(save["progression"]["hunterRank"]) >= int(u.get("hr", 1))

## How far one objective is: hunts counted, or items in the stash for a delivery.
static func objective_progress(save: Dictionary, q: Dictionary, i: int) -> int:
	var o: Dictionary = q["objectives"][i]
	var rec = save["sideQuests"].get(q["id"])
	if rec != null and rec["state"] == "done":
		return int(o["count"])
	if o["kind"] == "deliver":
		return mini(int(o["count"]), int(save["inventory"].get(o["itemId"], 0)))
	return mini(int(o["count"]), int(rec["progress"][i]) if rec != null else 0)

static func status(save: Dictionary, id: String) -> String:
	var q := by_id(id)
	var rec = save["sideQuests"].get(id)
	if rec != null and rec["state"] == "done":
		return "done"
	if rec != null:
		for i in q["objectives"].size():
			if objective_progress(save, q, i) < int(q["objectives"][i]["count"]):
				return "active"
		return "ready"
	return "available" if _unlocked(save, q) else "locked"

static func accept(save: Dictionary, id: String) -> Dictionary:
	if status(save, id) != "available":
		return save
	var q := by_id(id)
	var s := save.duplicate(true)
	var prog := []
	for o in q["objectives"]:
		prog.append(0)
	s["sideQuests"][id] = {"state": "active", "progress": prog}
	return s

## Hands a finished quest in: takes delivered items, pays the reward, raises standing. Once only.
static func turn_in(save: Dictionary, id: String) -> Dictionary:
	if status(save, id) != "ready":
		return save
	var q := by_id(id)
	var s := save.duplicate(true)
	for o in q["objectives"]:
		if o["kind"] == "deliver":
			s["inventory"][o["itemId"]] = int(s["inventory"].get(o["itemId"], 0)) - int(o["count"])
	for it in q["reward"].get("items", {}):
		s["inventory"][it] = int(s["inventory"].get(it, 0)) + int(q["reward"]["items"][it])
	s["credits"] = int(s["credits"]) + int(q["reward"]["credits"])
	s = add_standing(s, q["reward"].get("standing", {}))
	s["sideQuests"][id]["state"] = "done"
	return s

static func add_standing(save: Dictionary, delta: Dictionary) -> Dictionary:
	var s := save.duplicate(true)
	for f in delta:
		s["standing"][f] = int(s["standing"].get(f, 0)) + int(delta[f])
	return s

## What a cast member has for the hunter: a quest to hand in first, then one to offer.
static func quest_for(save: Dictionary, npc: String) -> Dictionary:
	var offer := {}
	for q in Content.side_quests:
		if q["giver"] != npc:
			continue
		var st := status(save, q["id"])
		if st == "ready":
			return {"quest": q, "action": "turnIn"}
		if st == "available" and offer.is_empty():
			offer = {"quest": q, "action": "offer"}
	return offer

## Counts a settled hunt toward active quests, per target species (variants count for their base).
static func apply_hunt(save: Dictionary, h: Dictionary) -> Dictionary:
	var c: Dictionary = Content.contracts_by_id[h["contractId"]]
	var targets := [{"def": Content.aliens[c["targetAlienId"]], "outcome": h.get("outcome", "")}]
	if c.has("second"):
		var o2: String = h.get("secondOutcome", "")
		targets.append({"def": Content.aliens[c["second"]["alienId"]], "outcome": o2 if o2 != "" else h.get("outcome", "")})
	var changed := false
	var s := save.duplicate(true)
	for id in save["sideQuests"]:
		var rec: Dictionary = save["sideQuests"][id]
		if rec["state"] != "active":
			continue
		var q := by_id(id)
		var prog: Array = rec["progress"].duplicate()
		for i in q["objectives"].size():
			var o: Dictionary = q["objectives"][i]
			if o["kind"] == "deliver":
				continue
			var hits := targets.filter(func(t): return Content.species_key(t["def"]) == o["species"])
			if hits.is_empty():
				continue
			if o["kind"] == "hunt":
				if not h["success"] or (o.get("noDowns", false) and int(h["downs"]) > 0):
					continue
				prog[i] = int(prog[i]) + hits.filter(func(t): return not o.has("outcome") or t["outcome"] == o["outcome"]).size()
			elif h["brokenParts"].has(o["partId"]) and hits.any(func(t): return t["def"]["parts"].any(func(p): return p["id"] == o["partId"])):
				prog[i] = int(prog[i]) + 1
		if prog != rec["progress"]:
			s["sideQuests"][id] = {"state": rec["state"], "progress": prog}
			changed = true
	return s if changed else save
