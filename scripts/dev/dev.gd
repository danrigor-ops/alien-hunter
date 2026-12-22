extends Node
## Developer hooks driven by command-line user args (after `--`). Idle in normal play.
##   --tour=<dir>   play title > hub > board > a bot hunt > results > forge, saving screenshots
##   --bot-test     headless: a bot plays HX-017 to the end; exit code 0 if the hunt settled
##   --seconds=<n>  give up after n seconds of real time (default 600)
##   --contract=<id> the contract the bot plays (default HX-017)

var tour_dir := ""
var bot_test := false
var active := false
var shots := {}
var hunt_scene: HuntScene
var t0 := 0
var limit := 600.0
var hunts_done := 0
var contract_id := "HX-017"
var capture_test := false

func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--tour="):
			tour_dir = a.substr(7)
		elif a == "--bot-test":
			bot_test = true
		elif a.begins_with("--contract="):
			contract_id = a.substr(11)
		elif a.begins_with("--mods="):
			BoardPanel.chosen_mods[""] = a.substr(7).split(",")
		elif a == "--touch":
			Touch.enabled = true
		elif a == "--capture":
			capture_test = true
		elif a.begins_with("--seconds="):
			limit = float(a.substr(10))
	active = tour_dir != "" or bot_test
	if active:
		t0 = Time.get_ticks_msec()
		if tour_dir != "":
			DirAccess.make_dir_recursive_absolute(tour_dir)
		process_mode = Node.PROCESS_MODE_ALWAYS
		Game.options["tips"] = true

func _process(_dt: float) -> void:
	if not active:
		return
	if (Time.get_ticks_msec() - t0) / 1000.0 > limit:
		printerr("DEV: time limit reached")
		get_tree().quit(2)
	if hunt_scene and is_instance_valid(hunt_scene):
		_watch_hunt(hunt_scene)

func shot(name: String) -> void:
	if tour_dir == "" or shots.has(name):
		return
	shots[name] = true
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	img.save_png("%s/%s.png" % [tour_dir, name])
	print("DEV: shot ", name)

func wait(s: float) -> void:
	await get_tree().create_timer(s, true, false, true).timeout

func on_title_ready(t: TitleScene) -> void:
	if not active:
		return
	await wait(1.0)
	await shot("01-title")
	t.show_menu()
	await wait(0.6)
	await shot("02-title-menu")
	Game.new_game()
	_kit_out()
	Game.goto("res://scenes/hub.tscn")

## Bot test only: craft and wear the Hexstalker set so the autopilot survives reliably.
func _kit_out() -> void:
	var hex_mats := ["hex_chitin", "razor_talon", "optical_fragment", "scythe_shard", "reinforced_chitin"]
	Game.grant_test_materials()
	var s: Dictionary = Game.save
	for r in Content.recipes:
		var ok := true
		for m in r["materials"]:
			if not m in hex_mats:
				ok = false
		var item: Dictionary = Content.items.get(r["outputItemId"], {})
		if not ok or item.get("kind", "") != "gear":
			continue
		if item["slot"] == "weapon" and r["outputItemId"] != "talon_edge":
			continue
		s = Crafting.craft(s, r)["save"]
		s = Crafting.equip(s, r["outputItemId"])
	if contract_id != "HX-017":
		s["flags"].append("tutorial.hexstalker.completed")
		s["clears"]["HX-017"] = 1
		if not s["unlockedContractIds"].has(contract_id):
			s["unlockedContractIds"].append(contract_id)
	if capture_test:
		s["flags"].append("license.capture")
		for k in Content.capture["TRAP_KINDS"]:
			s["inventory"][k] = 2
	Game.save = s
	Game.write_save()
	print("DEV: bot kit ", Game.save["equipped"])

func on_hub_ready(h: HubScene) -> void:
	if not active:
		return
	if hunts_done > 0:
		await wait(0.8)
		await shot("12-hub-after")
		h.open("forge")
		await wait(0.6)
		var fp: ForgePanel = h.panel
		for i in fp.rows.size():
			if fp.rows[i]["id"] == "talon_edge":
				fp._select(i)
		await wait(0.4)
		await shot("13-forge")
		fp._set_tab("equip")
		await wait(0.4)
		await shot("14-locker")
		fp._set_tab("augment")
		await wait(0.4)
		await shot("15-clinic")
		fp.close()
		await wait(0.3)
		h.open("institute")
		await wait(0.5)
		await shot("16-exchange")
		h.panel.close()
		await wait(0.3)
		h._show(JournalPanel.new())
		await wait(0.5)
		await shot("17-journal")
		h.panel.close()
		await wait(0.3)
		var sc: Dictionary = Content.story["CUTSCENES"]
		if sc.has("ch1_briefing"):
			active = false  # let the dialogue sit still for the shot
			h.play_story(["ch1_briefing"])
			await wait(1.6)
			await shot("18-dialogue")
			h.panel.queue_free()
			h.panel = null
			active = true
		var rid := "neon_core"
		Game.update(func(sv):
			if not sv["flags"].has("tutorial.hexstalker.completed"):
				sv["flags"].append("tutorial.hexstalker.completed")
			return sv)
		Game.explore = {"regionId": rid}
		explore_shots = true
		Game.goto("res://scenes/explore.tscn")
		return
	await wait(1.2)
	await shot("03-hub")
	h.open("board")
	await wait(0.6)
	await shot("04-board")
	var bp: BoardPanel = h.panel
	bp._select(1)
	await wait(0.4)
	await shot("04b-board-locked")
	if BoardPanel.chosen_mods.has(""):
		BoardPanel.chosen_mods[contract_id] = Array(BoardPanel.chosen_mods[""])
	bp._deploy(Content.contracts_by_id[contract_id])

var explore_shots := false
func on_explore_ready(e: ExploreScene) -> void:
	if not explore_shots:
		return
	await wait(1.5)
	await shot("19-free-roam")
	print("DEV: tour complete")
	get_tree().quit(0)

func on_hunt_ready(s: HuntScene) -> void:
	if not active:
		return
	hunt_scene = s
	s.bot = HuntBot.new()
	Engine.time_scale = 6.0 if bot_test else 4.0
	await wait(2.5)
	await shot("05-hunt-start")

func _watch_hunt(s: HuntScene) -> void:
	var a := s.alien
	if a == null:
		return
	if s.area_id != "" and s.area_id != Content.regions[s.region_id].get("startArea", s.area_id) and not s.transit:
		_once("06b-next-area", 1.0)
	if a.alive and a.get("pups") != null and not (a.get("pups") as Array).is_empty():
		_once("09b-pack", 1.2)
	if s.tracks.size() > 0 and s.tracks[0]["done"] and not a.revealed:
		_once("06-tracks", 0.4)
	if a.revealed and a.ai == "telegraph" and a.ai_ms > 300:
		_once("07-telegraph", 0.0)
	if s.hunt["brokenParts"].size() >= 1:
		_once("08-part-broken", 0.25)
	if s.hunt["brokenParts"].size() >= 3 or (a.enraged and s.hunt["brokenParts"].size() >= 2):
		_once("09-parts-broken", 0.3)
	if a is KitAlien and (a as KitAlien).phase >= 1:
		_once("09c-phase", 0.4)
	if s.ended:
		_once("10-victory", 0.4)

var _pending := {}
func _once(name: String, delay: float) -> void:
	if _pending.has(name):
		return
	_pending[name] = true
	if delay > 0:
		await wait(delay)
	shot(name)

func on_results_ready(r: ResultsScene) -> void:
	if not active:
		return
	Engine.time_scale = 1.0
	hunt_scene = null
	hunts_done += 1
	var pr: Dictionary = Game.save["pendingRewards"]
	print("DEV: hunt settled success=%s time=%s parts=%s downs=%d credits=%d items=%s" % [pr["success"], UI.fmt_time(int(pr["elapsedMs"])), str(pr["brokenParts"]), int(pr["downs"]), int(pr["result"]["credits"]), str(pr["result"]["items"])])
	await wait(1.0)
	await shot("11-results")
	if bot_test:
		r._back()
		await wait(0.5)
		var inv: Dictionary = Game.save["inventory"]
		var ok: bool = pr["success"] and Game.save["pendingRewards"]["claimed"] and not pr["result"]["items"].is_empty()
		if capture_test:
			ok = ok and pr.get("outcome", "") == "capture"
		print("DEV: outcome=%s second=%s mods=%s env=%s" % [pr.get("outcome", ""), pr.get("secondOutcome", ""), str(pr.get("modifiers", [])), str(pr.get("env", {}))])
		print("DEV: BOT TEST ", "PASSED" if ok else "FAILED (hunt did not succeed)")
		get_tree().quit(0 if ok else 1)
		return
	r._back()

## Autopilot for the hunt: reads tracks, then fights, dodging telegraphs and going for parts.
class HuntBot extends RefCounted:
	var dodged := false
	var heal_cd := 0.0
	var kit_dodge_cd := 0
	var attack_cd := 0
	var last_hp := 0
	var n := 0
	var stuck_ms := 0
	var no_progress := 0
	var detour := Vector2.INF
	var detour_side := 1.0
	var last_d := INF
	func frame(s: HuntScene, f: Dictionary) -> Dictionary:
		var h := s.hunter
		var a := s.alien
		var out := {"moveX": 0.0, "moveY": 0.0}
		if h.hp < last_hp and OS.get_cmdline_user_args().has("--bot-log"):
			print("BOT hit -%d hp=%d by %s ai=%s ai_ms=%d dist=%d hstate=%s" % [last_hp - h.hp, h.hp, a.move.get("id", "?"), a.ai, a.ai_ms, (a.position - h.position).length(), h.state])
		last_hp = h.hp
		n += 1
		if n % 900 == 0 and OS.get_cmdline_user_args().has("--bot-log"):
			print("BOT t=%ds hs=%s st=%d regs=%s hp=%d ai=%s revealed=%s alienhp=%d dist=%d hpos=%s apos=%s" % [n / 60, h.state, int(h.stamina), str(a.regions().map(func(r): return [r["id"], int(r["x"]), int(r["y"])])), h.hp, a.ai, a.revealed, int(a.state["hp"]), (a.position - h.position).length(), h.position, a.position])
		if n % 900 == 0 and OS.get_cmdline_user_args().has("--bot-log"):
			print("BOT area=%s target-area=%s" % [s.area_id, s.q_area])
		if s.ended or h.state == "down" or s.transit:
			return out
		# Another area: walk to the exit on the way to the next undone track (before it is found) or to it.
		var want_area := s.q_area
		if not a.revealed:
			for i in s.track_done.size():
				if not s.track_done[i]:
					want_area = s.contract["trackSites"][i]["area"]
					break
		if want_area == "":
			return out
		if want_area != s.area_id:
			var e := s.stage.route(s.area_id, want_area)
			if not e.is_empty():
				var v1 := _toward(s, h.position, AreaStage.rect_of(e).get_center())
				out["moveX"] = v1.x
				out["moveY"] = v1.y
			return out
		if not a.revealed:
			for t in s.tracks:
				if not t["done"]:
					var d: Vector2 = t["pos"] - h.position
					if d.length() < 18:
						out["interact"] = true
					else:
						var v := _toward(s, h.position, t["pos"])
						out["moveX"] = v.x
						out["moveY"] = v.y
					return out
		if not a.alive:
			return out
		# Capture test: once it is weak, stop hitting it, lay a trap at your feet and contain it.
		if Dev.capture_test and a.revealed and Capture.threshold_met(a.hp_frac) and a.ai != "captured":
			if a.trapped:
				if s.contain_ms < 0:
					var gd := a.position + Vector2(0, 10)
					if gd.distance_to(h.position) > 30:
						var vv := _toward(s, h.position, gd)
						out["moveX"] = vv.x
						out["moveY"] = vv.y
					out["interact"] = true
				return out
			if s.laid.is_empty() and s.traps_left() > 0 and to_a_len(a, h) < 140.0 * a.S and a.ai != "telegraph" and a.ai != "active":
				out["trap"] = true
				return out
			if not s.laid.is_empty():
				# Wait on the trap for it to come; dodge if it winds up.
				if a.ai == "telegraph" and a.ai_ms > float(a.move.get("telegraphMs", 600)) - 200 and _threat(a, h)["in"] and not dodged:
					dodged = true
					out["dodge"] = true
					var aw: Vector2 = _threat(a, h)["away"]
					out["moveX"] = aw.x
					out["moveY"] = aw.y
				if a.ai != "telegraph":
					dodged = false
				return out
		# Heal when low
		heal_cd -= 1
		if h.hp < int(s.stats["maxHp"]) * 0.4 and s.medgels_left() > 0 and h.state == "normal" and heal_cd <= 0 and a.ai != "telegraph":
			heal_cd = 90
			out["item"] = true
			return out
		var to_a := a.position - h.position
		# Kit aliens: run from a pull or a ground trail, roll through a ring or away from bolts.
		if a.has_method("bot_active"):
			var ka: Dictionary = a.call("bot_active", h)
			if ka.get("run", false):
				var rv: Vector2 = ka["away"]
				out["moveX"] = rv.x
				out["moveY"] = rv.y
				return out
			if ka.get("dodge", false) and kit_dodge_cd <= 0 and h.state == "normal":
				kit_dodge_cd = 40
				var dv: Vector2 = ka["away"]
				out["dodge"] = true
				out["moveX"] = dv.x
				out["moveY"] = dv.y
				return out
		kit_dodge_cd -= 1
		# Dodge a telegraphed attack late in its wind-up, away from the alien.
		if a.ai != "telegraph" and a.get("burrowed") != true:
			dodged = false
		if a.ai == "telegraph" and not a.move.is_empty() and not dodged:
			var T := float(a.move["telegraphMs"]) * (a.enraged_tele_mul if a.enraged else 1.0)
			var th := _threat(a, h)
			if th["in"] and a.ai_ms > T - 200:
				dodged = true
				var away: Vector2 = th["away"]
				out["dodge"] = true
				out["moveX"] = away.x
				out["moveY"] = away.y
				return out
		# Burrowed: keep still so it cannot feel you, and roll away from the eruption circle.
		if a.get("burrowed") == true:
			var T3 := float(a.move.get("activeMs", 2600))
			if a.ai_ms > T3 * 0.7 and to_a.length() < 50.0 * a.S and not dodged:
				dodged = true
				out["dodge"] = true
				out["moveX"] = -to_a.normalized().x
				out["moveY"] = -to_a.normalized().y
			return out
		var winding := false
		if a.ai == "telegraph" and not dodged and not a.move.is_empty():
			var T2 := float(a.move["telegraphMs"]) * (a.enraged_tele_mul if a.enraged else 1.0)
			winding = a.ai_ms > T2 - 480
		if not a.revealed:
			var v0 := _toward(s, h.position, a.position)
			out["moveX"] = v0.x
			out["moveY"] = v0.y
			return out
		# Choose a target point: an intact part, else the body.
		var target_region := {}
		var best := INF
		for r in a.regions():
			var dd := Vector2(r["x"], r["y"]).distance_to(h.position)
			if r["id"] == "body" or (stuck_ms > 0):
				dd += 120.0
			# A part whose standing spot is inside a wall (a tall alien with its back to the wall) is out of reach for now.
			if s.world.is_solid_at(Vector2(r["x"] + 18, r["y"] + 16)) and s.world.is_solid_at(Vector2(r["x"] - 18, r["y"] + 16)):
				dd += 2000.0
			if dd < best:
				best = dd
				target_region = r
		if stuck_ms > 0:
			stuck_ms -= 1
			for r in a.regions():
				if r["id"] == "body":
					target_region = r
		var rp := Vector2(target_region["x"], target_region["y"])
		var outward := rp - a.position
		var sx := signf(outward.x) if absf(outward.x) > 4 else (-1.0 if h.position.x < a.position.x else 1.0)
		# Stand where the hunter's swing (16 px above its feet) lands on the part, beside it.
		var goal := Vector2(rp.x + sx * 18, rp.y + 16)
		if s.world.is_solid_at(goal):
			goal = Vector2(rp.x - sx * 18, rp.y + 16)
		# Low parts on a big body: that spot is inside its footprint, so stand just in front of it.
		var fp := a.footprint()
		if Rect2(a.position.x - fp.x / 2 - 8, a.position.y - fp.y - 2, fp.x + 16, fp.y + 12).has_point(goal):
			goal = Vector2(clampf(rp.x, a.position.x - fp.x / 2 + 6, a.position.x + fp.x / 2 - 6), a.position.y + 11)
		var d := goal - h.position
		if d.length() > 6:
			if d.length() < last_d - 0.3:
				no_progress = 0
			else:
				no_progress += 1
			last_d = d.length()
			if no_progress > 150:
				no_progress = 0
				stuck_ms = 300
				# Blocked (a pillar, its body): side-step well clear before trying again.
				detour_side = -detour_side
				detour = h.position + Vector2(detour_side * (fp.x * 0.6 + 60), 30 if h.position.y < a.position.y else -30)
				if s.world.is_solid_at(detour):
					detour = h.position + Vector2(-detour_side * (fp.x * 0.6 + 60), 0)
			if detour != Vector2.INF and (stuck_ms <= 150 or detour.distance_to(h.position) < 10):
				detour = Vector2.INF
			var v := _toward(s, h.position, goal if detour == Vector2.INF else detour)
			out["moveX"] = v.x
			out["moveY"] = v.y
			attack_cd -= 1
			if (to_a.length() < 44 * a.S or rp.distance_to(h.position + Vector2(0, -16)) < float(target_region["r"]) + 34) and not winding and attack_cd <= 0:
				attack_cd = 6
				var f2 := (rp - (h.position + Vector2(0, -16))).normalized()
				out["moveX"] = f2.x * 0.5
				out["moveY"] = f2.y * 0.5
				out["attack"] = true
			return out
		# In place: face the region and swing.
		var face := (rp - (h.position + Vector2(0, -16))).normalized()
		out["moveX"] = face.x * 0.5
		out["moveY"] = face.y * 0.5
		attack_cd -= 1
		if attack_cd <= 0 and not winding:
			attack_cd = 6
			out["attack"] = true
		return out

	func to_a_len(a: AlienBase, h: Hunter) -> float:
		return (a.position - h.position).length()

	## Whether the telegraphed move will reach the hunter, and which way to roll.
	func _threat(a: AlienBase, h: Hunter) -> Dictionary:
		if a.has_method("bot_threat"):
			return a.call("bot_threat", h)
		var to_a := a.position - h.position
		var id: String = a.move["id"]
		var side := Vector2(-to_a.normalized().y, to_a.normalized().x)
		match id:
			"pounce":
				var lt: Vector2 = a.get("leap_to")
				var off := h.position - lt
				return {"in": off.length() < 44.0 * a.S, "away": off.normalized() if off.length() > 1 else side}
			"shardRain", "stormCall", "mortar", "spit":
				if id == "spit" and a.get("marks") == null:
					return {"in": to_a.length() < 230.0 * a.S, "away": side}
				var near := Vector2.INF
				for m in (a.get("rain_marks") if id == "shardRain" else (a.get("marks") if id == "mortar" or id == "spit" else a.get("strikes"))):
					if (m as Vector2).distance_to(h.position) < near.distance_to(h.position):
						near = m
				var off2 := h.position - near
				return {"in": off2.length() < 40.0 * a.S, "away": off2.normalized() if off2.length() > 1 else side}
			"beam", "arcBolt", "dive", "roll", "roots", "charge", "dash":
				return {"in": to_a.length() < 230.0 * a.S, "away": side}
			"blink", "decoys", "bloom", "veilStep", "mines", "veil":
				return {"in": false, "away": side}
			"quillVolley", "lunge":
				return {"in": to_a.length() < (250.0 if id == "quillVolley" else 200.0) * a.S, "away": side}
			"ambush", "cloak":
				return {"in": false, "away": side}
		var reach := {"crestPulse": 130.0, "bite": 70.0, "claw": 62.0, "tailSweep": 90.0, "shardRing": 125.0, "lash": 90.0, "peck": 70.0, "rake": 80.0, "overcharge": 115.0, "flop": 60.0, "spray": 115.0, "sweep": 90.0, "burst": 90.0, "chomp": 85.0, "slam": 80.0, "roar": 140.0, "crush": 80.0, "stomp": 85.0, "roll": 120.0}.get(id, 110.0) as float
		return {"in": to_a.length() < reach * a.S, "away": -to_a.normalized()}

	func _toward(s: HuntScene, from: Vector2, to: Vector2) -> Vector2:
		# Clear only if the whole body (12x8 above the feet) fits along the line, not just its centre.
		var clear := true
		for o in [Vector2(-7, -8), Vector2(7, -8), Vector2(-7, 2), Vector2(7, 2)]:
			if not s.world.line_clear(from + o, to + o):
				clear = false
				break
		if clear:
			return (to - from).normalized()
		var p := s.world.path(from, to)
		if p.size() > 1:
			return (p[1] - from).normalized()
		return (to - from).normalized()
