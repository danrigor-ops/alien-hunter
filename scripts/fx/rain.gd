class_name Rain
extends CanvasLayer
## Screen-space neon rain over the world, under the HUD.

var drops := []
var c: Control

func _ready() -> void:
	layer = 5
	c = Control.new()
	c.size = Vector2(UI.W, UI.H)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.draw.connect(_draw_rain)
	add_child(c)
	for i in 140:
		drops.append(Vector3(randf() * UI.W, randf() * UI.H, 0.5 + randf()))

func _process(dt: float) -> void:
	for i in drops.size():
		var d: Vector3 = drops[i]
		d.y += 520 * d.z * dt
		d.x -= 90 * d.z * dt
		if d.y > UI.H:
			d.y -= UI.H + 20
			d.x = randf() * (UI.W + 100)
		drops[i] = d
	c.queue_redraw()

func _draw_rain() -> void:
	for d in drops:
		c.draw_line(Vector2(d.x, d.y), Vector2(d.x + 3 * d.z, d.y - 12 * d.z), Color(0.55, 0.65, 1.0, 0.12 + 0.12 * d.z), 1)
