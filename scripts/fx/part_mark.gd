class_name PartMark
extends Node2D
## Shows damage on one alien part (v0.71). Sits on the part's hurtbox, so it follows the rig.
## When the part is struck it lights up (a bright ring and glow for a moment), and glowing cracks
## spread across it as it loses durability: none while intact, more and longer as it nears breaking.

const HIT_MS := 260.0
var radius := 10.0
var tint := Color.WHITE
## 0 = undamaged, 1 = about to break.
var damage := 0.0
var _hit_ms := 0.0
var _cracks: Array = []  # each: Array of Vector2 points (unit space, scaled by radius)

func _init(r: float, col: Color, seed_val: int) -> void:
	radius = r
	tint = col
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_val
	for i in 6:
		var pts := [Vector2(rng.randf_range(-0.15, 0.15), rng.randf_range(-0.15, 0.15))]
		var ang := TAU * i / 6.0 + rng.randf_range(-0.4, 0.4)
		var p: Vector2 = pts[0]
		for s in 4:
			ang += rng.randf_range(-0.7, 0.7)
			p += Vector2(cos(ang), sin(ang)) * rng.randf_range(0.18, 0.3)
			pts.append(p)
		_cracks.append(pts)
	z_index = 2
	set_process(false)

func hit(new_damage: float) -> void:
	damage = clampf(new_damage, 0.0, 1.0)
	_hit_ms = HIT_MS
	set_process(true)
	queue_redraw()

func _process(dt: float) -> void:
	_hit_ms -= dt * 1000.0
	if _hit_ms <= 0:
		_hit_ms = 0
		set_process(false)
	queue_redraw()

func _draw() -> void:
	# Cracks: one per sixth of durability lost, growing in length as damage rises.
	var n := int(ceil(damage * 6.0 - 0.6))
	for i in mini(n, _cracks.size()):
		var pts: Array = _cracks[i]
		var seg := int(clampf(damage * 6.0 - i, 1.0, 4.0))
		var line := PackedVector2Array()
		for j in seg + 1:
			line.append((pts[j] as Vector2) * radius)
		draw_polyline(line, Color(0.02, 0.02, 0.05, 0.9), 2.4)
		draw_polyline(line, Color(tint.lerp(Color.WHITE, 0.35), 1.0), 1.1)
	if _hit_ms > 0:
		var k := _hit_ms / HIT_MS
		draw_circle(Vector2.ZERO, radius * (1.05 - 0.15 * k), Color(tint, 0.22 * k))
		draw_arc(Vector2.ZERO, radius * (1.15 - 0.15 * k), 0, TAU, 28, Color(tint.lerp(Color.WHITE, 0.5), 0.95 * k), 1.2)
