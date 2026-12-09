class_name TeleDraw
extends Node2D
## Ground telegraphs: a list of shapes an alien rebuilds every step, drawn under the entities.

var cmds: Array = []

func clear() -> TeleDraw:
	cmds.clear()
	queue_redraw()
	return self

func add(c: Array) -> TeleDraw:
	cmds.append(c)
	queue_redraw()
	return self

func _draw() -> void:
	for c in cmds:
		match c[0]:
			"slice": FX.slice(self, c[1], c[2], c[3], c[4], c[5])
			"slice_outline": FX.slice_outline(self, c[1], c[2], c[3], c[4], c[5], c[6] if c.size() > 6 else 1.0)
			"poly": draw_colored_polygon(c[1], c[2])
			"polyline": draw_polyline(c[1], c[2], c[3])
			"ellipse": FX.ellipse(self, c[1], c[2], c[3], c[4], c[5] if c.size() > 5 else 1.0, c[6] if c.size() > 6 else false)
			"line": draw_line(c[1], c[2], c[3], c[4] if c.size() > 4 else 1.0)
			"arc": draw_arc(c[1], c[2], c[3], c[4], 24, c[5], c[6] if c.size() > 6 else 1.0)
