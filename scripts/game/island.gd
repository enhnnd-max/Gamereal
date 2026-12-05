extends Node3D
## Île façon Animal Crossing : herbe à petits triangles, rebord de terre orange festonné,
## plage de sable, mer calme aux reflets roses, arbres, cerisiers, buissons et rochers.

const RADIUS := 18.0 # distance moyenne du centre au bord extérieur du sable
const BEACH := 4.0 # largeur de la plage, rebord compris
const CLIFF := 0.35 # largeur du rebord entre l'herbe et le sable
const CLIFF_Y := -0.40 # hauteur au pied du rebord
const RIM_Y := -0.80 # hauteur du bord extérieur du sable (sous l'eau)
const WATER_Y := -0.60
const WATERLINE := 1.825 # distance entre le bord extérieur du sable et la ligne d'eau
const SHORE_MARGIN := 2.0 # le joueur s'arrête juste avant d'entrer dans l'eau
const SEGMENTS := 360
const CURVE := 0.014 # courbure « rondin » façon Animal Crossing
const SEA_SIZE := 240.0
const PLAYER_RADIUS := 0.28

const BEND := """
uniform float focus_z = 0.0;
uniform float curve = 0.0;
varying vec3 wpos;
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float dz = wpos.z - focus_z;
	VERTEX.y -= curve * dz * dz;
}
"""

const COAST := """
uniform float radius;
uniform float waterline;
// Distance à la ligne d'eau (positive vers le large). Même formule que radius_at().
float coast_distance(vec2 p) {
	float a = atan(p.y, p.x);
	float r = radius * (1.0 + 0.07 * sin(3.0 * a + 0.6) + 0.045 * sin(5.0 * a + 2.1));
	return length(p) - (r - waterline);
}
"""

const NOISE := """
float hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
		mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
"""

const HEADER := """
shader_type spatial;
render_mode cull_back, diffuse_lambert, specular_disabled;
"""

const GRASS_CODE := """
uniform vec3 base : source_color = vec3(0.49, 0.62, 0.22);
uniform vec3 warm : source_color = vec3(0.63, 0.69, 0.25);
uniform vec3 tri_light : source_color = vec3(0.72, 0.76, 0.31);
uniform vec3 shade : source_color = vec3(0.41, 0.55, 0.20);
void fragment() {
	vec2 p = wpos.xz;
	// Grandes taches douces.
	vec3 col = mix(base, warm, smoothstep(0.35, 0.75, noise(p * 0.28)));
	// Petits triangles clairs et foncés, semés au hasard.
	vec2 g = p / 0.36;
	g.x += mod(floor(g.y), 2.0) * 0.5;
	vec2 cell = floor(g);
	vec2 f = fract(g) - 0.5;
	float up = hash(cell + 7.0) > 0.5 ? 1.0 : -1.0;
	f.y *= up;
	float tri = step(-0.28, f.y) * step(abs(f.x) * 1.7 + f.y, 0.28);
	float density = noise(p * 0.55 + 11.0);
	float pick = hash(cell);
	col = mix(col, tri_light, tri * step(pick, density * 0.7));
	col = mix(col, shade, tri * step(0.9, pick));
	ALBEDO = col;
	ROUGHNESS = 1.0;
}
"""

const CLIFF_CODE := """
uniform vec3 top_color : source_color = vec3(0.93, 0.60, 0.30);
uniform vec3 low_color : source_color = vec3(0.78, 0.42, 0.22);
void fragment() {
	float a = atan(wpos.z, wpos.x);
	vec3 col = mix(low_color, top_color, smoothstep(-0.38, -0.14, wpos.y + noise(vec2(a * 40.0, 0.0)) * 0.08));
	col *= 0.9 + 0.2 * noise(vec2(a * 90.0, wpos.y * 9.0));
	ALBEDO = col;
	ROUGHNESS = 1.0;
}
"""

const SAND_CODE := """
uniform vec3 dry : source_color = vec3(0.98, 0.81, 0.50);
uniform vec3 pale : source_color = vec3(0.99, 0.86, 0.58);
uniform vec3 grain : source_color = vec3(0.89, 0.68, 0.40);
uniform vec3 wet : source_color = vec3(0.74, 0.55, 0.37);
void fragment() {
	vec2 p = wpos.xz;
	vec3 col = mix(dry, pale, smoothstep(0.3, 0.8, noise(p * 0.5)));
	vec2 g = p / 0.22;
	float dotm = 1.0 - smoothstep(0.10, 0.20, length(fract(g) - 0.5));
	col = mix(col, grain, dotm * step(0.93, hash(floor(g))));
	// Sable mouillé au bord de l'eau.
	col = mix(col, wet, smoothstep(-0.6, -0.1, coast_distance(p)));
	ALBEDO = col;
	ROUGHNESS = 1.0;
}
"""

const WATER_CODE := """
uniform vec3 shallow : source_color = vec3(0.40, 0.47, 0.50);
uniform vec3 deep : source_color = vec3(0.17, 0.27, 0.36);
uniform vec3 reflection : source_color = vec3(0.86, 0.63, 0.64);
uniform vec3 foam : source_color = vec3(0.97, 0.93, 0.90);
void fragment() {
	vec2 p = wpos.xz;
	float d = coast_distance(p);
	vec3 col = mix(shallow, deep, smoothstep(0.2, 4.0, d));
	// Le ciel rose se reflète de plus en plus vers l'horizon.
	float distant = smoothstep(3.0, 22.0, focus_z - p.y);
	col = mix(col, reflection, distant * 0.75);
	// Longs reflets qui ondulent.
	float n = noise(vec2(p.x * 0.7 + TIME * 0.15, p.y * 2.6 - TIME * 0.35));
	col = mix(col, reflection, smoothstep(0.68, 0.9, n) * 0.35);
	col = mix(col, foam, smoothstep(0.86, 0.94, noise(p * 2.2 + vec2(TIME * 0.2, 0.0))) * 0.15);
	// Liseré d'écume qui avance et recule.
	float wobble = noise(p * 1.8 + TIME * 0.3) * 0.16 + sin(TIME * 1.4) * 0.09;
	float edge = 1.0 - smoothstep(0.12, 0.24, d + wobble - 0.08);
	ALBEDO = mix(col, foam, edge * 0.85);
	ROUGHNESS = 1.0;
}
"""

const LEAF_WIND_CODE := """
shader_type spatial;
render_mode cull_disabled, diffuse_lambert, specular_disabled;
uniform float wind_phase = 0.0;
uniform float wind_strength = 0.045;
varying vec4 leaf_color;
void vertex() {
	leaf_color = COLOR;
	vec3 world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float gust = sin(TIME * 1.05 + wind_phase + world.x * 0.31 + world.z * 0.24);
	float flutter = cos(TIME * 1.7 + wind_phase * 1.3 + world.x * 0.72 - world.z * 0.53);
	float bend = COLOR.a;
	VERTEX.x += gust * wind_strength * bend;
	VERTEX.z += flutter * wind_strength * 0.32 * bend;
	VERTEX.y += max(gust, 0.0) * wind_strength * 0.10 * bend;
}
void fragment() {
	ALBEDO = leaf_color.rgb;
	ROUGHNESS = 0.92;
}
"""

## Arbres : (x, z, type, taille). Types : 0 = feuillu, 1 = cerisier.
const TREES := [
	[-3.2, -3.4, 1, 1.0], [3.4, -6.5, 0, 1.0], [-1.0, -9.5, 1, 0.9], [-7.5, -6.0, 0, 1.05],
	[-6.5, 3.5, 1, 1.0], [8.0, -3.0, 0, 0.95], [6.5, 6.0, 1, 0.9], [-9.5, -0.5, 0, 1.0],
]
## Buissons : (x, z, type, taille).
const BUSHES := [
	[4.6, 2.6, 0, 1.0], [-3.8, 4.6, 1, 0.9], [1.8, -8.0, 0, 0.8], [-8.8, -3.2, 1, 0.8], [9.2, 2.0, 0, 0.9],
]
## Rochers sur la plage : (angle, retrait depuis le bord du sable, taille).
const ROCKS := [[0.5, 2.5, 0.55], [1.35, 2.2, 0.4], [1.9, 2.7, 0.3], [3.3, 2.3, 0.6], [4.4, 2.6, 0.45], [5.6, 2.2, 0.35]]

var _materials: Array[ShaderMaterial] = []
var _props: Array[Node3D] = []
## Obstacles ronds : (x, z, rayon).
var _obstacles: Array[Vector3] = []
var _rng := RandomNumberGenerator.new()


func _ready() -> void:
	_rng.seed = 2026
	_build_land()
	_build_water()
	_build_plants()
	_build_rocks()
	set_focus(0.0)


## Centre de la courbure : la profondeur regardée par la caméra (celle du personnage).
## Le terrain se courbe dans les shaders ; les objets posés dessus descendent d'un bloc.
func set_focus(z: float) -> void:
	for m in _materials:
		m.set_shader_parameter("focus_z", z)
	for prop in _props:
		var dz := prop.position.z - z
		prop.position.y = float(prop.get_meta("ground_y")) - CURVE * dz * dz


## Distance du centre au bord extérieur du sable dans la direction a.
static func radius_at(a: float) -> float:
	return RADIUS * (1.0 + 0.07 * sin(3.0 * a + 0.6) + 0.045 * sin(5.0 * a + 2.1))


## Distance du centre au bord festonné de l'herbe.
static func grass_edge_at(a: float) -> float:
	return radius_at(a) - BEACH + 0.22 * sqrt(absf(sin(a * 30.0)))


## Hauteur du sol sous une position.
static func height_at(pos: Vector3) -> float:
	var a := atan2(pos.z, pos.x)
	var d := Vector2(pos.x, pos.z).length()
	var edge := grass_edge_at(a)
	if d <= edge:
		return 0.0
	if d <= edge + CLIFF:
		return lerpf(0.0, CLIFF_Y, (d - edge) / CLIFF)
	var t := (d - edge - CLIFF) / maxf(radius_at(a) - edge - CLIFF, 0.01)
	return lerpf(CLIFF_Y, RIM_Y, clampf(t, 0.0, 1.0))


## Position praticable la plus proche : contourne les obstacles et reste hors de l'eau.
func walkable(pos: Vector3) -> Vector3:
	var flat := Vector2(pos.x, pos.z)
	for o in _obstacles:
		var center := Vector2(o.x, o.y)
		var away := flat - center
		var min_dist := o.z + PLAYER_RADIUS
		if away.length() < min_dist:
			flat = center + away.normalized() * min_dist
	flat = flat.limit_length(radius_at(atan2(flat.y, flat.x)) - SHORE_MARGIN)
	var out := Vector3(flat.x, 0.0, flat.y)
	out.y = height_at(out)
	return out


# --- Terrain ---

func _material(code: String) -> ShaderMaterial:
	var shader := Shader.new()
	shader.code = code
	var m := ShaderMaterial.new()
	m.shader = shader
	m.set_shader_parameter("curve", CURVE)
	m.set_shader_parameter("radius", RADIUS)
	m.set_shader_parameter("waterline", WATERLINE)
	_materials.append(m)
	return m


func _build_land() -> void:
	var grass := _material(HEADER + BEND + NOISE + GRASS_CODE)
	var cliff := _material(HEADER + BEND + NOISE + CLIFF_CODE)
	var sand := _material(HEADER + BEND + NOISE + COAST + SAND_CODE)
	var lip := _material(HEADER + BEND + NOISE + GRASS_CODE)
	lip.set_shader_parameter("base", Color("#8DAA35"))
	lip.set_shader_parameter("warm", Color("#A9BA3E"))
	# Chaque point du profil : (distance depuis le bord de l'herbe, hauteur).
	# Un point -1 désigne le centre de l'île, un point -2 le bord extérieur du sable.
	_add_band(Vector2(-1.0, 0.0), Vector2(0.0, 0.0), grass, 32, 0.0)
	_add_band(Vector2(0.0, 0.0), Vector2(0.10, -0.03), lip, 1, 0.2)
	_add_band(Vector2(0.10, -0.03), Vector2(0.14, -0.13), lip, 1, 0.7)
	_add_band(Vector2(0.14, -0.13), Vector2(0.28, -0.22), cliff, 1, 0.6)
	_add_band(Vector2(0.28, -0.22), Vector2(CLIFF, CLIFF_Y), cliff, 1, 0.9)
	_add_band(Vector2(CLIFF, CLIFF_Y), Vector2(-2.0, RIM_Y), sand, 8, 0.0)


## Bande entre deux points du profil, découpée en anneaux pour pouvoir se courber.
## slope : 0 = normale vers le haut, 1 = normale vers l'extérieur.
func _add_band(inner: Vector2, outer: Vector2, mat: Material, steps: int, slope: float) -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in SEGMENTS:
		var a0 := TAU * i / SEGMENTS
		var a1 := TAU * (i + 1) / SEGMENTS
		var n0 := Vector3(cos(a0) * slope, 1.0 - slope * 0.7, sin(a0) * slope).normalized()
		var n1 := Vector3(cos(a1) * slope, 1.0 - slope * 0.7, sin(a1) * slope).normalized()
		for j in steps:
			var t0 := float(j) / steps
			var t1 := float(j + 1) / steps
			var in0 := _band_point(a0, inner, outer, t0)
			var in1 := _band_point(a1, inner, outer, t0)
			var out0 := _band_point(a0, inner, outer, t1)
			var out1 := _band_point(a1, inner, outer, t1)
			var points := [in0, out0, out1]
			var normals := [n0, n0, n1]
			if inner.x != -1.0 or j > 0:
				points.append_array([in0, out1, in1])
				normals.append_array([n0, n1, n1])
			for k in points.size():
				st.set_normal(normals[k])
				st.add_vertex(points[k])
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = mat
	add_child(mi)


func _band_point(a: float, inner: Vector2, outer: Vector2, t: float) -> Vector3:
	return _ring_point(a, inner).lerp(_ring_point(a, outer), t)


func _ring_point(a: float, ring: Vector2) -> Vector3:
	if ring.x == -1.0:
		return Vector3(0.0, ring.y, 0.0)
	var r := radius_at(a) if ring.x == -2.0 else grass_edge_at(a) + ring.x
	return Vector3(cos(a) * r, ring.y, sin(a) * r)


func _build_water() -> void:
	var mat := _material(HEADER + BEND + NOISE + COAST + WATER_CODE)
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


# --- Décor ---

func _flat_mat(color: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = 1.0
	m.metallic_specular = 0.0
	return m


func _add_prop(pos: Vector3) -> Node3D:
	var prop := Node3D.new()
	prop.position = pos
	prop.set_meta("ground_y", pos.y)
	add_child(prop)
	_props.append(prop)
	return prop


func _add_mesh(parent: Node3D, mesh: Mesh, mat: Material, pos: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = pos
	parent.add_child(mi)
	return mi


func _ball(segments: int, rings: int) -> SphereMesh:
	var s := SphereMesh.new()
	s.radius = 1.0
	s.height = 2.0
	s.radial_segments = segments
	s.rings = rings
	return s


## Touffes réparties sur un ellipsoïde, fusionnées en un seul maillage.
func _tufts(size: Vector3, count: int, tuft: float, lift: float) -> ArrayMesh:
	var ball := _ball(7, 4)
	var st := SurfaceTool.new()
	for i in count:
		# Spirale de Fibonacci : répartition régulière sur la sphère.
		var y := 1.0 - 2.0 * (i + 0.5) / count
		var r := sqrt(1.0 - y * y)
		var a := i * 2.39996
		var dir := Vector3(cos(a) * r, y, sin(a) * r)
		var s := tuft * _rng.randf_range(0.8, 1.2)
		var pos := dir * size * _rng.randf_range(0.92, 1.05) + Vector3(0.0, lift, 0.0)
		st.append_from(ball, 0, Transform3D(Basis.from_scale(Vector3(s, s * 0.8, s)), pos))
	return st.commit()


## Feuille volumétrique pointue, fusionnée dans le maillage de couronne.
func _append_leaf(st: SurfaceTool, origin: Vector3, basis: Basis, length: float, width: float, color: Color, bend: float) -> void:
	const LONG_STEPS := 6
	const RING_SIDES := 6
	for segment in LONG_STEPS:
		var t0 := float(segment) / LONG_STEPS
		var t1 := float(segment + 1) / LONG_STEPS
		for side in RING_SIDES:
			var a0 := TAU * side / RING_SIDES
			var a1 := TAU * (side + 1) / RING_SIDES
			var p00 := _leaf_point(t0, a0, origin, basis, length, width)
			var p01 := _leaf_point(t0, a1, origin, basis, length, width)
			var p10 := _leaf_point(t1, a0, origin, basis, length, width)
			var p11 := _leaf_point(t1, a1, origin, basis, length, width)
			var leaf_tint := Color(color.r, color.g, color.b, bend)
			st.set_color(leaf_tint)
			st.add_vertex(p00)
			st.add_vertex(p10)
			st.add_vertex(p11)
			st.add_vertex(p00)
			st.add_vertex(p11)
			st.add_vertex(p01)


func _leaf_point(t: float, angle: float, origin: Vector3, basis: Basis, length: float, width: float) -> Vector3:
	var taper := sin(PI * t)
	var local := Vector3(length * t, cos(angle) * width * 0.5 * taper, sin(angle) * 0.038 * taper)
	return origin + basis * local


## Trois étages de feuilles et de cœurs ellipsoïdaux donnent une silhouette en relief.
func _leaf_canopy_mesh(palette: Array) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var tiers := [
		[3.55, 0.56, 0.60, 18, 0.66, 0.39],
		[2.96, 0.84, 0.92, 26, 0.73, 0.44],
		[2.38, 1.02, 1.10, 34, 0.78, 0.48],
	]
	for tier_index in tiers.size():
		var tier: Array = tiers[tier_index]
		var y := float(tier[0])
		var rx := float(tier[1])
		var rz := float(tier[2])
		var count := int(tier[3])
		for i in count:
			var angle := TAU * (float(i) + 0.19 * (tier_index % 2)) / count + _rng.randf_range(-0.055, 0.055)
			var direction := Vector3(cos(angle), -_rng.randf_range(0.12, 0.26), sin(angle)).normalized()
			var width_axis := (Vector3.UP - direction * direction.dot(Vector3.UP)).normalized()
			var depth_axis := direction.cross(width_axis).normalized()
			var basis := Basis(direction, width_axis, depth_axis)
			basis = basis * Basis(Vector3.RIGHT, _rng.randf_range(-0.78, 0.78))
			var root := Vector3(cos(angle) * rx * 0.48, y + _rng.randf_range(-0.13, 0.13), sin(angle) * rz * 0.48)
			var color_pick := _rng.randf()
			var color: Color = palette[1] if color_pick < 0.62 else palette[2] if color_pick < 0.88 else palette[0]
			var sway_weight := 0.45 + tier_index * 0.20
			_append_leaf(st, root, basis, float(tier[4]) * _rng.randf_range(0.88, 1.12), float(tier[5]) * _rng.randf_range(0.82, 1.12), color, sway_weight)
	st.index()
	st.generate_normals()
	return st.commit()


func _canopy_core_mesh() -> ArrayMesh:
	var ball := _ball(16, 8)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var cores := [
		[Vector3(0.66, 0.62, 0.68), 3.48],
		[Vector3(0.97, 0.69, 0.98), 2.94],
		[Vector3(1.16, 0.66, 1.18), 2.37],
	]
	for core_data in cores:
		var size: Vector3 = core_data[0]
		var position := Vector3(0.0, float(core_data[1]), 0.0)
		st.append_from(ball, 0, Transform3D(Basis.from_scale(size), position))
	return st.commit()


func _build_plants() -> void:
	# Feuillus et cerisiers partagent la forme, mais gardent chacun leur palette.
	var palettes := [
		[Color("#4E8530"), Color("#6FA83B"), Color("#97C34C")],
		[Color("#E79AA4"), Color("#F7B9BD"), Color("#FFDCDA")],
	]
	var core := _ball(16, 8)
	var canopy_cores := _canopy_core_mesh()
	var canopies := [_leaf_canopy_mesh(palettes[0]), _leaf_canopy_mesh(palettes[1])]
	var bush := _tufts(Vector3(0.55, 0.40, 0.55), 36, 0.22, 0.0)
	var bush_top := _tufts(Vector3(0.64, 0.50, 0.64), 22, 0.11, 0.05)

	var trunk := CylinderMesh.new()
	trunk.top_radius = 0.17
	trunk.bottom_radius = 0.31
	trunk.height = 1.72
	trunk.radial_segments = 10
	var root := _ball(10, 5)
	var bark := _flat_mat(Color("#96602F"))
	var leaf_shader := Shader.new()
	leaf_shader.code = LEAF_WIND_CODE

	for t in TREES:
		var tree_type := int(t[2])
		var pal: Array = palettes[tree_type]
		var tree := _add_prop(Vector3(t[0], 0.0, t[1]))
		tree.scale = Vector3.ONE * float(t[3])
		_add_mesh(tree, trunk, bark, Vector3(0.0, 0.86, 0.0))
		for i in 4:
			var a := TAU * i / 4.0 + 0.35
			var foot := _add_mesh(tree, root, bark, Vector3(sin(a) * 0.22, 0.08, cos(a) * 0.22))
			foot.scale = Vector3(0.16, 0.12, 0.39)
			foot.rotation.y = a
		_add_mesh(tree, canopy_cores, _flat_mat(pal[0]))
		var leaf_mat := ShaderMaterial.new()
		leaf_mat.shader = leaf_shader
		leaf_mat.set_shader_parameter("wind_phase", _rng.randf_range(0.0, TAU))
		leaf_mat.set_shader_parameter("wind_strength", _rng.randf_range(0.035, 0.052))
		_add_mesh(tree, canopies[tree_type], leaf_mat)
		_obstacles.append(Vector3(t[0], t[1], 0.38 * float(t[3])))

	for b in BUSHES:
		var pal: Array = palettes[b[2]]
		var prop := _add_prop(Vector3(b[0], 0.0, b[1]))
		prop.scale = Vector3.ONE * float(b[3])
		var heart := _add_mesh(prop, core, _flat_mat(pal[0]), Vector3(0.0, 0.38, 0.0))
		heart.scale = Vector3(0.52, 0.40, 0.52)
		_add_mesh(prop, bush, _flat_mat(pal[1]), Vector3(0.0, 0.40, 0.0))
		_add_mesh(prop, bush_top, _flat_mat(pal[2]), Vector3(0.0, 0.40, 0.0))
		_obstacles.append(Vector3(b[0], b[1], 0.6 * float(b[3])))


func _build_rocks() -> void:
	var stone := _ball(7, 4)
	var mat := _flat_mat(Color("#8E7667"))
	for data in ROCKS:
		var a: float = data[0]
		var r := radius_at(a) - float(data[1])
		var size: float = data[2]
		var pos := Vector3(cos(a) * r, 0.0, sin(a) * r)
		pos.y = height_at(pos)
		var rock := _add_prop(pos)
		var mi := _add_mesh(rock, stone, mat, Vector3(0.0, size * 0.25, 0.0))
		mi.scale = Vector3(size, size * 0.65, size * 0.85)
		mi.rotation.y = a * 3.0
		_obstacles.append(Vector3(pos.x, pos.z, size * 0.85))
