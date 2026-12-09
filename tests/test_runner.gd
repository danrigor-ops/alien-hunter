extends Node
## Headless checks that the GDScript systems match the TypeScript build bit for bit.
## Run: godot --headless res://tests/test_runner.tscn   (exit code 0 = all passed)

var fails := 0
var passes := 0

func check(cond: bool, label: String) -> void:
	if cond:
		passes += 1
	else:
		fails += 1
		printerr("FAIL: ", label)

func near(a: float, b: float, eps := 1e-9) -> bool:
	return absf(a - b) <= eps

## Deep equality with JSON's float numbers treated like ints.
func same(a, b) -> bool:
	if (a is int or a is float) and (b is int or b is float):
		return near(float(a), float(b), 1e-9)
	if a is Dictionary and b is Dictionary:
		if a.size() != b.size():
			return false
		for k in a:
			if not b.has(k) or not same(a[k], b[k]):
				return false
		return true
	if a is Array and b is Array:
		if a.size() != b.size():
			return false
		for i in a.size():
			if not same(a[i], b[i]):
				return false
		return true
	return a == b

func _ready() -> void:
	var fx = JSON.parse_string(FileAccess.get_file_as_string("res://tests/ts_fixtures.json"))
	for h in fx["hash"]:
		check(Rng.hash_string(h[0]) == int(h[1]), "hash %s" % h[0])
	for m in fx["mulberry"]:
		var r := Rng.make(int(m[0]))
		for v in m[1]:
			check(near(r.next(), float(v)), "mulberry %d" % int(m[0]))
	var c: Dictionary = Content.contracts_by_id["HX-017"]
	var tables := []
	for t in Content.reward_tables:
		if c["rewardTableIds"].has(t["id"]):
			tables.append(t)
	for l in fx["loot"]:
		var got := Loot.roll_opportunities(int(l["seed"]), l["opps"], tables)
		check(same(got, l["result"]), "loot seed %d %s" % [int(l["seed"]), str(l["opps"])])
	var def: Dictionary = Content.aliens["hexstalker"]
	var st := AlienState.create(def)
	for h in fx["hits"]:
		var o := AlienState.apply_hit(def, st, h["region"], float(h["base"]), float(h["mult"]))
		check(o["mainDamage"] == int(h["out"]["mainDamage"]) and o["partDamage"] == int(h["out"]["partDamage"]) and st["hp"] == int(h["hp"]) \
			and o["brokePart"] == str(h["out"].get("brokePart", "")) and o["killed"] == h["out"]["killed"], "hit %s %s" % [h["region"], str(o)])
	check(near(Combat.physical_raw(22, 1.6 * 0.97, 1, 0), float(fx["raw"])), "physical raw")
	var s0 := Game.default_save()
	var looks := [s0]
	var s1 := s0.duplicate(true)
	s1["inventory"].merge({"talon_edge": 1, "chitin_plate": 1, "stalker_visor": 1})
	s1["equipped"].merge({"weapon": "talon_edge", "body": "chitin_plate", "head": "stalker_visor"}, true)
	looks.append(s1)
	var s2 := s0.duplicate(true)
	s2["equipped"]["weapon"] = "salvage_hammer"
	looks.append(s2)
	for i in looks.size():
		var want_st: Dictionary = _three_slot(fx["stats"][i])
		if i == 1:
			want_st["defense"] = int(want_st["defense"]) + 6  # v0.41: Chitin Plate Rig absorbed Hex Gauntlets (+6)
		var got_st := Stats.hunter_stats(looks[i])
		got_st.erase("gear")  # port-only field (equipped ids for the layered hunter art)
		check(same(got_st, want_st), "stats %d: %s" % [i, str(Stats.hunter_stats(looks[i]))])
	var rich := s0.duplicate(true)
	rich["credits"] = 99999
	rich["inventory"].merge({"hex_chitin": 30, "razor_talon": 10, "scythe_fragment": 10, "optical_membrane": 5, "phase_lens": 5})
	for e in fx["craft"]:
		if CHANGED_V41.has(e["id"]) or not Content.recipes_by_id.has(e["id"]):
			continue
		e = _three_slot(e)
		var res := Crafting.craft(rich, Content.recipes_by_id[e["id"]])
		check(res["crafted"] == e["crafted"] and same(res["save"]["inventory"], e["inventory"]) and int(res["save"]["credits"]) == int(e["credits"]) \
			and same(res["save"]["equipped"], e["equipped"]), "craft %s" % e["id"])
	# Full settlement
	var r := Hunt.start(s0, "HX-017", "fixture")
	var hunt: Dictionary = r["hunt"]
	check(hunt["huntId"] == fx["finalize"]["huntId"] and hunt["seed"] == int(fx["finalize"]["seed"]), "hunt id/seed")
	Hunt.register_clue(hunt, 0); Hunt.register_clue(hunt, 1); Hunt.register_sighting(hunt)
	Hunt.register_part_break(hunt, "crest"); Hunt.register_part_break(hunt, "scythe_r"); Hunt.register_part_break(hunt, "crest")
	Hunt.complete(hunt, 123456, "elimination")
	var fin := Hunt.finalize(r["save"], hunt)
	var want: Dictionary = fx["finalize"]
	check(same(fin["pendingRewards"]["result"], want["pending"]["result"]), "finalize rewards")
	check(same(fin["pendingRewards"]["rank"]["lines"], want["pending"]["rank"]["lines"]), "finalize rank lines")
	check(same(fin["pendingRewards"]["research"], want["pending"]["research"]), "finalize research")
	check(same(fin["progression"], want["progression"]) and same(fin["research"], want["research"]) and same(fin["clears"], want["clears"]), "finalize progression")
	check(same(fin["flags"], want["flags"]), "finalize flags %s" % str(fin["flags"]))
	check(Hunt.finalize(fin, hunt) == fin, "finalize is idempotent")
	var claimed := Hunt.claim_pending(fin)
	check(same(Hunt.claim_pending(claimed), claimed), "claim twice adds nothing")
	var f2 := Hunt.start(s0, "HX-017", "fail")
	Hunt.register_down(f2["hunt"]); Hunt.register_part_break(f2["hunt"], "plating"); Hunt.fail(f2["hunt"], 5000)
	var fin2 := Hunt.finalize(f2["save"], f2["hunt"])
	check(same(fin2["pendingRewards"]["result"], fx["finalizeFail"]["pending"]["result"]) and same(fin2["progression"], fx["finalizeFail"]["progression"]) \
		and same(fin2["research"], fx["finalizeFail"]["research"]), "failed hunt settlement")
	_extra_checks()
	print("TESTS: %d passed, %d failed" % [passes, fails])
	get_tree().quit(1 if fails > 0 else 0)

## Recipes whose cost changed in the v0.41 armor merge (the web fixtures predate it).
const CHANGED_V41 := ["chitin_plate", "hex_greaves", "riftfang_coat", "rift_boots", "veil_mantle", "glass_greaves", "ashweave_gauntlets"]

## Web fixtures with the arms and waist slots taken out (v0.41 has 3 armor slots).
func _three_slot(d: Dictionary) -> Dictionary:
	var o: Dictionary = d.duplicate(true)
	for k in ["equipped", "looks"]:
		if o.has(k):
			o[k].erase("arms")
			o[k].erase("waist")
	if o.has("inventory"):
		o["inventory"].erase("guild_gloves")
		o["inventory"].erase("guild_belt")
	return o

## Port-specific checks.
func _extra_checks() -> void:
	check(Content.gear_slots == ["weapon", "head", "body", "legs"], "three armor slots")
	for id in Content.items:
		var it: Dictionary = Content.items[id]
		if it["kind"] == "gear":
			check(it["slot"] in Content.gear_slots, "gear %s in a live slot" % id)
	for r in Content.recipes:
		check(Content.items.has(r["outputItemId"]), "recipe %s makes a real item" % r["id"])
	# Full-set totals are kept: Hexstalker set was 25+6+5+8 defense, 25+10 HP (body, arms, waist, legs).
	var hx := Game.default_save()
	hx["inventory"].merge({"chitin_plate": 1, "hex_greaves": 1})
	hx["equipped"].merge({"body": "chitin_plate", "legs": "hex_greaves"}, true)
	var st := Stats.hunter_stats(hx)
	check(int(st["defense"]) == 5 + 25 + 6 + 5 + 8 and int(st["maxHp"]) == 100 + 25 + 10, "hex set totals kept %s" % str([st["defense"], st["maxHp"]]))
	# v16 save upgrade: removed pieces refunded, old slots dropped.
	var old := Game.default_save()
	old["version"] = 16
	old["equipped"].merge({"arms": "hex_gauntlets", "waist": "guild_belt"})
	old["inventory"].merge({"hex_gauntlets": 1, "guild_gloves": 1, "guild_belt": 1, "hex_chitin": 2})
	old["wishlist"] = ["hex_belt", "talon_edge"]
	var c0 := int(old["credits"])
	var up := Game._normalize(JSON.parse_string(JSON.stringify(old)))
	check(not up["equipped"].has("arms") and not up["equipped"].has("waist"), "v17 drops arms/waist")
	check(not up["inventory"].has("hex_gauntlets") and not up["inventory"].has("guild_gloves"), "v17 removes old pieces")
	check(int(up["credits"]) == c0 + 400 and int(up["inventory"]["hex_chitin"]) == 6 and int(up["inventory"]["razor_talon"]) == 1, "v17 refund")
	check(up["wishlist"] == ["talon_edge"] and int(up["version"]) == 17, "v17 wishlist + version")
	check(same(Game._normalize(up.duplicate(true)), up), "v17 upgrade runs once")
	# v0.42 size roll: deterministic, averages 1.0 (3x the hunter), rare giants and runts.
	check(AlienSize.roll(12345) == AlienSize.roll(12345), "size roll is deterministic")
	var total := 0.0
	var giants := 0
	var minis := 0
	for i in 2000:
		var z := AlienSize.roll(i * 7919)
		total += float(z["mult"])
		giants += 1 if z["crown"] == "giant" else 0
		minis += 1 if z["crown"] == "mini" else 0
	var avg := total / 2000.0
	check(absf(avg - 1.0) < 0.03, "size average near 1.0 (%.3f)" % avg)
	check(giants > 40 and giants < 160 and minis > 40 and minis < 180, "rare crowns (%d giants, %d runts)" % [giants, minis])
	var sz := Hunt.start(Game.default_save(), "HX-017", "size")
	check(sz["hunt"].has("size"), "hunt carries its size roll")
	Hunt.complete(sz["hunt"], 1000, "elimination")
	var fz := Hunt.finalize(sz["save"], sz["hunt"])
	check(fz["sizeRecords"].has("Hexstalker") and fz["pendingRewards"].has("size"), "size record kept on success")
