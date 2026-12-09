class_name AlienState
## Part breaking and the one damage path (port of systems/alienState.ts). Pure data, no nodes.

static func create(def: Dictionary) -> Dictionary:
	var parts := {}
	for p in def["parts"]:
		parts[p["id"]] = {"id": p["id"], "hp": int(p["maxHp"]), "maxHp": int(p["maxHp"]), "broken": false}
	return {"defId": def["id"], "hp": int(def["maxHp"]), "maxHp": int(def["maxHp"]), "parts": parts}

static func part_def(def: Dictionary, id: String) -> Dictionary:
	for p in def["parts"]:
		if p["id"] == id:
			return p
	return {}

static func zone_def(def: Dictionary, id: String) -> Dictionary:
	for z in def.get("weakZones", []):
		if z["id"] == id:
			return z
	return {}

## True when a weak zone's covering part is broken, so the zone can be struck.
static func is_zone_exposed(def: Dictionary, state: Dictionary, zone_id: String) -> bool:
	var z := zone_def(def, zone_id)
	if z.is_empty():
		return false
	return state["parts"].has(z["exposedBy"]) and state["parts"][z["exposedBy"]]["broken"]

## Applies one hit. `region` is a part id, an exposed weak zone id or "body". `base` is the
## unrounded hit before the zone multiplier. Main HP takes round(base x zone) once; an intact
## part also takes round(base x part_mult) durability. A broken part counts as body.
static func apply_hit(def: Dictionary, state: Dictionary, region: String, base: float, part_mult := 1.0) -> Dictionary:
	if state["hp"] <= 0:
		return {"mainDamage": 0, "partDamage": 0, "killed": false, "brokePart": ""}
	var part := part_def(def, region)
	var zone := 1.0
	var part_damage := 0
	var broke := ""
	if not part.is_empty() and not state["parts"][region]["broken"]:
		var ps: Dictionary = state["parts"][region]
		part_damage = mini(ps["hp"], Rng.jsround(base * part_mult))
		ps["hp"] -= part_damage
		zone = float(part["mainHpMultiplier"])
		if ps["hp"] <= 0:
			ps["broken"] = true
			broke = region
	elif is_zone_exposed(def, state, region):
		zone = float(zone_def(def, region)["zoneMult"])
	var main := mini(state["hp"], Rng.jsround(base * zone))
	state["hp"] -= main
	return {"mainDamage": main, "partDamage": part_damage, "brokePart": broke, "killed": state["hp"] <= 0}

## True when the next unused retreat threshold has been crossed.
static func should_retreat(def: Dictionary, retreats_used: int, hp_frac: float) -> bool:
	var at: Array = def.get("retreatAt", [])
	if retreats_used >= at.size():
		return false
	return hp_frac > 0.0 and hp_frac <= float(at[retreats_used])

static func part_condition(ps: Dictionary) -> String:
	if ps["broken"]:
		return "BROKEN"
	var f := float(ps["hp"]) / float(ps["maxHp"])
	if f > 0.75:
		return "INTACT"
	if f > 0.3:
		return "DAMAGED"
	return "CRITICAL"

static func part_outcomes(def: Dictionary, state: Dictionary) -> Dictionary:
	var out := {}
	for p in def["parts"]:
		var ps: Dictionary = state["parts"][p["id"]]
		if ps["broken"]:
			out[p["id"]] = "severed" if p["breakKind"] == "partSever" else "broken"
		else:
			out[p["id"]] = part_condition(ps).to_lower()
	return out
