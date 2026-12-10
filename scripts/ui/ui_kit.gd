class_name UIKit
## Dennis's SpriteCook UI kit (v0.57): panels, buttons and bar frames as 9-slice textures.
## Parts live in art/ui/ (tools/ui_kit_import.py). Cyan parts are drawn as they are; "tint" parts
## are greyscale and take the accent colour, so one panel serves every colour the game uses.

static var _meta: Dictionary = {}
static var _boxes: Dictionary = {}

static func meta() -> Dictionary:
	if _meta.is_empty():
		var f := FileAccess.open("res://art/ui/ui_kit.json", FileAccess.READ)
		_meta = JSON.parse_string(f.get_as_text())["parts"] if f else {}
	return _meta

static func has(part: String) -> bool:
	return meta().has(part) and ResourceLoader.exists("res://art/ui/%s.png" % part)

## A 9-slice StyleBoxTexture for a kit part, optionally coloured.
static func box(part: String, tint := Color.WHITE, content := Vector4(10, 4, 10, 4)) -> StyleBoxTexture:
	var key := "%s|%s|%s" % [part, tint.to_html(), str(content)]
	if _boxes.has(key):
		return _boxes[key]
	var sb := StyleBoxTexture.new()
	sb.texture = load("res://art/ui/%s.png" % part)
	var m := float(meta()[part]["margin"])
	sb.texture_margin_left = m
	sb.texture_margin_right = m
	sb.texture_margin_top = m
	sb.texture_margin_bottom = m
	sb.modulate_color = tint
	sb.content_margin_left = content.x
	sb.content_margin_top = content.y
	sb.content_margin_right = content.z
	sb.content_margin_bottom = content.w
	_boxes[key] = sb
	return sb

static func is_cyan(c: Color) -> bool:
	return c.is_equal_approx(Pal.CYAN) or c.is_equal_approx(Pal.CYAN_DIM)

## Draws a kit panel: the cyan original for cyan; for any other accent the navy fill with the
## glowing edge tinted in that colour.
static func draw_panel(ci: CanvasItem, r: Rect2, border: Color) -> void:
	if is_cyan(border) or not has("panel_tint"):
		ci.draw_style_box(box("panel"), r)
		return
	ci.draw_style_box(box("panel_fill"), r)
	ci.draw_style_box(box("panel_tint", border), r)

## Button styles {normal, hover, pressed, focus, disabled} for an accent colour.
static func button_styles(accent: Color) -> Dictionary:
	var fam := ""
	if accent.is_equal_approx(Pal.AMBER) or accent.is_equal_approx(Pal.AMBER_DIM):
		fam = "amber"
	elif accent.is_equal_approx(Pal.MAGENTA):
		fam = "magenta"
	elif accent.is_equal_approx(Pal.LIME):
		fam = "lime"
	elif accent.is_equal_approx(Pal.RED):
		fam = "red"
	if fam == "":
		return {"normal": box("btn_normal"), "hover": box("btn_hover"), "focus": box("btn_hover"),
			"pressed": box("btn_pressed"), "disabled": box("btn_disabled")}
	return {"normal": box("btn_" + fam), "hover": box("btn_%s_hi" % fam), "focus": box("btn_%s_hi" % fam),
		"pressed": box("btn_%s_hi" % fam), "disabled": box("btn_disabled")}
