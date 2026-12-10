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

func _ready() -> void:
	var frame := UI.panel(18, 16, 924, 508, Pal.AMBER)
	add_child(frame)
	frame.add_child(UI.place(UI.label("BIOFORGE", 14, Pal.AMBER, true), 18, 16))
	credits_label = UI.label("", 22)
	frame.add_child(UI.place(credits_label, 18, 40))
	var x := 520.0
	x = 388.0
	for t in ["craft", "equip", "augment"]:
		var b := UI.button(t.to_upper(), func(): _set_tab(t), 120, 30, 11, Pal.AMBER)
		frame.add_child(UI.place(b, x, 14))
		x += 132
	frame.add_child(UI.place(UI.button("BACK", close, 110, 30, 11), 790, 14))
	body = Control.new()
	body.position = Vector2(0, 0)
	frame.add_child(body)
	_set_tab(tab)

func _set_tab(t: String) -> void:
	tab = t
	selected = -1
	message = ""
	_rebuild(0)

func _rebuild(keep: int) -> void:
	for c in body.get_children():
		c.queue_free()
	credits_label.text = "Credits: %d" % int(Game.save["credits"])
	rows = []
	var list := []
	if tab == "craft":
		for r in Content.recipes:
			var chk: Dictionary = Crafting.check_recipe(Game.save, r)
			var tag := "OWNED" if chk["reason"] == "owned" else ("READY" if chk["ok"] else "")
			rows.append(r)
			list.append({"text": "%s  %s" % [r.get("label", Content.item_name(r["outputItemId"])), tag], "color": Pal.LIME if tag == "READY" else (Pal.STEEL_LIGHT if tag == "OWNED" else Pal.PAPER)})
	elif tab == "augment":
		for id in Content.items:
			var d: Dictionary = Content.items[id]
			if d["kind"] == "augment" and int(Game.save["inventory"].get(id, 0)) > 0:
				rows.append(d)
				var inst: bool = Game.save.get("augments", []).has(id)
				list.append({"text": "%s%s" % [d["name"], "  [IN]" if inst else ""], "color": Color(AUG_COLORS.get(d.get("category", ""), "#c9d1e8")) if inst else Pal.PAPER})
		if rows.is_empty():
			body.add_child(UI.place(UI.para("No augments yet. Craft them in the CRAFT tab from hunted parts.", 300, 22, Pal.MUTED), 20, 80))
		_aug_slots()
	else:
		for slot in Content.gear_slots:
			for id in Content.items:
				var d: Dictionary = Content.items[id]
				if d["kind"] == "gear" and d.get("slot") == slot and int(Game.save["inventory"].get(id, 0)) > 0:
					rows.append(d)
					var on: bool = Game.save["equipped"].get(slot) == id
					list.append({"text": "%s: %s%s" % [Content.slot_names.get(slot, slot).to_upper(), d["name"], "  [E]" if on else ""], "color": Pal.CYAN if on else Pal.PAPER})
	list_sc = Overlay.list(list, _select, 330, 440, 30)
	list_sc.position = Vector2(14, 70)
	body.add_child(list_sc)
	detail = Control.new()
	detail.position = Vector2(360, 64)
	body.add_child(detail)
	selected = -1
	if rows.size() > 0:
		var idx := clampi(keep, 0, rows.size() - 1)
		_select(idx)
		var b: Button = list_sc.get_child(0).get_child(idx)
		b.call_deferred("grab_focus")
		list_sc.call_deferred("ensure_control_visible", b)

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

func _item_header(id: String, y: float) -> float:
	var def: Dictionary = Content.items.get(id, {})
	var ic := Art.icon_rect(id, 96)
	detail.add_child(UI.place(ic, 0, y))
	detail.add_child(UI.place(UI.label(def.get("name", id), 12, UI.rarity_color(def.get("rarity", "common")), true), 112, y + 6))
	var kind: String = def.get("kind", "")
	var sub := kind.to_upper()
	if kind == "gear":
		sub = "%s // %s" % [Content.slot_names.get(def["slot"], def["slot"]).to_upper(), def.get("rarity", "").to_upper()]
		if def["slot"] == "weapon":
			sub += " // %s" % Content.weapon_class(def.get("weaponClass", "mono_blade"))["name"].to_upper()
	detail.add_child(UI.place(UI.label(sub, 18, Pal.MUTED), 112, y + 26))
	detail.add_child(UI.place(UI.para(def.get("description", ""), 420, 20), 112, y + 46))
	var st: Dictionary = def.get("stats", {})
	var bits := []
	for k in ["attack", "defense", "maxHp"]:
		if st.has(k):
			bits.append("%s %+d" % [{"attack": "ATK", "defense": "DEF", "maxHp": "HP"}[k], int(st[k])])
	if st.has("partDamageMult"):
		bits.append("PART DMG x%.2f" % float(st["partDamageMult"]))
	for f in ["revealCloak", "revealDecoys", "corrosionResist", "statusGuard", "stunResist", "steadfast", "burnResist"]:
		if st.get(f, false):
			bits.append({"revealCloak": "SEES CLOAKS", "revealDecoys": "SEES DECOYS", "corrosionResist": "NO CORROSION", "statusGuard": "STATUS /2",
				"stunResist": "NO STUN", "steadfast": "NO KNOCKBACK", "burnResist": "NO BURNING"}[f])
	if not bits.is_empty():
		detail.add_child(UI.place(UI.label("  ".join(bits), 20, Pal.CYAN), 112, y + 100))
	return y + 130

func _craft_detail(r: Dictionary) -> void:
	var y := _item_header(r["outputItemId"], 0)
	if int(r["outputQty"]) > 1:
		detail.add_child(UI.place(UI.label("Makes %d" % int(r["outputQty"]), 20, Pal.MUTED), 112, y - 26))
	detail.add_child(UI.place(UI.label("REQUIRED MATERIALS", 10, Pal.LIME, true), 0, y))
	y += 20
	for id in r["materials"]:
		var need := int(r["materials"][id])
		var have := int(Game.save["inventory"].get(id, 0))
		detail.add_child(UI.place(Art.icon_rect(id, 24), 0, y))
		detail.add_child(UI.place(UI.label(Content.item_name(id), 20), 32, y))
		detail.add_child(UI.place(UI.label("%d/%d  %s" % [mini(have, need), need, "OK" if have >= need else "NEED %d" % (need - have)], 20, Pal.LIME if have >= need else Pal.RED), 330, y))
		y += 26
	var ok_c := int(Game.save["credits"]) >= int(r["credits"])
	detail.add_child(UI.place(UI.label("Credits", 20), 32, y))
	detail.add_child(UI.place(UI.label("%d" % int(r["credits"]), 20, Pal.LIME if ok_c else Pal.RED), 330, y))
	y += 28
	detail.add_child(UI.place(UI.para("Source: %s" % r.get("source", ""), 540, 18, Pal.MUTED), 0, y))
	_compare(r["outputItemId"], 372)
	var chk: Dictionary = Crafting.check_recipe(Game.save, r)
	var label: String = "CRAFT" if chk["ok"] else {"owned": "OWNED", "missing": "MISSING MATERIALS", "credits": "NOT ENOUGH CREDITS"}.get(chk["reason"], "CRAFT")
	var b := UI.button(label, func(): _craft(r), 220, 36, 12, Pal.AMBER if chk["ok"] else Pal.STEEL)
	b.disabled = not chk["ok"]
	detail.add_child(UI.place(b, 330, 396))
	if message != "":
		detail.add_child(UI.place(UI.label(message, 20, Pal.LIME), 0, 404))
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
	_item_header(d["id"], 0)
	var on: bool = Game.save["equipped"].get(d["slot"]) == d["id"]
	var cur = Game.save["equipped"].get(d["slot"])
	if cur != null and not on:
		detail.add_child(UI.place(UI.label("Now equipped: %s" % Content.item_name(cur), 20, Pal.MUTED), 0, 150))
	_compare(d["id"], 176)
	var b := UI.button("EQUIPPED" if on else "EQUIP", func(): _equip(d["id"]), 220, 36, 12, Pal.CYAN if not on else Pal.STEEL)
	b.disabled = on
	detail.add_child(UI.place(b, 330, 396))
	_link(b)

## Stat changes if `id` were worn instead of what is in its slot now: green up, red down.
func _compare(id: String, y: float) -> void:
	var def: Dictionary = Content.items.get(id, {})
	if def.get("kind", "") != "gear":
		return
	var hyp: Dictionary = Game.save.duplicate(true)
	hyp["inventory"][id] = maxi(1, int(hyp["inventory"].get(id, 0)))
	var before: Dictionary = Game.stats()
	var after: Dictionary = Stats.hunter_stats(Crafting.equip(hyp, id))
	var x := 0.0
	detail.add_child(UI.place(UI.label("IF EQUIPPED", 9, Pal.MUTED, true), 0, y - 16))
	for k in [["attack", "ATK"], ["defense", "DEF"], ["maxHp", "HP"], ["partDamageMult", "PART"]]:
		var b := float(before.get(k[0], 0))
		var a := float(after.get(k[0], 0))
		var diff := a - b
		var is_mult: bool = k[0] == "partDamageMult"
		var txt: String = ("%s x%.2f" % [k[1], a]) if is_mult else ("%s %d" % [k[1], int(a)])
		var col := Pal.MUTED
		if absf(diff) > 0.001:
			txt += (" (+%s)" if diff > 0 else " (%s)") % (("%.2f" % diff) if is_mult else str(int(diff)))
			col = Pal.LIME if diff > 0 else Pal.RED
		var l := UI.label(txt, 20, col)
		detail.add_child(UI.place(l, x, y))
		x += 140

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
	box.position = Vector2(360, 330)
	body.add_child(box)
	box.add_child(UI.place(UI.label("AUGMENT SLOTS  (any augment fits any slot)", 10, Pal.CYAN, true), 0, 0))
	for i in Content.augment_slots:
		var id = Game.save.get("augments", [])[i] if i < Game.save.get("augments", []).size() else null
		var col := Color(AUG_COLORS.get(Content.items[id].get("category", ""), "#c9d1e8")) if id != null else Pal.STEEL_LIGHT
		box.add_child(UI.place(UI.label("%d: %s" % [i + 1, Content.item_name(id) if id != null else "empty"], 20, col), 0, 22 + i * 24))

func _aug_detail(d: Dictionary) -> void:
	_item_header(d["id"], 0)
	var cat: String = d.get("category", "")
	detail.add_child(UI.place(UI.label(cat.to_upper(), 9, Color(AUG_COLORS.get(cat, "#c9d1e8")), true), 112, 126))
	var inst: bool = Game.save.get("augments", []).has(d["id"])
	var full: bool = not Game.save.get("augments", []).has(null)
	var label := "REMOVE" if inst else ("SLOTS FULL" if full else "INSTALL")
	var b := UI.button(label, func(): _toggle_aug(d["id"]), 220, 36, 12, Pal.LIME if not full or inst else Pal.STEEL)
	b.disabled = not inst and full
	detail.add_child(UI.place(b, 330, 396))
	if message != "":
		detail.add_child(UI.place(UI.label(message, 20, Pal.LIME), 0, 404))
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
