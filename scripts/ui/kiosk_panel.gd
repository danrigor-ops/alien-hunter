class_name KioskPanel
extends Overlay
## Supply market and SRC exchange (port of scenes/KioskScene.ts): buy medgels and capture traps,
## sell spare materials, and trade species SRC for that species' parts at the Institute.

const MEDGEL_PRICE := 30
const TRAP_PRICES := {"shock_trap": 150, "gravity_snare": 180}

var tab := "supplies"
var status: Label
var header: Label
var view: Control
var tab_buttons := {}

func _init(start_tab := "supplies") -> void:
	super._init()
	tab = start_tab

func _ready() -> void:
	var p := UI.panel(16, 16, 928, 508, Pal.MAGENTA)
	add_child(p)
	header = UI.label("", 14, Pal.MAGENTA, true)
	p.add_child(UI.place(header, 18, 16))
	for t in [["supplies", "SUPPLIES"], ["exchange", "EXCHANGE"]]:
		var id: String = t[0]
		var b := UI.button(t[1], func(): _set_tab(id), 130, 28, 11, Pal.MAGENTA)
		p.add_child(UI.place(b, 620 + tab_buttons.size() * 146, 10))
		tab_buttons[id] = b
	view = Control.new()
	view.size = Vector2(928, 430)
	view.position = Vector2(0, 40)
	p.add_child(view)
	status = UI.para("", 600, 20, Pal.MUTED)
	p.add_child(UI.place(status, 200, 470))
	p.add_child(UI.place(UI.button("BACK", close, 140, 32), 30, 466))
	_set_tab(tab)

func _set_tab(t: String) -> void:
	tab = t
	status.text = ""
	_build()

func _build() -> void:
	for c in view.get_children():
		c.queue_free()
	header.text = "SUPPLY MARKET // STASH" if tab == "supplies" else "XENOBIOLOGY INSTITUTE // SRC EXCHANGE"
	for id in tab_buttons:
		tab_buttons[id].modulate = Color.WHITE if id == tab else Color(1, 1, 1, 0.55)
	if tab == "supplies":
		_build_supplies()
	else:
		_build_exchange()

func _owned(id: String) -> int:
	return int(Game.save["inventory"].get(id, 0))

func _build_supplies() -> void:
	if status.text == "":
		status.text = "Sell spare materials for credits. Rare parts are worth more crafted."
	view.add_child(UI.place(UI.label("Credits: %d" % int(Game.save["credits"]), 24), 18, 6))
	var buy := UI.button("BUY MEDGEL  (%d cr)  have %d" % [MEDGEL_PRICE, _owned("medgel")], func(): _buy("medgel", MEDGEL_PRICE, "medgel"), 360, 34, 10, Pal.LIME)
	view.add_child(UI.place(buy, 18, 44))
	view.add_child(UI.place(UI.para("Medgels heal 45 HP. You carry up to 3 per hunt; used ones are spent.", 400, 20, Pal.MUTED), 18, 84))
	var y := 150.0
	for k in Content.capture["TRAP_KINDS"]:
		var tr: Dictionary = Content.capture["TRAPS"][k]
		var price: int = TRAP_PRICES[k]
		var kk: String = k
		var b := UI.button("BUY %s  (%d cr)  have %d" % [tr["name"].to_upper(), price, _owned(k)], func(): _buy(kk, price, tr["name"]), 360, 34, 10, Color(tr["color"]))
		view.add_child(UI.place(b, 18, y))
		y += 44
	var cap := Content.capture
	view.add_child(UI.place(UI.para(("Traps hold a weakened target for capture. Up to %d of each kind go into a hunt; laid ones are spent." % int(cap["MAX_TRAPS_PER_KIND"]))
		if Capture.unlocked(Game.save) else "Traps are for capture. " + cap["CAPTURE_LOCKED_TEXT"], 400, 20, Pal.MUTED), 18, y + 4))
	view.add_child(UI.place(UI.label("MATERIALS  (select to sell one)", 10, Pal.CYAN, true), 450, 10))
	var rows := []
	var ids := []
	for id in Content.items:
		var d: Dictionary = Content.items[id]
		if d.get("kind") != "material" or _owned(id) <= 0:
			continue
		ids.append(id)
		rows.append({"text": "%s  x%d     %d cr" % [d["name"], _owned(id), int(d.get("value", 0))], "color": UI.rarity_color(d.get("rarity", "common"))})
	if rows.is_empty():
		view.add_child(UI.place(UI.label("No materials to sell.", 20, Pal.MUTED), 450, 34))
	var sc := Overlay.list(rows, func(_i): pass, 440, 380)
	view.add_child(UI.place(sc, 450, 32))
	var box := sc.get_child(0)
	for i in box.get_child_count():
		var id: String = ids[i]
		(box.get_child(i) as Button).pressed.connect(func(): _sell(id))
	buy.call_deferred("grab_focus")

func _buy(id: String, price: int, name: String) -> void:
	if int(Game.save["credits"]) < price:
		Sfx.play("denied")
		status.text = "Not enough credits."
		return
	Game.update(func(s):
		var n: Dictionary = s.duplicate(true)
		n["credits"] = int(n["credits"]) - price
		n["inventory"][id] = int(n["inventory"].get(id, 0)) + 1
		return n)
	Sfx.play("craft")
	status.text = "Bought a %s. You have %d." % [name, _owned(id)]
	_build()

func _sell(id: String) -> void:
	Game.update(func(s): return Crafting.sell(s, id, 1))
	Sfx.play("ui")
	status.text = "Sold 1 %s for %d credits." % [Content.item_name(id), int(Content.items[id].get("value", 0))]
	_build()

func _build_exchange() -> void:
	if status.text == "":
		status.text = "Each species' SRC buys only that species' parts."
	view.add_child(UI.place(UI.para("SRC: +1 per successful hunt (+2 for Alpha or Mutated), +1 more for breaking every part. Higher research opens more of the catalog. Rare organs need RL 5.", 880, 20, Pal.MUTED), 18, 4))
	var rows := []
	var entries := []
	var species := ""
	for e in Content.exchange["EXCHANGE"]:
		if e["species"] != species:
			species = e["species"]
			var r := Research.research_of(Game.save, species)
			rows.append({"text": "%s   RL %d   %d SRC" % [Content.aliens[species]["species"].to_upper(), r["rl"], r["src"]], "color": Pal.CYAN})
			entries.append({})
		var d: Dictionary = Content.items[e["itemId"]]
		var chk := Research.check_exchange(Game.save, e)
		var lock := ""
		if not chk["ok"] and (chk["reason"] == "rl" or chk["reason"] == "variant"):
			lock = "   (RL %d%s)" % [int(e["rl"]), ", variant" if e.has("variant") else ""]
		rows.append({"text": "    %s   %d SRC%s      have %d" % [d["name"], int(e["src"]), lock, _owned(e["itemId"])], "color": UI.rarity_color(d.get("rarity", "common")) if chk["ok"] else Pal.STEEL_LIGHT})
		entries.append(e)
	var sc := Overlay.list(rows, func(_i): pass, 880, 360)
	view.add_child(UI.place(sc, 18, 64))
	var box := sc.get_child(0)
	var first: Button = null
	for i in box.get_child_count():
		var e: Dictionary = entries[i]
		if e.is_empty():
			continue
		var b: Button = box.get_child(i)
		b.pressed.connect(func(): _trade(e))
		if first == null:
			first = b
	if first:
		first.call_deferred("grab_focus")

func _trade(e: Dictionary) -> void:
	var chk := Research.check_exchange(Game.save, e)
	var sp: String = Content.aliens[e["species"]]["species"]
	if not chk["ok"]:
		Sfx.play("denied")
		match chk["reason"]:
			"variant": status.text = "Needs the %s discovered first." % Content.aliens[e["variant"]]["species"]
			"rl": status.text = "Needs %s research level %d." % [sp, int(e["rl"])]
			_: status.text = "Needs %d %s SRC." % [int(e["src"]), sp]
		return
	Game.update(func(s): return Research.exchange(s, e))
	Sfx.play("craft")
	status.text = "Exchanged %d SRC for 1 %s." % [int(e["src"]), Content.item_name(e["itemId"])]
	_build()
