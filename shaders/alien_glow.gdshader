shader_type canvas_item;
// Neon species glow for alien rigs (v0.71): a glowing rim on the silhouette of every rig piece and
// faint glowing seams in the creases of the drawing, in the species colour. (No outer halo: rig
// pieces overlap, and a halo from one piece fogged the pieces under it.)
// It pulses slowly, faster and brighter when the alien is enraged.

uniform vec4 glow_color : source_color = vec4(0.7, 0.4, 1.0, 1.0);
uniform float intensity = 1.0;
uniform float pulse_speed = 1.6;

// Alpha at uv, 0 outside the texture. A macro, not a function: passing TEXTURE to a function
// trips a Godot shader-compiler error (custom_samplers).
#define A_AT(uv) ((uv).x < 0.0 || (uv).y < 0.0 || (uv).x > 1.0 || (uv).y > 1.0 ? 0.0 : texture(TEXTURE, (uv)).a)

void fragment() {
	vec4 c = COLOR;  // Godot 4: vertex colour x texture
	vec2 px = TEXTURE_PIXEL_SIZE;
	float pulse = 0.75 + 0.25 * sin(TIME * pulse_speed);
	float k = intensity * pulse;
	float a = texture(TEXTURE, UV).a;
	float n = min(min(A_AT(UV + vec2(px.x, 0.0)), A_AT(UV - vec2(px.x, 0.0))),
		min(A_AT(UV + vec2(0.0, px.y)), A_AT(UV - vec2(0.0, px.y))));
	if (a > 0.5) {
		// Rim: an opaque pixel next to a transparent one, plus a softer second ring one pixel in.
		float rim = step(n, 0.5);
		float n2 = min(min(A_AT(UV + vec2(px.x * 2.0, 0.0)), A_AT(UV - vec2(px.x * 2.0, 0.0))),
			min(A_AT(UV + vec2(0.0, px.y * 2.0)), A_AT(UV - vec2(0.0, px.y * 2.0))));
		float rim2 = step(n2, 0.5) * (1.0 - rim);
		// Seams: noticeably darker than the pixels around it.
		vec3 t = texture(TEXTURE, UV).rgb;
		vec3 avg = (texture(TEXTURE, UV + vec2(px.x, 0.0)).rgb + texture(TEXTURE, UV - vec2(px.x, 0.0)).rgb
			+ texture(TEXTURE, UV + vec2(0.0, px.y)).rgb + texture(TEXTURE, UV - vec2(0.0, px.y)).rgb) * 0.25;
		float seam = smoothstep(0.04, 0.12, dot(avg - t, vec3(0.333))) * (1.0 - rim);
		c.rgb = mix(c.rgb, glow_color.rgb * 1.3, clamp((rim * 0.95 + rim2 * 0.4) * k, 0.0, 1.0));
		c.rgb += glow_color.rgb * seam * 0.8 * k;
	}
	COLOR = c;
}
