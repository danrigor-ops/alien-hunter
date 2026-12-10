class_name Capture
## Capture rules (port of systems/capture.ts): traps, holds that weaken with each spring, and the
## 25% health threshold for containment.

static func cfg() -> Dictionary:
	return Content.capture

static func unlocked(save: Dictionary) -> bool:
	return save["flags"].has(cfg()["CAPTURE_LICENSE_FLAG"])

static func contract_allows(c: Dictionary) -> bool:
	return c.get("allowCapture", true) != false

static func compatible(kind: String, def: Dictionary) -> bool:
	return def.get("captureTraps", []).has(kind)

## How long a trap holds, given traps already sprung this hunt. 0 means it tears free at once.
static func hold_ms(kind: String, def: Dictionary, sprung_before: int) -> int:
	if not compatible(kind, def):
		return 0
	var dim: Array = cfg()["TRAP_DIMINISH"]
	var k: float = float(dim[sprung_before]) if sprung_before < dim.size() else 0.0
	return Rng.jsround(float(cfg()["TRAPS"][kind]["holdMs"]) * k)

static func threshold_met(hp_frac: float) -> bool:
	return hp_frac > 0 and hp_frac <= float(cfg()["CAPTURE_HP_FRAC"])

static func can_contain(hp_frac: float, trapped: bool, allowed: bool, licensed: bool) -> bool:
	return licensed and allowed and trapped and threshold_met(hp_frac)

## Traps carried into a hunt: up to the per-kind cap of each kind owned, none without the licence.
static func traps_to_carry(save: Dictionary) -> Dictionary:
	var out := {}
	for k in cfg()["TRAP_KINDS"]:
		out[k] = mini(int(cfg()["MAX_TRAPS_PER_KIND"]), int(save["inventory"].get(k, 0))) if unlocked(save) else 0
	return out

## The first carried trap kind that can hold this target, or "".
static func pick_trap(left: Dictionary, def: Dictionary) -> String:
	for k in cfg()["TRAP_KINDS"]:
		if int(left.get(k, 0)) > 0 and compatible(k, def):
			return k
	return ""
