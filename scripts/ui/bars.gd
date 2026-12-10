class_name Bars
## Health and stamina style bars drawn onto any CanvasItem.

static func draw_bar(ci: CanvasItem, x: float, y: float, w: float, h: float, frac: float, color: Color, back := Color("#1a1830"), ghost := -1.0) -> void:
	frac = clampf(frac, 0.0, 1.0)
	if h >= 6 and UIKit.has("bar_track"):
		ci.draw_style_box(UIKit.box("bar_track"), Rect2(x - 5, y - 5, w + 10, h + 10))
	else:
		ci.draw_rect(Rect2(x - 2, y - 2, w + 4, h + 4), Pal.OUTLINE)
	ci.draw_rect(Rect2(x, y, w, h), back)
	if ghost > frac:
		ci.draw_rect(Rect2(x, y, roundf(w * ghost), h), Color(1, 1, 1, 0.5))
	ci.draw_rect(Rect2(x, y, roundf(w * frac), h), color)
	ci.draw_rect(Rect2(x, y, roundf(w * frac), maxf(1, floorf(h / 4))), Color(1, 1, 1, 0.25))
