extends Node
## Owns the save, options and the hunt in progress (port of state/game.ts + persistence/save.ts).
## Saves are JSON in user://, written to a temp file and renamed so a crash never leaves half a save.

const SAVE_VERSION := 17
const CONTENT_VERSION := "0.68.0-godot"
const SAVE_PATH := "user://alien_hunter_save.json"
const OPTIONS_PATH := "user://alien_hunter_options.json"
const MAX_MEDGELS := 3
const VERSION_LABEL := "v0.68.0 Godot port"

var save: Dictionary = {}
var options := {"screenShake": true, "showHitboxes": false, "tips": true, "reduceFlash": false, "reduceMotion": false, "largeText": false, "vibration": true, "difficulty": "normal", "volume": 0.7, "music": 0.6}
## The hunt in progress, if any.
var hunt: Dictionary = {}
## Medgels brought into the current hunt, and how many were used.
var supplies := {"carried": 0, "used": 0, "traps": {}, "trapsUsed": {}}
## The field pack: gathered this trip, not yet banked. And what the last trip banked or lost.
var field: Dictionary = {}
var field_result := {"banked": {}, "lost": {}}
## Free roam in progress: {regionId}.
var explore: Dictionary = {}

func _ready() -> void:
	# Only nodes that opt in (the hunter) are physics-interpolated; most things move per frame.
	get_tree().root.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	save = load_save()
	var f := FileAccess.open(OPTIONS_PATH, FileAccess.READ)
	if f:
		var o = JSON.parse_string(f.get_as_text())
		if o is Dictionary:
			options.merge(o, true)
	Bindings.apply()

static func default_save() -> Dictionary:
	var now := int(Time.get_unix_time_from_system() * 1000)
	return {
		"version": SAVE_VERSION, "saveId": "sv-%x-%x" % [now, randi() % 0xffffff], "revision": 0,
		"createdAt": now, "updatedAt": now, "contentVersion": CONTENT_VERSION, "credits": 400,
		"inventory": {"salvage_blade": 1, "salvage_razors": 1, "salvage_hammer": 1, "salvage_lance": 1, "salvage_greatsword": 1,
			"salvage_rifle": 1, "salvage_caster": 1, "cyan_visor": 1, "street_jacket": 1,
			"guild_boots": 1, "medgel": 4},
		"equipped": {"weapon": "salvage_blade", "head": "cyan_visor", "body": "street_jacket", "legs": "guild_boots"},
		"augments": [null, null, null], "unlockedContractIds": ["HX-017"], "flags": ["region.ghost_rail.training_access"],
		"bestHunts": {}, "clears": {}, "completedHuntIds": [], "huntCounter": 0,
		"progression": {"hrXp": 0, "hunterRank": 1}, "research": {}, "ledger": [], "wishlist": [],
		"expeditions": 0, "gathered": {}, "story": {"done": [], "seen": [], "choices": {}}, "sideQuests": {}, "standing": {}, "sizeRecords": {}, "feats": {}, "achievements": {},
	}

func has_save() -> bool:
	return FileAccess.file_exists(SAVE_PATH)

## JSON turns every number into a float; counts go back to ints here.
static func _normalize(s: Dictionary) -> Dictionary:
	var d := default_save()
	for k in d:
		if not s.has(k):
			s[k] = d[k]
	for k in ["credits", "revision", "huntCounter", "expeditions", "version"]:
		s[k] = int(s[k])
	for id in s["inventory"]:
		s["inventory"][id] = int(s["inventory"][id])
	for id in s["clears"]:
		s["clears"][id] = int(s["clears"][id])
	for id in s["bestHunts"]:
		s["bestHunts"][id] = int(s["bestHunts"][id])
	_upgrade_armor_v17(s)
	s["progression"] = {"hrXp": int(s["progression"]["hrXp"]), "hunterRank": int(s["progression"]["hunterRank"])}
	for sp in s["research"]:
		s["research"][sp] = {"rlXp": int(s["research"][sp]["rlXp"]), "src": int(s["research"][sp]["src"])}
	return s

## v17: armor is helmet, upper body and lower body. Arms and waist pieces are gone; any the save
## owned are refunded at their full crafting cost (credits and materials).
static func _upgrade_armor_v17(s: Dictionary) -> void:
	if int(s.get("version", 0)) >= 17:
		return
	for sl in ["arms", "waist"]:
		s["equipped"].erase(sl)
	for old in ["guild_gloves", "guild_belt"]:
		s["inventory"].erase(old)
	var refunds: Dictionary = Content.removed_armor_refunds
	for old in refunds:
		var n := int(s["inventory"].get(old, 0))
		if n <= 0:
			continue
		s["inventory"].erase(old)
		s["credits"] = int(s["credits"]) + int(refunds[old]["credits"]) * n
		for m in refunds[old]["materials"]:
			s["inventory"][m] = int(s["inventory"].get(m, 0)) + int(refunds[old]["materials"][m]) * n
	if s.has("wishlist") and s["wishlist"] is Array:
		s["wishlist"] = s["wishlist"].filter(func(id): return not refunds.has(id))
	s["version"] = 17

func load_save() -> Dictionary:
	if not has_save():
		return default_save()
	var f := FileAccess.open(SAVE_PATH, FileAccess.READ)
	var raw = JSON.parse_string(f.get_as_text()) if f else null
	if not (raw is Dictionary):
		push_warning("Save unreadable; starting fresh (the old file is kept as .bad)")
		DirAccess.rename_absolute(SAVE_PATH, SAVE_PATH + ".bad")
		return default_save()
	return _normalize(raw)

func write_save() -> void:
	save["revision"] = int(save["revision"]) + 1
	var fresh := Achievements.sync(save)
	var toasts := get_node_or_null(^"/root/Toasts")
	if toasts and fresh.size() > 3:
		toasts.summary(fresh.size())
	elif toasts:
		for id in fresh:
			toasts.achievement(id)
	save["updatedAt"] = int(Time.get_unix_time_from_system() * 1000)
	var tmp := SAVE_PATH + ".tmp"
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		push_error("Could not write save")
		return
	f.store_string(JSON.stringify(save, " "))
	f.close()
	DirAccess.rename_absolute(tmp, SAVE_PATH)

## Applies a pure change to the save and writes it.
func update(fn: Callable) -> void:
	save = fn.call(save)
	write_save()

func new_game() -> void:
	save = default_save()
	hunt = {}
	write_save()

func save_options() -> void:
	var f := FileAccess.open(OPTIONS_PATH, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(options))

func load_supplies() -> void:
	supplies = {"carried": mini(MAX_MEDGELS, int(save["inventory"].get("medgel", 0))), "used": 0, "traps": Capture.traps_to_carry(save), "trapsUsed": {}}

func stats() -> Dictionary:
	return Stats.hunter_stats(save)

## Dev helper from the Phaser build's options: a pile of every material.
func grant_test_materials() -> void:
	update(func(s):
		var n: Dictionary = s.duplicate(true)
		for id in Content.items:
			var k: String = Content.items[id]["kind"]
			if k == "material":
				n["inventory"][id] = int(n["inventory"].get(id, 0)) + 20
		n["credits"] = int(n["credits"]) + 20000
		return n)

func goto(scene_path: String) -> void:
	get_tree().change_scene_to_file(scene_path)
