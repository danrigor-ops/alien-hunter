extends Node
## Soundtrack player. Tracks are res://audio/music/<name>.ogg (composed by tools/compose.py);
## drop a same-named .ogg or .wav there to replace one. Loops crossfade; stingers play once.
## Volume is Game.options["music"] (0 mutes it).

const DIR := "res://audio/music/"
const LOOPS := ["title", "hub", "explore", "hunt", "fight", "apex"]
var current := ""
var _a: AudioStreamPlayer
var _b: AudioStreamPlayer
var _sting: AudioStreamPlayer
var _cache := {}
var _tw: Tween

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_a = _player()
	_b = _player()
	_sting = _player()

func _player() -> AudioStreamPlayer:
	var p := AudioStreamPlayer.new()
	p.bus = &"Master"
	p.volume_db = -80
	add_child(p)
	return p

func volume() -> float:
	return clampf(float(Game.options.get("music", 0.6)), 0.0, 1.0)

func _db(mult := 1.0) -> float:
	var v := volume() * mult
	return linear_to_db(v * 0.9) if v > 0.001 else -80.0

func stream(name: String) -> AudioStream:
	if _cache.has(name):
		return _cache[name]
	var s: AudioStream = null
	for ext in ["ogg", "wav"]:
		var path: String = DIR + name + "." + str(ext)
		if ResourceLoader.exists(path):
			s = load(path)
			break
	if s != null and name in LOOPS:
		if s is AudioStreamOggVorbis:
			(s as AudioStreamOggVorbis).loop = true
		elif s is AudioStreamWAV:
			(s as AudioStreamWAV).loop_mode = AudioStreamWAV.LOOP_FORWARD
			(s as AudioStreamWAV).loop_end = int((s as AudioStreamWAV).get_length() * (s as AudioStreamWAV).mix_rate)
	_cache[name] = s
	return s

## Switch to a looping track with a crossfade. "" fades the music out. Calling it again with the
## track that is already playing does nothing.
func play(name: String, fade := 1.2) -> void:
	if name == current:
		return
	current = name
	if _tw:
		_tw.kill()
	var old := _a if _a.playing else null
	var nxt := _b if old == _a else _a
	_tw = create_tween().set_parallel(true)
	if old:
		_tw.tween_property(old, "volume_db", -80.0, fade)
		_tw.chain().tween_callback(old.stop)
	if name == "":
		return
	var s := stream(name)
	if s == null:
		return
	nxt.stream = s
	nxt.volume_db = -40.0
	nxt.play()
	var t2 := create_tween()
	t2.tween_property(nxt, "volume_db", _db(), fade * 0.8)
	# swap roles so _a is always the live loop
	if nxt == _b:
		var tmp := _a
		_a = _b
		_b = tmp

## Fade the loop out and play a one-shot cue (win / fail).
func stinger(name: String) -> void:
	play("", 0.4)
	var s := stream(name)
	if s == null:
		return
	_sting.stream = s
	_sting.volume_db = _db(1.1)
	_sting.play()

## Apply a new volume to whatever is playing now.
func refresh_volume() -> void:
	if _a.playing:
		_a.volume_db = _db()
	if _sting.playing:
		_sting.volume_db = _db(1.1)
	if volume() <= 0.001:
		_a.volume_db = -80
