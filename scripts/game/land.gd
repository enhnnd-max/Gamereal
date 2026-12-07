extends Node3D
## Le terrain acheté : une route en bas de l'écran, une grande forêt de l'autre côté,
## et ton terrain clôturé, envahi d'arbres, de hautes herbes et de gros cailloux.
## Même courbure « rondin » et même interface que l'île (obstacles, objets ramassables).
## La caméra regarde toujours vers -Z : le terrain s'étend vers le haut de l'écran.

const Island := preload("res://scripts/game/island.gd")

const CURVE := 0.0 # horizon droit (la courbure « rondin » façon Animal Crossing est coupée)
const PLAYER_RADIUS := 0.28
const ROAD_HALF := 3.6 # demi-largeur de la chaussée
const FENCE_Z := -6.0 # clôture côté route
const PLOT_X := 22.0 # demi-largeur du terrain
const PLOT_BACK := -46.0 # fond du terrain
const GATE_HALF := 2.6 # demi-largeur du portail
const BOUND_X := 60.0
const ROAD_EDGE := 5.4 # limite praticable de chaque côté de la route
const SPAWN := Vector3(0.0, 0.0, -8.0) # juste derrière le portail
const SPAWN_CLEAR := Rect2(-3.2, -18.0, 6.4, 12.0) # allée dégagée devant l'entrée
const GROUND_SIZE := 1600.0

## Les trois boules d'un feuillu : (taille, hauteur).
const CANOPY_CORES := [
	[Vector3(0.66, 0.62, 0.68), 3.48],
	[Vector3(0.97, 0.69, 0.98), 2.94],
	[Vector3(1.16, 0.66, 1.18), 2.37],
]

## Si tu changes les mesures plus haut, change aussi les nombres dans ce shader.
const GROUND_CODE := """
void fragment() {
	vec2 p = wpos.xz;
	vec3 col = mix(vec3(0.49, 0.62, 0.22), vec3(0.63, 0.69, 0.25), smoothstep(0.35, 0.75, noise(p * 0.28)));
	vec2 g = p / 0.36;
	g.x += mod(floor(g.y), 2.0) * 0.5;
	vec2 cell = floor(g);
	vec2 f = fract(g) - 0.5;
	float up = hash(cell + 7.0) > 0.5 ? 1.0 : -1.0;
	f.y *= up;
	float tri = step(-0.28, f.y) * step(abs(f.x) * 1.7 + f.y, 0.28);
	float density = noise(p * 0.55 + 11.0);
	float pick = hash(cell);
	col = mix(col, vec3(0.72, 0.76, 0.31), tri * step(pick, density * 0.7));
	col = mix(col, vec3(0.41, 0.55, 0.20), tri * step(0.9, pick));
	// Ton terrain : végétation plus sauvage, un peu plus sombre.
	float inside = step(-22.0, p.x) * step(p.x, 22.0) * step(-46.0, p.y) * step(p.y, -6.0);
	col = mix(col, col * vec3(0.78, 0.88, 0.70), inside);
	// Route : bas-côtés en terre, chaussée, lignes.
	float az = abs(p.y);
	float shoulder = step(3.6, az) * step(az, 5.2);
	vec3 dirt = mix(vec3(0.76, 0.62, 0.42), vec3(0.68, 0.54, 0.36), noise(p * 1.3));
	col = mix(col, dirt, shoulder);
	float road = 1.0 - step(3.6, az);
	vec3 asphalt = vec3(0.33, 0.33, 0.37) * (0.95 + 0.1 * noise(p * 2.0));
	col = mix(col, asphalt, road);
	float edge = step(3.0, az) * step(az, 3.18);
	float dash = step(az, 0.09) * step(mod(p.x, 5.0), 2.6);
	col = mix(col, vec3(0.95, 0.93, 0.85), max(edge, dash) * road);
	ALBEDO = col;
	ROUGHNESS = 1.0;
}
"""

const PROP_CODE := """
uniform vec3 tint : source_color = vec3(1.0);
void fragment() {
	ALBEDO = tint * COLOR.rgb;
	ROUGHNESS = 1.0;
}
"""

var _materials: Array[ShaderMaterial] = []
var _prop_shader: Shader
var _collectibles: Array[Node3D] = []
## Obstacles ronds : (x, z, rayon).
var _obstacles: Array[Vector3] = []
var _dug: Dictionary = {} # Vector2i (case) -> Node3D (la terre retournée)
var _lawn: Dictionary = {} # Vector2i (case) -> Node3D (le gazon semé)
var _dug_mesh: BoxMesh
var _ridge_mesh: BoxMesh
var _dug_mat: StandardMaterial3D
var _ridge_mat: StandardMaterial3D
var _rng := RandomNumberGenerator.new()
var _bark: ShaderMaterial
var _canopy_hi: ArrayMesh
var _trunk_mesh: CylinderMesh


func _ready() -> void:
	_rng.seed = 4242
	_prop_shader = Shader.new()
	_prop_shader.code = Island.HEADER + Island.BEND + PROP_CODE
	_bark = _tint_mat(Color("#96602F"))
	_build_ground()
	_build_fence()
	_build_forest()
	_build_plot_trees()
	_build_rocks()
	_build_grass()
	set_focus(0.0)


# --- Interface commune avec l'île -------------------------------------------

func spawn_position() -> Vector3:
	return SPAWN


## Centre de la courbure : la profondeur regardée par la caméra.
func set_focus(z: float) -> void:
	for m in _materials:
		m.set_shader_parameter("focus_z", z)


## Position praticable la plus proche : contourne les obstacles, la clôture (portail
## excepté) et ne sort pas de la route, du terrain ou des bas-côtés.
## Retire un arbre, un caillou ou une touffe du décor : il ne bloque plus le passage.
func remove_decor(node: Node3D) -> void:
	if not is_instance_valid(node):
		return
	var p := node.global_position
	for i in _obstacles.size():
		var o := _obstacles[i]
		if absf(o.x - p.x) < 0.01 and absf(o.y - p.z) < 0.01:
			_obstacles.remove_at(i)
			break
	node.remove_from_group("tree")
	node.remove_from_group("rock")
	node.remove_from_group("tall_grass")


## Creuse une zone de 3 x 3 cases autour de `pos`. Renvoie {"done": nombre de cases creusées,
## "status": la raison si rien n'a pu être creusé ("already"|"lawn"|"blocked"|"grass"|"outside"), "pos": centre}.
func dig_area(pos: Vector3) -> Dictionary:
	var mid := Vector2i(int(floor(pos.x)), int(floor(pos.z)))
	var done := 0
	var status := "outside"
	for dz in range(-1, 2):
		for dx in range(-1, 2):
			var cell := mid + Vector2i(dx, dz)
			var st := _dig_cell(cell, Vector2(dx, dz).length() * 0.06)
			if st == "ok":
				done += 1
			elif dx == 0 and dz == 0:
				status = st
	return {"done": done, "status": "ok" if done > 0 else status, "pos": Vector3(float(mid.x) + 0.5, 0.0, float(mid.y) + 0.5)}


func _in_plot(center: Vector3) -> bool:
	return center.x >= -PLOT_X + 0.6 and center.x <= PLOT_X - 0.6 and center.z >= PLOT_BACK + 0.6 and center.z <= FENCE_Z - 0.6


func _dig_cell(cell: Vector2i, delay: float) -> String:
	var center := Vector3(float(cell.x) + 0.5, 0.0, float(cell.y) + 0.5)
	if not _in_plot(center):
		return "outside"
	if _lawn.has(cell):
		return "lawn"
	if _dug.has(cell):
		return "already"
	for o in _obstacles:
		if Vector2(o.x - center.x, o.y - center.z).length() < o.z + 0.45:
			return "blocked"
	for g in get_tree().get_nodes_in_group("tall_grass"):
		var gn := g as Node3D
		if gn != null and absf(gn.global_position.x - center.x) < 0.7 and absf(gn.global_position.z - center.z) < 0.7:
			return "grass"
	_add_dug_patch(cell, delay)
	return "ok"


## Sème du gazon sur les cases labourées d'une zone de 3 x 3 autour de `pos`, avec au plus `max_seeds` graines.
## Renvoie {"done": cases semées, "status": "ok"|"not_dug"|"lawn", "pos": centre}.
func sow_area(pos: Vector3, max_seeds: int) -> Dictionary:
	var mid := Vector2i(int(floor(pos.x)), int(floor(pos.z)))
	var done := 0
	var saw_lawn := false
	for dz in range(-1, 2):
		for dx in range(-1, 2):
			var cell := mid + Vector2i(dx, dz)
			if _lawn.has(cell):
				saw_lawn = true
			elif _dug.has(cell) and done < max_seeds:
				_start_lawn(cell, Vector2(dx, dz).length() * 0.08)
				done += 1
	var status := "ok"
	if done == 0:
		status = "lawn" if saw_lawn else "not_dug"
	return {"done": done, "status": status, "pos": Vector3(float(mid.x) + 0.5, 0.0, float(mid.y) + 0.5)}


## Les cases déjà creusées (à sauvegarder).
func get_dug() -> Array:
	return _dug.keys()


## Les cases où le gazon a été semé (à sauvegarder).
func get_lawn() -> Array:
	return _lawn.keys()


## Remet les cases d'une partie sauvegardée, sans animation.
func restore_dug(cells: Array) -> void:
	for c in cells:
		if c is Vector2i and not _dug.has(c) and not _lawn.has(c):
			_add_dug_patch(c, -1.0)


func restore_lawn(cells: Array) -> void:
	for c in cells:
		if c is Vector2i and not _dug.has(c) and not _lawn.has(c):
			_add_dug_patch(c, -1.0)
			_start_lawn(c, -1.0)


## Une case de terre labourée. `delay` < 0 : posée directement ; sinon elle apparaît avec un petit rebond.
func _add_dug_patch(cell: Vector2i, delay: float) -> void:
	if _dug_mesh == null:
		_dug_mesh = BoxMesh.new()
		_dug_mesh.size = Vector3(0.96, 0.05, 0.96)
		_ridge_mesh = BoxMesh.new()
		_ridge_mesh.size = Vector3(0.86, 0.06, 0.13)
		_dug_mat = StandardMaterial3D.new()
		_dug_mat.albedo_color = Color("#7A5535")
		_dug_mat.roughness = 1.0
		_ridge_mat = StandardMaterial3D.new()
		_ridge_mat.albedo_color = Color("#5A3E27")
		_ridge_mat.roughness = 1.0
	var patch := Node3D.new()
	var center := Vector3(float(cell.x) + 0.5, 0.0, float(cell.y) + 0.5)
	center.y = walkable(center).y
	patch.position = center
	var base := MeshInstance3D.new()
	base.mesh = _dug_mesh
	base.material_override = _dug_mat
	base.position.y = 0.02
	base.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	patch.add_child(base)
	for i in 3: # les sillons de la terre retournée
		var ridge := MeshInstance3D.new()
		ridge.mesh = _ridge_mesh
		ridge.material_override = _ridge_mat
		ridge.position = Vector3(0.0, 0.05, (float(i) - 1.0) * 0.3)
		ridge.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		patch.add_child(ridge)
	add_child(patch)
	_dug[cell] = patch
	if delay >= 0.0:
		patch.scale = Vector3(0.2, 0.2, 0.2)
		var tw := patch.create_tween()
		tw.tween_interval(delay)
		tw.tween_property(patch, "scale", Vector3.ONE, 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


## Le gazon pousse sur une case labourée : des graines, puis des brins, puis une belle pelouse.
## `delay` < 0 : déjà poussé (chargement d'une sauvegarde).
func _start_lawn(cell: Vector2i, delay: float) -> void:
	var patch := _dug.get(cell) as Node3D
	if patch == null:
		return
	_dug.erase(cell)
	_lawn[cell] = patch
	var rng := RandomNumberGenerator.new()
	rng.seed = cell.x * 73856093 ^ cell.y * 19349663
	var greens := [Color("#86BC40"), Color("#7DB23C"), Color("#8FC448")]
	var blade_greens := [Color("#9AD14F"), Color("#6FA83B"), Color("#86BC40")]
	var grass := Node3D.new()
	var tuft := MeshInstance3D.new()
	var tuft_mesh := BoxMesh.new()
	tuft_mesh.size = Vector3(0.99, 0.1, 0.99)
	tuft.mesh = tuft_mesh
	var tuft_mat := StandardMaterial3D.new()
	tuft_mat.albedo_color = greens[rng.randi() % greens.size()]
	tuft_mat.roughness = 1.0
	tuft.material_override = tuft_mat
	tuft.position.y = 0.03
	tuft.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	grass.add_child(tuft)
	var blade_mesh := BoxMesh.new()
	blade_mesh.size = Vector3(0.035, 0.16, 0.035)
	for i in 14:
		var blade := MeshInstance3D.new()
		blade.mesh = blade_mesh
		var m := StandardMaterial3D.new()
		m.albedo_color = blade_greens[rng.randi() % blade_greens.size()]
		m.roughness = 1.0
		blade.material_override = m
		blade.position = Vector3(rng.randf_range(-0.44, 0.44), 0.11, rng.randf_range(-0.44, 0.44))
		blade.rotation = Vector3(rng.randf_range(-0.3, 0.3), rng.randf_range(0.0, TAU), rng.randf_range(-0.3, 0.3))
		blade.scale = Vector3(1.0, rng.randf_range(0.7, 1.4), 1.0)
		blade.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		grass.add_child(blade)
	patch.add_child(grass)
	if delay < 0.0:
		return
	grass.scale = Vector3(1.0, 0.0, 1.0)
	var tw := grass.create_tween()
	tw.tween_interval(delay + 1.1) # les graines germent
	tw.tween_property(grass, "scale", Vector3(1.0, 0.45, 1.0), 0.9).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT) # les pousses
	tw.tween_interval(0.7)
	tw.tween_property(grass, "scale", Vector3.ONE, 0.7).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT) # la pelouse est prête
	tw.tween_callback(func(): HitEffects.burst(self, patch.global_position + Vector3(0.0, 0.2, 0.0), {"color": Color("#B7E06A"), "dark": Color("#86BC40"), "amount": 5, "dir": Vector3.UP, "spread": 60.0, "vmin": 0.6, "vmax": 1.4, "life": 0.6, "gravity": 2.0, "size": Vector3(0.04, 0.04, 0.04), "unshaded": true}))


func walkable(pos: Vector3) -> Vector3:
	var flat := Vector2(pos.x, pos.z)
	for o in _obstacles:
		var center := Vector2(o.x, o.y)
		var away := flat - center
		var min_dist := o.z + PLAYER_RADIUS
		if away.length() < min_dist and away.length() > 0.0001:
			flat = center + away.normalized() * min_dist
	var x := clampf(flat.x, -BOUND_X, BOUND_X)
	var z := flat.y
	if absf(x) > PLOT_X + 0.3:
		z = clampf(z, -ROAD_EDGE - 0.2, ROAD_EDGE)
	else:
		z = clampf(z, PLOT_BACK + 0.4, ROAD_EDGE)
		if absf(x) > GATE_HALF:
			if z > FENCE_Z:
				z = maxf(z, FENCE_Z + 0.3) # côté route
			else:
				z = minf(z, FENCE_Z - 0.3) # côté terrain
		if z < FENCE_Z:
			x = clampf(x, -(PLOT_X - 0.4), PLOT_X - 0.4)
	return Vector3(x, 0.0, z)


func register_collectible(item: Node3D, item_id: String, display_name: String, icon_kind: String = "object") -> void:
	item.set_meta("collectible", {"id": item_id, "name": display_name, "icon": icon_kind})
	_collectibles.append(item)


func get_collectible_near(pos: Vector3, max_distance: float = 1.1) -> Node3D:
	var best: Node3D = null
	var best_distance := max_distance
	for item in _collectibles:
		if not is_instance_valid(item):
			continue
		var distance := Vector2(item.global_position.x - pos.x, item.global_position.z - pos.z).length()
		if distance < best_distance:
			best = item
			best_distance = distance
	return best


func get_collectible_data(item: Node3D) -> Dictionary:
	if not is_instance_valid(item):
		return {}
	return item.get_meta("collectible", {})


func begin_collect(item: Node3D) -> bool:
	if not is_instance_valid(item) or not _collectibles.has(item):
		return false
	_collectibles.erase(item)
	return true


# --- Matériaux et maillages ------------------------------------------------

func _tint_mat(color: Color) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = _prop_shader
	m.set_shader_parameter("curve", CURVE)
	m.set_shader_parameter("tint", color)
	_materials.append(m)
	return m


func _ball(segments: int, rings: int) -> SphereMesh:
	var s := SphereMesh.new()
	s.radius = 1.0
	s.height = 2.0
	s.radial_segments = segments
	s.rings = rings
	return s


func _canopy_mesh(segments: int, rings: int) -> ArrayMesh:
	var ball := _ball(segments, rings)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for core in CANOPY_CORES:
		st.append_from(ball, 0, Transform3D(Basis.from_scale(core[0]), Vector3(0.0, float(core[1]), 0.0)))
	return st.commit()


func _trunk(segments: int) -> CylinderMesh:
	var t := CylinderMesh.new()
	t.top_radius = 0.17
	t.bottom_radius = 0.31
	t.height = 1.72
	t.radial_segments = segments
	t.rings = 1
	return t


func _add_mesh(parent: Node3D, mesh: Mesh, mat: Material, pos: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = pos
	parent.add_child(mi)
	return mi


# --- Sol, route ------------------------------------------------------------

func _build_ground() -> void:
	var mat := ShaderMaterial.new()
	var shader := Shader.new()
	shader.code = Island.HEADER + Island.BEND + Island.NOISE + GROUND_CODE
	mat.shader = shader
	mat.set_shader_parameter("curve", CURVE)
	_materials.append(mat)
	var plane := PlaneMesh.new()
	plane.size = Vector2(GROUND_SIZE, GROUND_SIZE)
	plane.subdivide_width = 1
	plane.subdivide_depth = 1 # sol plat : pas besoin de découpage
	var ground := MeshInstance3D.new()
	ground.mesh = plane
	ground.material_override = mat
	ground.position = Vector3(0.0, 0.0, -20.0)
	add_child(ground)


## Clôture en bois : poteaux tous les 3 m, deux lisses, portail ouvert, petit panneau.
## Un seul maillage ; les segments restent courts pour suivre la courbure du sol.
func _build_fence() -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var box := BoxMesh.new()
	var step := 3.0
	var runs := [
		[Vector2(-PLOT_X, FENCE_Z), Vector2(-GATE_HALF, FENCE_Z)],
		[Vector2(GATE_HALF, FENCE_Z), Vector2(PLOT_X, FENCE_Z)],
		[Vector2(-PLOT_X, FENCE_Z), Vector2(-PLOT_X, PLOT_BACK)],
		[Vector2(PLOT_X, FENCE_Z), Vector2(PLOT_X, PLOT_BACK)],
		[Vector2(-PLOT_X, PLOT_BACK), Vector2(PLOT_X, PLOT_BACK)],
	]
	for run in runs:
		var a: Vector2 = run[0]
		var b: Vector2 = run[1]
		var length := a.distance_to(b)
		var n := maxi(1, int(ceil(length / step)))
		var dir := (b - a).normalized()
		var yaw := atan2(-dir.y, dir.x) # oriente la lisse le long de la clôture
		for i in n + 1:
			var p := a.lerp(b, float(i) / n)
			_add_box(st, box, Vector3(p.x, 0.52, p.y), Vector3(0.16, 1.04, 0.16), 0.0)
		for i in n:
			var mid := a.lerp(b, (i + 0.5) / n)
			var seg := length / n
			for h in [0.42, 0.82]:
				_add_box(st, box, Vector3(mid.x, h, mid.y), Vector3(seg, 0.10, 0.07), yaw)
	# Portail : deux gros poteaux.
	for sx in [-GATE_HALF, GATE_HALF]:
		_add_box(st, box, Vector3(sx, 0.7, FENCE_Z), Vector3(0.3, 1.4, 0.3), 0.0)
	var wood := _tint_mat(Color("#B58A55"))
	var fence := MeshInstance3D.new()
	fence.mesh = st.commit()
	fence.material_override = wood
	add_child(fence)

	# Panneau près du portail.
	var sign_st := SurfaceTool.new()
	sign_st.begin(Mesh.PRIMITIVE_TRIANGLES)
	_add_box(sign_st, box, Vector3(-4.6, 0.6, FENCE_Z + 0.6), Vector3(0.14, 1.2, 0.14), 0.0)
	_add_box(sign_st, box, Vector3(-3.2, 0.6, FENCE_Z + 0.6), Vector3(0.14, 1.2, 0.14), 0.0)
	var board := MeshInstance3D.new()
	board.mesh = sign_st.commit()
	board.material_override = wood
	add_child(board)
	var plank_st := SurfaceTool.new()
	plank_st.begin(Mesh.PRIMITIVE_TRIANGLES)
	_add_box(plank_st, box, Vector3(-3.9, 0.95, FENCE_Z + 0.6), Vector3(1.7, 0.7, 0.08), 0.0)
	var plank := MeshInstance3D.new()
	plank.mesh = plank_st.commit()
	plank.material_override = _tint_mat(Color("#E3C68E"))
	add_child(plank)


func _add_box(st: SurfaceTool, box: BoxMesh, pos: Vector3, size: Vector3, yaw: float) -> void:
	var basis := Basis(Vector3.UP, yaw) * Basis.from_scale(size)
	st.append_from(box, 0, Transform3D(basis, pos))


# --- Forêt (de l'autre côté de la route et autour du terrain) ----------------

func _build_forest() -> void:
	var canopy := _canopy_mesh(8, 4)
	var trunk := _trunk(6)
	var cell := 5.5
	var spots: Array[Vector3] = [] # x, z, taille
	var x := -85.0
	while x < 85.0:
		var z := -95.0
		while z < 40.0:
			var px := x + _rng.randf_range(0.0, cell)
			var pz := z + _rng.randf_range(0.0, cell)
			var on_road := absf(pz) < 7.0
			var in_plot := px > -24.5 and px < 24.5 and pz > -48.5 and pz < -4.0
			if not on_road and not in_plot:
				spots.append(Vector3(px, pz, _rng.randf_range(1.0, 1.9)))
			z += cell
		x += cell

	var palette := [Color("#3F7A2E"), Color("#4E8530"), Color("#5B9132"), Color("#6FA83B")]
	_build_far_forest(palette)
	var trunks := MultiMesh.new()
	trunks.transform_format = MultiMesh.TRANSFORM_3D
	trunks.mesh = trunk
	trunks.instance_count = spots.size()
	var canopies := MultiMesh.new()
	canopies.transform_format = MultiMesh.TRANSFORM_3D
	canopies.use_colors = true
	canopies.mesh = canopy
	canopies.instance_count = spots.size()
	for i in spots.size():
		var s := spots[i]
		var yaw := _rng.randf_range(0.0, TAU)
		var basis := Basis(Vector3.UP, yaw) * Basis.from_scale(Vector3.ONE * s.z)
		trunks.set_instance_transform(i, Transform3D(basis, Vector3(s.x, 0.86 * s.z, s.y)))
		canopies.set_instance_transform(i, Transform3D(basis, Vector3(s.x, 0.0, s.y)))
		var c: Color = palette[_rng.randi() % palette.size()]
		canopies.set_instance_color(i, c.srgb_to_linear())
	var trunk_node := MultiMeshInstance3D.new()
	trunk_node.multimesh = trunks
	trunk_node.material_override = _bark
	add_child(trunk_node)
	var canopy_node := MultiMeshInstance3D.new()
	canopy_node.multimesh = canopies
	canopy_node.material_override = _tint_mat(Color.WHITE)
	add_child(canopy_node)


## Forêt lointaine : de simples boules vertes, pour que la forêt continue jusqu'à l'horizon.
func _build_far_forest(palette: Array) -> void:
	var puff := _ball(6, 3)
	var spots: Array[Vector3] = []
	var cell := 10.0
	var x := -250.0
	while x < 250.0:
		var z := -260.0
		while z < 130.0:
			var px := x + _rng.randf_range(0.0, cell)
			var pz := z + _rng.randf_range(0.0, cell)
			var near := px > -90.0 and px < 90.0 and pz > -100.0 and pz < 45.0
			if not near and absf(pz) > 7.0:
				spots.append(Vector3(px, pz, _rng.randf_range(1.2, 2.2)))
			z += cell
		x += cell
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = puff
	mm.instance_count = spots.size()
	for i in spots.size():
		var s := spots[i]
		var basis := Basis.from_scale(Vector3(2.4, 2.6, 2.4) * s.z)
		mm.set_instance_transform(i, Transform3D(basis, Vector3(s.x, 3.1 * s.z, s.y)))
		var c: Color = palette[_rng.randi() % palette.size()]
		mm.set_instance_color(i, c.srgb_to_linear())
	var node := MultiMeshInstance3D.new()
	node.multimesh = mm
	node.material_override = _tint_mat(Color.WHITE)
	add_child(node)


# --- Sur ton terrain : arbres, cailloux, hautes herbes ---------------------

## Cherche une place libre (hors allée d'entrée et loin des autres obstacles).
func _free_spot(area: Rect2, radius: float) -> Variant:
	for _i in 60:
		var p := Vector2(_rng.randf_range(area.position.x, area.end.x), _rng.randf_range(area.position.y, area.end.y))
		if SPAWN_CLEAR.grow(radius).has_point(p):
			continue
		var ok := true
		for o in _obstacles:
			if p.distance_to(Vector2(o.x, o.y)) < o.z + radius + 0.9:
				ok = false
				break
		if ok:
			return p
	return null


func _build_plot_trees() -> void:
	_canopy_hi = _canopy_mesh(12, 6)
	_trunk_mesh = _trunk(10)
	var leaves := [_tint_mat(Color("#4E8530")), _tint_mat(Color("#5F9A36")), _tint_mat(Color("#3F7A2E"))]
	for i in 26:
		var scale_f := _rng.randf_range(1.0, 1.6)
		var spot: Variant = _free_spot(Rect2(-20.0, -44.0, 40.0, 34.0), 0.4 * scale_f)
		if spot == null:
			continue
		var p: Vector2 = spot
		var tree := Node3D.new()
		tree.position = Vector3(p.x, 0.0, p.y)
		tree.scale = Vector3.ONE * scale_f
		tree.rotation.y = _rng.randf_range(0.0, TAU)
		add_child(tree)
		_add_mesh(tree, _trunk_mesh, _bark, Vector3(0.0, 0.86, 0.0))
		_add_mesh(tree, _canopy_hi, leaves[_rng.randi() % leaves.size()])
		tree.add_to_group("tree")
		tree.set_meta("kind", "tree")
		tree.set_meta("hp", 3)
		tree.set_meta("radius", 0.38 * scale_f)
		_obstacles.append(Vector3(p.x, p.y, 0.38 * scale_f))


func _build_rocks() -> void:
	var stone := _ball(7, 4)
	var mats := [_tint_mat(Color("#8E7667")), _tint_mat(Color("#7E7C78"))]
	for i in 16:
		var size := _rng.randf_range(0.45, 1.4)
		var spot: Variant = _free_spot(Rect2(-20.0, -44.0, 40.0, 36.0), size * 0.85)
		if spot == null:
			continue
		var p: Vector2 = spot
		var rock := Node3D.new()
		rock.position = Vector3(p.x, 0.0, p.y)
		rock.rotation.y = _rng.randf_range(0.0, TAU)
		add_child(rock)
		var mi := _add_mesh(rock, stone, mats[_rng.randi() % mats.size()], Vector3(0.0, size * 0.25, 0.0))
		mi.scale = Vector3(size, size * 0.65, size * 0.85)
		rock.add_to_group("rock")
		rock.set_meta("kind", "rock")
		rock.set_meta("hp", 3 if size < 1.0 else 5)
		rock.set_meta("radius", size * 0.85)
		_obstacles.append(Vector3(p.x, p.y, size * 0.85))


## Touffe d'herbe haute : une poignée de brins fins penchés, fusionnés en un maillage.
func _grass_clump_mesh() -> ArrayMesh:
	var blade := CylinderMesh.new()
	blade.top_radius = 0.0
	blade.bottom_radius = 0.06
	blade.height = 1.0
	blade.radial_segments = 4
	blade.rings = 1
	blade.cap_top = false
	blade.cap_bottom = false
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 9:
		var h := _rng.randf_range(0.7, 1.3)
		var lean := Basis.from_euler(Vector3(_rng.randf_range(-0.4, 0.4), 0.0, _rng.randf_range(-0.4, 0.4)))
		var basis := lean * Basis.from_scale(Vector3(1.0, h, 1.0))
		var pos := Vector3(_rng.randf_range(-0.22, 0.22), 0.5 * h, _rng.randf_range(-0.22, 0.22))
		st.append_from(blade, 0, Transform3D(basis, pos))
	return st.commit()


func _build_grass() -> void:
	var clump := _grass_clump_mesh()
	var mats := [_tint_mat(Color("#5E9A2A")), _tint_mat(Color("#86B536"))]
	var centers: Array[Vector2] = []
	for i in 12:
		centers.append(Vector2(_rng.randf_range(-19.0, 19.0), _rng.randf_range(-43.0, -10.0)))
	for i in 130:
		var p: Vector2
		if i < 90:
			p = centers[i % centers.size()] + Vector2(_rng.randf_range(-3.2, 3.2), _rng.randf_range(-3.2, 3.2))
		else:
			p = Vector2(_rng.randf_range(-21.0, 21.0), _rng.randf_range(-45.0, -8.0))
		if absf(p.x) > PLOT_X - 0.8 or p.y < PLOT_BACK + 0.8 or p.y > FENCE_Z - 1.0:
			continue
		if SPAWN_CLEAR.has_point(p):
			continue
		var g := MeshInstance3D.new()
		g.mesh = clump
		g.material_override = mats[_rng.randi() % mats.size()]
		g.position = Vector3(p.x, 0.0, p.y)
		g.rotation.y = _rng.randf_range(0.0, TAU)
		g.scale = Vector3.ONE * _rng.randf_range(0.8, 1.5)
		add_child(g)
		g.add_to_group("tall_grass")
		g.set_meta("kind", "tall_grass")
		g.set_meta("hp", 1)
		g.set_meta("radius", 0.25)
