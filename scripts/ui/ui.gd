class_name UI
## Shared UI building blocks: fonts, neon panels, buttons, bars (port of ui/kit.ts).
## UI is laid out on the 960x540 canvas so text stays crisp.

const W := 960
const H := 540
static var _head: FontFile
static var _body: FontFile
static var _theme: Theme

static func head_font() -> FontFile:
	if _head == null:
		_head = load("res://fonts/PressStart2P.woff")
		_head.antialiasing = TextServer.FONT_ANTIALIASING_NONE
		_head.hinting = TextServer.HINTING_NONE
	return _head

static func body_font() -> FontFile:
	if _body == null:
		_body = load("res://fonts/VT323.woff")
		_body.antialiasing = TextServer.FONT_ANTIALIASING_NONE
		_body.hinting = TextServer.HINTING_NONE
	return _body

static func theme() -> Theme:
	if _theme:
		return _theme
	var t := Theme.new()
	t.default_font = body_font()
	t.default_font_size = 22
	for cls in ["Button"]:
		t.set_font(&"font", cls, head_font())
		t.set_font_size(&"font_size", cls, 12)
		t.set_color(&"font_color", cls, Pal.PAPER)
		t.set_color(&"font_hover_color", cls, Color.WHITE)
		t.set_color(&"font_focus_color", cls, Color.WHITE)
		t.set_color(&"font_pressed_color", cls, Pal.CYAN)
		t.set_color(&"font_disabled_color", cls, Pal.STEEL_LIGHT)
		t.set_stylebox(&"normal", cls, box(Pal.INK, Pal.CYAN_DIM, 2))
		t.set_stylebox(&"hover", cls, box(Pal.INDIGO, Pal.CYAN, 2))
		t.set_stylebox(&"focus", cls, box(Color(0, 0, 0, 0), Pal.CYAN, 2))
		t.set_stylebox(&"pressed", cls, box(Pal.INDIGO_LIGHT, Pal.CYAN, 2))
		t.set_stylebox(&"disabled", cls, box(Pal.INK, Pal.STEEL, 2))
	t.set_color(&"font_color", "Label", Pal.PAPER)
	t.set_color(&"font_outline_color", "Label", Pal.INK)
	t.set_stylebox(&"panel", "PanelContainer", box(Color(Pal.INK, 0.92), Pal.CYAN_DIM, 2))
	var sb := StyleBoxFlat.new()
	sb.bg_color = Pal.CYAN_DIM
	t.set_stylebox(&"grabber", "VScrollBar", sb)
	t.set_stylebox(&"grabber_highlight", "VScrollBar", sb)
	var sb2 := StyleBoxFlat.new()
	sb2.bg_color = Pal.INK
	t.set_stylebox(&"scroll", "VScrollBar", sb2)
	_theme = t
	return t

static func box(fill: Color, border: Color, width := 2) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = fill
	s.border_color = border
	s.set_border_width_all(width)
	s.content_margin_left = 10
	s.content_margin_right = 10
	s.content_margin_top = 4
	s.content_margin_bottom = 4
	return s

## A label. `head` picks the pixel heading font.
static func label(text: String, size := 22, color := Pal.PAPER, head := false, outline := 0) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override(&"font", head_font() if head else body_font())
	l.add_theme_font_size_override(&"font_size", size)
	l.add_theme_color_override(&"font_color", color)
	if outline > 0:
		l.add_theme_constant_override(&"outline_size", outline)
		l.add_theme_color_override(&"font_outline_color", Pal.INK)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l

static func place(c: Control, x: float, y: float, w := -1.0, h := -1.0) -> Control:
	c.position = Vector2(x, y)
	if w >= 0:
		c.size.x = w
	if h >= 0:
		c.size.y = h
	return c

## Wrapped text block of a fixed width.
static func para(text: String, width: float, size := 22, color := Pal.PAPER) -> Label:
	var l := label(text, size, color)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size.x = width
	l.size.x = width
	return l

static func button(text: String, cb: Callable, w := 200.0, h := 34.0, size := 12, accent := Pal.CYAN) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(w, h)
	b.size = Vector2(w, h)
	b.add_theme_font_size_override(&"font_size", size)
	if accent != Pal.CYAN:
		b.add_theme_stylebox_override(&"normal", box(Pal.INK, accent.darkened(0.35), 2))
		b.add_theme_stylebox_override(&"hover", box(Pal.INDIGO, accent, 2))
		b.add_theme_stylebox_override(&"focus", box(Color(0, 0, 0, 0), accent, 2))
		b.add_theme_stylebox_override(&"pressed", box(Pal.INDIGO_LIGHT, accent, 2))
	b.pressed.connect(cb)
	return b

static func panel(x: float, y: float, w: float, h: float, border := Pal.CYAN, alpha := 0.92) -> NeonPanel:
	var p := NeonPanel.new()
	p.border = border
	p.fill_alpha = alpha
	p.position = Vector2(x, y)
	p.size = Vector2(w, h)
	return p

## The interact key as players see it: "USE" (the touch button) or "E".
static func use_key() -> String:
	var t = Engine.get_main_loop().root.get_node_or_null(^"/root/Touch")
	return "USE" if t != null and t.enabled else "E"

static func fmt_time(ms: int) -> String:
	var s := int(ms / 1000)
	return "%d:%02d" % [s / 60, s % 60]

static func rarity_color(rarity: String) -> Color:
	return Color(Content.rarity_colors.get(rarity, "#c9d1e8"))
