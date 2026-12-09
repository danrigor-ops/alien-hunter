class_name Art
## Texture lookup. Placeholder art lives in res://art/placeholder (baked from the Phaser build's
## code-drawn sprites by tools/bake-art.ts). Final art can override any key by dropping a PNG
## with the same name into res://art/final/.

static var _cache := {}

static func tex(key: String) -> Texture2D:
	if _cache.has(key):
		return _cache[key]
	var t: Texture2D = null
	for dir in ["res://art/final/", "res://art/placeholder/"]:
		var p: String = dir + key + ".png"
		if ResourceLoader.exists(p):
			t = load(p)
			break
	_cache[key] = t
	return t

static func has(key: String) -> bool:
	return tex(key) != null

static var _glow: Texture2D
## Soft radial light used for lamps, crest glow and auras (a smooth layer above the pixel art).
static func glow() -> Texture2D:
	if _glow == null:
		var g := Gradient.new()
		g.offsets = PackedFloat32Array([0.0, 0.25, 1.0])
		g.colors = PackedColorArray([Color(1, 1, 1, 1), Color(1, 1, 1, 0.45), Color(1, 1, 1, 0)])
		var gt := GradientTexture2D.new()
		gt.gradient = g
		gt.fill = GradientTexture2D.FILL_RADIAL
		gt.fill_from = Vector2(0.5, 0.5)
		gt.fill_to = Vector2(1.0, 0.5)
		gt.width = 64
		gt.height = 64
		_glow = gt
	return _glow

static var _add_mat: CanvasItemMaterial
static func additive() -> CanvasItemMaterial:
	if _add_mat == null:
		_add_mat = CanvasItemMaterial.new()
		_add_mat.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
	return _add_mat

static func glow_sprite(color: Color, scale := 1.0, alpha := 0.5) -> Sprite2D:
	var s := Sprite2D.new()
	s.texture = glow()
	s.material = additive()
	s.modulate = Color(color, alpha)
	s.scale = Vector2(scale, scale)
	s.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	return s

## The code-drawn hunter sheet for a gear look: 10 poses x 3 directions of 32x48.
static func hunter_sheet_key(looks: Dictionary) -> String:
	var key := "hunter-%s-%s-guild-guild-guild" % [looks.get("body", "jacket"), looks.get("head", "cyan")]
	return key if has(key) else "hunter-jacket-cyan-guild-guild-guild"

## Icon texture for any item.
static func icon(id: String) -> Texture2D:
	var def: Dictionary = Content.items.get(id, {})
	var key := "icon-%s" % id
	if def.get("kind") == "gear":
		key = "wpn-%s" % def.get("look") if def.get("slot") == "weapon" else "icon-gear-%s-%s" % [def.get("slot"), def.get("look")]
		if not has(key):
			for sl in ["body", "arms", "legs", "waist", "head"]:
				if has("icon-gear-%s-%s" % [sl, def.get("look")]):
					key = "icon-gear-%s-%s" % [sl, def.get("look")]
					break
	elif def.get("kind") == "augment":
		key = "icon-aug-%s" % def.get("category")
	return tex(key)

static func icon_rect(id: String, size := 32.0) -> TextureRect:
	var r := TextureRect.new()
	r.texture = icon(id)
	r.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.custom_minimum_size = Vector2(size, size)
	r.size = Vector2(size, size)
	r.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	return r
