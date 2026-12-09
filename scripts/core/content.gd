extends Node
## Game content loaded from res://data/*.json. The JSON is generated from the
## original TypeScript data modules by tools/dump-data.ts, so both builds share one source.

var aliens: Dictionary = {}
var items: Dictionary = {}
var gear_slots: Array = []
var armor_slots: Array = []
var slot_names: Dictionary = {}
var removed_armor_refunds: Dictionary = {}
var augment_slots := 3
var rarity_colors: Dictionary = {}
var recipes: Array = []
var recipes_by_id: Dictionary = {}
var contracts: Array = []
var contracts_by_id: Dictionary = {}
var reward_tables: Array = []
var reward_tables_by_id: Dictionary = {}
var weapon_classes: Dictionary = {}
var ranks: Dictionary = {}
var research: Dictionary = {}
var maps: Dictionary = {}
var regions: Dictionary = {}
var modifiers: Dictionary = {}
var capture: Dictionary = {}
var environment: Dictionary = {}
var story: Dictionary = {}
var art_manifest: Dictionary = {}

func _ready() -> void:
	load_all()

func _json(name: String) -> Dictionary:
	var path := "res://data/%s.json" % name
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		push_error("Missing content file %s" % path)
		return {}
	var v = JSON.parse_string(f.get_as_text())
	return v if v is Dictionary else {}

func load_all() -> void:
	aliens = _json("aliens").get("ALIENS", {})
	var it := _json("items")
	items = it.get("ITEMS", {})
	gear_slots = it.get("GEAR_SLOTS", [])
	armor_slots = it.get("ARMOR_SLOTS", [])
	slot_names = it.get("SLOT_NAMES", {})
	removed_armor_refunds = it.get("REMOVED_ARMOR_REFUNDS", {})
	augment_slots = int(it.get("AUGMENT_SLOTS", 3))
	rarity_colors = it.get("RARITY_COLORS", {})
	recipes = _json("recipes").get("RECIPES", [])
	recipes_by_id = _index(recipes)
	contracts = _json("contracts").get("CONTRACTS", [])
	contracts_by_id = _index(contracts)
	reward_tables = _json("rewards").get("REWARD_TABLES", [])
	reward_tables_by_id = _index(reward_tables)
	weapon_classes = _json("weapons").get("WEAPON_CLASSES", {})
	ranks = _json("ranks")
	research = _json("research")
	maps = _json("maps")
	regions = _json("regions").get("REGIONS", {})
	modifiers = _json("modifiers")
	capture = _json("capture")
	environment = _json("environment")
	story = _json("story")
	var f := FileAccess.open("res://art/placeholder/manifest.json", FileAccess.READ)
	if f:
		art_manifest = JSON.parse_string(f.get_as_text())

func _index(list: Array) -> Dictionary:
	var d := {}
	for e in list:
		d[e["id"]] = e
	return d

func item_name(id: String) -> String:
	return items.get(id, {}).get("name", id)

func weapon_class(id) -> Dictionary:
	return weapon_classes.get(str(id), weapon_classes.get("mono_blade"))

## The standard species a definition belongs to (variants report their base).
func species_key(def: Dictionary) -> String:
	return def.get("baseId", def["id"])

## Area map for a region site, e.g. ghost_rail / training_sector.
func area_map(region_id: String, area_id: String) -> Dictionary:
	return regions.get(region_id, {}).get("areas", {}).get(area_id, {}).get("map", {})

func area_name(region_id: String, area_id: String) -> String:
	return regions.get(region_id, {}).get("areas", {}).get(area_id, {}).get("name", area_id)
