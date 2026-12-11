class_name IsoBlock
extends Node2D
## One solid cell drawn as a raised block in the isometric view (code placeholder until
## SpriteCook building art). Drawn in screen pixels: this node carries Iso.UPRIGHT.

var height := 40.0
## Draw the south-west face (flat +y edge) and south-east face (flat +x edge) only where open.
var face_s := true
var face_e := true
var top := Color("#151a30")
var side_s := Color("#1d2346")
var side_e := Color("#12162c")
var trim := Pal.CYAN
## 0 = none, else a neon strip on the open faces at this fraction of the height.
var strip := 0.0
var strip_col := Pal.MAGENTA

func _draw() -> void:
	var N := Vector2(0, -8)
	var E := Vector2(16, 0)
	var S := Vector2(0, 8)
	var W := Vector2(-16, 0)
	var up := Vector2(0, -height)
	if face_s:
		draw_colored_polygon(PackedVector2Array([W, S, S + up, W + up]), side_s)
		if strip > 0.0:
			var k := Vector2(0, -height * strip)
			draw_line(W + k, S + k, Color(strip_col, 0.85), 1.5)
	if face_e:
		draw_colored_polygon(PackedVector2Array([S, E, E + up, S + up]), side_e)
		if strip > 0.0:
			var k := Vector2(0, -height * strip)
			draw_line(S + k, E + k, Color(strip_col, 0.6), 1.5)
	draw_colored_polygon(PackedVector2Array([N + up, E + up, S + up, W + up]), top)
	if face_s:
		draw_line(W + up, S + up, Color(trim, 0.8), 1.0)
	if face_e:
		draw_line(S + up, E + up, Color(trim, 0.55), 1.0)

## Drop faces where the floor steps down into a sunken area (e.g. the hub plaza), drawn on the
## ground layer. edge "s" = this cell's flat +y edge, "e" = its flat +x edge.
class Step extends Node2D:
	var depth := 12.0
	var edges: Array = []
	func _draw() -> void:
		var E := Vector2(16, 0)
		var S := Vector2(0, 8)
		var W := Vector2(-16, 0)
		var dn := Vector2(0, depth)
		for e in edges:
			var a: Vector2 = W if e == "s" else S
			var b: Vector2 = S if e == "s" else E
			draw_colored_polygon(PackedVector2Array([a, b, b + dn, a + dn]), Color("#262c52") if e == "s" else Color("#1a1f3c"))
			draw_line(a, b, Color(Pal.CYAN, 0.9), 1.0)
			draw_line(a + dn * 0.55, b + dn * 0.55, Color(Pal.MAGENTA, 0.5), 1.0)
