class_name Feel
## Game-feel tuning shared by the hunt: per-weapon hit-stop and shake, controller rumble and
## phone vibration (Options > VIBRATION), and short impact sparks.

## stop / heavy: hit-stop in ms for a normal / heavy hit. shake: pixels on a normal hit.
const WEAPON := {
	"mono_blade": {"stop": 35, "heavy": 75, "shake": 0.6},
	"twin_razors": {"stop": 22, "heavy": 50, "shake": 0.35},
	"impact_hammer": {"stop": 75, "heavy": 140, "shake": 2.4},
	"mag_lance": {"stop": 45, "heavy": 95, "shake": 1.2},
	"great_sword": {"stop": 65, "heavy": 130, "shake": 2.0},
	"rail_rifle": {"stop": 18, "heavy": 45, "shake": 0.5},
	"bio_caster": {"stop": 12, "heavy": 30, "shake": 0.25},
}

static func weapon(id: String) -> Dictionary:
	return WEAPON.get(id, WEAPON["mono_blade"])

static func _on() -> bool:
	var g = Engine.get_main_loop().root.get_node_or_null(^"/root/Game")
	return g != null and bool(g.options.get("vibration", true))

## Controller rumble (0..1 motors) and, on phones, a buzz of about the same length.
static func rumble(weak: float, strong: float, secs: float) -> void:
	if not _on():
		return
	for pad in Input.get_connected_joypads():
		Input.start_joy_vibration(pad, clampf(weak, 0, 1), clampf(strong, 0, 1), secs)
	var t = Engine.get_main_loop().root.get_node_or_null(^"/root/Touch")
	if t != null and t.enabled and (OS.has_feature("mobile") or OS.has_feature("web_android")):
		Input.vibrate_handheld(int(secs * 1000), clampf(maxf(weak, strong), 0.1, 1.0))

## Short streaks flying along the swing direction, drawn for 0.18 s.
static func sparks(parent: Node, at: Vector2, dir: Vector2, color: Color, count := 6, length := 14.0) -> void:
	if parent == null:
		return
	var n := _Sparks.new()
	n.position = at
	n.z_index = 45
	n.color = color
	var d := dir.normalized() if dir.length() > 0 else Vector2.RIGHT
	for i in count:
		var a := d.rotated(randf_range(-0.7, 0.7))
		n.rays.append([a, randf_range(0.6, 1.2) * length])
	parent.add_child(n)

class _Sparks extends Node2D:
	var rays: Array = []
	var color := Color.WHITE
	var t := 0.0
	func _process(dt: float) -> void:
		t += dt
		if t >= 0.18:
			queue_free()
		queue_redraw()
	func _draw() -> void:
		var k := t / 0.18
		for r in rays:
			var dir: Vector2 = r[0]
			var ln: float = r[1]
			draw_line(dir * ln * k, dir * ln * (0.35 + k), Color(color, 1.0 - k), 1.5)
