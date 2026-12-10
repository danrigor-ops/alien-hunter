class_name ForgePanel
extends Overlay
## The Bioforge (port of scenes/ForgeScene.ts): CRAFT gear and supplies from hunt materials,
## EQUIP owned gear by slot. Select a row, then act.

var tab := "craft"
var body: Control
var detail: Control
var list_sc: ScrollContainer
var credits_label: Label
var rows: Array = []
var selected := -1
var message := ""

const AUG_COLORS := {"optic": "#3ff0ff", "motor": "#ffb03b", "neural": "#ff4fd8", "bio": "#5cff9d"}

func _init(start_tab := "craft") -> void:
	super._init()
	tab = start_tab

const CATS := [["all", "ALL"], ["weapon", "WEAPONS"], ["head", "HELMETS"], ["body", "UPPER"], ["legs", "LOWER"], ["other", "SUPPLIES"]]
const TAB_NAMES := {"craft": "FORGE", "equip": "EQUIP", "augment": "AUGMENT"}
var cat := "all"
var tab_buttons := {}
var cat_box: VBoxContainer

func _ready() -> void:
	var frame := UI.panel(18, 16, 924, 508, Pal.CYAN)
	add_child(frame)
	var x := 14.0
	for t in ["craft", "equip", "augment"]:
		var b := UI.button(TAB_NAMES[t], func(): _set_tab(t), 150, 34, 11)
		b.focus_mode = Control.FOCUS_NONE
		frame.add_child(UI.place(b, x, 10))
		tab_buttons[t] = b
		x += 156
	if UIKit.has("medal_credit"):
		var m := TextureRect.new()
		m.texture = load("res://art/ui/medal_credit.png")
		frame.add_child(UI.place(m, 600, 12))
	frame.add_child(UI.place(UI.label("CREDITS", 8, Pal.AMBER, true), 636, 12))
	credits_label = UI.label("", 22, Pal.PAPER)
	frame.add_child(UI.place(credits_label, 636, 20))
	frame.add_child(UI.place(UI.button("BACK", close, 110, 34, 11), 798, 10))
	cat_box = VBoxContainer.new()
	cat_box.add_theme_constant_override(&"separation", 4)
	frame.add_child(UI.place(cat_box, 14, 56))
	for c in CATS:
		var b := UI.button(c[1], func(): _set_cat(c[0]), 112, 34, 9)
		b.focus_mode = Control.FOCUS_NONE
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		cat_box.add_child(b)
	body = Control.new()
	frame.add_child(body)
	_set_tab(tab)

func _style_tabs() -> void:
	for t in tab_buttons:
		var b: Button = tab_buttons[t]
		var on: bool = t == tab
		if UIKit.has("tab"):
			for k in ["normal", "hover", "pressed", "focus"]:
				b.add_theme_stylebox_override(k, UIKit.box("tab_active" if on else "tab", Color.WHITE, Vector4(16, 4, 16, 4)))
		b.add_theme_color_override(&"font_color", Color.WHITE if on else Pal.MUTED)
		b.add_theme_color_override(&"font_hover_color", Color.WHITE)
	cat_box.visible = tab != "augment"
	for i in CATS.size():
		var b: Button = cat_box.get_child(i)
		var on: bool = CATS[i][0] == cat
		var ks := UIKit.button_styles(Pal.CYAN) if UIKit.has("btn_normal") else {}
		if on and ks.has("hover"):
			b.add_theme_stylebox_override(&"normal", ks["hover"])
		else:
			b.remove_theme_stylebox_override(&"normal")
		b.add_theme_color_override(&"font_color", Color.WHITE if on else Pal.MUTED)

func _set_tab(t: String) -> void:
	tab = t
	cat = "all"
	selected = -1
	message = ""
	_rebuild(0)

func _set_cat(c: String) -> void:
	cat = c
	selected = -1
	Sfx.play("ui")
	_rebuild(0)

func _cat_of(id: String) -> String:
	var d: Dictionary = Content.items.get(id, {})
	return str(d.get("slot", "other")) if d.get("kind", "") == "gear" else "other"

func _rebuild(keep: int) -> void:
	for c in body.get_children():
		c.queue_free()
	_style_tabs()
	credits_label.text = _commas(int(Game.save["credits"]))
	rows = []
	var list := []
	if tab == "craft":
		for r in Content.recipes:
			if cat != "all" and _cat_of(r["outputItemId"]) != cat:
				continue
			var chk: Dictionary = Crafting.check_recipe(Game.save, r)
			var tag := "OWNED" if chk["reason"] == "owned" else ("READY" if chk["ok"] else "")
			rows.append(r)
			list.append({"id": r["outputItemId"], "name": r.get("label", Content.item_name(r["outputItemId"])), "tag": tag,
				"tagc": Pal.LIME if tag == "READY" else Pal.STEEL_LIGHT})
	elif tab == "augment":
		for id in Content.items:
			var d: Dictionary = Content.items[id]
			if d["kind"] == "augment" and int(Game.save["inventory"].get(id, 0)) > 0:
				rows.append(d)
				var inst: bool = Game.save.get("augments", []).has(id)
				list.append({"id": id, "name": d["name"], "tag": "IN" if inst else "", "tagc": Color(AUG_COLORS.get(d.get("category", ""), "#c9d1e8"))})
		if rows.is_empty():
			body.add_child(UI.place(UI.para("No augments yet. Craft them in the FORGE tab from hunted parts.", 300, 22, Pal.MUTED), 20, 80))
	else:
		for slot in Content.gear_slots:
			if cat != "all" and cat != slot:
				continue
			for id in Content.items:
				var d: Dictionary = Content.items[id]
				if d["kind"] == "gear" and d.get("slot") == slot and int(Game.save["inventory"].get(id, 0)) > 0:
					rows.append(d)
					var on: bool = Game.save["equipped"].get(slot) == id
					list.append({"id": id, "name": d["name"], "tag": "E" if on else "", "tagc": Pal.CYAN})
	var lx := 134.0 if tab != "augment" else 14.0
	var lw := 250.0 if tab != "augment" else 370.0
	list_sc = _item_list(list, lw, 446)
	list_sc.position = Vector2(lx, 54)
	body.add_child(list_sc)
	var dp := UI.panel(392, 52, 518, 448, Pal.CYAN)
	body.add_child(dp)
	detail = Control.new()
	detail.position = Vector2(16, 14)
	dp.add_child(detail)
	if tab == "augment":
		_aug_slots()
	selected = -1
	if rows.size() > 0:
		var idx := clampi(keep, 0, rows.size() - 1)
		_select(idx)
		var b: Button = list_sc.get_child(0).get_child(idx)
		b.call_deferred("grab_focus")
		list_sc.call_deferred("ensure_control_visible", b)
	elif tab != "augment":
		detail.add_child(UI.place(UI.label("Nothing here yet.", 22, Pal.MUTED), 0, 0))

static func _commas(n: int) -> String:
	var s := str(absi(n))
	var out := ""
	while s.length() > 3:
		out = "," + s.right(3) + out
		s = s.left(s.length() - 3)
	return ("-" if n < 0 else "") + s + out

## Rows with the item icon, its name and its rarity, like the concept's Forge list.
func _item_list(list: Array, w: float, h: float) -> ScrollContainer:
	var sc := ScrollContainer.new()
	sc.size = Vector2(w, h)
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	var box := VBoxContainer.new()
	box.add_theme_constant_override(&"separation", 4)
	box.custom_minimum_size.x = w - 12
	sc.add_child(box)
	for i in list.size():
		var r: Dictionary = list[i]
		var d: Dictionary = Content.items.get(r["id"], {})
		var b := Button.new()
		b.custom_minimum_size = Vector2(w - 12, 44)
		if UIKit.has("row"):
			b.add_theme_stylebox_override(&"normal", UIKit.box("row"))
			b.add_theme_stylebox_override(&"hover", UIKit.box("row_sel"))
			b.add_theme_stylebox_override(&"focus", UIKit.box("row_sel"))
			b.add_theme_stylebox_override(&"pressed", UIKit.box("row_sel"))
		var ic := Art.icon_rect(r["id"], 30)
		b.add_child(UI.place(ic, 8, 7))
		var nm := UI.label(str(r["name"]), 19, Pal.PAPER)
		nm.clip_text = true
		nm.size.x = w - 110
		b.add_child(UI.place(nm, 46, 2))
		b.add_child(UI.place(UI.label(str(d.get("rarity", "")).replace("_", " ").to_upper(), 7, UI.rarity_color(d.get("rarity", "common")), true), 46, 26))
		if str(r["tag"]) != "":
			var tg := UI.label(str(r["tag"]), 7, r["tagc"], true)
			tg.size.x = 60
			tg.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
			b.add_child(UI.place(tg, w - 88, 26))
		b.focus_entered.connect(func(): _select(i))
		b.pressed.connect(func(): _select(i))
		box.add_child(b)
	return sc

func _select(i: int) -> void:
	if i == selected:
		return
	selected = i
	for c in detail.get_children():
		c.queue_free()
	if tab == "craft":
		_craft_detail(rows[i])
	elif tab == "augment":
		_aug_detail(rows[i])
	else:
		_equip_detail(rows[i])

func _frame_for(rarity: String) -> String:
	return "frame_gold" if rarity == "legendary" else ("frame_rare" if rarity == "very_rare" else "frame_item")

func _item_header(id: String, y: float) -> float:
	var def: Dictionary = Content.items.get(id, {})
	var rar: String = def.get("rarity", "common")
	if UIKit.has("frame_item"):
		var fr := Panel.new()
		fr.add_theme_stylebox_override(&"panel", UIKit.box(_frame_for(rar)))
		fr.size = Vector2(72, 72)
		detail.add_child(UI.place(fr, 0, y))
	detail.add_child(UI.place(Art.icon_rect(id, 56), 8, y + 8))
	detail.add_child(UI.place(UI.label(str(def.get("name", id)).to_upper(), 13, Pal.CYAN, true), 88, y + 6))
	detail.add_child(UI.place(UI.label(rar.replace("_", " ").to_upper(), 10, UI.rarity_color(rar), true), 88, y + 28))
	var kind: String = def.get("kind", "")
	var sub := kind.to_upper()
	if kind == "gear":
		sub = Content.slot_names.get(def["slot"], def["slot"]).to_upper()
		if def["slot"] == "weapon":
			sub += " // %s" % Content.weapon_class(def.get("weaponClass", "mono_blade"))["name"].to_upper()
	detail.add_child(UI.place(UI.label(sub, 18, Pal.MUTED), 88, y + 46))
	detail.add_child(UI.place(UI.para(def.get("description", ""), 486, 18, Pal.MUTED), 0, y + 80))
	return y + 124

## The stat table: what the item gives, and green up / red down for what wearing it changes.
func _stat_table(id: String, y: float) -> float:
	var def: Dictionary = Content.items.get(id, {})
	var st: Dictionary = def.get("stats", {})
	var diff := {}
	if def.get("kind", "") == "gear":
		var hyp: Dictionary = Game.save.duplicate(true)
		hyp["inventory"][id] = maxi(1, int(hyp["inventory"].get(id, 0)))
		var before: Dictionary = Game.stats()
		var after: Dictionary = Stats.hunter_stats(Crafting.equip(hyp, id))
		for k in ["attack", "defense", "maxHp", "partDamageMult"]:
			diff[k] = float(after.get(k, 0)) - float(before.get(k, 0))
	var names := {"attack": "ATTACK", "defense": "ARMOR", "maxHp": "HEALTH", "partDamageMult": "PART DAMAGE"}
	for k in ["attack", "defense", "maxHp", "partDamageMult"]:
		if not st.has(k) and absf(float(diff.get(k, 0))) < 0.001:
			continue
		var mult: bool = k == "partDamageMult"
		detail.add_child(UI.place(UI.label(names[k], 8, Pal.PAPER, true), 0, y + 4))
		if st.has(k):
			detail.add_child(UI.place(UI.label(("x%.2f" % float(st[k])) if mult else ("%+d" % int(st[k])), 20, Pal.PAPER), 230, y - 2))
		var dv := float(diff.get(k, 0))
		if absf(dv) > 0.001:
			var up := dv > 0
			var col := Pal.LIME if up else Pal.RED
			detail.add_child(UI.place(UI.label(("%+.2f" % dv) if mult else ("%+d" % int(dv)), 20, col), 320, y - 2))
			var ar := Control.new()
			ar.size = Vector2(12, 12)
			ar.draw.connect(func():
				var pts := PackedVector2Array([Vector2(6, 0), Vector2(12, 10), Vector2(0, 10)]) if up else PackedVector2Array([Vector2(0, 0), Vector2(12, 0), Vector2(6, 10)])
				ar.draw_colored_polygon(pts, col))
			detail.add_child(UI.place(ar, 376, y + 4))
		y += 24
	var flags := []
	for f in ["revealCloak", "revealDecoys", "corrosionResist", "statusGuard", "stunResist", "steadfast", "burnResist", "pullResist"]:
		if st.get(f, false):
			flags.append({"revealCloak": "SEES CLOAKS", "revealDecoys": "SEES DECOYS", "corrosionResist": "NO CORROSION", "statusGuard": "STATUS HALVED",
				"stunResist": "NO STUN", "steadfast": "NO KNOCKBACK", "burnResist": "NO BURNING", "pullResist": "PULLS HALVED"}[f])
	if not flags.is_empty():
		detail.add_child(UI.place(UI.label("  ".join(flags), 8, Pal.AMBER, true), 0, y + 4))
		y += 22
	return y

func _divider(y: float) -> void:
	var l := ColorRect.new()
	l.color = Color(Pal.CYAN_DIM, 0.6)
	l.size = Vector2(486, 1)
	detail.add_child(UI.place(l, 0, y))

func _craft_detail(r: Dictionary) -> void:
	var y := _item_header(r["outputItemId"], 0)
	if int(r["outputQty"]) > 1:
		detail.add_child(UI.place(UI.label("MAKES %d" % int(r["outputQty"]), 8, Pal.MUTED, true), 400, 30))
	y = _stat_table(r["outputItemId"], y)
	_divider(y + 2)
	y += 10
	detail.add_child(UI.place(UI.label("MATERIALS REQUIRED", 9, Pal.CYAN, true), 0, y))
	y += 18
	for id in r["materials"]:
		var need := int(r["materials"][id])
		var have := int(Game.save["inventory"].get(id, 0))
		if UIKit.has("slot"):
			var fr := Panel.new()
			fr.add_theme_stylebox_override(&"panel", UIKit.box("slot"))
			fr.size = Vector2(26, 26)
			detail.add_child(UI.place(fr, 0, y))
		detail.add_child(UI.place(Art.icon_rect(id, 20), 3, y + 3))
		detail.add_child(UI.place(UI.label(Content.item_name(id), 19, Pal.PAPER), 36, y))
		var hl := UI.label("%d/%d" % [have, need], 19, Pal.LIME if have >= need else Pal.RED)
		hl.size.x = 80
		hl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		detail.add_child(UI.place(hl, 400, y))
		y += 28
	var ok_c := int(Game.save["credits"]) >= int(r["credits"])
	detail.add_child(UI.place(UI.label("Credits", 19, Pal.MUTED), 36, y))
	var cl := UI.label(_commas(int(r["credits"])), 19, Pal.LIME if ok_c else Pal.RED)
	cl.size.x = 80
	cl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	detail.add_child(UI.place(cl, 400, y))
	var chk: Dictionary = Crafting.check_recipe(Game.save, r)
	var label: String = "CRAFT" if chk["ok"] else {"owned": "OWNED", "missing": "MISSING MATERIALS", "credits": "NOT ENOUGH CREDITS"}.get(chk["reason"], "CRAFT")
	var b := UI.button(label, func(): _craft(r), 238, 40, 12)
	b.disabled = not chk["ok"]
	detail.add_child(UI.place(b, 0, 380))
	var out: String = r["outputItemId"]
	var od: Dictionary = Content.items.get(out, {})
	if od.get("kind", "") == "gear":
		var owned := int(Game.save["inventory"].get(out, 0)) > 0
		var on: bool = Game.save["equipped"].get(od["slot"]) == out
		var eb := UI.button("EQUIPPED" if on else "EQUIP", func(): _equip(out), 238, 40, 12, Pal.LIME)
		eb.disabled = on or not owned
		detail.add_child(UI.place(eb, 248, 380))
	if message != "":
		detail.add_child(UI.place(UI.label(message, 19, Pal.LIME), 0, 354))
	_link(b)

func _craft(r: Dictionary) -> void:
	var res: Dictionary = Crafting.craft(Game.save, r)
	if not res["crafted"]:
		Sfx.play("denied")
		return
	Game.save = res["save"]
	var od: Dictionary = Content.items.get(r["outputItemId"], {})
	if od.get("kind") == "augment":
		Game.save = Crafting.install_augment(Game.save, od["id"])
	Game.write_save()
	Sfx.play("craft")
	message = "Crafted %s." % Content.item_name(r["outputItemId"])
	if od.get("kind") == "augment":
		message += " Installed." if Game.save["augments"].has(od["id"]) else " Slots full: swap it in at AUGMENT."
	var keep := selected
	_rebuild(keep)

func _equip_detail(d: Dictionary) -> void:
	var y := _item_header(d["id"], 0)
	y = _stat_table(d["id"], y)
	var on: bool = Game.save["equipped"].get(d["slot"]) == d["id"]
	var cur = Game.save["equipped"].get(d["slot"])
	if cur != null and not on:
		_divider(y + 2)
		detail.add_child(UI.place(UI.label("NOW EQUIPPED", 8, Pal.MUTED, true), 0, y + 12))
		detail.add_child(UI.place(Art.icon_rect(cur, 20), 0, y + 30))
		detail.add_child(UI.place(UI.label(Content.item_name(cur), 19, Pal.PAPER), 28, y + 28))
	var b := UI.button("EQUIPPED" if on else "EQUIP", func(): _equip(d["id"]), 238, 40, 12, Pal.LIME)
	b.disabled = on
	detail.add_child(UI.place(b, 248, 380))
	_link(b)

func _equip(id: String) -> void:
	Game.save = Crafting.equip(Game.save, id)
	Game.write_save()
	Sfx.play("ui")
	_rebuild(selected)

func _link(b: Button) -> void:
	var row: Button = list_sc.get_child(0).get_child(selected)
	row.focus_neighbor_right = b.get_path()
	b.focus_neighbor_left = row.get_path()


# --- Augment Clinic ---

func _aug_slots() -> void:
	var box := Control.new()
	box.position = Vector2(408, 330)
	body.add_child(box)
	box.add_child(UI.place(UI.label("AUGMENT SLOTS  (any augment fits any slot)", 10, Pal.CYAN, true), 0, 0))
	for i in Content.augment_slots:
		var id = Game.save.get("augments", [])[i] if i < Game.save.get("augments", []).size() else null
		var col := Color(AUG_COLORS.get(Content.items[id].get("category", ""), "#c9d1e8")) if id != null else Pal.STEEL_LIGHT
		box.add_child(UI.place(UI.label("%d: %s" % [i + 1, Content.item_name(id) if id != null else "empty"], 20, col), 0, 22 + i * 24))

func _aug_detail(d: Dictionary) -> void:
	_item_header(d["id"], 0)
	var acat: String = d.get("category", "")
	detail.add_child(UI.place(UI.label(acat.to_upper(), 9, Color(AUG_COLORS.get(acat, "#c9d1e8")), true), 88, 66))
	var inst: bool = Game.save.get("augments", []).has(d["id"])
	var full: bool = not Game.save.get("augments", []).has(null)
	var label := "REMOVE" if inst else ("SLOTS FULL" if full else "INSTALL")
	var b := UI.button(label, func(): _toggle_aug(d["id"]), 220, 36, 12, Pal.LIME if not full or inst else Pal.STEEL)
	b.disabled = not inst and full
	detail.add_child(UI.place(b, 248, 380))
	if message != "":
		detail.add_child(UI.place(UI.label(message, 19, Pal.LIME), 0, 354))
	_link(b)

func _toggle_aug(id: String) -> void:
	if Game.save["augments"].has(id):
		Game.save = Crafting.remove_augment(Game.save, id)
		message = "Removed %s. It stays in your stash." % Content.item_name(id)
	else:
		Game.save = Crafting.install_augment(Game.save, id)
		message = "Installed %s." % Content.item_name(id)
	Game.write_save()
	Sfx.play("ui")
	_rebuild(selected)
