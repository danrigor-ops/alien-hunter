@tool
class_name Hurtbox
extends Node2D
## A hittable region of an alien: a part, a weak zone or the body. A circle in the alien's
## local space (facing right, origin at the feet). Placed from the alien data; when final art
## arrives these can be dragged onto the drawing in an alien scene.

@export var region_id := "body"
@export var radius := 10.0
@export var color := Color(1, 0.69, 0.23, 0.9)
var show_debug := false

func _draw() -> void:
	if Engine.is_editor_hint() or show_debug:
		draw_arc(Vector2.ZERO, radius, 0, TAU, 24, color, 1.0)

func set_debug(on: bool) -> void:
	if show_debug != on:
		show_debug = on
		queue_redraw()
