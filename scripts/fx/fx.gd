class_name FX
## Hit sparks, rings and damage numbers (port of entities/fx.ts).

## Pixel sparks flying out from a point.
class Burst extends Node2D:
	var parts := []
	var life := 0.0
	var color := Color.WHITE
	func _process(dt: float) -> void:
		life += dt
		for p in parts:
			p["pos"] += p["vel"] * dt
			p["vel"] *= 0.9
		queue_redraw()
		if life > 0.45:
			queue_free()
	func _draw() -> void:
		var a := clampf(1.0 - life / 0.45, 0.0, 1.0)
		for p in parts:
			draw_rect(Rect2(p["pos"] - Vector2(1, 1), Vector2(2, 2)), Color(color, a))

static func burst(parent: Node, at: Vector2, color: Color, count := 10, speed := 100.0) -> void:
	if parent == null:
		return
	var b := Burst.new()
	b.position = at
	b.color = color
	b.z_index = 50
	for i in count:
		var ang := randf() * TAU
		b.parts.append({"pos": Vector2.ZERO, "vel": Vector2(cos(ang), sin(ang)) * speed * (0.4 + randf() * 0.8)})
	parent.add_child(b)

## An expanding ellipse.
class Ring extends Node2D:
	var r := 20.0
	var ms := 400.0
	var t := 0.0
	var color := Color.WHITE
	func _process(dt: float) -> void:
		t += dt * 1000.0
		queue_redraw()
		if t >= ms:
			queue_free()
	func _draw() -> void:
		var k := t / ms
		var rr := r * (0.3 + 0.7 * k)
		FX.ellipse(self, Vector2.ZERO, rr, rr * 0.55, Color(color, 1.0 - k), 2.0)

static func ring(parent: Node, at: Vector2, color: Color, r := 20.0, ms := 400.0) -> void:
	if parent == null:
		return
	var n := Ring.new()
	n.position = at
	n.r = r
	n.ms = ms
	n.color = color
	n.z_index = 40
	parent.add_child(n)

static func damage_number(parent: Node, at: Vector2, value: int, color: Color, big := false) -> void:
	if parent == null or value <= 0:
		return
	var l := UI.label(str(value), 16 if big else 12, color, true, 4)
	var hs := Iso.host(parent, at)
	var held: bool = hs[0] != parent
	parent = hs[0]
	at = hs[1]
	l.position = at - Vector2(30, 10)
	l.size = Vector2(60, 16)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.scale = Vector2(0.5, 0.5)
	l.pivot_offset = Vector2(30, 8)
	l.z_index = 60
	parent.add_child(l)
	var tw := l.create_tween()
	tw.tween_property(l, "position:y", l.position.y - 18, 0.7).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_QUAD)
	tw.parallel().tween_property(l, "modulate:a", 0.0, 0.7).set_delay(0.3)
	tw.tween_callback((parent if held else l).queue_free)

static func float_text(parent: Node, at: Vector2, text: String, color: Color) -> void:
	var l := UI.label(text, 8, color, true, 4)
	var hs := Iso.host(parent, at)
	var held: bool = hs[0] != parent
	parent = hs[0]
	at = hs[1]
	l.position = at - Vector2(40, 6)
	l.size = Vector2(80, 10)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.scale = Vector2(0.5, 0.5)
	l.pivot_offset = Vector2(40, 5)
	l.z_index = 60
	parent.add_child(l)
	var tw := l.create_tween()
	tw.tween_property(l, "position:y", l.position.y - 14, 0.7)
	tw.parallel().tween_property(l, "modulate:a", 0.0, 0.7)
	tw.tween_callback((parent if held else l).queue_free)

## Ellipse outline helper for _draw.
static func ellipse(ci: CanvasItem, c: Vector2, rx: float, ry: float, color: Color, width := 1.0, filled := false, seg := 40) -> void:
	var pts := PackedVector2Array()
	for i in seg + 1:
		var a := TAU * i / seg
		pts.append(c + Vector2(cos(a) * rx, sin(a) * ry))
	if filled:
		pts.remove_at(pts.size() - 1)
		ci.draw_colored_polygon(pts, color)
	else:
		ci.draw_polyline(pts, color, width)

## Pie slice from angle a0 to a1 (radians), filled.
static func slice(ci: CanvasItem, c: Vector2, r: float, a0: float, a1: float, color: Color) -> void:
	if r <= 0.5:
		return
	var pts := PackedVector2Array([c])
	var n := 16
	for i in n + 1:
		var a := lerpf(a0, a1, float(i) / n)
		pts.append(c + Vector2(cos(a), sin(a)) * r)
	ci.draw_colored_polygon(pts, color)

static func slice_outline(ci: CanvasItem, c: Vector2, r: float, a0: float, a1: float, color: Color, width := 1.0) -> void:
	var pts := PackedVector2Array([c])
	var n := 16
	for i in n + 1:
		var a := lerpf(a0, a1, float(i) / n)
		pts.append(c + Vector2(cos(a), sin(a)) * r)
	pts.append(c)
	ci.draw_polyline(pts, color, width)
