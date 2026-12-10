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
		check(got_st["pullResist"] == false, "stats %d: no pull resist from starting gear" % i)
		got_st.erase("pullResist")  # port-only flag (Chapter 3+ gear)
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
	_slice3_checks()
	_ch3_6_checks()
	_brand_checks()
	_music_checks()
	_touch_checks()
	_polish_checks()
	_balance_checks()
	_story_text_checks()

## Port of the web rules for story, quests, capture, gathering, hazards, modifiers and double threat.
func _slice3_checks() -> void:
	var s := Game.default_save()
	# Story: prologue completes on the HX-017 clear and plays its scene; talking to Voss opens Ch1.
	check(Story.active_step(s)["step"]["id"] == "prologue", "story starts at the prologue")
	s["clears"]["HX-017"] = 1
	var adv := Story.advance(s)
	check(adv["scenes"] == ["prologue_done"] and adv["save"]["flags"].has("story.chapter_0.completed"), "prologue completes on HX-017")
	s = adv["save"]
	check(Story.has_story_for(s, "mara") and not Story.has_story_for(s, "jax"), "briefing is Voss's")
	var t := Story.talk_to(s, "mara")
	check(t["scenes"][0] == "ch1_briefing" and t["save"]["story"]["done"].has("ch1_briefing"), "talking to Voss completes the briefing")
	check(Story.talk_to(s, "jax").is_empty(), "talking to the wrong cast member does nothing")
	var ch := Story.choose(s, "ch1_relay", "guild")
	check(ch["story"]["choices"]["ch1_relay"] == "guild" and int(ch["standing"]["guild"]) == 1, "a choice records and moves standing")
	check(Story.choose(ch, "ch1_relay", "circuit") == ch, "a choice is made once")
	# Side quests: offered after RF-002, counted by settled hunts, turned in once.
	var q := Game.default_save()
	q["flags"].append("cleared:RF-002")
	check(SideQuests.status(q, "sq_rooftop_pests") == "available", "quest offered after its unlock")
	q = SideQuests.accept(q, "sq_rooftop_pests")
	check(SideQuests.status(q, "sq_rooftop_pests") == "active", "quest accepted")
	for i in 2:
		q = SideQuests.apply_hunt(q, {"contractId": "RF-002", "success": true, "outcome": "elimination", "brokenParts": [], "downs": 0})
	check(SideQuests.status(q, "sq_rooftop_pests") == "ready", "two Rifthound hunts finish it")
	var c0 := int(q["credits"])
	var done := SideQuests.turn_in(q, "sq_rooftop_pests")
	check(int(done["credits"]) == c0 + 600 and int(done["standing"]["guild"]) == 1 and SideQuests.status(done, "sq_rooftop_pests") == "done", "turn-in pays once")
	check(SideQuests.turn_in(done, "sq_rooftop_pests") == done, "turn-in twice pays nothing")
	# Capture: holds shrink with each trap, threshold 25%, licence gates the traps carried.
	var hx: Dictionary = Content.aliens["hexstalker"]
	var k0: String = hx["captureTraps"][0]
	var h0 := Capture.hold_ms(k0, hx, 0)
	check(h0 > 0 and Capture.hold_ms(k0, hx, 1) < h0 and Capture.hold_ms(k0, hx, 3) == 0, "trap holds diminish then fail")
	check(Capture.threshold_met(0.25) and not Capture.threshold_met(0.26) and not Capture.threshold_met(0.0), "capture threshold")
	var lic := Game.default_save()
	lic["inventory"]["shock_trap"] = 5
	check(int(Capture.traps_to_carry(lic)["shock_trap"]) == 0, "no traps without the licence")
	lic["flags"].append("license.capture")
	check(int(Capture.traps_to_carry(lic)["shock_trap"]) == 2, "traps capped per kind")
	# Gathering: a node is spent at once and refills after two expeditions.
	var g := Game.default_save()
	var r1 := Gathering.gather(g, "neon_core/rainmarket_alley/n1", "scrap")
	check(not r1.is_empty() and int(r1["qty"]) >= 2 and int(r1["qty"]) <= 3, "scrap yields 2-3")
	check(Gathering.gather(r1["save"], "neon_core/rainmarket_alley/n1", "scrap").is_empty(), "spent node cannot be gathered again")
	var g2: Dictionary = r1["save"]
	g2["expeditions"] = int(g2["expeditions"]) + 2
	check(Gathering.node_ready(g2, "neon_core/rainmarket_alley/n1"), "node refills after two expeditions")
	check(int(Gathering.bank_pack(g, {"scrap_alloy": 3})["inventory"]["scrap_alloy"]) == 3, "pack banks into the stash")
	# Hazards: the cycle is idle, then warn, then live.
	var z := {"periodMs": 3000, "activeMs": 1000, "offsetMs": 0}
	check(AreaStage.hazard_phase(z, 500) == "idle" and AreaStage.hazard_phase(z, 1500) == "warn" and AreaStage.hazard_phase(z, 2500) == "live", "hazard phases")
	check(AreaStage.hazard_pulse(z, 2500) == 0 and AreaStage.hazard_pulse(z, 5500) == 1, "hazard pulses")
	# Modifiers add a credits line; double threat pays the second pool and both species' research.
	var res := Hunt.apply_modifier_credits({"credits": 1000, "items": {}, "opportunities": [{"opportunity": "completion"}]}, ["storm", "rush"])
	check(int(res["credits"]) == 1400 and res["opportunities"][-1]["tableId"] == "modifiers", "modifier credits +40%")
	var dt := Game.default_save()
	dt["unlockedContractIds"].append("DT-501")
	var dh := Hunt.start(dt, "DT-501", "dt")
	Hunt.complete(dh["hunt"], 1000, "elimination", "capture")
	check(dh["hunt"]["opportunities"].has("capture:second") and dh["hunt"]["secondOutcome"] == "capture", "second target pays its own pool")
	var df := Hunt.finalize(dh["save"], dh["hunt"])
	check(df["pendingRewards"].has("research2") and df["research"].has("glasswraith") and df["research"].has("rifthound"), "both species researched")
	# Augments: install into a free slot, never twice, remove keeps it owned.
	var au := Game.default_save()
	var aug_id := ""
	for id in Content.items:
		if Content.items[id]["kind"] == "augment":
			aug_id = id
			break
	au["inventory"][aug_id] = 1
	var ai := Crafting.install_augment(au, aug_id)
	check(ai["augments"][0] == aug_id and Crafting.install_augment(ai, aug_id) == ai, "augment installs once")
	check(Crafting.remove_augment(ai, aug_id)["augments"][0] == null and int(Crafting.remove_augment(ai, aug_id)["inventory"][aug_id]) == 1, "augment removal keeps it")
	# Exchange: needs research level and SRC.
	var ex: Dictionary = Content.exchange["EXCHANGE"][0]
	var xs := Game.default_save()
	check(not Research.check_exchange(xs, ex)["ok"], "exchange locked without research")
	xs["research"][ex["species"]] = {"rlXp": 100000, "src": int(ex["src"])}
	var xd := Research.exchange(xs, ex)
	check(int(xd["research"][ex["species"]]["src"]) == 0 and int(xd["inventory"].get(ex["itemId"], 0)) == 1, "exchange spends SRC")

## Chapters 3-6: data integrity for every contract, table, recipe and rig, and the story run to an ending.
func _ch3_6_checks() -> void:
	var bad := []
	for c in Content.contracts:
		if not Content.aliens.has(c["targetAlienId"]):
			bad.append("%s target" % c["id"])
		for tid in c["rewardTableIds"]:
			if not Content.reward_tables_by_id.has(tid):
				bad.append("%s table %s" % [c["id"], tid])
		var reg: Dictionary = Content.regions.get(c["zoneId"], {})
		for site in c["trackSites"] + [c["lairSite"]]:
			if not reg.get("areas", {}).has(site["area"]) or not reg["areas"][site["area"]]["map"]["points"].has(site["point"]):
				bad.append("%s site %s/%s" % [c["id"], site["area"], site["point"]])
	check(bad.is_empty(), "contracts point at real aliens, tables and sites: %s" % str(bad))
	bad = []
	for t in Content.reward_tables:
		for r in t["rolls"]:
			if not Content.items.has(r["itemId"]):
				bad.append("%s/%s" % [t["id"], r["itemId"]])
	for r in Content.recipes:
		if not Content.items.has(r["outputItemId"]):
			bad.append("recipe out %s" % r["id"])
		for m in r["materials"]:
			if not Content.items.has(m):
				bad.append("recipe %s needs %s" % [r["id"], m])
	check(bad.is_empty(), "every reward and recipe item exists: %s" % str(bad))
	# Every material a recipe needs drops somewhere (or is itself crafted).
	var drops := {}
	for gk in Content.gathering.get("GATHER_KINDS", {}).values():
		drops[gk["itemId"]] = true
	for t in Content.reward_tables:
		for r in t["rolls"]:
			drops[r["itemId"]] = true
	bad = []
	for r in Content.recipes:
		for m in r["materials"]:
			if not drops.has(m) and not Content.recipes_by_id.has(m) and Content.items[m].get("kind") != "gear":
				bad.append(m)
	check(bad.is_empty(), "every recipe material can be obtained: %s" % str(bad))
	# Kit rigs: every move has a kit entry and every part a sprite and a broken sprite.
	bad = []
	var kits := 0
	for id in Content.aliens:
		var a: Dictionary = Content.aliens[id]
		if not a.has("kit"):
			continue
		kits += 1
		var kit: Dictionary = a["kit"]
		for m in a["moves"]:
			if not kit["moves"].has(m):
				bad.append("%s move %s" % [id, m])
		for p in a["parts"]:
			if not kit["parts"].has(p["id"]) or not Art.has("%s-%s" % [kit["art"], p["id"]]) or not Art.has("%s-%s-broken" % [kit["art"], p["id"]]):
				bad.append("%s part %s" % [id, p["id"]])
			for dm in p["onBreakDisableMoves"]:
				if not a["moves"].has(dm):
					bad.append("%s part %s disables unknown %s" % [id, p["id"], dm])
		for f in ["body-0", "body-1", "body-rage-0", "body-rage-1"]:
			if not Art.has("%s-%s" % [kit["art"], f]):
				bad.append("%s %s" % [id, f])
		var fp := float(a["footprint"]["w"]) * float(a["sizeScale"]) * 1.12
		if fp + 16 > 192:
			bad.append("%s too wide for a 3x door" % id)
	check(kits == 15 and bad.is_empty(), "15 kit aliens (9 species, 6 of the variants) are complete: %d %s" % [kits, str(bad)])
	for e in Content.exchange.get("EXCHANGE", []):
		check(Content.items.has(e["itemId"]), "exchange item %s exists" % e["itemId"])
	# Story: chapters 3-6 are authored, every scene exists, and a full run reaches an ending.
	var scenes: Dictionary = Content.story["CUTSCENES"]
	for ch in Story.chapters():
		check(not ch.has("blocked") and not ch["steps"].is_empty(), "chapter %d authored" % int(ch["n"]))
		for st in ch["steps"]:
			check(not st.has("scene") or scenes.has(st["scene"]), "scene %s exists" % st.get("scene", ""))
			var tr: Dictionary = st["trigger"]
			for cid in tr.get("contractIds", [tr.get("contractId", "HX-017")]):
				check(Content.contracts_by_id.has(cid), "story contract %s exists" % cid)
	var s := Game.default_save()
	var guard := 0
	while guard < 80:
		guard += 1
		var pos := Story.active_step(s)
		if pos.is_empty():
			break
		var st: Dictionary = pos["step"]
		var tr: Dictionary = st["trigger"]
		match tr["kind"]:
			"talk":
				s = Story.talk_to(s, tr["npc"])["save"]
			"clear":
				s["clears"][tr["contractId"]] = 1
				s = Story.advance(s)["save"]
			"clear_any":
				s["clears"][tr["contractIds"][0]] = 1
				s = Story.advance(s)["save"]
			"capture":
				s["flags"].append("captured:%s" % tr["contractIds"][0])
				s = Story.advance(s)["save"]
		if st["id"] == "ch4_briefing":
			check(s["flags"].has("region.ghost_rail.full_access"), "Chapter 4 opens the full Ghost Rail")
	check(s["flags"].has("story.chapter_6.completed") and s["flags"].has("story.ch3.alpha_study"), "story runs to the end of Chapter 6")
	check(Story.ending(s).is_empty(), "no ending until it is chosen")
	var e := Story.choose(s, "ending", "research")
	check(Story.ending(e)["id"] == "research" and e["flags"].has("ending.research"), "the ending choice records and grants its flag")
	check(Story.objective_line(e).contains("CONTROLLED RESEARCH"), "the objective line names the ending")
	check(Story.choose(e, "ending", "liberation") == e, "the ending is chosen once")
	var opts: Array = scenes["ch6_finale_done"]["choice"]["options"]
	check(opts.size() == 3, "three endings")
	# Postgame: apex replays unlock after their chapter.
	check(Content.contracts_by_id["BM-025"]["unlockConditions"].has("story.chapter_6.completed"), "Broodmother replay is postgame")
	# Promotions for the new ranks.
	for r in [11, 16, 21, 26]:
		var pr := Rank.promotion_for(r)
		check(not pr.is_empty() and Content.contracts_by_id.has(pr["contractId"]), "HR%d promotion authored" % r)
	# Variant power: Alphas hit harder and wind up faster.
	var va: Dictionary = Content.aliens["gravemolt_alpha"]
	check(float(va["variantPower"]["damage"]) > 1.0 and float(va["variantPower"]["tele"]) < 1.0 and int(va["maxHp"]) > int(Content.aliens["gravemolt"]["maxHp"]), "Alpha Gravemolt is tougher")
	check(Content.aliens["sporemother_mutated"]["onHitStatus"][0] == "burn", "Mutated Sporemother burns on hit")
	# Stats: pull resistance from the new gear.
	var g := Game.default_save()
	g["inventory"]["lodestone_greaves"] = 1
	g["equipped"]["legs"] = "lodestone_greaves"
	check(Stats.hunter_stats(g)["pullResist"] == true, "Lodestone Greaves resist pulls")

func _brand_checks() -> void:
	check(ProjectSettings.get_setting("application/run/main_scene") == "res://scenes/studio_splash.tscn", "brand: game starts on the studio splash")
	var f := FileAccess.open("res://art/brand/splash/frames.json", FileAccess.READ)
	check(f != null, "brand: splash frame list exists")
	if f:
		var list: Array = JSON.parse_string(f.get_as_text())
		var all := true
		var ms := 0
		for e in list:
			all = all and ResourceLoader.exists("res://art/brand/splash/" + str(e["file"]))
			ms += int(e["ms"])
		check(list.size() == 35 and all, "brand: all 35 splash frames import")
		ms += StudioSplash.HOLD_MS - int(list[list.size() - 1]["ms"])
		check(ms <= 3000, "brand: splash runs 3 s or less (%d ms)" % ms)
	var sp: StudioSplash = load("res://scenes/studio_splash.tscn").instantiate()
	check(sp.next_scene == "res://scenes/title.tscn", "brand: splash opens the title")
	sp.free()
	check(Game.options.has("reduceMotion") and Game.options.has("volume"), "brand: reduce motion and volume options exist")
	check(Sfx._load_or_render("studio") != null, "brand: studio sting renders")
	var cp := CreditsPanel.new()
	check(cp.LINES.size() >= 10 and str(cp.LINES[1][1]) == "The Cybernetic Gorilla", "brand: credits name the studio")
	cp.free()
	for path in ["res://art/brand/tcg_emblem_48.png", "res://art/brand/tcg_logo_256.png"]:
		check(ResourceLoader.exists(path), "brand: %s imports" % path)

func _music_checks() -> void:
	for name in ["title", "hub", "explore", "hunt", "fight", "apex", "win", "fail"]:
		var st: AudioStream = Music.stream(name)
		check(st != null and st.get_length() > 3.0, "music: %s loads" % name)
		if st is AudioStreamOggVorbis:
			check((st as AudioStreamOggVorbis).loop == (name in Music.LOOPS), "music: %s loop flag" % name)
	check(Game.options.has("music"), "music: volume option exists")
	Music.play("hub", 0.01)
	check(Music.current == "hub", "music: play switches track")
	Music.play("", 0.01)
	check(Music.current == "", "music: fade out")

func _touch_checks() -> void:
	var tc = get_node_or_null(^"/root/Touch")
	check(tc != null, "touch: controls autoload exists")
	if tc == null:
		return
	var ok := true
	for i in tc.BTNS.size():
		var a: Array = tc.BTNS[i]
		var ca: Vector2 = tc.btn_center(a)
		ok = ok and ca.x - float(a[3]) >= 0 and ca.x + float(a[3]) <= UI.W and ca.y - float(a[3]) >= 0 and ca.y + float(a[3]) <= UI.H
		for j in range(i + 1, tc.BTNS.size()):
			var b: Array = tc.BTNS[j]
			ok = ok and ca.distance_to(tc.btn_center(b)) >= float(a[3]) + float(b[3])
	check(ok, "touch: buttons fit on screen and do not overlap")
	for act in ["attack", "dodge", "interact", "item", "skill", "trap", "pause"]:
		check(tc.BTNS.any(func(b): return b[0] == act) and InputMap.has_action(act), "touch: %s button sends a real action" % act)
	check(FileAccess.file_exists("res://export_presets.cfg"), "release: export presets exist")

func _polish_checks() -> void:
	# Key remapping round trip
	var saved = Game.options.get("bindings", {}).duplicate(true)
	Bindings.set_key("attack", KEY_F)
	check(Bindings.key_name("attack") == "F", "remap: attack moved to F")
	Bindings.set_pad("attack", JOY_BUTTON_Y)
	check(Bindings.pad_name("attack") == "Y", "remap: attack moved to pad Y")
	Bindings.reset()
	check(Bindings.key_name("attack") == "J" and Bindings.pad_name("attack") == "A", "remap: reset restores J / A")
	Game.options["bindings"] = saved
	Bindings.apply()
	# Feel covers every weapon class
	var all_ok := true
	for c in ["mono_blade", "twin_razors", "impact_hammer", "mag_lance", "great_sword", "rail_rifle", "bio_caster"]:
		all_ok = all_ok and Feel.WEAPON.has(c)
	check(all_ok, "feel: hit-stop and shake tuned for all 7 weapon classes")
	check(Feel.weapon("impact_hammer")["stop"] > Feel.weapon("twin_razors")["stop"], "feel: heavy weapons stop longer than light ones")
	# Large text
	Game.options["largeText"] = true
	var big := UI.text_size(20)
	Game.options["largeText"] = false
	check(big == 24 and UI.text_size(20) == 20, "large text: body text 20 -> 24")
	# Wide-body pathfinding on a test room: a 3-tile gap in a wall
	var tw := TileWorld.new()
	tw.w = 30
	tw.h = 20
	tw.astar = AStarGrid2D.new()
	tw.solid = {}
	for y in 20:
		if y < 8 or y > 10:
			tw.solid[Vector2i(15, y)] = true
	tw._build_nav()
	var a := Vector2(4 * 16 + 8, 9 * 16 + 8)
	var b := Vector2(26 * 16 + 8, 9 * 16 + 8)
	check(not tw.line_clear_sized(a + Vector2(0, -80), b + Vector2(0, -80), 1), "nav: wide line through a wall is blocked")
	var pth := tw.path_sized(a, b, 1)
	check(pth.size() > 2, "nav: wide body finds the gap")
	var narrowest := 99
	for p in pth:
		narrowest = mini(narrowest, tw.clearance_at(p))
	check(narrowest >= 2, "nav: wide path keeps a tile of clearance (min %d)" % narrowest)
	tw.free()
	check(FileAccess.file_exists("res://fonts/OFL-VT323.txt") and FileAccess.file_exists("res://fonts/OFL-PressStart2P.txt"), "licenses: font OFL texts bundled")

func _balance_checks() -> void:
	# Difficulty
	var hx: Dictionary = Content.aliens["hexstalker"]
	check(Difficulty.apply(hx, "normal") == hx, "difficulty: normal leaves the alien as it is")
	var easy := Difficulty.apply(hx, "easy")
	var hard := Difficulty.apply(hx, "hard")
	check(int(easy["maxHp"]) < int(hx["maxHp"]) and int(hard["maxHp"]) > int(hx["maxHp"]), "difficulty: easy has less HP, hard more")
	check(float(easy["variantPower"]["damage"]) < 1.0 and float(hard["variantPower"]["damage"]) > 1.0, "difficulty: damage scales")
	check(not hx.has("variantPower") or float(hx["variantPower"].get("damage", 1.0)) == 1.0, "difficulty: the shared definition is not changed")
	var va := Difficulty.apply(Content.aliens["ironmaw_alpha"], "hard")
	check(is_equal_approx(float(va["variantPower"]["damage"]), 1.03 * 1.35), "difficulty: multiplies into variant power")
	var s0 := Game.default_save()
	var r := Hunt.start(s0, "HX-017", "diff")
	var h: Dictionary = r["hunt"]
	h["difficulty"] = "hard"
	Hunt.register_part_break(h, "crest")
	Hunt.complete(h, 200000, "elimination")
	var fin := Hunt.finalize(r["save"], h)
	var lines: Array = fin["pendingRewards"]["result"]["opportunities"]
	check(lines.any(func(o): return o["tableId"] == "difficulty"), "difficulty: hard adds a credits line")
	var h2: Dictionary = Hunt.start(s0, "HX-017", "diff")["hunt"]
	Hunt.register_part_break(h2, "crest")
	Hunt.complete(h2, 200000, "elimination")
	var fin2 := Hunt.finalize(r["save"], h2)
	check(int(fin["pendingRewards"]["result"]["credits"]) > int(fin2["pendingRewards"]["result"]["credits"]), "difficulty: hard pays more than normal")
	check(same(fin["pendingRewards"]["result"]["items"], fin2["pendingRewards"]["result"]["items"]), "difficulty: items do not change")
	# Feats and achievements
	check(int(fin["feats"].get("hard", 0)) == 1 and int(fin["feats"].get("noDowns", 0)) == 1 and int(fin["feats"].get("fast", 0)) == 1, "feats: hard, no downs and fast counted")
	var fresh := Achievements.sync(fin)
	check(fresh.has("first_hunt") and fresh.has("hard") and fresh.has("no_downs") and fresh.has("fast"), "achievements: first hunt unlocks %s" % str(fresh))
	check(Achievements.sync(fin).is_empty(), "achievements: unlock once")
	check(not fresh.has("hunts_25") and Achievements.progress(fin, Achievements.by_id("hunts_25")) == [1, 25], "achievements: progress 1/25")
	var ids := {}
	for a in Achievements.all():
		ids[a["id"]] = true
	check(ids.size() == Achievements.all().size() and ids.size() >= 30, "achievements: %d with unique ids" % ids.size())
	check(Achievements.by_id("species_all")["goal"] == 18 and Achievements.by_id("chapter_6").size() > 0 and Achievements.by_id("ending_containment").get("hidden", false), "achievements: species, chapters, endings")
	var old := Game.default_save()
	old.erase("achievements")
	old["clears"] = {"HX-017": 5}
	check(Achievements.sync(old).has("hex_5"), "achievements: old saves earn past clears")
	# Balance pass numbers
	check(int(Content.aliens["ironmaw_alpha"]["maxHp"]) == 3150 and int(Content.aliens["railreaper_alpha"]["maxHp"]) == 4400, "balance: alpha HP retuned")
	check(int(Content.recipes_by_id.values().filter(func(x): return x["outputItemId"] == "sovereign_wyrmblade")[0]["credits"]) == 12000, "balance: apex weapon price")

## Every dialogue line fits the dialogue box (3 lines normally, 3 at Large Text), names match the cast.
func _story_text_checks() -> void:
	var f := UI.body_font()
	var st: Dictionary = Content.story
	var too_long := []
	var bad_who := []
	var dashes := []
	for k in st["CUTSCENES"]:
		var sc: Dictionary = st["CUTSCENES"][k]
		for ln in sc.get("lines", []):
			var t: String = ln["text"]
			for sz in [25, 30]:
				var hgt := f.get_multiline_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, UI.W - 240, sz).y
				if hgt > 90.0:
					too_long.append("%s@%d(%d): %s" % [k, sz, int(hgt), t.left(40)])
					break
			if ln.has("who") and not st["NPCS"].has(ln["who"]) and not ["player", "narrator", "hunter"].has(ln["who"]):
				bad_who.append("%s:%s" % [k, ln["who"]])
			if t.contains("\u2014") or t.contains("--"):
				dashes.append(k)
	check(too_long.is_empty(), "story text: every line fits the dialogue box %s" % str(too_long))
	check(bad_who.is_empty(), "story text: every speaker is in the cast %s" % str(bad_who))
	check(dashes.is_empty(), "story text: no dashes %s" % str(dashes))
