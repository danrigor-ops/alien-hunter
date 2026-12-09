class_name Rank
## Hunter Rank (port of systems/rank.ts and data/ranks.ts).

static func threshold(rank: int) -> int:
	return 100 * (rank - 1) * (rank - 1)

static func max_hr() -> int:
	return int(Content.ranks.get("MAX_HR", 30))

static func promotion_for(rank: int) -> Dictionary:
	for p in Content.ranks.get("PROMOTIONS", []):
		if int(p["rank"]) == rank:
			return p
	return {}

static func is_promotion_rank(rank: int) -> bool:
	for r in Content.ranks.get("PROMOTION_RANKS", []):
		if int(r) == rank:
			return true
	return false

## The highest rank the XP reaches, stopping at any uncleared promotion.
static func rank_for(hr_xp: int, flags: Array) -> int:
	var r := 1
	while r < max_hr() and hr_xp >= threshold(r + 1):
		if is_promotion_rank(r):
			var p := promotion_for(r)
			if p.is_empty() or not flags.has(p["flag"]):
				break
		r += 1
	return r

static func pending_promotion(save: Dictionary) -> Dictionary:
	var r := int(save["progression"]["hunterRank"])
	if not is_promotion_rank(r) or r >= max_hr():
		return {}
	var p := promotion_for(r)
	if not p.is_empty() and save["flags"].has(p["flag"]):
		return {}
	return {"rank": r, "assignment": p}

## HRXP for one settled hunt. Failure pays only for parts broken.
static func hunt_xp(contract_id: String, success: bool, parts_broken: int, downs: int, mod_bonus := 0.0) -> Dictionary:
	var hrxp: Dictionary = Content.ranks.get("HRXP", {"perPart": 15, "noDowns": 20})
	var lines := []
	if success:
		lines.append({"label": "Contract", "xp": int(Content.contracts_by_id.get(contract_id, {}).get("hrXp", 0))})
	if parts_broken > 0:
		lines.append({"label": "Parts x%d" % parts_broken, "xp": parts_broken * int(hrxp["perPart"])})
	if success and downs == 0:
		lines.append({"label": "No incapacitations", "xp": int(hrxp["noDowns"])})
	if success and mod_bonus > 0:
		var base := 0
		for l in lines:
			base += l["xp"]
		lines.append({"label": "Modifiers +%d%%" % Rng.jsround(mod_bonus * 100), "xp": Rng.jsround(base * mod_bonus)})
	var total := 0
	for l in lines:
		total += l["xp"]
	return {"total": total, "lines": lines}

static func apply_hunt_xp(save: Dictionary, contract_id: String, success: bool, parts_broken: int, downs: int, mod_bonus := 0.0) -> Dictionary:
	var xp := hunt_xp(contract_id, success, parts_broken, downs, mod_bonus)
	var before := int(save["progression"]["hunterRank"])
	var pend: Dictionary = pending_promotion(save).get("assignment", {})
	var flags: Array = save["flags"].duplicate()
	var promotion := {}
	if not pend.is_empty() and success and pend["contractId"] == contract_id and parts_broken >= int(pend["minParts"]) and (not pend["noDowns"] or downs == 0):
		flags.append(pend["flag"])
		promotion = pend
	var hr_xp := int(save["progression"]["hrXp"]) + int(xp["total"])
	var after := maxi(before, rank_for(hr_xp, flags))
	var s := save.duplicate(true)
	s["flags"] = flags
	s["progression"] = {"hrXp": hr_xp, "hunterRank": after}
	return {"save": s, "xp": xp, "rankBefore": before, "rankAfter": after, "promotion": promotion}
