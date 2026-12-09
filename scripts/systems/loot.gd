class_name Loot
## Seeded reward rolls (port of systems/loot.ts). Each opportunity gets its own RNG stream
## derived from the hunt seed, so results do not depend on the order events happened in.

## Each roll in the table is an independent chance check.
static func roll_table(table: Dictionary, rng: Rng.Mulberry32) -> Dictionary:
	var out := {}
	for r in table["rolls"]:
		# Always draw both numbers so one roll's outcome never shifts the next roll.
		var hit := rng.next() < float(r["chance"])
		var qty := Rng.rand_int(rng, int(r["quantityMin"]), int(r["quantityMax"]))
		if hit:
			out[r["itemId"]] = int(out.get(r["itemId"], 0)) + qty
	return out

## Rolls every earned opportunity, walking tables in data order.
static func roll_opportunities(seed: int, opportunities: Array, tables: Array) -> Dictionary:
	var result := {"items": {}, "credits": 0, "opportunities": []}
	var earned := {}
	for o in opportunities:
		earned[o] = true
	for table in tables:
		var opp: String = table["opportunity"]
		if not earned.has(opp):
			continue
		var rng := Rng.make(Rng.hash_string("%d|%s" % [seed, opp]))
		var got := roll_table(table, rng)
		result["opportunities"].append({"opportunity": opp, "tableId": table["id"], "label": table["label"], "items": got, "credits": int(table["credits"])})
		result["credits"] += int(table["credits"])
		for id in got:
			result["items"][id] = int(result["items"].get(id, 0)) + int(got[id])
	return result
