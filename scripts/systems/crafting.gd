class_name Crafting
## Forge rules (port of systems/crafting.ts). Functions return a new save; the input is untouched.

static func is_unique_gear(item_id: String) -> bool:
	var k = Content.items.get(item_id, {}).get("kind", "")
	return k == "gear" or k == "augment"

static func check_recipe(save: Dictionary, recipe: Dictionary) -> Dictionary:
	var missing := {}
	for id in recipe["materials"]:
		var need := int(recipe["materials"][id])
		var have := int(save["inventory"].get(id, 0))
		if have < need:
			missing[id] = need - have
	var short := maxi(0, int(recipe["credits"]) - int(save["credits"]))
	if is_unique_gear(recipe["outputItemId"]) and int(save["inventory"].get(recipe["outputItemId"], 0)) > 0:
		return {"ok": false, "reason": "owned", "missing": missing, "creditsShort": short}
	if not missing.is_empty():
		return {"ok": false, "reason": "missing", "missing": missing, "creditsShort": short}
	if short > 0:
		return {"ok": false, "reason": "credits", "missing": missing, "creditsShort": short}
	return {"ok": true, "reason": "", "missing": missing, "creditsShort": 0}

## Verify, deduct exact materials and credits, add output, in one step.
static func craft(save: Dictionary, recipe: Dictionary) -> Dictionary:
	if not check_recipe(save, recipe)["ok"]:
		return {"save": save, "crafted": false}
	var s := save.duplicate(true)
	var inv: Dictionary = s["inventory"]
	for id in recipe["materials"]:
		inv[id] = int(inv[id]) - int(recipe["materials"][id])
	var out_id: String = recipe["outputItemId"]
	inv[out_id] = int(inv.get(out_id, 0)) + int(recipe["outputQty"])
	# An upgrade can consume equipped gear; the slot then holds the result if it fits,
	# or another owned piece, never a missing item.
	var out_def: Dictionary = Content.items.get(out_id, {})
	for slot in s["equipped"].keys():
		var cur = s["equipped"][slot]
		if cur == null or int(inv.get(cur, 0)) > 0:
			continue
		if out_def.get("kind") == "gear" and out_def.get("slot") == slot:
			s["equipped"][slot] = out_id
		else:
			s["equipped"][slot] = null
			for d in Content.items.values():
				if d["kind"] == "gear" and d.get("slot") == slot and int(inv.get(d["id"], 0)) > 0:
					s["equipped"][slot] = d["id"]
					break
	s["credits"] = int(s["credits"]) - int(recipe["credits"])
	return {"save": s, "crafted": true}

static func equip(save: Dictionary, item_id: String) -> Dictionary:
	var def: Dictionary = Content.items.get(item_id, {})
	if def.is_empty() or def["kind"] != "gear" or not def.has("slot") or int(save["inventory"].get(item_id, 0)) < 1:
		return save
	var s := save.duplicate(true)
	s["equipped"][def["slot"]] = item_id
	return s

## Sells duplicate materials. Never sells gear or below zero.
static func sell(save: Dictionary, item_id: String, qty: int) -> Dictionary:
	var def: Dictionary = Content.items.get(item_id, {})
	var have := int(save["inventory"].get(item_id, 0))
	if def.is_empty() or is_unique_gear(item_id) or qty < 1 or have < qty:
		return save
	var s := save.duplicate(true)
	s["inventory"][item_id] = have - qty
	s["credits"] = int(s["credits"]) + int(def.get("value", 0)) * qty
	return s

## Puts an owned augment in the first free slot. Unchanged when slots are full or it is in already.
static func install_augment(save: Dictionary, item_id: String) -> Dictionary:
	var def: Dictionary = Content.items.get(item_id, {})
	if def.get("kind") != "augment" or int(save["inventory"].get(item_id, 0)) < 1:
		return save
	var augs: Array = []
	for i in Content.augment_slots:
		augs.append(save.get("augments", [])[i] if i < save.get("augments", []).size() else null)
	if augs.has(item_id):
		return save
	var free := augs.find(null)
	if free < 0:
		return save
	augs[free] = item_id
	var s := save.duplicate(true)
	s["augments"] = augs
	return s

## Takes an augment out; it stays in the inventory.
static func remove_augment(save: Dictionary, item_id: String) -> Dictionary:
	if not save.get("augments", []).has(item_id):
		return save
	var s := save.duplicate(true)
	s["augments"] = s["augments"].map(func(id): return null if id == item_id else id)
	return s
