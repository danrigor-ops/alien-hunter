shader_type canvas_item;
// Shows only the horizontal band y_min..y_max (node-local pixels) of a sprite.
// The hunter is drawn three times with this to mix helmet, upper-body and lower-body art.
uniform float y_min = -10000.0;
uniform float y_max = 10000.0;
varying float local_y;

void vertex() {
	local_y = VERTEX.y;
}

void fragment() {
	if (local_y < y_min || local_y >= y_max) {
		discard;
	}
}
