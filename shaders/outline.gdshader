shader_type canvas_item;
// One-pixel outline around a sprite (v0.71), so the hunter reads clearly on any floor.

uniform vec4 outline_color : source_color = vec4(0.75, 0.93, 1.0, 0.85);

// Alpha at uv, 0 outside the texture. A macro, not a function: passing TEXTURE to a function
// trips a Godot shader-compiler error (custom_samplers).
#define A_AT(uv) ((uv).x < 0.0 || (uv).y < 0.0 || (uv).x > 1.0 || (uv).y > 1.0 ? 0.0 : texture(TEXTURE, (uv)).a)

void fragment() {
	vec4 c = COLOR;
	if (texture(TEXTURE, UV).a < 0.5) {
		vec2 px = TEXTURE_PIXEL_SIZE;
		float m = max(max(A_AT(UV + vec2(px.x, 0.0)), A_AT(UV - vec2(px.x, 0.0))),
			max(A_AT(UV + vec2(0.0, px.y)), A_AT(UV - vec2(0.0, px.y))));
		c = vec4(outline_color.rgb, outline_color.a * step(0.5, m));
	}
	COLOR = c;
}
