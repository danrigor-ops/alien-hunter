shader_type canvas_item;
// Wet night street (v0.70): breaks up the 16 px tile repeat with large soft patches that are
// darker and glossier where the ground is wet, plus a faint cool sheen that drifts slowly.
// Works in world space, so the pattern stays put while the camera moves.

uniform float patch_size = 140.0;   // world px per noise cell
uniform float strength = 0.16;      // how much the patches darken or lift the floor
uniform vec3 wet_tint = vec3(0.30, 0.42, 0.85);
uniform float sheen = 1.0;          // 0 turns the drifting sheen off (Fewer Flashes)

varying vec2 wp;

void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 0.0, 1.0)).xy;
}

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
		mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void fragment() {
	vec4 c = COLOR;  // Godot 4: already vertex colour x texture
	vec2 p = wp / patch_size;
	float n = noise(p) * 0.65 + noise(p * 2.7 + 13.1) * 0.35;
	// Wet where n is high: darker base, cool tint.
	float wet = smoothstep(0.48, 0.72, n);
	vec3 col = c.rgb * (1.0 + strength * (0.5 - n) * 1.6);
	col = mix(col, col * 0.78 + wet_tint * 0.05, wet);
	// Slow diagonal sheen across the wet patches.
	float s = sin((wp.x * 0.6 + wp.y) * 0.035 + TIME * 0.4) * 0.5 + 0.5;
	col += wet_tint * wet * pow(s, 6.0) * 0.06 * sheen;
	COLOR = vec4(col, c.a);
}
