class_name Combat
## Spec 01 damage model (port of systems/combat.ts).

const CRIT_MULT := 1.25

static func defense_factor(defense: float) -> float:
	return 100.0 / (100.0 + maxf(0.0, defense))

## Attack x Move x Zone x 100/(100+Defense) x Crit x Other, unrounded.
static func physical_raw(attack: float, move_coef: float, zone_mult: float, defense: float, crit := false, other := 1.0) -> float:
	return attack * move_coef * zone_mult * defense_factor(defense) * (CRIT_MULT if crit else 1.0) * other

## Damage an alien move deals to the hunter after armor. Always at least 1.
static func incoming_damage(raw: float, defense: float) -> int:
	return maxi(1, Rng.jsround(raw * defense_factor(defense)))
