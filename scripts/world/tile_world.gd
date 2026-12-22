class_name TileWorld
extends Node2D
## A map from the content data: a TileMapLayer with collision on solid tiles, props with
## their own bodies and glows, and an A* grid that aliens use to path around walls.

const TILE := 16
var map: Dictionary
var w := 0
var h := 0
var solid := {}
var layer: TileMapLayer
var astar := AStarGrid2D.new()
## Tiles from each open cell to the nearest blocked one (Chebyshev; 1 = touching a wall).
var clear_dist := {}
## AStarGrid2D per clearance radius (in tiles), built on demand for big aliens.
var _sized := {}
## Props that block (for the nav grid), in pixels.
var blockers: Array[Rect2] = []
## Entities y-sort here.
var entities: Node2D
var ground_fx: Node2D
var props_by_id := {}
## Nodes that belong to the current map (props, walls), freed when another map loads.
var _map_nodes: Array[Node] = []
## [position, colour] of each glowing prop, for puddle reflections.
var _glows: Array = []
## Painted SpriteCook dual-grid ground drawn over the code tiles (maps with a "skin").
var skin_layer: TileMapLayer
## Isometric view: floor height per cell in screen px (sunken plaza < 0, raised walkway > 0),
## and stair ramps as [Rect2 px, side the ramp starts from, top height].
var heights := {}
var _ramps: Array = []

static var _tileset: TileSet
static var _skin_sets := {}
## SpriteCook dual-grid 15-piece lookup: mask (TL=1, TR=2, BL=4, BR=8) to atlas frame.
const FRAME_BY_MASK := [12, 15, 8, 9, 0, 11, 14, 7, 13, 4, 1, 10, 3, 2, 5, 6]

## A 4x4 dual-grid atlas from res://art/world/<key>.png, as a TileSet without collision.
static func skin_tileset(key: String) -> TileSet:
	if _skin_sets.has(key):
		return _skin_sets[key]
	var path := "res://art/world/%s.png" % key
	if not ResourceLoader.exists(path):
		return null
	var ts := TileSet.new()
	ts.tile_size = Vector2i(TILE, TILE)
	var src := TileSetAtlasSource.new()
	src.texture = load(path)
	src.texture_region_size = Vector2i(TILE, TILE)
	ts.add_source(src, 0)
	for i in 16:
		src.create_tile(Vector2i(i % 4, i / 4))
	# Mirrored copies of the plain interior and base tiles, so big open areas don't show a grid.
	for f in [6, 12]:
		var c := Vector2i(f % 4, f / 4)
		src.create_alternative_tile(c, 1)
		src.get_tile_data(c, 1).flip_h = true
	_skin_sets[key] = ts
	return ts

static func tileset() -> TileSet:
	if _tileset:
		return _tileset
	var ts := TileSet.new()
	ts.tile_size = Vector2i(TILE, TILE)
	ts.add_physics_layer()
	ts.set_physics_layer_collision_layer(0, 1)
	ts.set_physics_layer_collision_mask(0, 0)
	var src := TileSetAtlasSource.new()
	src.texture = Art.tex("tiles")
	src.texture_region_size = Vector2i(TILE, TILE)
	ts.add_source(src, 0)
	var solids: Array = Content.maps["SOLID_TILES"]
	var count := int(src.texture.get_width() / TILE)
	for i in count:
		src.create_tile(Vector2i(i, 0))
		if solids.has(float(i)) or solids.has(i):
			var td := src.get_tile_data(Vector2i(i, 0), 0)
			td.add_collision_polygon(0)
			var hh := TILE / 2.0
			td.set_collision_polygon_points(0, 0, PackedVector2Array([Vector2(-hh, -hh), Vector2(hh, -hh), Vector2(hh, hh), Vector2(-hh, hh)]))
	_tileset = ts
	return ts

## Builds the map. Calling it again swaps in another area: tiles, props and nav are rebuilt, while
## the entity and ground-fx layers (and the hunter and aliens in them) stay.
func build(m: Dictionary) -> void:
	map = m
	w = int(m["w"])
	h = int(m["h"])
	if layer != null:
		_clear_map()
		_fill(m)
		return
	layer = TileMapLayer.new()
	layer.tile_set = tileset()
	layer.z_index = -10
	layer.modulate = Mood.NIGHT
	layer.material = Mood.ground_material()
	add_child(layer)
	ground_fx = Node2D.new()
	ground_fx.name = "GroundFx"
	ground_fx.z_index = -5
	add_child(ground_fx)
	entities = Node2D.new()
	entities.name = "Entities"
	entities.y_sort_enabled = true
	add_child(entities)
	_fill(m)

func _clear_map() -> void:
	layer.clear()
	if skin_layer != null:
		skin_layer.clear()
	for n in _map_nodes:
		if is_instance_valid(n):
			n.queue_free()
	_map_nodes.clear()
	props_by_id = {}
	blockers.clear()
	solid = {}
	astar = AStarGrid2D.new()

func _fill(m: Dictionary) -> void:
	var solids := {}
	for s in Content.maps["SOLID_TILES"]:
		solids[int(s)] = true
	for y in h:
		var row: Array = m["tiles"][y]
		for x in w:
			var t := int(row[x])
			layer.set_cell(Vector2i(x, y), 0, Vector2i(t, 0))
			if solids.has(t):
				solid[Vector2i(x, y)] = true
	_apply_skin(m)
	_build_heights(m)
	_glows = []
	for p in m.get("props", []):
		_add_prop(p)
	_build_nav()
	_neon_wall_reflections(m)
	_map_nodes.append_array(Mood.puddles(self, ground_fx, _glows))

## Neon wall faces reflect in the wet floor in front of them (every other cell, so big maps stay light).
func _neon_wall_reflections(m: Dictionary) -> void:
	var neon := int(Content.maps["T"]["WALL_FACE_NEON"])
	var cols := [Color("#ff4fd8"), Color("#ffb347"), Color("#4fe3ff")]
	for y in h - 1:
		for x in w:
			if int(m["tiles"][y][x]) != neon or solid.has(Vector2i(x, y + 1)) or (x + y) % 2 == 1:
				continue
			var p := Vector2(x * TILE + TILE / 2.0, (y + 1) * TILE + 1)
			_add_reflection(p, cols[(x * 7 + y) % cols.size()], 26.0, 6.0)

func _add_reflection(p: Vector2, col: Color, length: float, width: float) -> void:
	var r := Mood.Reflection.new()
	r.position = p
	r.tint = col
	r.length = length
	r.width = width
	r.phase = fmod(p.x * 0.37 + p.y * 0.11, TAU)
	ground_fx.add_child(r)
	_map_nodes.append(r)

## Dual-grid render: the rendered tile at (x, y) sits between logical cells (x-1..x, y-1..y), so the
## skin layer is shifted half a tile up-left and is one tile wider and taller than the map. Cells whose
## tile id is in skin.fill are the raised surface; the rest show the atlas base (frame 12).
func _apply_skin(m: Dictionary) -> void:
	var sk: Dictionary = m.get("skin", {})
	var ts: TileSet = skin_tileset(sk.get("atlas", "")) if not sk.is_empty() else null
	layer.self_modulate.a = 0.0 if ts != null else 1.0
	if ts == null:
		return
	if skin_layer == null:
		skin_layer = TileMapLayer.new()
		skin_layer.name = "Skin"
		skin_layer.z_index = -9
		skin_layer.position = Vector2(-TILE / 2.0, -TILE / 2.0)
		skin_layer.modulate = Mood.NIGHT.lightened(0.12)
		skin_layer.material = Mood.ground_material()
		add_child(skin_layer)
		move_child(skin_layer, layer.get_index() + 1)
	skin_layer.tile_set = ts
	var fill := {}
	for t in sk.get("fill", []):
		fill[int(t)] = true
	var filled := func(x: int, y: int) -> bool:
		if x < 0 or y < 0 or x >= w or y >= h:
			return false
		return fill.has(int(m["tiles"][y][x]))
	for y in h + 1:
		for x in w + 1:
			var mask := 0
			if filled.call(x - 1, y - 1): mask |= 1
			if filled.call(x, y - 1): mask |= 2
			if filled.call(x - 1, y): mask |= 4
			if filled.call(x, y): mask |= 8
			var f: int = FRAME_BY_MASK[mask]
			var alt := 0
			if f == 6 or f == 12:
				alt = int(absf(sin(x * 12.9898 + y * 78.233) * 43758.5453)) % 2
			skin_layer.set_cell(Vector2i(x, y), 0, Vector2i(f % 4, f / 4), alt)

## Isometric view: every solid cell becomes a raised block in the entity layer. Back edges (north,
## west) are tall buildings; front edges (south, east) are low railings so they don't hide the hunter.
func iso_blocks() -> void:
	for c in solid:
		var cell: Vector2i = c
		# Walls behind a building's footprint are hidden by it (and would cover its front if drawn).
		var cr := Rect2(cell.x * TILE, cell.y * TILE, TILE, TILE)
		var under := false
		for b in blockers:
			if b.size.x >= 40 and b.grow(-2).intersects(cr):
				under = true
				break
		if under:
			continue
		var b := IsoBlock.new()
		b.transform = Transform2D(Iso.UPRIGHT.x, Iso.UPRIGHT.y, Vector2(cell.x * TILE + TILE / 2.0, cell.y * TILE + TILE / 2.0))
		var tid := int(map["tiles"][cell.y][cell.x])
		if tid == int(Content.maps["T"]["VOID"]):
			b.free()
			continue  # a pit: the floor layer shows it
		var front := cell.y >= h - 2 or cell.x >= w - 2
		b.height = 10.0 if front else (18.0 if tid == int(Content.maps["T"]["CRATE"]) else 44.0)
		b.face_s = not solid.has(cell + Vector2i(0, 1))
		b.face_e = not solid.has(cell + Vector2i(1, 0))
		if front:
			b.top = Color("#232a4a")
			b.strip = 0.0
		elif b.face_s or b.face_e:
			b.strip = 0.72 if (cell.x + cell.y) % 6 < 4 else 0.0
			b.strip_col = Pal.CYAN if (cell.x / 6) % 2 == 0 else Pal.MAGENTA
		entities.add_child(b)
		_map_nodes.append(b)
	# Sunken areas: cells listed in skin.sunken sit lower; the floor around them shows a drop face.
	var low := {}
	for t in map.get("skin", {}).get("sunken", []):
		low[int(t)] = true
	if not low.is_empty():
		var is_low := func(c: Vector2i) -> bool:
			return c.x >= 0 and c.y >= 0 and c.x < w and c.y < h and low.has(int(map["tiles"][c.y][c.x]))
		for y in h:
			for x in w:
				var c := Vector2i(x, y)
				if is_low.call(c) or solid.has(c):
					continue
				var edges := []
				if is_low.call(c + Vector2i(0, 1)): edges.append("s")
				if is_low.call(c + Vector2i(1, 0)): edges.append("e")
				if edges.is_empty():
					continue
				var st := IsoBlock.Step.new()
				st.edges = edges
				st.transform = Transform2D(Iso.UPRIGHT.x, Iso.UPRIGHT.y, Vector2(x * TILE + TILE / 2.0, y * TILE + TILE / 2.0))
				ground_fx.add_child(st)
				_map_nodes.append(st)
	# Raised walkways: one block per cell, topped with floor diamonds.
	var ftex: Texture2D = load("res://art/world/iso_floor.png") if ResourceLoader.exists("res://art/world/iso_floor.png") else null
	for c in heights:
		var cell: Vector2i = c
		var hh := float(heights[c])
		if hh <= 0.0:
			continue
		var b := IsoBlock.new()
		b.transform = Transform2D(Iso.UPRIGHT.x, Iso.UPRIGHT.y, Vector2(cell.x * TILE + TILE / 2.0, cell.y * TILE + TILE / 2.0))
		b.height = hh
		b.face_s = float(heights.get(cell + Vector2i(0, 1), 0.0)) < hh
		b.face_e = float(heights.get(cell + Vector2i(1, 0), 0.0)) < hh
		b.top_tex = ftex
		b.top_idx = (cell.x * 7 + cell.y * 3) % 15
		b.trim = Pal.AMBER
		b.side_s = Color("#2a2f4a")
		b.side_e = Color("#1c2036")
		b.strip = 0.5
		b.strip_col = Pal.AMBER
		entities.add_child(b)
		_map_nodes.append(b)
	for n in entities.get_children():
		if n is IsoBlock or not (n is Node2D) or n.has_node("Upright") or n is CharacterBody2D:
			continue
		Iso.stand_up(n)
	for n in ground_fx.get_children():
		if n.has_meta("iso_floor") and not n.has_node("Upright"):
			var up := Iso.stand_up(n)
			up.position = Iso.UPRIGHT.basis_xform(Vector2(0, -height_at(n.position)))

func _build_heights(m: Dictionary) -> void:
	heights = {}
	_ramps = []
	for t in m.get("skin", {}).get("sunken", []):
		for y in h:
			for x in w:
				if int(m["tiles"][y][x]) == int(t):
					heights[Vector2i(x, y)] = -12.0
	for e in m.get("elev", []):
		var r: Array = e["rect"]
		var top := float(e["h"])
		for y in range(int(r[1]), int(r[1]) + int(r[3])):
			for x in range(int(r[0]), int(r[0]) + int(r[2])):
				heights[Vector2i(x, y)] = top
		var pr := Rect2(float(r[0]) * TILE, float(r[1]) * TILE, float(r[2]) * TILE, float(r[3]) * TILE)
		var st: Dictionary = e.get("stairs", {})
		var sr := Rect2()
		if not st.is_empty():
			var a: Array = st["rect"]
			sr = Rect2(float(a[0]) * TILE, float(a[1]) * TILE, float(a[2]) * TILE, float(a[3]) * TILE)
			_ramps.append([sr, st["from"], top])
		# The platform's open edges block movement except where the stairs meet it.
		var segs := [
			[pr.position, Vector2(pr.end.x, pr.position.y)], [Vector2(pr.position.x, pr.end.y), pr.end],
			[pr.position, Vector2(pr.position.x, pr.end.y)], [Vector2(pr.end.x, pr.position.y), pr.end]]
		for sg in segs:
			_edge_walls(sg[0], sg[1], sr)
		if not st.is_empty():
			if st["from"] in ["w", "e"]:
				_edge_walls(sr.position, Vector2(sr.end.x, sr.position.y), Rect2())
				_edge_walls(Vector2(sr.position.x, sr.end.y), sr.end, Rect2())
			else:
				_edge_walls(sr.position, Vector2(sr.position.x, sr.end.y), Rect2())
				_edge_walls(Vector2(sr.end.x, sr.position.y), sr.end, Rect2())

## A thin wall along a+b (axis aligned), leaving out the part that touches gap.
func _edge_walls(a: Vector2, b: Vector2, gap: Rect2) -> void:
	var pieces := [[a, b]]
	if gap.size != Vector2.ZERO:
		if is_equal_approx(a.x, b.x) and a.x >= gap.position.x - 0.5 and a.x <= gap.end.x + 0.5:
			pieces = [[a, Vector2(a.x, maxf(a.y, gap.position.y))], [Vector2(a.x, minf(b.y, gap.end.y)), b]]
		elif is_equal_approx(a.y, b.y) and a.y >= gap.position.y - 0.5 and a.y <= gap.end.y + 0.5:
			pieces = [[a, Vector2(maxf(a.x, gap.position.x), a.y)], [Vector2(minf(b.x, gap.end.x), a.y), b]]
	for pc in pieces:
		var r := Rect2(pc[0], Vector2.ZERO).expand(pc[1]).grow(1.5)
		if r.size.x < 3.5 and r.size.y < 3.5:
			continue
		var body := StaticBody2D.new()
		body.collision_layer = 1
		body.collision_mask = 0
		var cs := CollisionShape2D.new()
		var rs := RectangleShape2D.new()
		rs.size = r.size
		cs.shape = rs
		cs.position = r.get_center()
		body.add_child(cs)
		add_child(body)
		_map_nodes.append(body)

## Height of the floor under a point (isometric view), in screen px.
func height_at(p: Vector2) -> float:
	for rp in _ramps:
		var r: Rect2 = rp[0]
		if r.has_point(p):
			var k := 0.0
			match rp[1]:
				"w": k = (p.x - r.position.x) / r.size.x
				"e": k = (r.end.x - p.x) / r.size.x
				"n": k = (p.y - r.position.y) / r.size.y
				_: k = (r.end.y - p.y) / r.size.y
			return float(rp[2]) * clampf(k, 0.0, 1.0)
	return float(heights.get(cell_of(p), 0.0))

## Isometric floor from SpriteCook diamonds (art/world/iso_floor.png), lowered or raised by height.
func iso_floor() -> void:
	if not ResourceLoader.exists("res://art/world/iso_floor.png"):
		return
	if skin_layer != null:
		skin_layer.visible = false
	var f := IsoBlock.Floor.new()
	f.tex = load("res://art/world/iso_floor.png")
	f.transform = Iso.UPRIGHT
	f.z_index = -8
	for y in h:
		for x in w:
			var c := Vector2i(x, y)
			if solid.has(c) or float(heights.get(c, 0.0)) > 0.0:
				continue
			var hh := float(heights.get(c, 0.0))
			var n := absf(sin(x * 12.9898 + y * 78.233) * 43758.5453)
			f.cells.append([Iso.to_screen(Vector2(x * TILE + TILE / 2.0, y * TILE + TILE / 2.0)) + Vector2(0, -hh), int(n) % 15, hh < 0.0])
	add_child(f)
	move_child(f, layer.get_index() + 1)
	_map_nodes.append(f)

func _add_prop(p: Dictionary) -> void:
	var key: String = p["key"]
	var node := Node2D.new()
	node.position = Vector2(float(p["x"]), float(p["y"]))
	node.name = p.get("id", key)
	var t := Art.tex(key)
	if t == null and ResourceLoader.exists("res://art/world/%s.png" % key):
		t = load("res://art/world/%s.png" % key)
	if t:
		var s := Sprite2D.new()
		s.texture = t
		s.centered = false
		var anc: Array = p.get("anchor", [0.5, 1.0])
		s.offset = Vector2(-t.get_width() * float(anc[0]), -t.get_height() * float(anc[1]))
		s.modulate = Mood.NIGHT.lightened(float(p.get("light", 0.15)))
		s.flip_h = p.get("flip", false)
		if p.has("scale"):
			s.scale = Vector2.ONE * float(p["scale"])
		node.add_child(s)
	var th := (t.get_height() * float(p.get("scale", 1.0))) if t else 16.0
	if p.get("ground", false):
		# A decal painted on the floor (drawn on the ground layer, never over characters).
		node.set_meta("iso_floor", true)
	if p.has("glow"):
		var g := Art.glow_sprite(Color(p["glow"]), 1.4 if th < 80 else 2.6, 0.35)
		g.position = Vector2(0, -th * 0.6)
		g.z_index = 1
		node.add_child(g)
		# Coloured light spill on the ground around it (Mood).
		var lt := Mood.light(Color(p["glow"]), 2.6, 1.25)
		lt.position = Vector2(0, -4)
		node.add_child(lt)
		_glows.append([node.position, Color(p["glow"])])
		if not p.get("ground", false):
			_add_reflection(node.position + Vector2(0, 2), Color(p["glow"]), clampf(th * 0.8, 24.0, 90.0), clampf(th * 0.12, 5.0, 14.0))
	if p.has("label"):
		var l := UI.label(p["label"], 8, Color(p.get("glow", "#ffffff")), true)
		l.position = Vector2(-60, -(t.get_height() if t else 16) * 0.5 - 6)
		l.size = Vector2(120, 10)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.scale = Vector2(0.5, 0.5)
		l.position.x = -30
		node.add_child(l)
	if p.has("foot"):
		# A building: a square footprint whose front (south-east) corner is the node position.
		var fs := float(p["foot"])
		var fb := StaticBody2D.new()
		fb.collision_layer = 1
		fb.collision_mask = 0
		var fcs := CollisionShape2D.new()
		var frs := RectangleShape2D.new()
		frs.size = Vector2(fs, fs)
		fcs.shape = frs
		fcs.position = Vector2(-fs / 2.0, -fs / 2.0)
		fb.add_child(fcs)
		node.add_child(fb)
		blockers.append(Rect2(node.position.x - fs, node.position.y - fs, fs, fs))
		# Sort by the footprint's nearest front point, so anyone in front of either face draws over it.
		node.set_meta("iso_bias", -int(fs / 2.0) - 1)
	if p.has("body"):
		var bw := float(p["body"]["w"])
		var bh := float(p["body"]["h"])
		var body := StaticBody2D.new()
		body.collision_layer = 1
		body.collision_mask = 0
		var cs := CollisionShape2D.new()
		var rs := RectangleShape2D.new()
		rs.size = Vector2(bw, bh)
		cs.shape = rs
		cs.position = Vector2(0, -bh / 2.0)
		body.add_child(cs)
		node.add_child(body)
		blockers.append(Rect2(node.position.x - bw / 2.0, node.position.y - bh, bw, bh))
	if p.get("ground", false):
		ground_fx.add_child(node)
	else:
		entities.add_child(node)
	_map_nodes.append(node)
	if p.has("id"):
		props_by_id[p["id"]] = node

func _build_nav() -> void:
	astar.region = Rect2i(0, 0, w, h)
	astar.cell_size = Vector2(TILE, TILE)
	astar.offset = Vector2(TILE / 2.0, TILE / 2.0)
	astar.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	astar.update()
	for c in solid:
		astar.set_point_solid(c, true)
	for r in blockers:
		for y in range(int(r.position.y / TILE), int(r.end.y / TILE) + 1):
			for x in range(int(r.position.x / TILE), int(r.end.x / TILE) + 1):
				if x >= 0 and y >= 0 and x < w and y < h:
					astar.set_point_solid(Vector2i(x, y), true)
	# Large aliens need a margin: cells beside a wall cost more so paths keep to open floor.
	for y in h:
		for x in w:
			var c := Vector2i(x, y)
			if astar.is_point_solid(c):
				continue
			for d in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
				var n: Vector2i = c + d
				if n.x < 0 or n.y < 0 or n.x >= w or n.y >= h or astar.is_point_solid(n):
					astar.set_point_weight_scale(c, 4.0)
					break
	_rebuild_clearance()

## Multi-source BFS from every blocked cell (and the map edge) so big bodies can plan wide paths.
func _rebuild_clearance() -> void:
	clear_dist.clear()
	_sized.clear()
	var q: Array[Vector2i] = []
	for y in h:
		for x in w:
			var c := Vector2i(x, y)
			if astar.is_point_solid(c):
				clear_dist[c] = 0
				q.append(c)
			elif x == 0 or y == 0 or x == w - 1 or y == h - 1:
				clear_dist[c] = 1
				q.append(c)
	var i := 0
	while i < q.size():
		var c: Vector2i = q[i]
		i += 1
		var nd: int = clear_dist[c] + 1
		for dy in [-1, 0, 1]:
			for dx in [-1, 0, 1]:
				var n := c + Vector2i(dx, dy)
				if n.x < 0 or n.y < 0 or n.x >= w or n.y >= h or clear_dist.has(n):
					continue
				clear_dist[n] = nd
				q.append(n)

func clearance_at(p: Vector2) -> int:
	var c := Vector2i(int(floor(p.x / TILE)), int(floor(p.y / TILE)))
	return int(clear_dist.get(c, 0))

func _grid_for(r: int) -> AStarGrid2D:
	if r <= 0:
		return astar
	if _sized.has(r):
		return _sized[r]
	var g := AStarGrid2D.new()
	g.region = astar.region
	g.cell_size = astar.cell_size
	g.offset = astar.offset
	g.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	g.update()
	for y in h:
		for x in w:
			var c := Vector2i(x, y)
			if int(clear_dist.get(c, 0)) <= r:
				g.set_point_solid(c, true)
			elif int(clear_dist.get(c, 0)) == r + 1:
				g.set_point_weight_scale(c, 3.0)
	_sized[r] = g
	return g

## Like line_clear, but for a body `r` tiles wide on each side of the line.
func line_clear_sized(a: Vector2, b: Vector2, r: int) -> bool:
	if r <= 0:
		return line_clear(a, b)
	var d := a.distance_to(b)
	var steps := int(d / (TILE * 0.5)) + 1
	for i in steps + 1:
		if clearance_at(a.lerp(b, float(i) / steps)) <= r:
			return false
	return true

## Path for a body of clearance `r` tiles (its centre point). Falls back to narrower bodies when the
## wide one cannot fit, so a target always has some way to move.
func path_sized(a: Vector2, b: Vector2, r: int) -> PackedVector2Array:
	var rr := r
	while rr > 0:
		var g := _grid_for(rr)
		var from := _nearest_open_in(g, cell_of(a), rr + 3)
		var to := _nearest_open_in(g, cell_of(b), rr + 3)
		if from.x >= 0 and to.x >= 0:
			var pth := g.get_point_path(from, to, false)
			if not pth.is_empty():
				return pth
		rr -= 1
	return path(a, b)

func _nearest_open_in(g: AStarGrid2D, c: Vector2i, reach: int) -> Vector2i:
	if not g.is_point_solid(c):
		return c
	for r in range(1, reach + 1):
		for dy in range(-r, r + 1):
			for dx in range(-r, r + 1):
				if absi(dx) != r and absi(dy) != r:
					continue
				var n := c + Vector2i(dx, dy)
				if n.x >= 0 and n.y >= 0 and n.x < w and n.y < h and not g.is_point_solid(n):
					return n
	return Vector2i(-1, -1)

## A solid block (a sealed door) that stays until this map is replaced or the node is freed.
func add_wall(r: Rect2) -> StaticBody2D:
	var body := StaticBody2D.new()
	body.collision_layer = 1
	body.collision_mask = 0
	var cs := CollisionShape2D.new()
	var rs := RectangleShape2D.new()
	rs.size = r.size
	cs.shape = rs
	cs.position = r.get_center()
	body.add_child(cs)
	add_child(body)
	_map_nodes.append(body)
	_set_rect_solid(r, true)
	_rebuild_clearance()
	return body

func remove_wall(body: StaticBody2D, r: Rect2) -> void:
	body.queue_free()
	_set_rect_solid(r, false)
	for c in solid:
		astar.set_point_solid(c, true)
	_rebuild_clearance()

func _set_rect_solid(r: Rect2, on: bool) -> void:
	for y in range(int(r.position.y / TILE), int(ceil(r.end.y / TILE))):
		for x in range(int(r.position.x / TILE), int(ceil(r.end.x / TILE))):
			if x >= 0 and y >= 0 and x < w and y < h:
				astar.set_point_solid(Vector2i(x, y), on)

func cell_of(p: Vector2) -> Vector2i:
	return Vector2i(clampi(int(p.x / TILE), 0, w - 1), clampi(int(p.y / TILE), 0, h - 1))

func is_solid_at(p: Vector2) -> bool:
	var c := Vector2i(int(floor(p.x / TILE)), int(floor(p.y / TILE)))
	if c.x < 0 or c.y < 0 or c.x >= w or c.y >= h:
		return true
	return astar.is_point_solid(c)

## True when a straight walk from a to b crosses no blocked cell (sampled every half tile).
func line_clear(a: Vector2, b: Vector2) -> bool:
	var d := a.distance_to(b)
	var steps := int(d / (TILE * 0.5)) + 1
	for i in steps + 1:
		if is_solid_at(a.lerp(b, float(i) / steps)):
			return false
	return true

## Waypoints in pixels from a to b around walls; empty when there is no way.
func path(a: Vector2, b: Vector2) -> PackedVector2Array:
	var from := _nearest_open(cell_of(a))
	var to := _nearest_open(cell_of(b))
	if from.x < 0 or to.x < 0:
		return PackedVector2Array()
	return astar.get_point_path(from, to, true)

func _nearest_open(c: Vector2i) -> Vector2i:
	if not astar.is_point_solid(c):
		return c
	for r in range(1, 4):
		for dy in range(-r, r + 1):
			for dx in range(-r, r + 1):
				var n := c + Vector2i(dx, dy)
				if n.x >= 0 and n.y >= 0 and n.x < w and n.y < h and not astar.is_point_solid(n):
					return n
	return Vector2i(-1, -1)

func pixel_size() -> Vector2:
	return Vector2(w * TILE, h * TILE)
