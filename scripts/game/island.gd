extends Node3D
## Île façon Animal Crossing : herbe, petit rebord, plage de sable et mer animée.
## Le contour est donné par radius_at() ; le shader de la mer utilise la même formule.

const RADIUS := 14.0
const BEACH := 3.0 # largeur de la plage, rebord compris
const LIP := 0.15 # largeur du petit rebord entre l'herbe et le sable
const LIP_Y := -0.12 # hauteur en bas du rebord
const RIM_Y := -0.45 # hauteur du bord extérieur du sable (sous l'eau)
const WATER_Y := -0.28
const WATERLINE := 1.47 # distance entre le bord extérieur du sable et la ligne d'eau
const SHORE_MARGIN := 1.6 # le joueur s'arrête juste avant d'entrer dans l'eau
const SEGMENTS := 128
const CURVE := 0.004 # courbure « rondin » façon Animal Crossing
const SEA_SIZE := 240.0

const FLAT_SHADER := """
shader_type spatial;
render_mode cull_back, diffuse_lambert, specular_disabled;
uniform vec3 color : source_color;
uniform float focus_z = 0.0;
uniform float curve = 0.0;
varying vec3 wpos;
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float dz = wpos.z - focus_z;
	VERTEX.y -= curve * dz * dz;
}
void fragment() {
	ALBEDO = color;
	ROUGHNESS = 1.0;
}
"""

const GRASS_SHADER := """
shader_type spatial;
render_mode cull_back, diffuse_lambert, specular_disabled;
uniform vec3 color_a = vec3(0.27, 0.60, 0.23);
uniform vec3 color_b = vec3(0.23, 0.54, 0.20);
uniform float focus_z = 0.0;
uniform float curve = 0.0;
varying vec3 wpos;
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float dz = wpos.z - focus_z;
	VERTEX.y -= curve * dz * dz;
}
void fragment() {
	// Motif de petits triangles.
	vec2 p = wpos.xz / 1.2;
	p.x += mod(floor(p.y), 2.0) * 0.5;
	vec2 f = fract(p) - 0.5;
	float tri = step(abs(f.x) * 1.8, f.y + 0.25) * step(f.y, 0.22);
	ALBEDO = mix(color_a, color_b, tri);
	ROUGHNESS = 1.0;
}
"""

const WATER_SHADER := """
shader_type spatial;
render_mode cull_back, diffuse_lambert, specular_disabled;
uniform vec3 shallow : source_color = vec3(0.50, 0.87, 0.84);
uniform vec3 deep : source_color = vec3(0.16, 0.55, 0.79);
uniform vec3 foam : source_color = vec3(0.96, 0.99, 1.0);
uniform float radius;
uniform float waterline;
uniform float focus_z = 0.0;
uniform float curve = 0.0;
varying vec3 wpos;
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float dz = wpos.z - focus_z;
	VERTEX.y -= curve * dz * dz;
}
void fragment() {
	float a = atan(wpos.z, wpos.x);
	float r = radius * (1.0 + 0.07 * sin(3.0 * a + 0.6) + 0.045 * sin(5.0 * a + 2.1));
	// Distance à la plage (0 = là où l'eau touche le sable).
	float d = length(wpos.xz) - (r - waterline);
	vec3 col = mix(shallow, deep, smoothstep(0.5, 9.0, d));
	// Écume au bord, qui avance et recule.
	float wobble = sin(a * 23.0 + TIME * 1.3) * 0.07 + sin(TIME * 1.6) * 0.14;
	float edge = 1.0 - smoothstep(0.22, 0.30, d + wobble);
	// Vaguelettes qui reviennent vers la plage.
	float w = fract(d * 0.45 + TIME * 0.22 + sin(a * 9.0) * 0.08);
	float wave = smoothstep(0.88, 0.93, w) * (1.0 - smoothstep(0.93, 0.98, w));
	wave *= 1.0 - smoothstep(1.5, 4.5, d);
	// Reflets au large.
	float s = sin(wpos.x * 0.9 + TIME * 0.7) * sin(wpos.z * 1.3 - TIME * 0.5);
	col = mix(col, foam, smoothstep(0.93, 1.0, s) * 0.25);
	ALBEDO = mix(col, foam, max(edge, wave * 0.7));
	ROUGHNESS = 1.0;
}
"""


var _materials: Array[ShaderMaterial] = []


func _ready() -> void:
	_build_land()
	_build_water()


## Centre de la courbure : la profondeur regardée par la caméra (celle du personnage).
func set_focus(z: float) -> void:
	for m in _materials:
		m.set_shader_parameter("focus_z", z)


func _material(code: String) -> ShaderMaterial:
	var shader := Shader.new()
	shader.code = code
	var m := ShaderMaterial.new()
	m.shader = shader
	m.set_shader_parameter("curve", CURVE)
	_materials.append(m)
	return m


## Distance du centre au bord extérieur du sable dans la direction a.
static func radius_at(a: float) -> float:
	return RADIUS * (1.0 + 0.07 * sin(3.0 * a + 0.6) + 0.045 * sin(5.0 * a + 2.1))


## Hauteur du sol sous une position.
static func height_at(pos: Vector3) -> float:
	var d := Vector2(pos.x, pos.z).length()
	var grass_edge := radius_at(atan2(pos.z, pos.x)) - BEACH
	if d <= grass_edge:
		return 0.0
	if d <= grass_edge + LIP:
		return lerpf(0.0, LIP_Y, (d - grass_edge) / LIP)
	return lerpf(LIP_Y, RIM_Y, clampf((d - grass_edge - LIP) / (BEACH - LIP), 0.0, 1.0))


## Ramène une position sur la partie praticable (le personnage glisse le long du rivage).
static func clamp_to_shore(pos: Vector3) -> Vector3:
	var flat := Vector2(pos.x, pos.z)
	flat = flat.limit_length(radius_at(atan2(pos.z, pos.x)) - SHORE_MARGIN)
	var out := Vector3(flat.x, 0.0, flat.y)
	out.y = height_at(out)
	return out


func _build_land() -> void:
	var grass := _material(GRASS_SHADER)
	# Chaque anneau est défini par (retrait depuis le bord extérieur, hauteur).
	_add_band(Vector2(-1.0, 0.0), Vector2(BEACH, 0.0), grass, 24)
	_add_band(Vector2(BEACH, 0.0), Vector2(BEACH - LIP, LIP_Y), _flat_mat(Color("#5E9E3F")), 1)
	_add_band(Vector2(BEACH - LIP, LIP_Y), Vector2(0.0, RIM_Y), _flat_mat(Color("#F1DDA4")), 6)


func _flat_mat(color: Color) -> ShaderMaterial:
	var m := _material(FLAT_SHADER)
	m.set_shader_parameter("color", color)
	return m


## Bande entre deux contours, découpée en anneaux pour pouvoir se courber.
## Un retrait négatif désigne le centre de l'île.
func _add_band(inner: Vector2, outer: Vector2, mat: Material, steps: int) -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in SEGMENTS:
		var a0 := TAU * i / SEGMENTS
		var a1 := TAU * (i + 1) / SEGMENTS
		for j in steps:
			var t0 := float(j) / steps
			var t1 := float(j + 1) / steps
			var in0 := _band_point(a0, inner, outer, t0)
			var in1 := _band_point(a1, inner, outer, t0)
			var out0 := _band_point(a0, inner, outer, t1)
			var out1 := _band_point(a1, inner, outer, t1)
			var tris := [in0, out0, out1]
			if inner.x >= 0.0 or j > 0:
				tris.append_array([in0, out1, in1])
			for p: Vector3 in tris:
				st.set_normal(Vector3.UP)
				st.add_vertex(p)
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = mat
	add_child(mi)


func _band_point(a: float, inner: Vector2, outer: Vector2, t: float) -> Vector3:
	return _ring_point(a, inner).lerp(_ring_point(a, outer), t)


func _ring_point(a: float, ring: Vector2) -> Vector3:
	if ring.x < 0.0:
		return Vector3(0.0, ring.y, 0.0)
	var r := radius_at(a) - ring.x
	return Vector3(cos(a) * r, ring.y, sin(a) * r)


func _build_water() -> void:
	var mat := _material(WATER_SHADER)
	mat.set_shader_parameter("radius", RADIUS)
	mat.set_shader_parameter("waterline", WATERLINE)
	# La mer est un grand plan opaque : le sable plus bas que WATER_Y est caché dessous.
	var plane := PlaneMesh.new()
	plane.size = Vector2(SEA_SIZE, SEA_SIZE)
	plane.subdivide_width = 48
	plane.subdivide_depth = 240
	var water := MeshInstance3D.new()
	water.mesh = plane
	water.material_override = mat
	water.position.y = WATER_Y
	add_child(water)
