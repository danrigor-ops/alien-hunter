class_name Mood
## Night lighting to match the concept (v0.59): floor tiles and prop bodies are dimmed (not the
## hunter, aliens or telegraphs, so attacks stay easy to read), every glowing prop casts coloured
## light on the ground (PointLight2D), the hunter carries a faint light, wet floors get puddles that
## catch the neon, and a vignette darkens the screen edges. Puddle shimmer stops with Fewer Flashes.

const NIGHT := Color(0.58, 0.6, 0.78)
static var _light_tex: Texture2D
static var _ground_mat: ShaderMaterial

## Wet street material for the floor layers (v0.70): soft wet patches break the tile repeat.
static func ground_material() -> ShaderMaterial:
	if _ground_mat == null:
		_ground_mat = ShaderMaterial.new()
		_ground_mat.shader = load("res://shaders/wet_ground.gdshader")
	var g = Engine.get_main_loop().root.get_node_or_null(^"/root/Game")
	var calm: bool = g != null and bool(g.options.get("reduceFlash", false))
	_ground_mat.set_shader_parameter("sheen", 0.0 if calm else 1.0)
	return _ground_mat
static var _vignette: Texture2D

static func light_tex() -> Texture2D:
	if _light_tex == null:
		var g := Gradient.new()
		g.set_color(0, Color(1, 1, 1, 1))
		g.set_color(1, Color(1, 1, 1, 0))
		g.add_point(0.45, Color(1, 1, 1, 0.35))
		var t := GradientTexture2D.new()
		t.gradient = g
		t.fill = GradientTexture2D.FILL_RADIAL
		t.fill_from = Vector2(0.5, 0.5)
		t.fill_to = Vector2(1.0, 0.5)
		t.width = 128
		t.height = 128
		_light_tex = t
	return _light_tex

## Adds the vignette and the hunter's light to a scene that owns a TileWorld.
static func attach(scene: Node, follow: Node2D = null) -> void:
	if follow:
		var l := light(Color("#9fdcff"), 1.6, 0.55)
		follow.add_child(l)
	var v := CanvasLayer.new()
	v.layer = 4
	var tr := TextureRect.new()
	tr.texture = vignette()
	tr.size = Vector2(UI.W, UI.H)
	tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tr.stretch_mode = TextureRect.STRETCH_SCALE
	v.add_child(tr)
	scene.add_child(v)

static func vignette() -> Texture2D:
	if _vignette == null:
		var g := Gradient.new()
		g.set_color(0, Color(0, 0, 0.03, 0.0))
		g.set_color(1, Color(0, 0, 0.03, 0.6))
		g.add_point(0.6, Color(0, 0, 0.03, 0.0))
		var t := GradientTexture2D.new()
		t.gradient = g
		t.fill = GradientTexture2D.FILL_RADIAL
		t.fill_from = Vector2(0.5, 0.5)
		t.fill_to = Vector2(1.05, 0.5)
		t.width = 192
		t.height = 108
		_vignette = t
	return _vignette

static func light(color: Color, scale := 1.5, energy := 0.9) -> PointLight2D:
	var l := PointLight2D.new()
	l.texture = light_tex()
	l.color = color
	l.energy = energy
	l.texture_scale = scale
	l.blend_mode = Light2D.BLEND_MODE_ADD
	return l

## Puddles on open floor, placed from the map seed so a map always looks the same. Each catches
## the colour of the nearest glowing prop.
static func puddles(world: TileWorld, parent: Node2D, glows: Array) -> Array[Node]:
	var out: Array[Node] = []
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(str(world.map.get("id", "")) + "%dx%d" % [world.w, world.h])
	var n := int(world.w * world.h / 90.0)
	for i in n:
		var c := Vector2i(rng.randi_range(1, world.w - 2), rng.randi_range(1, world.h - 2))
		if world.solid.has(c) or world.solid.has(c + Vector2i(1, 0)):
			continue
		var p := Vector2(c) * TileWorld.TILE + Vector2(TileWorld.TILE, TileWorld.TILE * 0.5)
		var col := Color("#3a6cff")
		var best := INF
		for g in glows:
			var d: float = (g[0] as Vector2).distance_to(p)
			if d < best and d < 220:
				best = d
				col = g[1]
		var pd := Puddle.new()
		pd.position = p
		pd.tint = col
		pd.size = Vector2(rng.randf_range(14, 30), rng.randf_range(5, 9))
		pd.phase = rng.randf() * TAU
		parent.add_child(pd)
		out.append(pd)
	return out


class Puddle extends Node2D:
	var tint := Color.WHITE
	var size := Vector2(20, 6)
	var phase := 0.0

	func _ready() -> void:
		set_process(not bool(Game.options.get("reduceFlash", false)))

	func _process(_dt: float) -> void:
		queue_redraw()

	func _draw() -> void:
		var t := Time.get_ticks_msec() / 1000.0 + phase
		var pts := PackedVector2Array()
		for k in 16:
			var a := k * TAU / 16.0
			pts.append(Vector2(cos(a) * size.x * 0.5, sin(a) * size.y * 0.5))
		draw_colored_polygon(pts, Color(0.02, 0.03, 0.08, 0.55))
		var s := 0.5 + 0.5 * sin(t * 1.3)
		draw_line(Vector2(-size.x * 0.3, -1), Vector2(size.x * (0.05 + 0.2 * s), -1), Color(tint, 0.55), 1.0)
		draw_line(Vector2(-size.x * 0.15, 1), Vector2(size.x * 0.25, 1), Color(tint, 0.3), 1.0)
		if fmod(t * 0.7, 3.0) < 0.6:
			var r := fmod(t * 0.7, 3.0) / 0.6
			draw_arc(Vector2.ZERO, r * size.y * 1.4, 0, TAU, 14, Color(0.7, 0.8, 1, 0.35 * (1 - r)), 1.0)


## Neon reflected in the wet ground below a light (v0.70): a column of broken horizontal streaks
## that fades with distance and shimmers. Drawn on the ground layer, under characters.
class Reflection extends Node2D:
	var tint := Color.WHITE
	var length := 40.0
	var width := 10.0
	var phase := 0.0

	func _ready() -> void:
		set_process(not bool(Game.options.get("reduceFlash", false)))

	func _process(_dt: float) -> void:
		queue_redraw()

	func _draw() -> void:
		var t := Time.get_ticks_msec() / 1000.0 + phase
		var rows := int(length / 2.0)
		for i in rows:
			var k := float(i) / float(rows)
			var y := i * 2.0
			var a := pow(1.0 - k, 1.6) * 0.24
			var wob := sin(t * 2.1 + i * 0.6) * 1.4 * (0.3 + k)
			var hw := width * (0.55 + 0.45 * (1.0 - k)) * (0.8 + 0.2 * sin(t * 1.3 + i * 1.1))
			draw_rect(Rect2(-hw + wob, y, hw * 2.0, 2.0), Color(tint, a))
			# A brighter glint line now and then, drifting down the column.
			if fmod(i * 0.37 + t * 0.8, 1.0) < 0.12:
				draw_line(Vector2(-hw * 0.6 + wob, y), Vector2(hw * 0.6 + wob, y), Color(tint, a * 1.8), 1.0)
