class_name Hud
extends CanvasLayer
## Hunt HUD (port of scenes/HudScene.ts). Top-left: vitals and supplies. Top-centre: target and
## part states. Top-right: minimap, objective and timer. Banners announce events; tips teach.

## Top of the event banner (under the target bar) and the tip box (bottom left, above the skill line).
const BANNER_Y := 88.0
const TIP_RECT := Rect2(10, UI.H - 128, 360, 92)
const COND_COLOR := {"INTACT": Pal.PAPER, "DAMAGED": Pal.AMBER, "CRITICAL": Pal.RED, "BROKEN": Pal.LIME}

var scene  # HuntScene
var root: Control
var canvas: Control
var hp_label: Label
var st_label: Label
var target_pct: Label
var slot_labels: Array = []
var med_label: Label
var revive_label: Label
var status_label: Label
var target_label: Label
var part_labels: Array[Label] = []
var objective_label: Label
var timer_label: Label
var skill_label: Label
var prompt_label: Label
var banner_title: Label
var banner_sub: Label
var tip_panel: NeonPanel
var tip_label: Label
var ghost_hp := 1.0
var ghost_target := 1.0
var minimap: ImageTexture
var _banner_tween: Tween
var _tip_ms := 0.0
var _portrait: AtlasTexture
var _map_area := ""
var _medal: Texture2D  # kept here: a texture loaded inside _draw is freed before it renders

func _init(s) -> void:
	scene = s
	layer = 10

func _ready() -> void:
	root = Control.new()
	root.size = Vector2(UI.W, UI.H)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = UI.theme()
	add_child(root)
	canvas = Control.new()
	canvas.size = root.size
	canvas.mouse_filter = Control.MOUSE_FILTER_IGNORE
	canvas.draw.connect(_draw_hud)
	root.add_child(canvas)
	# Vitals (concept layout): portrait, HP and ST bars with numbers, revives.
	_l(UI.label("HP", 9, Pal.CYAN, true), 80, 18)
	_l(UI.label("ST", 9, Pal.CYAN, true), 80, 40)
	hp_label = _l(UI.label("", 18), 238, 11)
	st_label = _l(UI.label("", 18), 238, 33)
	revive_label = _l(UI.label("", 16, Pal.MUTED), 80, 56)
	med_label = _l(UI.label("", 18, Pal.PAPER, false, 4), 0, 0)
	med_label.visible = false
	status_label = _l(UI.label("", 10, Pal.AMBER, true, 4), 16, 92)
	# Target: name and health %, part chips drawn under the bar.
	target_label = _l(UI.label("", 10, Pal.MAGENTA, true, 4), UI.W / 2.0 - 124, 12)
	target_label.size.x = 220
	target_pct = _l(UI.label("", 18, Pal.PAPER, false, 4), UI.W / 2.0 + 120, 6)
	target_pct.size.x = 56
	target_pct.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	slot_labels = []
	for i in 3:
		var sl := _l(UI.label("", 16, Pal.PAPER, false, 4), 0, 0)
		sl.size.x = 52
		sl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		slot_labels.append(sl)
	objective_label = _l(UI.para("", 260, 20), UI.W - 274, 112)
	objective_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	objective_label.add_theme_constant_override(&"outline_size", 4)
	objective_label.add_theme_color_override(&"font_outline_color", Pal.INK)
	timer_label = _l(UI.label("", 10, Pal.MUTED, true), UI.W - 274, 150)
	timer_label.size.x = 260
	timer_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	skill_label = _l(UI.label("", 9, Pal.MAGENTA, true, 4), 14, UI.H - 30)
	prompt_label = _l(UI.label("", 12, Color.WHITE, true, 4), 0, UI.H - 96)
	prompt_label.size.x = UI.W
	prompt_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	# Banners sit in the band under the target bar and tips at the bottom left (v0.70), so neither
	# covers the fight in the middle of the screen.
	banner_title = _l(UI.label("", 16, Pal.CYAN, true, 5), 0, BANNER_Y)
	banner_title.size.x = UI.W
	banner_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	banner_sub = _l(UI.para("", 520, 22), 220, BANNER_Y + 24)
	banner_sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	banner_sub.add_theme_constant_override(&"outline_size", 5)
	banner_sub.add_theme_color_override(&"font_outline_color", Pal.INK)
	banner_title.modulate.a = 0
	banner_sub.modulate.a = 0
	tip_panel = UI.panel(TIP_RECT.position.x, TIP_RECT.position.y, TIP_RECT.size.x, TIP_RECT.size.y, Pal.LIME)
	tip_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tip_panel.modulate.a = 0.92
	root.add_child(tip_panel)
	tip_panel.add_child(UI.place(UI.label("TIP", 8, Pal.LIME, true), 10, 8))
	tip_label = UI.para("", TIP_RECT.size.x - 20, 18)
	tip_panel.add_child(UI.place(tip_label, 10, 20))
	tip_panel.visible = false
	_build_minimap()

func _l(l: Label, x: float, y: float) -> Label:
	l.position = Vector2(x, y)
	root.add_child(l)
	return l

func _build_minimap() -> void:
	var w: TileWorld = scene.world
	var img := Image.create(w.w, w.h, false, Image.FORMAT_RGBA8)
	for y in w.h:
		for x in w.w:
			img.set_pixel(x, y, Color("#2a2650") if w.astar.is_point_solid(Vector2i(x, y)) else Color("#12102a"))
	minimap = ImageTexture.create_from_image(img)

func banner(title: String, sub: String, color: Color) -> void:
	banner_title.text = title
	banner_title.add_theme_color_override(&"font_color", color)
	banner_sub.text = sub
	if _banner_tween:
		_banner_tween.kill()
	banner_title.modulate.a = 1
	banner_sub.modulate.a = 1
	_banner_tween = create_tween()
	_banner_tween.tween_interval(2.4)
	_banner_tween.tween_property(banner_title, "modulate:a", 0.0, 0.5)
	_banner_tween.parallel().tween_property(banner_sub, "modulate:a", 0.0, 0.5)

func tip(text: String) -> void:
	tip_label.text = text
	tip_panel.visible = true
	_tip_ms = 6500

func _process(delta: float) -> void:
	if _tip_ms > 0:
		_tip_ms -= delta * 1000
		if _tip_ms <= 0:
			tip_panel.visible = false
	var h: Hunter = scene.hunter
	var st: Dictionary = scene.stats
	hp_label.text = "%d/%d" % [h.hp, int(st["maxHp"])]
	st_label.text = "%d/%d" % [int(h.stamina), int(h.max_stamina)]
	# Item slots, bottom centre: weapon (ammo), medgels, traps.
	var ammo_t := h.ammo_label()
	var counts := [ammo_t.get_slice(" ", ammo_t.get_slice_count(" ") - 1) if ammo_t != "" else "", str(scene.medgels_left()), str(scene.traps_left()) if scene.licensed else ""]
	for i in 3:
		slot_labels[i].text = counts[i]
		slot_labels[i].position = Vector2(_slot_x(i) + 2, UI.H - 30)
	var pack := Gathering.pack_count(Game.field)
	if _map_area != scene.area_id:
		_map_area = scene.area_id
		_build_minimap()
	var c: Dictionary = scene.contract
	var left := int(c["maxDowns"]) - int(scene.hunt["downs"])
	revive_label.text = "REVIVES %s" % "*".repeat(maxi(0, left)) if left > 0 else "REVIVES -"
	var sts := []
	if h.corroded_ms > 0: sts.append("CORRODED")
	if h.spored_ms > 0: sts.append("SPORED")
	if h.stunned_ms > 0: sts.append("STUNNED")
	if h.burning_ms > 0: sts.append("BURNING")
	if pack > 0:
		sts.append("PACK %d" % pack)
	status_label.text = "  ".join(sts)
	var a: AlienBase = scene.alien
	if a and a.revealed:
		target_label.text = a.def["species"].to_upper() + (" !" if a.enraged and a.alive else "")
		target_pct.text = "%d%%" % int(ceil(a.hp_frac * 100.0))
	else:
		target_label.text = ""
		target_pct.text = ""
	objective_label.text = scene.objective
	var wld: TileWorld = scene.world
	objective_label.position.y = 24 + 200.0 * wld.h / wld.w
	var lim: float = scene.time_limit_ms
	timer_label.text = UI.fmt_time(int(scene.elapsed_ms)) if lim <= 0 else ("LEFT " + UI.fmt_time(int(maxf(0, lim - scene.elapsed_ms))))
	timer_label.add_theme_color_override(&"font_color", Pal.RED if lim > 0 and lim - scene.elapsed_ms < 60000 else Pal.MUTED)
	timer_label.position.y = objective_label.position.y + 6 + objective_label.get_line_count() * 20
	var sk: Dictionary = h.cls["skill"]
	var ammo := h.ammo_label()
	skill_label.text = "[%s] " % UI.key_for("skill") + "%s  %d STA%s" % [sk["name"].to_upper(), h.skill_cost, ("   " + ammo) if ammo != "" else ""]
	prompt_label.text = scene.prompt
	ghost_hp = maxf(float(h.hp) / float(st["maxHp"]), ghost_hp - delta * 0.4)
	if a:
		ghost_target = maxf(a.hp_frac, ghost_target - delta * 0.25)
	canvas.queue_redraw()

func _draw_hud() -> void:
	var h: Hunter = scene.hunter
	var st: Dictionary = scene.stats
	var ci := canvas
	# Vitals panel
	if UIKit.has("panel"):
		UIKit.draw_panel(ci, Rect2(6, 4, 298, 86), Pal.CYAN)
		ci.draw_style_box(UIKit.box("frame_item"), Rect2(14, 12, 60, 60))
	else:
		ci.draw_rect(Rect2(14, 10, 286, 76), Color(Pal.INK, 0.82))
		ci.draw_rect(Rect2(15, 11, 284, 74), Color(Pal.CYAN, 0.55), false, 2)
	for c in [Vector2(14, 10), Vector2(290, 10), Vector2(14, 92), Vector2(290, 92)]:
		ci.draw_rect(Rect2(c, Vector2(10, 10)), Color(Pal.CYAN, 0.0))
	var face := Art.hunter_hud_portrait()
	if face != null:
		ci.draw_texture_rect(face, Rect2(20, 19, 48, 45), false)
	elif _portrait == null:
		_portrait = AtlasTexture.new()
		var knight := Art.hunter_chibi_sheet(st["looks"], str(st["weaponClass"]))
		_portrait.atlas = knight if knight != null else Art.tex(Art.hunter_sheet_key(st["looks"]))
		_portrait.region = Rect2(14, 23, 36, 34) if knight != null else Rect2(0, 0, 32, 30)
	if face == null:
		ci.draw_texture_rect(_portrait, Rect2(20, 19, 48, 45), false)
	var hpf := float(h.hp) / float(st["maxHp"])
	Bars.draw_bar(ci, 104, 20, 128, 10, hpf, Pal.RED if hpf <= 0.3 else Color("#ff3b5c"), Color("#1a1830"), ghost_hp)
	Bars.draw_bar(ci, 104, 42, 128, 10, h.stamina / h.max_stamina, Color("#2a8cff") if h.stamina >= h.dodge_cost else Pal.AMBER_DIM)
	_draw_slots(ci, h)
	# Target
	var a: AlienBase = scene.alien
	if a and a.revealed:
		var tx0 := UI.W / 2.0 - 184
		if UIKit.has("panel"):
			UIKit.draw_panel(ci, Rect2(tx0, 2, 368, 72), Pal.MAGENTA if a.enraged else Pal.CYAN)
			if _medal == null:
				_medal = load("res://art/ui/medal_target.png")
			ci.draw_texture(_medal, Vector2(tx0 + 10, 14))
		var bx := tx0 + 60
		Bars.draw_bar(ci, bx, 30, 294, 9, a.hp_frac, Pal.MAGENTA if a.enraged else Color("#ff3b5c"), Color("#1a1830"), ghost_target)
		if scene.capture_open and not a.def.get("captureTraps", []).is_empty():
			var cx := bx + 294 * float(Content.capture["CAPTURE_HP_FRAC"])
			ci.draw_rect(Rect2(cx - 1, 26, 2, 17), Pal.CYAN)
		_draw_chips(ci, a, bx, 48, 294)
	_draw_guides(ci, h)
	# Minimap
	var w: TileWorld = scene.world
	var mw := 200.0
	var mh := mw * w.h / w.w
	var mx := UI.W - 14 - mw
	var my := 26.0
	if UIKit.has("panel"):
		UIKit.draw_panel(ci, Rect2(mx - 12, my - 24, mw + 24, mh + 34), Pal.CYAN)
		ci.draw_string(UI.head_font(), Vector2(mx, my - 8), scene.area_name.to_upper(), HORIZONTAL_ALIGNMENT_LEFT, mw, 7, Pal.CYAN)
	else:
		ci.draw_rect(Rect2(mx - 4, my - 4, mw + 8, mh + 8), Color(Pal.INK, 0.85))
	ci.draw_texture_rect(minimap, Rect2(mx, my, mw, mh), false, Color(1, 1, 1, 0.9))
	if not UIKit.has("panel"):
		ci.draw_rect(Rect2(mx - 4, my - 4, mw + 8, mh + 8), Color(Pal.CYAN_DIM, 0.8), false, 2)
	var sc := mw / (w.w * TileWorld.TILE)
	for t in scene.tracks:
		if not t["done"]:
			ci.draw_rect(Rect2(mx + t["pos"].x * sc - 2, my + t["pos"].y * sc - 2, 4, 4), Pal.LIME)
	for n in scene.stage.nodes:
		if n["ready"]:
			ci.draw_rect(Rect2(mx + n["pos"].x * sc - 1.5, my + n["pos"].y * sc - 1.5, 3, 3), Color(Content.gathering["GATHER_KINDS"][n["kind"]]["color"]))
	if scene.stage.beacon != Vector2.INF:
		var b: Vector2 = scene.stage.beacon
		ci.draw_rect(Rect2(mx + b.x * sc - 2, my + b.y * sc - 3, 4, 6), Pal.CYAN)
	for q in scene.quarries:
		var qa: AlienBase = q["a"]
		if q["ended"] == "" and not qa.parked and (qa.revealed or scene.signature_locked) and qa.alive:
			ci.draw_rect(Rect2(mx + qa.position.x * sc - 3, my + qa.position.y * sc - 3, 6, 6), Pal.MAGENTA)
	ci.draw_rect(Rect2(mx + h.position.x * sc - 2, my + h.position.y * sc - 2, 4, 4), Pal.CYAN)

## Part chips under the target bar, like the concept: one per part, red while critical, dim once broken.
func _draw_chips(ci: CanvasItem, a: AlienBase, x: float, y: float, w: float) -> void:
	var parts: Array = a.def["parts"]
	if parts.is_empty():
		return
	var n := parts.size()
	var cw := (w - (n - 1) * 3.0) / n
	var f := UI.head_font()
	for i in n:
		var p: Dictionary = parts[i]
		var ps: Dictionary = a.state["parts"][p["id"]]
		var cond := AlienState.part_condition(ps)
		var r := Rect2(x + i * (cw + 3.0), y, cw, 18)
		var hot := cond == "CRITICAL" or cond == "DAMAGED"
		if UIKit.has("chip"):
			ci.draw_style_box(UIKit.box("chip_hot" if cond == "CRITICAL" else "chip"), r)
		var col: Color = Pal.STEEL_LIGHT if cond == "BROKEN" else (Pal.RED if cond == "CRITICAL" else (Pal.AMBER if hot else Pal.PAPER))
		var nm: String = str(p["name"]).to_upper()
		var words := nm.split(" ")
		var short: String = words[words.size() - 1] if words.size() > 1 else nm
		ci.draw_string(f, Vector2(r.position.x, y + 13), short.left(int(cw / 6.5)), HORIZONTAL_ALIGNMENT_CENTER, cw, 6, col)
		if cond == "BROKEN":
			ci.draw_line(Vector2(r.position.x + 5, y + 9), Vector2(r.end.x - 5, y + 9), Color(Pal.STEEL_LIGHT, 0.8), 1.0)

func _slot_x(i: int) -> float:
	return UI.W / 2.0 - 96 + i * 66

## Bottom-centre item slots: equipped weapon, medgels, traps.
func _draw_slots(ci: CanvasItem, h: Hunter) -> void:
	if not UIKit.has("slot"):
		return
	var ids := [str(Game.save["equipped"].get("weapon", "")), "medgel", ""]
	if scene.licensed:
		var kinds: Dictionary = scene.traps_left_by_kind()
		for k in kinds:
			ids[2] = k
			break
	for i in 3:
		var r := Rect2(_slot_x(i), UI.H - 66, 58, 58)
		ci.draw_style_box(UIKit.box("slot"), r)
		ci.draw_string(UI.head_font(), r.position + Vector2(6, 12), str(i + 1), HORIZONTAL_ALIGNMENT_LEFT, 20, 6, Pal.MUTED)
		if ids[i] != "":
			var tex := Art.icon(ids[i])
			if tex:
				ci.draw_texture_rect(tex, Rect2(r.position + Vector2(13, 10), Vector2(32, 32)), false, Color(1, 1, 1, 1.0 if i != 1 or scene.medgels_left() > 0 else 0.35))

## Edge arrows: the target when it is off screen (red and pulsing while it winds up an attack), and
## for a hunter's first few hunts, the next set of tracks.
func _draw_guides(ci: CanvasItem, h: Hunter) -> void:
	var xf: Transform2D = scene.get_viewport().get_canvas_transform()
	var t := Time.get_ticks_msec() / 1000.0
	for q in scene.in_play():
		var a: AlienBase = q["a"]
		if not a.alive or not a.revealed or a.parked:
			continue
		var p: Vector2 = xf * scene.world.to_global(a.position + Vector2(0, -a.footprint().y * 0.5))
		var winding: bool = a.ai == "telegraph" or a.ai == "active"
		if Rect2(0, 0, UI.W, UI.H).grow(-10).has_point(p):
			continue
		var col := Pal.RED if winding else Pal.MAGENTA
		if winding:
			col.a = 0.55 + 0.45 * sin(t * 18.0)
		_edge_arrow(ci, p, col, 14.0 if winding else 10.0)
	var clears := 0
	for id in Game.save["clears"]:
		clears += int(Game.save["clears"][id])
	if clears >= 3 or not Game.options.get("tips", true) or scene.revealed_any():
		return
	var best = null
	var bd := INF
	for tr in scene.tracks:
		if tr["done"] or not is_instance_valid(tr["img"]):
			continue
		var d: float = tr["pos"].distance_to(h.position)
		if d < bd:
			bd = d
			best = tr["pos"]
	if best == null:
		return
	var sp: Vector2 = xf * scene.world.to_global(best)
	if Rect2(0, 0, UI.W, UI.H).grow(-10).has_point(sp):
		# On screen: a bobbing chevron over the tracks.
		var y := sp.y - 26 + sin(t * 5.0) * 4
		ci.draw_colored_polygon(PackedVector2Array([Vector2(sp.x - 7, y - 8), Vector2(sp.x + 7, y - 8), Vector2(sp.x, y)]), Color(Pal.LIME, 0.9))
	else:
		_edge_arrow(ci, sp, Color(Pal.LIME, 0.9), 10.0)

func _edge_arrow(ci: CanvasItem, p: Vector2, col: Color, size: float) -> void:
	var c := Vector2(UI.W / 2.0, UI.H / 2.0)
	var d := p - c
	if d.length() < 1:
		return
	var m := 26.0
	var k := minf((UI.W / 2.0 - m) / maxf(absf(d.x), 0.001), (UI.H / 2.0 - m) / maxf(absf(d.y), 0.001))
	var at := c + d * minf(k, 1.0)
	var dir := d.normalized()
	var side := dir.orthogonal()
	ci.draw_colored_polygon(PackedVector2Array([at + dir * size, at - dir * size * 0.6 + side * size * 0.8, at - dir * size * 0.6 - side * size * 0.8]), col)
