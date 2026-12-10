class_name TeleDraw
extends Node2D
## Ground telegraphs: a list of shapes an alien rebuilds every step, drawn under the entities.

var cmds: Array = []
## Line widths and fill strength grow with the alien so warnings stay readable when the camera pulls back.
var width_mul := 1.0
var fill_mul := 1.0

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
			"slice": FX.slice(self, c[1], c[2], c[3], c[4], Color(c[5], minf(0.6, c[5].a * fill_mul)))
			"slice_outline": FX.slice_outline(self, c[1], c[2], c[3], c[4], c[5], (c[6] if c.size() > 6 else 1.0) * width_mul)
			"poly": draw_colored_polygon(c[1], Color(c[2], minf(0.6, c[2].a * fill_mul)))
			"polyline": draw_polyline(c[1], c[2], c[3] * width_mul)
			"ellipse": FX.ellipse(self, c[1], c[2], c[3], c[4], (c[5] if c.size() > 5 else 1.0) * (1.0 if (c.size() > 6 and c[6]) else width_mul), c[6] if c.size() > 6 else false)
			"line": draw_line(c[1], c[2], c[3], (c[4] if c.size() > 4 else 1.0) * width_mul)
			"arc": draw_arc(c[1], c[2], c[3], c[4], 24, c[5], (c[6] if c.size() > 6 else 1.0) * width_mul)
