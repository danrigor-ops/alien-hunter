class_name NeonPanel
extends Control
## Dark translucent panel with a neon border and corner ticks.

var border := Pal.CYAN
var fill_alpha := 0.92

func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_STOP

func _draw() -> void:
	var r := Rect2(Vector2.ZERO, size)
	if UIKit.has("panel"):
		# SpriteCook kit panel; fill_alpha fades the whole panel a little for see-through HUD boxes.
		self_modulate.a = clampf(fill_alpha + 0.08, 0.0, 1.0)
		UIKit.draw_panel(self, r, border)
		return
	draw_rect(r, Color(Pal.INK, fill_alpha))
	draw_rect(Rect2(1, 1, size.x - 2, size.y - 2), Color(border, 0.55), false, 2.0)
	var c := 10.0
	for corner in [Vector2(0, 0), Vector2(size.x, 0), Vector2(0, size.y), Vector2(size.x, size.y)]:
		var sx := -1.0 if corner.x > 0 else 1.0
		var sy := -1.0 if corner.y > 0 else 1.0
		draw_rect(Rect2(corner.x + (0.0 if sx > 0 else -c), corner.y + (0.0 if sy > 0 else -3.0), c, 3), border)
		draw_rect(Rect2(corner.x + (0.0 if sx > 0 else -3.0), corner.y + (0.0 if sy > 0 else -c), 3, c), border)
