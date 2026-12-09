class_name KioskPanel
extends Overlay
## Supply market (port of scenes/KioskScene.ts, slice 1 part): buy medgels, sell spare materials.
## Traps and the SRC exchange arrive with capture and research in later slices.

const MEDGEL_PRICE := 30
var status: Label
var info: Label
var sell_box: VBoxContainer

func _ready() -> void:
	var p := UI.panel(150, 40, 660, 460, Pal.MAGENTA)
	add_child(p)
	p.add_child(UI.place(UI.label("SUPPLY MARKET", 14, Pal.MAGENTA, true), 20, 16))
	info = UI.label("", 22)
	p.add_child(UI.place(info, 20, 42))
	var buy := UI.button("BUY MEDGEL  (%d cr)" % MEDGEL_PRICE, _buy, 300, 34, 11, Pal.MAGENTA)
	p.add_child(UI.place(buy, 20, 76))
	p.add_child(UI.place(UI.label("SELL SPARE MATERIALS (one at a time)", 10, Pal.LIME, true), 20, 124))
	var sc := ScrollContainer.new()
	sc.position = Vector2(20, 144)
	sc.size = Vector2(620, 250)
	p.add_child(sc)
	sell_box = VBoxContainer.new()
	sell_box.custom_minimum_size.x = 600
	sc.add_child(sell_box)
	status = UI.label("", 22, Pal.AMBER)
	p.add_child(UI.place(status, 20, 404))
	p.add_child(UI.place(UI.button("BACK", close, 140, 32), 500, 412))
	_refresh()
	buy.call_deferred("grab_focus")

func _refresh() -> void:
	info.text = "Credits %d   Medgels %d" % [int(Game.save["credits"]), int(Game.save["inventory"].get("medgel", 0))]
	for c in sell_box.get_children():
		c.queue_free()
	for id in Game.save["inventory"]:
		var d: Dictionary = Content.items.get(id, {})
		var n := int(Game.save["inventory"][id])
		if d.get("kind") != "material" or n <= 0:
			continue
		var b := Button.new()
		b.text = "%s x%d   sell for %d cr" % [d["name"], n, int(d.get("value", 0))]
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.add_theme_font_override(&"font", UI.body_font())
		b.add_theme_font_size_override(&"font_size", 20)
		b.pressed.connect(func(): _sell(id))
		sell_box.add_child(b)

func _buy() -> void:
	if int(Game.save["credits"]) < MEDGEL_PRICE:
		Sfx.play("denied")
		status.text = "Not enough credits."
		return
	Game.update(func(s):
		var n: Dictionary = s.duplicate(true)
		n["credits"] = int(n["credits"]) - MEDGEL_PRICE
		n["inventory"]["medgel"] = int(n["inventory"].get("medgel", 0)) + 1
		return n)
	Sfx.play("craft")
	status.text = "Bought a medgel."
	_refresh()

func _sell(id: String) -> void:
	Game.update(func(s): return Crafting.sell(s, id, 1))
	Sfx.play("ui")
	status.text = "Sold 1 %s." % Content.item_name(id)
	_refresh()
