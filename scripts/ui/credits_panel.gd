class_name CreditsPanel
extends Overlay
## Credits and license notices (The Cybernetic Gorilla brand kit v1 template).
## Keep in step with CREDITS.md and THIRD_PARTY_NOTICES.md at the repo root.

const STUDIO := "THE CYBERNETIC GORILLA"
const TAGLINE := "Retro worlds. Absurd stories. Unlikely heroes."
const LINES := [
	["A Cybernetic Gorilla Game", ""],
	["Studio", "The Cybernetic Gorilla"],
	["Created by", "Dennis Yong"],
	["Game design and direction", "Dennis Yong"],
	["Programming", "Claude (Anthropic), directed by Dennis Yong"],
	["Title key art and logo", "Dennis Yong"],
	["Hunter design", "Dennis Yong, made with SpriteCook (in progress)"],
	["Interface art", "Dennis Yong, made with SpriteCook"],
	["World art", "Dennis Yong, made with SpriteCook"],
	["In-game art", "Code-drawn placeholders, to be replaced"],
	["Sound effects", "\"Oculus Audio Pack 01\" by Oculus VR, LLC (CC BY 4.0); Kenney Impact Sounds (CC0); Wyzowl SFX Kit (CC0). Studio sting synthesized"],
	["Music", "Original soundtrack composed in code (tools/compose.py) by Claude (Anthropic) for Dennis Yong"],
	["Engine", "Godot Engine %s (MIT license)"],
	["Fonts", "Press Start 2P by CodeMan38 and VT323 by Peter Hull, SIL Open Font License 1.1"],
	["Copyright", "(c) 2026 The Cybernetic Gorilla"],
]

func _ready() -> void:
	var p := UI.panel(UI.W / 2.0 - 330, 24, 660, 492, Pal.CYAN)
	add_child(p)
	var logo := TextureRect.new()
	logo.texture = load("res://art/brand/tcg_emblem_48.png")
	logo.position = Vector2(24, 14)
	p.add_child(logo)
	p.add_child(UI.place(UI.label("CREDITS", 14, Pal.CYAN, true), 84, 20))
	p.add_child(UI.place(UI.label(TAGLINE, 18, Pal.MUTED), 84, 40))
	var sc := ScrollContainer.new()
	sc.position = Vector2(24, 72)
	sc.size = Vector2(612, 360)
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sc.focus_mode = Control.FOCUS_ALL
	p.add_child(sc)
	var body := VBoxContainer.new()
	body.custom_minimum_size.x = 596
	body.add_theme_constant_override(&"separation", 2)
	sc.add_child(body)
	var v := Engine.get_version_info()
	for row in LINES:
		var h := UI.label(str(row[0]).to_upper(), 9, Pal.CYAN, true)
		body.add_child(h)
		if str(row[1]) != "":
			var t := UI.label(str(row[1]) % ("%s.%s.%s" % [v.major, v.minor, v.patch]) if "%s" in str(row[1]) else str(row[1]), 20, Pal.PAPER)
			t.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			t.custom_minimum_size.x = 596
			body.add_child(t)
		var gap := Control.new()
		gap.custom_minimum_size.y = 6
		body.add_child(gap)
	body.add_child(UI.label("GODOT ENGINE LICENSE", 9, Pal.CYAN, true))
	var lic := UI.label(Engine.get_license_text(), 16, Pal.MUTED)
	lic.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	lic.custom_minimum_size.x = 596
	body.add_child(lic)
	for fl in [["PRESS START 2P FONT LICENSE", "res://fonts/OFL-PressStart2P.txt"], ["VT323 FONT LICENSE", "res://fonts/OFL-VT323.txt"]]:
		var f := FileAccess.open(fl[1], FileAccess.READ)
		if f == null:
			continue
		body.add_child(UI.label(fl[0], 9, Pal.CYAN, true))
		var tx := UI.label(f.get_as_text(), 16, Pal.MUTED)
		tx.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		tx.custom_minimum_size.x = 596
		body.add_child(tx)
	var back := UI.button("BACK", close, 200, 32, 11)
	back.position = Vector2(230, 444)
	p.add_child(back)
	back.call_deferred("grab_focus")
	set_meta("scroll", sc)

func _process(dt: float) -> void:
	# Let the stick / arrow keys scroll the notices while BACK keeps focus.
	var sc: ScrollContainer = get_meta("scroll")
	var dy := Input.get_axis("ui_up", "ui_down")
	if dy != 0:
		sc.scroll_vertical += int(dy * 420 * dt)
