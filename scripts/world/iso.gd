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
## Screen offset to flat offset with lengths kept (screen up = flat north-west). Used for alien part
## hit spots: UPRIGHT would stretch height offsets by 1.41x and change the balance of part hits.
const ROT := Transform2D(Vector2(0.70710678, -0.70710678), Vector2(0.70710678, 0.70710678), Vector2.ZERO)
## True while an isometric scene is up (HunterVisual reads it for facing).
static var active := false
## Hunts and free roam use the iso view too (Dennis picked the isometric look, 2026-12-11).
const FIELD := false

## Flat point to screen point (relative to the world origin).
static func to_screen(p: Vector2) -> Vector2:
	return BASIS * p

## A flat offset as drawn on screen (unchanged outside the iso view).
static func rel(v: Vector2) -> Vector2:
	return BASIS.basis_xform(v) if active else v

## Screen direction (from the stick or keys) to the flat move that goes that way on screen at the
## same on-screen speed in every direction. (Normalising in flat space made screen up/down half as
## fast as left/right, which felt broken on WASD: Dennis, 2026-12-11.) Flat length runs 0.71
## (screen left/right) to 1.41 (screen up/down).
static func screen_dir_to_flat(v: Vector2) -> Vector2:
	if v.length_squared() < 0.0001:
		return v
	return UPRIGHT.basis_xform(v.limit_length(1.0))

## A node's flat position as drawn this frame (physics interpolation on), for smooth camera follow.
static func drawn_flat(_world: Node2D, n: Node2D) -> Vector2:
	return n.drawn_position() if n.has_method("drawn_position") else n.position

## Frame-rate independent follow weight: the same feel at 60, 120 or 144 Hz as `per60` at 60 Hz.
static func follow(per60: float, dt: float) -> float:
	return 1.0 - pow(1.0 - per60, dt * 60.0)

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

## In the iso view a label under the (projected) world would be sheared: this makes an upright
## holder at a flat point and returns [parent to use, position to use inside it].
static func host(parent: Node, at: Vector2) -> Array:
	if not active or not (parent is Node2D):
		return [parent, at]
	var hld := Node2D.new()
	hld.transform = Transform2D(UPRIGHT.x, UPRIGHT.y, at)
	hld.z_index = 60
	parent.add_child(hld)
	return [hld, Vector2.ZERO]

## Puts a scene's world into the isometric view: projection, depth by z_index, upright hunter.
static func enter(world: TileWorld, hunter: Node2D) -> void:
	active = true
	world.transform = BASIS
	world.entities.y_sort_enabled = false
	if hunter != null and hunter.get("visual") != null:
		hunter.visual.transform = UPRIGHT

## Camera limits around the projected map.
static func limit_camera(cam: Camera2D, world: TileWorld) -> void:
	var px := world.pixel_size()
	cam.limit_left = int(-px.y) - 16
	cam.limit_right = int(px.x) + 16
	cam.limit_top = -120
	cam.limit_bottom = int((px.x + px.y) * 0.5) + 16

## Walls standing in front of the hunter (on screen) turn see-through when they would hide him.
static func fade_occluders(world: TileWorld, hunter: Node2D) -> void:
	var hp := to_screen(hunter.position)
	var hz := int((hunter.position.x + hunter.position.y) * 0.5)
	for c in world.entities.get_children():
		if c is IsoBlock:
			var b: IsoBlock = c
			var sp := to_screen(b.position)
			var near := b.z_index > hz and absf(sp.x - hp.x) < 40.0 and sp.y > hp.y - 8.0 and sp.y - b.height < hp.y + 4.0
			b.modulate.a = 0.35 if near else 1.0

## Depth order for an isometric entity layer.
static func sort(entities: Node2D) -> void:
	for c in entities.get_children():
		if c is Node2D:
			var p: Vector2 = c.position
			c.z_index = clampi(int((p.x + p.y) * 0.5) + int(c.get_meta("iso_bias", 0)), 0, 4000)
