class_name Bindings
## Key remapping and the names of keys / controller buttons shown in prompts and tips.
## Custom keys live in Game.options["bindings"] = {action: {"key": physical_keycode, "pad": button}}
## and replace the action's first key / first gamepad button; the other defaults stay.

const ACTIONS := [
	["move_up", "MOVE UP"], ["move_down", "MOVE DOWN"], ["move_left", "MOVE LEFT"], ["move_right", "MOVE RIGHT"],
	["attack", "ATTACK"], ["dodge", "DODGE ROLL"], ["interact", "INTERACT"], ["item", "MEDGEL"],
	["skill", "WEAPON SKILL"], ["trap", "LAY TRAP"], ["pause", "PAUSE / MENU"],
]
const PAD_NAMES := {0: "A", 1: "B", 2: "X", 3: "Y", 4: "BACK", 6: "START", 7: "LS", 8: "RS", 9: "LB", 10: "RB",
	11: "D-UP", 12: "D-DOWN", 13: "D-LEFT", 14: "D-RIGHT"}
static var _defaults := {}

static func _first(action: String, kind) -> InputEvent:
	for e in InputMap.action_get_events(action):
		if is_instance_of(e, kind):
			return e
	return null

static func _remember_defaults() -> void:
	if not _defaults.is_empty():
		return
	for a in ACTIONS:
		var k := _first(a[0], InputEventKey) as InputEventKey
		var p := _first(a[0], InputEventJoypadButton) as InputEventJoypadButton
		_defaults[a[0]] = {"key": k.physical_keycode if k else 0, "pad": p.button_index if p else -1}

## Apply saved bindings (called at startup and after every change).
static func apply() -> void:
	_remember_defaults()
	var saved: Dictionary = Game.options.get("bindings", {})
	for a in ACTIONS:
		var id: String = a[0]
		var want: Dictionary = _defaults[id].duplicate()
		want.merge(saved.get(id, {}), true)
		var k := _first(id, InputEventKey) as InputEventKey
		if k and int(want["key"]) > 0:
			k.physical_keycode = int(want["key"]) as Key
			k.keycode = KEY_NONE
		var p := _first(id, InputEventJoypadButton) as InputEventJoypadButton
		if p and int(want["pad"]) >= 0:
			p.button_index = int(want["pad"]) as JoyButton

static func set_key(action: String, physical: int) -> void:
	_store(action, "key", physical)

static func set_pad(action: String, button: int) -> void:
	_store(action, "pad", button)

static func _store(action: String, field: String, v: int) -> void:
	var b: Dictionary = Game.options.get("bindings", {})
	var e: Dictionary = b.get(action, {})
	e[field] = v
	b[action] = e
	Game.options["bindings"] = b
	apply()
	Game.save_options()

static func reset() -> void:
	Game.options["bindings"] = {}
	apply()
	Game.save_options()

static func key_name(action: String) -> String:
	var k := _first(action, InputEventKey) as InputEventKey
	if k == null:
		return "?"
	var code := k.physical_keycode if k.physical_keycode != KEY_NONE else k.keycode
	var shown: Key = KEY_NONE if DisplayServer.get_name() == "headless" else DisplayServer.keyboard_get_keycode_from_physical(code)
	var s := OS.get_keycode_string(shown if shown != KEY_NONE else code)
	return s.to_upper() if s != "" else "?"

static func pad_name(action: String) -> String:
	var p := _first(action, InputEventJoypadButton) as InputEventJoypadButton
	return PAD_NAMES.get(int(p.button_index), "B%d" % int(p.button_index)) if p else "?"
