class_name HunterVisual
extends Node2D
## How the hunter looks. It plays named animations on an AnimatedSprite2D:
##   idle_<dir>, walk_<dir>, attack_windup_<dir>, attack_<dir>, dodge_<dir>, hurt_<dir>, heal_<dir>, down
## where <dir> is down, up or side (side faces right and is mirrored for left).
## Placeholder: frames are cut at runtime from the code-drawn sheet for the current gear.
## Final art (see art/hunter/README.md): base outfit at res://art/hunter/base/hunter_frames.tres and
## optional per-piece reskins at res://art/hunter/gear/<item_id>/hunter_frames.tres. The hunter is then
## drawn as three layers (helmet, upper body, lower body), each from the piece equipped in that slot.

const BASE_FRAMES := "res://art/hunter/base/hunter_frames.tres"
const LEGACY_FRAMES := "res://art/hunter/hunter_frames.tres"
const LAYERS_CFG := "res://art/hunter/layers.json"
const BAND_SHADER := preload("res://shaders/band_clip.gdshader")
## v0.71: the placeholder hunter is drawn larger with a light outline so it reads next to huge aliens.
## Visual only: collision, reach and hit spots are unchanged.
const PLACEHOLDER_SCALE := 1.3
## The knight hunter (Art.hunter_chibi_sheet) is drawn on bigger frames; this keeps it about as tall
## on screen as the scaled placeholder. Its weapon is part of the art, so the weapon sprites stay hidden.
const CHIBI_SCALE := 1.15
var chibi := false
const OUTLINE_SHADER := preload("res://shaders/outline.gdshader")
static var _outline_mat: ShaderMaterial
## Layer order bottom to top, and the armor slot each one shows.
const LAYER_SLOTS := ["legs", "body", "head"]
const POSES := ["idle0", "idle1", "walk0", "walk1", "walk2", "walk3", "atk0", "atk1", "dodge", "down"]
const DIRS := ["down", "up", "side"]

var body: AnimatedSprite2D  # upper-body layer; drives the animation the others follow
var layers: Array[AnimatedSprite2D] = []  # legs, body, head (only body is used for placeholders)
var weapon: Sprite2D
var offhand: Sprite2D
var trail: Node2D
var shadow: Sprite2D
var looks: Dictionary
var cls_id := "mono_blade"
var final_art := false
## Isometric final art: front (faces screen down-right) and back (faces up-right) sets, mirrored for left.
var iso_art := false
## Weapon-class attack motions drawn with an empty gripping hand (<motion>_windup_<dir>, <motion>_<dir>).
## The equipped weapon stays its own sprite, placed each frame at the grip from art/hunter/grips.json.
const CLASS_MOTION := {"mono_blade": "slash", "twin_razors": "slash", "great_sword": "smash", "impact_hammer": "smash",
	"mag_lance": "attack", "rail_rifle": "aim", "bio_caster": "aim"}
const GRIPS_CFG := "res://art/hunter/grips.json"
static var _grips = null
var _h: Hunter
## Facing used for drawing: the hunter's flat facing, or its on-screen direction in the iso view.
var vfx: float:
	get: return _vface().x
var vfy: float:
	get: return _vface().y

func _vface() -> Vector2:
	var f := Vector2(_h.fx, _h.fy) if _h != null else Vector2(0, 1)
	return Iso.flat_dir_to_screen(f) if Iso.active else f
static var _frame_cache := {}

func _ready() -> void:
	if body != null:
		return
	shadow = Sprite2D.new()
	shadow.texture = _shadow_tex()
	shadow.scale = Vector2(0.6, 0.7)
	shadow.z_index = -1
	add_child(shadow)
	for slot in LAYER_SLOTS:
		var l := AnimatedSprite2D.new()
		l.centered = false
		l.name = "Layer_%s" % slot
		add_child(l)
		layers.append(l)
		if slot == "body":
			body = l
	weapon = Sprite2D.new()
	weapon.centered = false
	add_child(weapon)
	offhand = Sprite2D.new()
	offhand.centered = false
	add_child(offhand)
	trail = Node2D.new()
	trail.z_index = 2
	trail.draw.connect(_draw_trail)
	add_child(trail)

static func _shadow_tex() -> Texture2D:
	var img := Image.create(32, 10, false, Image.FORMAT_RGBA8)
	for y in 10:
		for x in 32:
			var d := pow((x - 15.5) / 16.0, 2) + pow((y - 4.5) / 5.0, 2)
			img.set_pixel(x, y, Color(0, 0, 0, 0.45 if d <= 1.0 else 0.0))
	return ImageTexture.create_from_image(img)

## gear: armor slot -> equipped item id (from Stats.hunter_stats()["gear"]).
func set_looks(l: Dictionary, cls: String, gear := {}) -> void:
	if body == null:
		_ready_now()
	looks = l
	cls_id = cls
	var base := final_frames_for("")
	final_art = base != null
	iso_art = final_art and base.has_animation(&"idle_front")
	if final_art:
		var cfg := layer_config()
		var h := float(base.get_frame_texture(base.get_animation_names()[0], 0).get_height())
		var top := -float(cfg["footY"])  # frame top relative to the feet
		var cuts := [top + h * float(cfg["upperBottom"]), top + h * float(cfg["headBottom"])]
		for i in layers.size():
			var lay := layers[i]
			var sf := final_frames_for(str(gear.get(LAYER_SLOTS[i], "")))
			lay.sprite_frames = sf if sf != null else base
			lay.centered = true
			lay.offset = Vector2(0, top + h / 2.0)
			lay.scale = Vector2.ONE * float(cfg["scale"])
			# Final art frames are stored at 2x and drawn at half size: smooth filtering keeps them clean.
			lay.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
			lay.visible = true
			var m := ShaderMaterial.new()
			m.shader = BAND_SHADER
			m.set_shader_parameter("y_min", -10000.0 if i == 2 else (cuts[0] if i == 0 else cuts[1]))
			m.set_shader_parameter("y_max", 10000.0 if i == 0 else (cuts[0] if i == 1 else cuts[1]))
			lay.material = m
	else:
		if _outline_mat == null:
			_outline_mat = ShaderMaterial.new()
			_outline_mat.shader = OUTLINE_SHADER
		for lay in layers:
			lay.visible = lay == body
			lay.material = null
			lay.scale = Vector2.ONE
			lay.centered = false
		var knight := Art.hunter_chibi_sheet(l, cls)
		chibi = knight != null
		if chibi:
			body.sprite_frames = sheet_frames(knight, Art.CHIBI_FRAME)
			body.offset = Vector2(-Art.CHIBI_FRAME.x / 2.0, -Art.CHIBI_FOOT)
		else:
			body.sprite_frames = placeholder_frames(Art.hunter_sheet_key(l))
			body.offset = Vector2(-16, -46)
		body.material = _outline_mat
	scale = Vector2.ONE * (1.0 if final_art else (CHIBI_SCALE if chibi else PLACEHOLDER_SCALE))
	var wt := Art.tex("wpn-%s" % l.get("weapon", "salvage"))
	for s in [weapon, offhand]:
		s.texture = wt
		if wt:
			s.offset = Vector2(-2, -wt.get_height() / 2.0)

## SpriteFrames for one armor piece's art, or the base outfit for "" / pieces without their own art.
## Returns null when there is no final hunter art at all (placeholders are used).
static func final_frames_for(item_id: String) -> SpriteFrames:
	var paths := []
	if item_id != "":
		# Pieces of one armor family can share a reskin: items.json "art" names the folder (default: the id).
		var folder := str(Content.items.get(item_id, {}).get("art", gear_looks().get(item_id, item_id)))
		paths.append("res://art/hunter/gear/%s/hunter_frames.tres" % folder)
	paths.append_array([BASE_FRAMES, LEGACY_FRAMES])
	for p in paths:
		if ResourceLoader.exists(p):
			return load(p)
	return null

const GEAR_LOOKS_CFG := "res://art/hunter/gear_looks.json"
static var _gear_looks = null

## Armor piece id -> look folder under art/hunter/gear/ (art/hunter/gear_looks.json, from the style picks).
static func gear_looks() -> Dictionary:
	if _gear_looks == null:
		_gear_looks = {}
		if FileAccess.file_exists(GEAR_LOOKS_CFG):
			var d = JSON.parse_string(FileAccess.get_file_as_string(GEAR_LOOKS_CFG))
			if d is Dictionary:
				_gear_looks = d
	return _gear_looks

## Band split points and placement, from art/hunter/layers.json (written by tools/sc_import.py).
static func layer_config() -> Dictionary:
	var cfg := {"headBottom": 0.3, "upperBottom": 0.6, "footY": 0.0, "scale": 1.0}
	if FileAccess.file_exists(LAYERS_CFG):
		var d = JSON.parse_string(FileAccess.get_file_as_string(LAYERS_CFG))
		if d is Dictionary:
			cfg.merge(d, true)
	return cfg

func _ready_now() -> void:
	if body == null:
		_ready()

## SpriteFrames cut from a code-drawn hunter sheet (10 poses x 3 directions of 32x48).
static func placeholder_frames(sheet_key: String) -> SpriteFrames:
	if _frame_cache.has(sheet_key):
		return _frame_cache[sheet_key]
	var sf := sheet_frames(Art.tex(sheet_key), Vector2i(32, 48))
	_frame_cache[sheet_key] = sf
	return sf

## SpriteFrames cut from a sheet in the placeholder layout (POSES across, DIRS down) of frame size fs.
static func sheet_frames(sheet: Texture2D, fs: Vector2i) -> SpriteFrames:
	if _frame_cache.has(sheet):
		return _frame_cache[sheet]
	var sf := SpriteFrames.new()
	sf.remove_animation(&"default")
	var cut := func(dir: String, pose: String) -> AtlasTexture:
		var a := AtlasTexture.new()
		a.atlas = sheet
		a.region = Rect2(POSES.find(pose) * fs.x, DIRS.find(dir) * fs.y, fs.x, fs.y)
		return a
	for d in DIRS:
		var anims := {
			"idle_%s" % d: [["idle0", "idle1"], 2.0, true],
			"walk_%s" % d: [["walk0", "walk1", "walk2", "walk3"], 8.33, true],
			"attack_windup_%s" % d: [["atk0"], 1.0, false],
			"attack_%s" % d: [["atk1"], 1.0, false],
			"dodge_%s" % d: [["dodge"], 1.0, false],
			"hurt_%s" % d: [["dodge"], 1.0, false],
			"heal_%s" % d: [["idle1"], 1.0, false],
		}
		for name in anims:
			sf.add_animation(name)
			sf.set_animation_speed(name, anims[name][1])
			sf.set_animation_loop(name, anims[name][2])
			for p in anims[name][0]:
				sf.add_frame(name, cut.call(d, p))
	sf.add_animation(&"down")
	sf.set_animation_loop(&"down", false)
	sf.add_frame(&"down", cut.call("side", "down"))
	_frame_cache[sheet] = sf
	return sf

func _play(logical: String, dir: String) -> void:
	var sf := body.sprite_frames
	for n in ["%s_%s" % [logical, dir], "%s_side" % logical, "%s_front" % logical, logical, "idle_%s" % dir, "idle_down", "idle_front", "idle"]:
		if sf.has_animation(n):
			if body.animation != StringName(n) or not body.is_playing():
				body.play(n)
				if final_art:
					for lay in layers:
						if lay != body and lay.sprite_frames.has_animation(n):
							lay.play(n)
			return

## Called by the hunter after each step.
func refresh(h: Hunter) -> void:
	_h = h
	var dir := h.dir4()
	if Iso.active:
		dir = "side" if absf(vfy) <= absf(vfx) + 0.05 else ("up" if vfy < 0 else "down")
	var logical := "idle"
	match h.state:
		"normal":
			logical = "walk" if h.last_moving else "idle"
		"attack":
			logical = "attack_windup" if h.state_ms < float(h.cur["windup"]) else "attack"
		"skill":
			logical = "attack_windup" if h.state_ms < _skill_lead(h) else "attack"
		"dodge":
			logical = "dodge"
		"hurt":
			logical = "hurt"
		"heal":
			logical = "heal"
		"down":
			logical = "down"
	var flip := (dir == "side" or logical == "down") and vfx < 0
	if iso_art:
		var side := "back" if vfy < -0.05 else "front"
		# The hunter covers ground at a jog: the walk cycle's stride is too short and its feet slide,
		# so moving plays the run cycle, timed to his actual speed.
		if logical == "walk" and body.sprite_frames.has_animation("run_%s" % side):
			logical = "run"
		body.speed_scale = h.speed / Hunter.SPEED if logical == "run" else 1.0
		var motion := str(CLASS_MOTION.get(cls_id, ""))
		if motion != "" and logical.begins_with("attack"):
			var m := motion + ("_windup" if logical == "attack_windup" else "")
			if body.sprite_frames.has_animation("%s_%s" % [m, side]):
				logical = m
		_play(logical, side)
		_time_attack(h, logical)
		flip = body.flip_h if absf(vfx) < 0.05 else vfx < 0
	else:
		var d2 := "side" if logical == "down" else dir
		if final_art:
			# v0.78 art (tools/cut_hunter_sheets.py): each weapon class has its own attack with the
			# weapon drawn in hand (<class>_windup_<dir>, <class>_<dir>).
			if logical.begins_with("attack"):
				var cm := cls_id + ("_windup" if logical == "attack_windup" else "")
				if body.sprite_frames.has_animation("%s_%s" % [cm, d2]):
					logical = cm
			# Older pixel-style art (tools/draw_hunter_px.py): ranged classes use the aim motion, and after a
			# while standing still the hunter plays an idle break (weapon twirl) once.
			if logical.begins_with("attack") and str(h.cls.get("swing", "")) == "shot":
				var m2 := "aim_windup" if logical == "attack_windup" else "aim"
				if body.sprite_frames.has_animation("%s_%s" % [m2, d2]):
					logical = m2
			logical = _idle_break(logical, d2)
		_play(logical, d2)
		if final_art:
			_time_attack(h, logical)
	var blink := h.iframe_ms > 0 and h.state != "dodge" and int(h.state_ms / 60) % 2 == 1
	var tint := Color(1, 1, 1, 0.4 if blink else 1.0)
	if h.flash_ms > 0:
		tint = Color(4, 4, 4, 1)
	elif h.state == "heal":
		tint = Color(0.62, 1, 0.62)
	for lay in layers:
		lay.flip_h = flip
		lay.modulate = tint
		if final_art and lay != body and lay.animation == body.animation:
			lay.set_frame_and_progress(body.frame, body.frame_progress)
	_update_weapon(h, dir)
	if chibi or weapon_in_art():
		weapon.visible = false
		offhand.visible = false
	# The sword is part of the art during an art slash: hide the code-drawn one.
	_apply_grip()
	trail.queue_redraw()

## True when the final art draws the equipped class's weapon itself: the code-drawn weapon is then
## hidden, and outside attacks the weapon counts as stowed.
func weapon_in_art() -> bool:
	return final_art and body.sprite_frames.has_animation("%s_side" % cls_id)

var _idle_since := -1
const IDLE_BREAK_MS := 6000

## Swaps a long idle for one play of idle_break_<dir>, then goes back to idle.
func _idle_break(logical: String, d: String) -> String:
	var now := Time.get_ticks_msec()
	if logical != "idle":
		_idle_since = -1
		return logical
	if _idle_since < 0:
		_idle_since = now
	var brk := "idle_break_%s" % d
	if not body.sprite_frames.has_animation(brk):
		return logical
	if body.animation == StringName(brk):
		if body.is_playing():
			return "idle_break"
		_idle_since = now  # finished: back to idle, wait again
		return logical
	if now - _idle_since > IDLE_BREAK_MS:
		return "idle_break"
	return logical

## Attack frames follow the attack's own timing (windup, then active + recover), so the swing in
## the art lands when the hit does, whatever the class's speed.
func _time_attack(h: Hunter, logical: String) -> void:
	if h.state != "attack" and h.state != "skill":
		return
	var wu: float
	var rest: float
	if h.state == "attack":
		wu = float(h.cur["windup"])
		rest = float(h.cur["active"]) + float(h.cur["recover"])
	else:
		wu = minf(_skill_lead(h), 900.0)
		rest = 450.0
	var k: float
	if logical.ends_with("_windup"):
		k = h.state_ms / maxf(1.0, wu)
	else:
		k = (h.state_ms - wu) / maxf(1.0, rest)
	var n := body.sprite_frames.get_frame_count(body.animation)
	body.pause()
	body.frame = clampi(int(clampf(k, 0.0, 0.999) * n), 0, n - 1)

func _skill_lead(h: Hunter) -> float:
	var sk: Dictionary = h.cls["skill"]
	match sk["kind"]:
		"counter": return INF
		"slam": return float(sk["windupMs"])
		"charge", "snipe": return float(sk["chargeMs"])
		"guardThrust": return float(sk["guardMs"])
		"cloud": return float(sk["castMs"])
	return 0.0

func _update_weapon(h: Hunter, dir: String) -> void:
	var w := weapon
	var face := atan2(vfy, vfx)
	var flip := dir == "side" and vfx < 0
	w.visible = h.state != "down" and h.state != "heal"
	w.flip_v = false
	var twin := cls_id == "twin_razors"
	offhand.visible = twin and w.visible
	if twin:
		var side := Vector2(-vfy * 7, vfx * 7)
		if h.state == "attack" or h.state == "skill":
			var k := minf(1.0, h.state_ms / (float(h.cur["windup"]) + float(h.cur["active"]))) if h.state == "attack" else 0.5
			offhand.position = Vector2(-side.x, -16 - side.y)
			offhand.rotation = face + 1.1 - 2.2 * k
		else:
			offhand.position = Vector2(-side.x * 0.8, -14 - side.y * 0.5)
			offhand.rotation = face + PI / 2 + 0.3
		offhand.z_index = -1 if vfy < -0.3 else 1
	var t := h.state_ms
	if h.state == "skill":
		var sk: Dictionary = h.cls["skill"]
		match sk["kind"]:
			"snipe":
				_wset(Vector2(vfx * 4, -16 + vfy * 3), face, 1)
				w.flip_v = vfx < 0
			"cloud":
				_wset(Vector2(vfx * 3, -20), face - 0.6 * (-1.0 if vfx < 0 else 1.0), 1)
				w.flip_v = vfx < 0
			"charge":
				var back := -1.0 if vfx < 0 else 1.0
				if t < float(sk["chargeMs"]):
					_wset(Vector2(-vfx * 3, -18), face + PI * 0.85 * back, -1)
				else:
					var k := minf(1.0, (t - float(sk["chargeMs"])) / float(sk["activeMs"]))
					_wset(Vector2(vfx * 3, -16 + vfy * 2), face - 1.8 * back + 3.6 * back * k, 1)
			"slam":
				if t < float(sk["windupMs"]):
					_wset(Vector2(vfx * 2, -18), face - 2.2 * (t / float(sk["windupMs"])) * (-1.0 if vfx < 0 else 1.0), 1)
				else:
					_wset(Vector2(vfx * 4, -12 + vfy * 3), face + 0.5 * (-1.0 if vfx < 0 else 1.0), 1)
			"guardThrust":
				if t < float(sk["guardMs"]):
					_wset(Vector2(vfx * 6, -16 + vfy * 4), face + PI / 2, 2)
				else:
					var ext := (t - float(sk["guardMs"])) / float(sk["thrustMs"]) if t < float(sk["guardMs"]) + float(sk["thrustMs"]) else 1.0
					_wset(Vector2(vfx * (4 + 10 * ext), -16 + vfy * (3 + 8 * ext)), face, 1)
			"counter":
				_wset(Vector2(vfx * 6, -16 + vfy * 4), face + PI / 2, 2)
			_:
				_wset(Vector2(vfx * 4, -16 + vfy * 3), face, 1)
		return
	if h.state == "attack" and h.cls["swing"] == "shot":
		var kick := -3.0 if h.fired and t < float(h.cur["windup"]) + 90 else 0.0
		_wset(Vector2(vfx * (5 + kick), -16 + vfy * (4 + kick)), face, -1 if vfy < -0.3 else 1)
		w.flip_v = vfx < 0
		return
	if h.state == "attack" and h.cls["swing"] == "thrust":
		var st := h.cur
		var wu := float(st["windup"])
		var ac := float(st["active"])
		var ext := -0.3 * (t / wu) if t < wu else ((t - wu) / ac if t < wu + ac else 1.0 - minf(1.0, (t - wu - ac) / float(st["recover"])))
		var reach := 4 + (float(st["reach"]) - 12) * ext
		_wset(Vector2(vfx * reach, -16 + vfy * reach * 0.8), face, -1 if vfy < -0.3 else 1)
		return
	if h.state == "attack":
		var st := h.cur
		var wu := float(st["windup"])
		var ac := float(st["active"])
		var sweep := -1.0 if h.combo_step == 1 else 1.0
		var k := -0.15 * (t / wu) if t < wu else ((t - wu) / ac if t < wu + ac else 1.0)
		var half := float(h.cls["arcHalf"])
		var a0 := face - half * sweep
		var a1 := face + half * sweep
		_wset(Vector2(vfx * 3, -16 + vfy * 2), a0 + (a1 - a0) * clampf(k, 0, 1), -1 if vfy < -0.3 else 1)
		return
	# Resting pose: blade held low at the hand.
	if dir == "down":
		_wset(Vector2(8, -14), 1.9, 1)
	elif dir == "up":
		_wset(Vector2(-8, -16), -1.2, -1)
	else:
		_wset(Vector2(-3 if flip else 3, -14), PI - 0.6 if flip else 0.6, 1)
		w.flip_v = flip

## Grip points per animation frame: [x, y, angle_deg, z] in sheet-frame pixels (art faces screen right).
static func grips() -> Dictionary:
	if _grips == null:
		_grips = {}
		if FileAccess.file_exists(GRIPS_CFG):
			var d = JSON.parse_string(FileAccess.get_file_as_string(GRIPS_CFG))
			if d is Dictionary:
				_grips = d
	return _grips

## When the body plays an animation with grip points, the weapon sits in the hand at that frame's point.
func _apply_grip() -> void:
	var g = grips().get(str(body.animation))
	if not (g is Array) or g.is_empty() or not weapon.visible:
		return
	var f: Array = g[mini(body.frame, g.size() - 1)]
	var tex := body.sprite_frames.get_frame_texture(body.animation, body.frame)
	var sz := tex.get_size()
	var p := (Vector2(f[0], f[1]) - sz / 2.0) + body.offset
	var a := deg_to_rad(float(f[2]))
	if body.flip_h:
		p.x = -p.x
		a = PI - a
	weapon.position = p * body.scale
	weapon.rotation = a
	weapon.flip_v = body.flip_h
	weapon.z_index = int(f[3]) if f.size() > 3 else 1

func _wset(p: Vector2, rot: float, z: int) -> void:
	weapon.position = p
	weapon.rotation = rot
	weapon.z_index = z

## Swing arcs, thrust lines, skill glows, shots and clouds (drawn in the hunter's local space).
func _draw_trail() -> void:
	var h := _h
	if h == null:
		return
	var ci := trail
	var o := h.position
	var t := h.state_ms
	var face := atan2(vfy, vfx)
	var wcol := Color(Hunter.WEAPON_COLOR.get(looks.get("weapon", "salvage"), "#ffffff"))
	var c16 := Vector2(0, -16)
	if h.state == "skill":
		var sk: Dictionary = h.cls["skill"]
		match sk["kind"]:
			"snipe":
				if t < float(sk["chargeMs"]):
					var k := t / float(sk["chargeMs"])
					ci.draw_line(c16 + Vector2(vfx, vfy) * 14, c16 + Vector2(vfx, vfy) * float(sk["range"]) * 0.5, Color(Color.WHITE if k > 0.95 else Pal.RED, 0.3 + 0.6 * k), 1)
			"cloud":
				if t < float(sk["castMs"]):
					var k := t / float(sk["castMs"])
					ci.draw_circle(Vector2(vfx * 10, -22), 3 + 5 * k, Color(Pal.LIME, 0.2 + 0.4 * k))
			"charge":
				var back := -1.0 if vfx < 0 else 1.0
				if t < float(sk["chargeMs"]):
					var k := t / float(sk["chargeMs"])
					ci.draw_arc(Vector2(0, -18), 6 + 10 * k, 0, TAU, 24, Color(Color.WHITE if k > 0.95 else Pal.AMBER, 0.4 + 0.5 * k), 2)
				elif t < float(sk["chargeMs"]) + float(sk["activeMs"]) + 100:
					var k := minf(1.0, (t - float(sk["chargeMs"])) / float(sk["activeMs"]))
					var a0 := face - 1.8 * back
					var a := a0 + 3.6 * back * k
					ci.draw_arc(c16, float(sk["reach"]) + 10, minf(a0, a), maxf(a0, a), 16, Color(Pal.AMBER, 0.8), 6)
					ci.draw_arc(c16, float(sk["reach"]) + 7, minf(a0, a), maxf(a0, a), 16, Color(1, 1, 1, 0.9), 2)
			"slam":
				if t >= float(sk["windupMs"]):
					var k := minf(1.0, (t - float(sk["windupMs"])) / (float(sk["activeMs"]) + 150))
					var c := Vector2(vfx * float(sk["offset"]), -4 + vfy * float(sk["offset"]) * 0.7)
					var r := float(sk["r"])
					FX.ellipse(ci, c, r * (0.4 + 0.6 * k), r * 0.55 * (0.4 + 0.6 * k), Color(Pal.AMBER, 0.9 * (1 - k)), 3)
					FX.ellipse(ci, c, r * 0.8 * (0.4 + 0.6 * k), r * 0.45 * (0.4 + 0.6 * k), Color(1, 1, 1, 0.8 * (1 - k)), 1)
			"guardThrust":
				if t < float(sk["guardMs"]):
					ci.draw_arc(c16, 18, face - float(sk["guardArc"]), face + float(sk["guardArc"]), 16, Color(Pal.CYAN, 0.8), 3)
				elif t < float(sk["guardMs"]) + float(sk["thrustMs"]) + 80:
					var tip := float(sk["reach"]) + float(sk["r"])
					ci.draw_line(c16, c16 + Vector2(vfx, vfy) * tip, Color(Pal.CYAN if h.thrust_boost else Pal.AMBER, 0.8), 4 if h.thrust_boost else 3)
			"counter":
				var open := h.countering
				ci.draw_arc(Vector2(vfx * 8, -16 + vfy * 6), 12 + (sin(t / 40.0) * 2 if open else 0.0), 0, TAU, 24, Color(Pal.CYAN if open else Color("#5a6078"), 0.9 if open else 0.4), 2)
			"rush":
				ci.draw_line(c16 - Vector2(vfx, vfy) * 26, c16 + Vector2(vfx, vfy) * 10, Color(wcol, 0.7), 3)
	elif h.state == "attack" and h.cls["swing"] == "thrust":
		var st := h.cur
		if t >= float(st["windup"]) and t <= float(st["windup"]) + float(st["active"]) + 70:
			var tip := float(st["reach"]) + float(st["r"])
			ci.draw_line(c16 + Vector2(vfx, vfy) * 10, c16 + Vector2(vfx, vfy) * tip, Color(wcol, 0.75), 4 if float(st["mult"]) > 2 else 2)
	elif h.state == "attack" and h.cls["swing"] == "arc":
		var st := h.cur
		var wu := float(st["windup"])
		var ac := float(st["active"])
		if t >= wu and t <= wu + ac + 70:
			var sweep := -1.0 if h.combo_step == 1 else 1.0
			var half := float(h.cls["arcHalf"])
			var a0 := face - half * sweep
			var k := clampf((t - wu) / ac, 0, 1)
			var a := a0 + (2 * half * sweep) * k
			var fade: float = 1.0 - (t - wu - ac) / 70.0 if t > wu + ac else 1.0
			var rr := float(st["reach"]) + 8
			var m := float(st["mult"])
			var width := (6.0 if m > 2 else 4.0) if m > 1.2 else 3.0
			ci.draw_arc(c16, rr, minf(a0, a), maxf(a0, a), 16, Color(wcol, 0.75 * fade), width)
			ci.draw_arc(c16, rr - 2, minf(a0, a), maxf(a0, a), 16, Color(1, 1, 1, 0.8 * fade), 1)
	# Shots and clouds live in world space; draw them relative to the hunter.
	for s in h.shots:
		var p := Iso.rel(Vector2(s["x"], s["y"]) - o)
		var col := Color(s["color"])
		if s["bursting"]:
			ci.draw_circle(p, s["burstR"], Color(col, 0.35))
			ci.draw_arc(p, s["burstR"], 0, TAU, 24, Color(col, 0.9), 2)
		elif s["lob"]:
			var hgt := sin(minf(1.0, s["travelled"] / s["range"]) * PI) * 14
			FX.ellipse(ci, p + Vector2(0, 10), 4, 2, Color(0, 0, 0, 0.3), 1, true)
			ci.draw_circle(p - Vector2(0, hgt), 4, col)
			ci.draw_circle(p - Vector2(1, hgt + 1), 1.5, Color(1, 1, 1, 0.8))
		else:
			var u := Vector2(s["vx"], s["vy"]).normalized()
			var ln := 22.0 if s["pierce"] else 12.0
			ci.draw_line(p - u * ln, p, col, 4 if s["pierce"] else 2)
			ci.draw_line(p - u * ln * 0.5, p, Color.WHITE, 1)
	for c in h.clouds:
		var p := Iso.rel(Vector2(c["x"], c["y"]) - o)
		var fade: float = 1.0 - c["ms"] / c["durationMs"]
		var pulse := 1.0 + 0.08 * sin(c["ms"] / 70.0)
		FX.ellipse(ci, p, c["r"] * pulse, c["r"] * 0.65 * pulse, Color(Pal.LIME, 0.22 * fade + 0.05), 1, true)
		FX.ellipse(ci, p, c["r"] * pulse, c["r"] * 0.65 * pulse, Color(Pal.LIME, 0.7 * fade), 1)
