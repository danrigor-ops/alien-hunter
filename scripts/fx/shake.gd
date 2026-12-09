class_name Shake
## Screen shake shared by gameplay code; the scene camera reads it every frame.

static var amp := 0.0
static var left := 0.0
static var enabled := true

static func add(pixels: float, seconds: float) -> void:
	if not enabled:
		return
	amp = maxf(amp, pixels)
	left = maxf(left, seconds)

static func offset(dt: float) -> Vector2:
	if left <= 0:
		amp = 0
		return Vector2.ZERO
	left -= dt
	var a := amp * clampf(left / 0.2, 0.2, 1.0)
	return Vector2(randf_range(-a, a), randf_range(-a, a))
