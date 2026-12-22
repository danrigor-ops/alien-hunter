class_name Hunt
## Hunt lifecycle (port of systems/hunt.ts): start, part breaks, downs, completion, and a
## settlement that rolls rewards exactly once per hunt id.

static func storymission_done(save: Dictionary, c: Dictionary) -> bool:
	return c.get("story", false) and (int(save["clears"].get(c["id"], 0)) > 0 or save["flags"].has("cleared:%s" % c["id"]))

static func gate_met(save: Dictionary, c: Dictionary) -> bool:
	if not c.has("gate"):
		return true
	var alien: Dictionary = Content.aliens[c["targetAlienId"]]
	return int(save["progression"]["hunterRank"]) >= int(c["gate"]["hr"]) and Research.research_of(save, Content.species_key(alien))["rl"] >= int(c["gate"]["rl"])

static func is_contract_unlocked(save: Dictionary, c: Dictionary) -> bool:
	if storymission_done(save, c):
		return false
	if save["unlockedContractIds"].has(c["id"]):
		return true
	var conds: Array = c.get("unlockConditions", [])
	if conds.is_empty():
		return false
	for f in conds:
		if not save["flags"].has(f):
			return false
	return gate_met(save, c)

## What still stands between the player and a locked contract, in plain words (v0.71.1), for the
## board. Empty when the contract is open (or a finished story mission).
static func lock_reasons(save: Dictionary, c: Dictionary) -> Array:
	if storymission_done(save, c) or is_contract_unlocked(save, c):
		return []
	var out := []
	for f in c.get("unlockConditions", []):
		if not save["flags"].has(f):
			out.append(flag_text(str(f)))
	if c.has("gate"):
		var alien: Dictionary = Content.aliens[c["targetAlienId"]]
		var hr := int(save["progression"]["hunterRank"])
		if hr < int(c["gate"]["hr"]):
			out.append("Reach Hunter Rank %d (you are HR %d)" % [int(c["gate"]["hr"]), hr])
		var rl: int = Research.research_of(save, Content.species_key(alien))["rl"]
		if rl < int(c["gate"]["rl"]):
			out.append("%s research level %d (you have %d): hunt or capture more of them" % [Content.aliens[Content.species_key(alien)]["species"], int(c["gate"]["rl"]), rl])
	if out.is_empty():
		out.append("Opened by the Guild later")
	return out

## A progress flag as a goal the player can act on.
static func flag_text(f: String) -> String:
	if f == "tutorial.hexstalker.completed":
		return "Clear the training hunt HX-017"
	if f.begins_with("cleared:"):
		var id := f.substr(8)
		var cc: Dictionary = Content.contracts_by_id.get(id, {})
		return "Clear %s (%s)" % [id, Content.aliens[cc["targetAlienId"]]["species"]] if not cc.is_empty() else "Clear %s" % id
	var m := RegEx.create_from_string("^story\\.chapter_(\\d+)\\.completed$").search(f)
	if m:
		for ch in Story.chapters():
			if int(ch["n"]) == int(m.get_string(1)):
				return "Finish story Chapter %s: %s" % [m.get_string(1), ch["title"]]
		return "Finish story Chapter %s" % m.get_string(1)
	m = RegEx.create_from_string("^story\\.ch(\\d+)\\.finale_open$").search(f)
	if m:
		return "Reach the Chapter %s finale in the story" % m.get_string(1)
	# A flag granted by a story step: that step's objective.
	for ch in Story.chapters():
		for st in ch["steps"]:
			if st.get("grants", []).has(f):
				return "Story, Chapter %d: %s" % [int(ch["n"]), st["objective"]]
	if f == "region.ghost_rail.full_access":
		return "Full Ghost Rail access, from the story (Chapter 4)"
	return f

## Returns {save, hunt}. The save's hunt counter goes up by one.
static func start(save: Dictionary, contract_id: String, nonce: String, mods: Array = []) -> Dictionary:
	var c: Dictionary = Content.contracts_by_id[contract_id]
	assert(is_contract_unlocked(save, c), "Contract %s is locked" % contract_id)
	var counter := int(save["huntCounter"]) + 1
	var hunt_id := "%s#%d-%s" % [contract_id, counter, nonce]
	var s := save.duplicate(true)
	s["huntCounter"] = counter
	s["expeditions"] = int(s.get("expeditions", 0)) + 1
	var h := {
		"huntId": hunt_id, "contractId": contract_id, "seed": Rng.hash_string(hunt_id), "state": "active",
		"brokenParts": [], "opportunities": [], "downs": 0, "elapsedMs": 0,
		"research": {"clues": [], "sighted": false},
	}
	h["size"] = AlienSize.roll(int(h["seed"]))
	if not mods.is_empty():
		h["modifiers"] = mods.duplicate()
	return {"save": s, "hunt": h}

## True only the first time a part breaks in this hunt.
static func register_part_break(hunt: Dictionary, part_id: String) -> bool:
	if hunt["state"] != "active" or hunt["brokenParts"].has(part_id):
		return false
	var c: Dictionary = Content.contracts_by_id[hunt["contractId"]]
	var defs: Array = [Content.aliens[c["targetAlienId"]]]
	if c.has("second"):
		defs.append(Content.aliens[c["second"]["alienId"]])
	for a in defs:
		for p in a["parts"]:
			if p["id"] == part_id:
				hunt["brokenParts"].append(part_id)
				hunt["opportunities"].append("%s:%s" % [p["breakKind"], part_id])
				return true
	return false

static func register_down(hunt: Dictionary) -> void:
	if hunt["state"] == "active":
		hunt["downs"] += 1

static func register_clue(hunt: Dictionary, index: int) -> void:
	if hunt["state"] == "active" and not hunt["research"]["clues"].has(index):
		hunt["research"]["clues"].append(index)

static func register_sighting(hunt: Dictionary, slot := "primary") -> void:
	if hunt["state"] == "active":
		hunt["research"]["sightedSecond" if slot == "second" else "sighted"] = true

static func complete(hunt: Dictionary, elapsed_ms: int, outcome := "elimination", second_outcome := "") -> void:
	if hunt["state"] != "active":
		return
	var c: Dictionary = Content.contracts_by_id[hunt["contractId"]]
	if outcome == "capture" and c.get("allowCapture", true) == false:
		outcome = "elimination"
	hunt["state"] = "success"
	hunt["elapsedMs"] = elapsed_ms
	hunt["outcome"] = outcome
	hunt["opportunities"].append("completion")
	hunt["opportunities"].append(outcome)
	# Double threat: the second target pays from its own exclusive pool.
	if c.has("second"):
		var o2 := second_outcome if second_outcome != "" else "elimination"
		if o2 == "capture" and c.get("allowCapture", true) == false:
			o2 = "elimination"
		hunt["secondOutcome"] = o2
		hunt["opportunities"].append("%s:second" % o2)
	if hunt["downs"] == 0:
		hunt["opportunities"].append("optional:noDowns")

static func fail(hunt: Dictionary, elapsed_ms: int) -> void:
	if hunt["state"] != "active":
		return
	hunt["state"] = "failed"
	hunt["elapsedMs"] = elapsed_ms

static func resolve_rewards(hunt: Dictionary) -> Dictionary:
	if hunt["state"] != "success":
		return {"items": {}, "credits": 0, "opportunities": []}
	var c: Dictionary = Content.contracts_by_id[hunt["contractId"]]
	var tables := []
	for t in Content.reward_tables:
		if c["rewardTableIds"].has(t["id"]):
			tables.append(t)
	return Loot.roll_opportunities(int(hunt["seed"]), hunt["opportunities"], tables)

static func modifier_bonus(mods) -> float:
	var b := 0.0
	for m in (mods if mods != null else []):
		b += float(Content.modifiers["MODIFIERS"][m]["bonus"])
	return Rng.jsround(b * 100.0) / 100.0

## Credits the modifiers add to a successful hunt's rewards, as their own line. Items never change.
static func apply_modifier_credits(result: Dictionary, mods) -> Dictionary:
	var bonus := modifier_bonus(mods)
	if bonus <= 0 or result["opportunities"].is_empty():
		return result
	var credits := int(Rng.jsround(float(result["credits"]) * bonus))
	var r := result.duplicate(true)
	r["credits"] = int(result["credits"]) + credits
	r["opportunities"].append({"opportunity": "optional:modifiers", "tableId": "modifiers", "label": "Modifiers +%d%%" % int(Rng.jsround(bonus * 100)), "items": {}, "credits": credits})
	return r

static func is_settled(save: Dictionary, hunt_id: String) -> bool:
	for e in save["ledger"]:
		if e["huntId"] == hunt_id:
			return true
	var pr = save.get("pendingRewards")
	return save["completedHuntIds"].has(hunt_id) or (pr != null and pr.get("huntId") == hunt_id)

## Rolls rewards once and stores them unclaimed, with records, rank, research and flags.
## Settling the same hunt again changes nothing.
static func finalize(save: Dictionary, hunt: Dictionary) -> Dictionary:
	assert(hunt["state"] != "active", "Hunt still active")
	if is_settled(save, hunt["huntId"]):
		return save
	var success: bool = hunt["state"] == "success"
	var result := Difficulty.apply_credits(apply_modifier_credits(resolve_rewards(hunt), hunt.get("modifiers")), hunt.get("difficulty", "normal"))
	var bonus := modifier_bonus(hunt.get("modifiers")) if success else 0.0
	var rank := Rank.apply_hunt_xp(save, hunt["contractId"], success, hunt["brokenParts"].size(), hunt["downs"], bonus)
	var outcome: String = hunt.get("outcome", "elimination") if success else ""
	var study := Research.apply_hunt_research(rank["save"], hunt["contractId"], hunt["research"], hunt["brokenParts"], success, outcome)
	var studied: Dictionary = study["save"]
	var study2 := {}
	if Content.contracts_by_id[hunt["contractId"]].has("second"):
		study2 = Research.apply_hunt_research(studied, hunt["contractId"], hunt["research"], hunt["brokenParts"], success, hunt.get("secondOutcome", "elimination") if success else "", "second")
		studied = study2["save"]
	var s := save.duplicate(true)
	var done: Array = s["completedHuntIds"]
	done.append(hunt["huntId"])
	s["completedHuntIds"] = done.slice(maxi(0, done.size() - 200))
	var entry := {"huntId": hunt["huntId"], "contractId": hunt["contractId"], "outcome": "success" if success else "failed",
		"settledAt": Time.get_unix_time_from_system() * 1000, "credits": result["credits"], "items": result["items"].duplicate(),
		"hrXp": rank["xp"]["total"], "rlXp": study["research"]["total"]}
	if outcome != "":
		entry["ended"] = outcome
	s["ledger"].append(entry)
	var pending := {
		"huntId": hunt["huntId"], "contractId": hunt["contractId"], "success": success, "elapsedMs": hunt["elapsedMs"],
		"brokenParts": hunt["brokenParts"].duplicate(), "downs": hunt["downs"], "result": result, "claimed": false,
		"rank": {"xp": rank["xp"]["total"], "lines": rank["xp"]["lines"], "before": rank["rankBefore"], "after": rank["rankAfter"],
			"promotion": rank["promotion"].get("title", "")},
		"research": study["research"],
	}
	if outcome != "":
		pending["outcome"] = outcome
		if hunt.has("secondOutcome"):
			pending["secondOutcome"] = hunt["secondOutcome"]
	if not study2.is_empty():
		pending["research2"] = study2["research"]
	if hunt.has("env"):
		pending["env"] = hunt["env"].duplicate()
	if hunt.has("partOutcomes"):
		pending["partOutcomes"] = hunt["partOutcomes"].duplicate()
	if hunt.has("modifiers"):
		pending["modifiers"] = hunt["modifiers"].duplicate()
	if hunt.has("size"):
		pending["size"] = hunt["size"].duplicate()
		if success:
			# Size records per species, like crowns: smallest and largest target brought down.
			var sp: String = Content.aliens[Content.contracts_by_id[hunt["contractId"]]["targetAlienId"]]["species"]
			var recs: Dictionary = s.get("sizeRecords", {})
			var m := float(hunt["size"]["mult"])
			var rec: Dictionary = recs.get(sp, {"min": m, "max": m})
			pending["size"]["newRecord"] = recs.has(sp) and (m < float(rec["min"]) or m > float(rec["max"]))
			recs[sp] = {"min": minf(m, float(rec["min"])), "max": maxf(m, float(rec["max"]))}
			s["sizeRecords"] = recs
	s["pendingRewards"] = pending
	s["flags"] = studied["flags"]
	s["progression"] = rank["save"]["progression"]
	s["research"] = studied["research"]
	if success:
		var c: Dictionary = Content.contracts_by_id[hunt["contractId"]]
		var add := ["cleared:%s" % hunt["contractId"]]
		if outcome == "capture":
			add.append("captured:%s" % hunt["contractId"])
		add.append_array(c.get("onClearFlags", []))
		for f in add:
			if not s["flags"].has(f):
				s["flags"].append(f)
		s["clears"][hunt["contractId"]] = int(save["clears"].get(hunt["contractId"], 0)) + 1
		Achievements.record_hunt(s, hunt, outcome)
		var best = save["bestHunts"].get(hunt["contractId"])
		if best == null or hunt["elapsedMs"] < int(best):
			s["bestHunts"][hunt["contractId"]] = hunt["elapsedMs"]
	# Side quests count the settled hunt.
	return SideQuests.apply_hunt(s, {"contractId": hunt["contractId"], "success": success, "outcome": outcome,
		"secondOutcome": hunt.get("secondOutcome", ""), "brokenParts": hunt["brokenParts"], "downs": hunt["downs"]})

## Moves pending rewards into the inventory. Claiming twice adds nothing.
static func claim_pending(save: Dictionary) -> Dictionary:
	var p = save.get("pendingRewards")
	if p == null or p["claimed"]:
		return save
	var s := save.duplicate(true)
	for id in p["result"]["items"]:
		s["inventory"][id] = int(s["inventory"].get(id, 0)) + int(p["result"]["items"][id])
	s["credits"] = int(s["credits"]) + int(p["result"]["credits"])
	s["pendingRewards"]["claimed"] = true
	return s

## Consumables used during a hunt are spent on success or failure.
static func spend_supplies(save: Dictionary, used: Dictionary) -> Dictionary:
	var s := save.duplicate(true)
	for id in used:
		s["inventory"][id] = maxi(0, int(s["inventory"].get(id, 0)) - int(used[id]))
	return s
