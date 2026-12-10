class_name Gathering
## Gathering nodes and the field pack (port of systems/gathering.ts).

static func node_key(region_id: String, area_id: String, node_id: String) -> String:
	return "%s/%s/%s" % [region_id, area_id, node_id]

static func node_ready(save: Dictionary, key: String) -> bool:
	var last = save["gathered"].get(key)
	return last == null or int(save["expeditions"]) >= int(last) + int(Content.gathering["RESPAWN_EXPEDITIONS"])

## Gathers a node: marks it spent in the save at once (so abandoning cannot refill it) and returns
## {save, itemId, qty}, or {} when it is not ready. Yield is seeded by save, node and expedition.
static func gather(save: Dictionary, key: String, kind: String) -> Dictionary:
	var k: Dictionary = Content.gathering["GATHER_KINDS"].get(kind, {})
	if k.is_empty() or not node_ready(save, key):
		return {}
	var rng := Rng.make(Rng.hash_string("%s|%s|%d" % [save["saveId"], key, int(save["expeditions"])]))
	var qty := int(k["min"]) + int(floor(rng.next() * (int(k["max"]) - int(k["min"]) + 1)))
	var s := save.duplicate(true)
	s["gathered"][key] = int(save["expeditions"])
	return {"save": s, "itemId": k["itemId"], "qty": qty}

static func add_to_pack(pack: Dictionary, item_id: String, qty: int) -> Dictionary:
	var p := pack.duplicate()
	p[item_id] = int(p.get(item_id, 0)) + qty
	return p

static func bank_pack(save: Dictionary, pack: Dictionary) -> Dictionary:
	var s := save.duplicate(true)
	for id in pack:
		if int(pack[id]) > 0:
			s["inventory"][id] = int(s["inventory"].get(id, 0)) + int(pack[id])
	return s

static func pack_count(pack: Dictionary) -> int:
	var n := 0
	for id in pack:
		n += int(pack[id])
	return n

static func pack_line(pack: Dictionary) -> String:
	var parts := []
	for id in pack:
		if int(pack[id]) > 0:
			parts.append("%s x%d" % [Content.item_name(id), int(pack[id])])
	return ", ".join(parts)

static func start_expedition(save: Dictionary) -> Dictionary:
	var s := save.duplicate(true)
	s["expeditions"] = int(s.get("expeditions", 0)) + 1
	return s
