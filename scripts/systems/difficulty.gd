class_name Difficulty
## Easy / Normal / Hard (Options > DIFFICULTY). Set when a hunt starts and kept for that hunt.
## Changes the target's health, how hard it hits and how fast it winds up. Hard pays +20% credits
## (its own line on the results). Items and drop chances never change.

const LEVELS := {
	"easy": {"name": "EASY", "hp": 0.8, "damage": 0.65, "tele": 1.2, "credits": 0.0},
	"normal": {"name": "NORMAL", "hp": 1.0, "damage": 1.0, "tele": 1.0, "credits": 0.0},
	"hard": {"name": "HARD", "hp": 1.25, "damage": 1.35, "tele": 0.88, "credits": 0.2},
}
const ORDER := ["easy", "normal", "hard"]

static func level(id) -> Dictionary:
	return LEVELS.get(str(id), LEVELS["normal"])

## A copy of an alien definition with the difficulty applied.
static func apply(def: Dictionary, id) -> Dictionary:
	var lv := level(id)
	if str(id) == "normal" or not LEVELS.has(str(id)):
		return def
	var d := def.duplicate(true)
	d["maxHp"] = int(round(float(d["maxHp"]) * float(lv["hp"])))
	var vp: Dictionary = d.get("variantPower", {}).duplicate()
	vp["damage"] = float(vp.get("damage", 1.0)) * float(lv["damage"])
	vp["tele"] = float(vp.get("tele", 1.0)) * float(lv["tele"])
	d["variantPower"] = vp
	return d

## Adds Hard's credit bonus to a successful hunt's rewards as its own line.
static func apply_credits(result: Dictionary, id) -> Dictionary:
	var b := float(level(id)["credits"])
	if b <= 0 or result["opportunities"].is_empty():
		return result
	var extra := int(Rng.jsround(float(result["credits"]) * b))
	var r := result.duplicate(true)
	r["credits"] = int(result["credits"]) + extra
	r["opportunities"].append({"opportunity": "optional:difficulty", "tableId": "difficulty", "label": "Hard difficulty +%d%%" % int(b * 100), "items": {}, "credits": extra})
	return r
