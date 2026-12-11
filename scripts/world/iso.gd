class_name Iso
extends RefCounted
## Isometric view (prototype, hub only). Gameplay stays on the flat grid: positions, collision,
## pathing and ranges are unchanged. Only drawing changes:
## - the world node gets BASIS, so the floor, telegraphs and shadows project to diamonds;
## - upright things (characters, props, walls) sit under an UPRIGHT node, which cancels the
##   projection so they draw in screen pixels at their projected foot point;
## - depth order is flat x + y (set as z_index each frame), since y-sort would use flat y.

## Flat x goes down-right on screen, flat y down-left; a 16px tile becomes a 32x16 diamond.
const BASIS := Transform2D(Vector2(1, 0.5), Vector2(-1, 0.5), Vector2.ZERO)
static var UPRIGHT := BASIS.affine_inverse()
## True while an isometric scene is up (HunterVisual reads it for facing).
static var active := false

## Flat point to screen point (relative to the world origin).
static func to_screen(p: Vector2) -> Vector2:
	return BASIS * p

## Screen direction (from the stick or keys) to the flat direction that moves that way on screen.
static func screen_dir_to_flat(v: Vector2) -> Vector2:
	if v.length_squared() < 0.0001:
		return v
	return (UPRIGHT.basis_xform(v)).normalized() * minf(1.0, v.length())

## Flat facing to the screen facing, for picking sprite directions.
static func flat_dir_to_screen(v: Vector2) -> Vector2:
	if v.length_squared() < 0.0001:
		return v
	return BASIS.basis_xform(v).normalized()

## Makes an upright holder at the node's origin and moves the node's drawable children into it.
## Physics bodies, shapes and lights stay on the projected floor.
static func stand_up(n: Node2D) -> Node2D:
	var up := Node2D.new()
	up.name = "Upright"
	up.transform = UPRIGHT
	for c in n.get_children():
		if c is CollisionObject2D or c is CollisionShape2D or c is Light2D:
			continue
		if c.has_meta("iso_floor"):
			continue
		n.remove_child(c)
		up.add_child(c)
	n.add_child(up)
	return up

## Depth order for an isometric entity layer.
static func sort(entities: Node2D) -> void:
	for c in entities.get_children():
		if c is Node2D:
			var p: Vector2 = c.position
			c.z_index = clampi(int((p.x + p.y) * 0.5) + int(c.get_meta("iso_bias", 0)), 0, 4000)
