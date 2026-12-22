extends Node
## Sound effects. Since v0.70 most sounds are real samples in res://audio/sfx/<name>_<n>.ogg
## (built by tools/build_sfx.py); a sound with several files plays a different one each time, and
## combat sounds get a small random pitch shift so repeats don't sound copied. Any sound without a
## file falls back to the synthesized recipe below (the Phaser build's WebAudio synth), rendered
## once into an AudioStreamWAV. res://audio/<name>.wav (or .ogg) still overrides a single sound.

## Sounds that vary their pitch slightly on every play.
const JITTER := {"slash": true, "dodge": true, "hit": true, "hitPart": true, "hurt": true, "break": true,
	"partBreak": true, "roar": true, "pulse": true}

const RATE := 22050
var _streams := {}
var _players: Array[AudioStreamPlayer] = []
var _next := 0
var _last := {}
var volume := 0.7

func _ready() -> void:
	for i in 10:
		var p := AudioStreamPlayer.new()
		p.bus = &"Master"
		add_child(p)
		_players.append(p)
	volume = clampf(float(Game.options.get("volume", 0.7)), 0.0, 1.0)

func play(name: String) -> void:
	if volume <= 0:
		return
	if not _streams.has(name):
		_streams[name] = _variants(name)
	var list: Array = _streams[name]
	if list.is_empty():
		return
	var i := randi() % list.size()
	if list.size() > 1 and i == int(_last.get(name, -1)):
		i = (i + 1) % list.size()
	_last[name] = i
	var p := _players[_next]
	_next = (_next + 1) % _players.size()
	p.stream = list[i]
	p.pitch_scale = randf_range(0.94, 1.06) if JITTER.has(name) else 1.0
	p.volume_db = linear_to_db(volume * 0.8)
	p.play()

## Every sample file for a sound (audio/sfx/<name>_1.ogg, _2, ...), else the single override or synth.
func _variants(name: String) -> Array:
	var out := []
	var n := 1
	while ResourceLoader.exists("res://audio/sfx/%s_%d.ogg" % [name, n]):
		out.append(load("res://audio/sfx/%s_%d.ogg" % [name, n]))
		n += 1
	if out.is_empty():
		var s := _load_or_render(name)
		if s != null:
			out.append(s)
	return out

func _load_or_render(name: String) -> AudioStream:
	for ext in ["wav", "ogg"]:
		var path := "res://audio/%s.%s" % [name, ext]
		if ResourceLoader.exists(path):
			return load(path)
	var buf := PackedFloat32Array()
	match name:
		"ui": _tone(buf, "square", 880, 1320, 0.06, 0.15)
		"uiBack": _tone(buf, "square", 660, 440, 0.07, 0.15)
		"denied": _tone(buf, "square", 160, 120, 0.15, 0.2)
		"slash": _noise(buf, 0.09, 0.35, 3200, 0.8)
		"hit":
			_noise(buf, 0.08, 0.5, 900, 1.2)
			_tone(buf, "square", 220, 90, 0.08, 0.2)
		"hitPart":
			_noise(buf, 0.1, 0.5, 1800, 2)
			_tone(buf, "triangle", 660, 330, 0.1, 0.3)
		"break", "partBreak":
			_noise(buf, 0.4, 0.7, 600, 0.6)
			_tone(buf, "sawtooth", 300, 60, 0.4, 0.35)
			_tone(buf, "square", 990, 1480, 0.15, 0.2, 0.05)
		"hurt":
			_tone(buf, "sawtooth", 300, 80, 0.2, 0.35)
			_noise(buf, 0.12, 0.3, 500, 1)
		"dodge": _noise(buf, 0.12, 0.25, 2400, 0.5)
		"roar":
			_tone(buf, "sawtooth", 110, 55, 0.9, 0.4)
			_noise(buf, 0.8, 0.35, 300, 0.7)
			_tone(buf, "square", 220, 140, 0.7, 0.12, 0.1)
		"pulse": _tone(buf, "sine", 180, 900, 0.4, 0.4)
		"telegraph": _tone(buf, "square", 1200, 1200, 0.05, 0.1)
		"win":
			var notes := [523, 659, 784, 1046]
			for i in notes.size():
				_tone(buf, "square", notes[i], notes[i], 0.16, 0.2, i * 0.12)
		"fail":
			var notes := [392, 330, 262, 196]
			for i in notes.size():
				_tone(buf, "triangle", notes[i], notes[i] * 0.98, 0.25, 0.25, i * 0.18)
		"craft":
			_tone(buf, "square", 440, 880, 0.12, 0.2)
			_noise(buf, 0.2, 0.3, 4000, 3, 0.05)
			_tone(buf, "square", 1320, 1320, 0.2, 0.15, 0.15)
		"studio":
			# Studio sting: two soft eye blips, a low power-up hum, then a quiet chord as the name resolves.
			_tone(buf, "square", 1760, 1760, 0.03, 0.06, 0.08)
			_tone(buf, "square", 1760, 1760, 0.03, 0.06, 0.2)
			_tone(buf, "sine", 55, 82, 1.1, 0.3, 0.45)
			for f in [392, 587, 784]:
				_tone(buf, "triangle", f, f, 1.0, 0.12, 1.5)
		"heal": _tone(buf, "sine", 440, 880, 0.3, 0.3)
		"inspect":
			_tone(buf, "triangle", 520, 1040, 0.18, 0.25)
			_tone(buf, "triangle", 780, 1560, 0.18, 0.15, 0.1)
		_:
			return null
	return _to_wav(buf)

func _ensure(buf: PackedFloat32Array, n: int) -> void:
	if buf.size() < n:
		var old := buf.size()
		buf.resize(n)
		for i in range(old, n):
			buf[i] = 0.0

func _tone(buf: PackedFloat32Array, type: String, f0: float, f1: float, dur: float, vol: float, delay := 0.0) -> void:
	var start := int(delay * RATE)
	var n := int(dur * RATE)
	_ensure(buf, start + n)
	var phase := 0.0
	f1 = maxf(20.0, f1)
	for i in n:
		var k := float(i) / n
		var f := f0 * pow(f1 / f0, k)
		phase = fmod(phase + f / RATE, 1.0)
		var s := 0.0
		match type:
			"square": s = 1.0 if phase < 0.5 else -1.0
			"sawtooth": s = phase * 2.0 - 1.0
			"triangle": s = 1.0 - 4.0 * absf(phase - 0.5)
			_: s = sin(phase * TAU)
		buf[start + i] += s * vol * pow(0.001 / vol, k) * 0.5

## Band-passed noise with an exponential decay (RBJ biquad).
func _noise(buf: PackedFloat32Array, dur: float, vol: float, freq: float, q: float, delay := 0.0) -> void:
	var start := int(delay * RATE)
	var n := int(dur * RATE)
	_ensure(buf, start + n)
	var w0 := TAU * freq / RATE
	var alpha := sin(w0) / (2.0 * q)
	var a0 := 1.0 + alpha
	var b0 := alpha / a0
	var b2 := -alpha / a0
	var a1 := -2.0 * cos(w0) / a0
	var a2 := (1.0 - alpha) / a0
	var x1 := 0.0
	var x2 := 0.0
	var y1 := 0.0
	var y2 := 0.0
	for i in n:
		var k := float(i) / n
		var x := randf() * 2.0 - 1.0
		var y := b0 * x + b2 * x2 - a1 * y1 - a2 * y2
		x2 = x1
		x1 = x
		y2 = y1
		y1 = y
		buf[start + i] += y * vol * pow(0.001 / vol, k) * 1.5

func _to_wav(buf: PackedFloat32Array) -> AudioStreamWAV:
	var bytes := PackedByteArray()
	bytes.resize(buf.size() * 2)
	for i in buf.size():
		bytes.encode_s16(i * 2, int(clampf(buf[i], -1.0, 1.0) * 32767.0))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RATE
	w.stereo = false
	w.data = bytes
	return w
