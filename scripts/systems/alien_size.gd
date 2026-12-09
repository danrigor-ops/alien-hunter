class_name AlienSize
## Per-hunt size roll for large aliens (port addition, v0.42). Every main alien averages 3x the
## hunter's height; each hunt rolls a multiplier around that, so a rare giant or runt turns up.
## The roll comes from the hunt seed, so the same hunt always has the same size.

const AVG_TIMES_HUNTER := 3.0
const GIANT := 1.22   # at or above: giant crown (about 3.7x to 4x the hunter)
const MINI := 0.88    # at or below: mini crown

static func roll(hunt_seed: int) -> Dictionary:
	var r := Rng.make(Rng.hash_string("size:%d" % hunt_seed))
	var u := r.next()
	var mult: float
	if u < 0.04:
		mult = 0.82 + r.next() * 0.06          # runt: 0.82-0.88
	elif u > 0.95:
		mult = GIANT + r.next() * 0.13          # giant: 1.22-1.35
	else:
		mult = 0.9 + (r.next() + r.next()) * 0.1  # usual: 0.9-1.1, most near 1.0
	mult = snappedf(mult, 0.01)
	return {"mult": mult, "crown": crown_of(mult)}

static func crown_of(mult: float) -> String:
	if mult >= GIANT:
		return "giant"
	if mult <= MINI:
		return "mini"
	return ""

## "3.4x hunter height (GIANT)" style text for the results and the hunt banner.
static func label(size: Dictionary) -> String:
	var c: String = size.get("crown", "")
	var tag := "  GIANT" if c == "giant" else ("  RUNT" if c == "mini" else "")
	return "%.1fx hunter height%s" % [AVG_TIMES_HUNTER * float(size.get("mult", 1.0)), tag]
