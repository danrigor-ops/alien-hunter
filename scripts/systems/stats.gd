class_name Stats
## Hunter stats from equipped gear and augments (port of systems/stats.ts).

const BASE_HP := 100

static func hunter_stats(save: Dictionary) -> Dictionary:
	var s := {
		"maxHp": BASE_HP, "attack": 10, "defense": 0, "partDamageMult": 1.0, "revealCloak": false, "revealDecoys": false,
		"corrosionResist": false, "statusGuard": false, "stunResist": false, "steadfast": false, "burnResist": false, "pullResist": false,
		"weaponClass": "mono_blade", "moveSpeedMult": 1.0, "dodgeCostMult": 1.0, "dodgeIframeMs": 0, "skillCostMult": 1.0,
		"staminaRegenMult": 1.0, "healMult": 1.0,
		"gear": {},
		"looks": {"weapon": "salvage", "head": "cyan", "body": "jacket", "legs": "guild"},
	}
	for slot in Content.gear_slots:
		var id = save["equipped"].get(slot)
		if id == null or not Content.items.has(id):
			continue
		var def: Dictionary = Content.items[id]
		s["gear"][slot] = id
		if not def.has("stats"):
			continue
		var st: Dictionary = def["stats"]
		if slot == "weapon":
			s["attack"] = int(st.get("attack", s["attack"]))
			s["weaponClass"] = def.get("weaponClass", "mono_blade")
		s["defense"] += int(st.get("defense", 0))
		s["maxHp"] += int(st.get("maxHp", 0))
		s["partDamageMult"] *= float(st.get("partDamageMult", 1.0))
		for flag in ["revealCloak", "revealDecoys", "corrosionResist", "statusGuard", "stunResist", "steadfast", "burnResist", "pullResist"]:
			s[flag] = s[flag] or bool(st.get(flag, false))
		if def.has("look"):
			s["looks"][slot] = def["look"]
	for id in save.get("augments", []):
		if id == null or not Content.items.has(id):
			continue
		var st: Dictionary = Content.items[id].get("stats", {})
		s["maxHp"] += int(st.get("maxHp", 0))
		s["revealCloak"] = s["revealCloak"] or bool(st.get("revealCloak", false))
		s["revealDecoys"] = s["revealDecoys"] or bool(st.get("revealDecoys", false))
		for m in ["moveSpeedMult", "dodgeCostMult", "skillCostMult", "staminaRegenMult", "healMult"]:
			s[m] *= float(st.get(m, 1.0))
		s["dodgeIframeMs"] += int(st.get("dodgeIframeMs", 0))
	# The weapon class itself is better or worse at breaking parts (Impact Hammer).
	var cls := Content.weapon_class(s["weaponClass"])
	s["partDamageMult"] = Rng.jsround(s["partDamageMult"] * float(cls["partDamageMult"]) * 100.0) / 100.0
	return s
