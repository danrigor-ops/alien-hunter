class_name Rng
## Bit-exact ports of the Phaser build's hashString and mulberry32, so a hunt seed rolls
## the same loot in both builds. All values are kept as unsigned 32-bit in 64-bit ints.

const MASK := 0xFFFFFFFF

## Low 32 bits of a*b without overflowing 64-bit ints (JS Math.imul).
static func imul(a: int, b: int) -> int:
	a &= MASK
	b &= MASK
	var lo := (a * (b & 0xFFFF)) & MASK
	var hi := ((a * (b >> 16)) & 0xFFFF) << 16
	return (lo + hi) & MASK

## FNV-1a variant with avalanche (UTF-16 code units, as JS charCodeAt).
static func hash_string(s: String) -> int:
	var h := 0x811c9dc5
	var units := s.to_utf16_buffer()
	for i in range(0, units.size(), 2):
		h ^= units[i] | (units[i + 1] << 8)
		h = imul(h, 0x01000193)
	h ^= h >> 16
	h = imul(h, 0x85ebca6b)
	h ^= h >> 13
	return h & MASK

## Seedable PRNG returning floats in [0, 1).
class Mulberry32 extends RefCounted:
	var a: int
	func _init(seed: int) -> void:
		a = seed & 0xFFFFFFFF
	func next() -> float:
		a = (a + 0x6d2b79f5) & 0xFFFFFFFF
		var t := a
		t = Rng.imul(t ^ (t >> 15), t | 1)
		t ^= (t + Rng.imul(t ^ (t >> 7), t | 61)) & 0xFFFFFFFF
		return float((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0

static func make(seed: int) -> Mulberry32:
	return Mulberry32.new(seed)

static func rand_int(r: Mulberry32, lo: int, hi: int) -> int:
	return lo + int(floor(r.next() * (hi - lo + 1)))

## JS Math.round (half rounds up).
static func jsround(x: float) -> int:
	return int(floor(x + 0.5))
