class_name Research
## Species research (port of systems/research.ts, hunt part). Exchange comes with slice 2.

static func rl_for(rl_xp: int) -> int:
	var th: Array = Content.research.get("RL_THRESHOLDS", [0, 100, 300, 650, 1100])
	var max_rl := int(Content.research.get("MAX_RL", 5))
	var r := 1
	while r < max_rl and rl_xp >= int(th[r]):
		r += 1
	return r

static func research_of(save: Dictionary, species: String) -> Dictionary:
	var r: Dictionary = save["research"].get(species, {"rlXp": 0, "src": 0})
	var rl := rl_for(int(r["rlXp"]))
	return {"rlXp": int(r["rlXp"]), "src": int(r["src"]), "rl": rl, "intel": int(Content.research["TRACKING_INTEL"][rl - 1])}

static func slot_alien(contract_id: String, slot := "primary") -> Dictionary:
	var c: Dictionary = Content.contracts_by_id[contract_id]
	return Content.aliens[c["second"]["alienId"] if slot == "second" else c["targetAlienId"]]

static func hunt_lines(events: Dictionary, parts_broken: int, success: bool, outcome := "elimination") -> Array:
	var x: Dictionary = Content.research["RLXP"]
	var lines := []
	var clues := {}
	for c in events.get("clues", []):
		clues[c] = true
	if clues.size() > 0:
		lines.append({"label": "Tracks x%d" % clues.size(), "xp": clues.size() * int(x["clue"])})
	if events.get("sighted", false):
		lines.append({"label": "Sighting", "xp": int(x["sighting"])})
	if parts_broken > 0:
		lines.append({"label": "Parts x%d" % parts_broken, "xp": parts_broken * int(x["partBreak"])})
	if success:
		lines.append({"label": "Capture", "xp": int(x["capture"])} if outcome == "capture" else {"label": "Elimination", "xp": int(x["elimination"])})
	return lines

## SRC: nothing on failure, +1 on success (+2 for a variant), +1 more with every part broken.
static func hunt_src(contract_id: String, success: bool, broken: Array, slot := "primary") -> int:
	if not success:
		return 0
	var alien := slot_alien(contract_id, slot)
	var all := true
	for p in alien["parts"]:
		if not broken.has(p["id"]):
			all = false
	var src := {"perHunt": 1, "perVariantHunt": 2, "allParts": 1}
	return (src["perVariantHunt"] if alien.has("baseId") else src["perHunt"]) + (src["allParts"] if all else 0)

static func apply_hunt_research(save: Dictionary, contract_id: String, events: Dictionary, broken: Array, success: bool, outcome := "", slot := "primary") -> Dictionary:
	var alien := slot_alien(contract_id, slot)
	var mine := []
	for id in broken:
		for p in alien["parts"]:
			if p["id"] == id:
				mine.append(id)
	var src := hunt_src(contract_id, success, mine, slot)
	var sighted: bool = events.get("sightedSecond", false) if slot == "second" else events.get("sighted", false)
	var ev := {"clues": [], "sighted": sighted} if slot == "second" else events
	var species := Content.species_key(alien)
	var lines := hunt_lines(ev, mine.size(), success, outcome if outcome != "" else "elimination")
	var flags: Array = save["flags"].duplicate()
	var vflag := "variant.discovered.%s" % alien["id"]
	if alien.has("baseId") and sighted and not flags.has(vflag):
		lines.append({"label": "New variant: %s" % alien["species"], "xp": int(Content.research["RLXP"]["variantDiscovery"])})
		flags.append(vflag)
	var total := 0
	for l in lines:
		total += l["xp"]
	var cur: Dictionary = save["research"].get(species, {"rlXp": 0, "src": 0})
	var before := rl_for(int(cur["rlXp"]))
	var nxt := {"rlXp": int(cur["rlXp"]) + total, "src": int(cur["src"]) + src}
	var s := save.duplicate(true)
	s["flags"] = flags
	s["research"][species] = nxt
	return {"save": s, "research": {"species": species, "total": total, "lines": lines, "before": before, "after": rl_for(nxt["rlXp"]), "src": src}}

## Whether the hunter can trade for an exchange entry: {ok, reason} with reason variant, rl or src.
static func check_exchange(save: Dictionary, e: Dictionary) -> Dictionary:
	var r := research_of(save, e["species"])
	if e.has("variant") and not save["flags"].has("variant.discovered.%s" % e["variant"]):
		return {"ok": false, "reason": "variant"}
	if int(r["rl"]) < int(e["rl"]):
		return {"ok": false, "reason": "rl"}
	if int(r["src"]) < int(e["src"]):
		return {"ok": false, "reason": "src"}
	return {"ok": true, "reason": ""}

## Spends that species' SRC on one item. Unchanged when the hunter does not qualify.
static func exchange(save: Dictionary, e: Dictionary) -> Dictionary:
	if not check_exchange(save, e)["ok"]:
		return save
	var s := save.duplicate(true)
	var cur: Dictionary = s["research"][e["species"]]
	cur["src"] = int(cur["src"]) - int(e["src"])
	s["inventory"][e["itemId"]] = int(s["inventory"].get(e["itemId"], 0)) + 1
	return s
