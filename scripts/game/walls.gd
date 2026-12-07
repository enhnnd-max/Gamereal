class_name Walls
extends Node3D
## Les murs de ta maison, posés un par un sur la grille du terrain (1 m par segment).
## Un mur occupe une arête de la grille : Vector3i(x, z, axe) avec axe 0 = le long de X
## (de (x, z) à (x + 1, z)) et axe 1 = le long de Z (de (x, z) à (x, z + 1)).

const HEIGHT := 2.4
const THICK := 0.18
const COST := 2 # bois par segment
const PLAYER_R := 0.28

const WALL_CODE := """
shader_type spatial;
varying vec3 lp;
void vertex() {
	lp = VERTEX;
}
float h(float x) {
	return fract(sin(x * 127.1) * 43758.5453);
}
void fragment() {
	float u = (lp.x + lp.z) * 4.2;
	float id = floor(u);
	float f = fract(u);
	vec3 wood = mix(vec3(0.80, 0.60, 0.38), vec3(0.70, 0.50, 0.31), h(id));
	wood *= 1.0 - 0.30 * smoothstep(0.86, 1.0, f);
	wood *= 0.9 + 0.1 * smoothstep(-1.2, 1.2, lp.y);
	wood = mix(wood, vec3(0.45, 0.31, 0.20), step(1.12, lp.y));
	wood = mix(wood, wood * 0.7, 1.0 - smoothstep(-1.2, -0.95, lp.y));
	ALBEDO = wood;
	ROUGHNESS = 1.0;
}
"""

var land: Node3D # le terrain (Land) : obstacles, herbes, limites
var _edges: Dictionary = {} # Vector3i -> Node3D
var _posts: Dictionary = {} # Vector2i (sommet de la grille) -> {"n": nombre de murs, "node": poteau}
var _mesh: BoxMesh
var _post_mesh: BoxMesh
var _post_mat: StandardMaterial3D
var _ghost_mesh: BoxMesh
var _mat: ShaderMaterial
var _ghost: MeshInstance3D
var _ghost_mat: StandardMaterial3D


func _ready() -> void:
	_mesh = BoxMesh.new()
	_mesh.size = Vector3(1.0, HEIGHT, THICK) # longueur exacte : deux murs ne se chevauchent jamais
	# Un poteau à chaque jonction cache le bout des murs et ferme les coins. Un peu plus gros que le mur
	# (+1,5 cm de chaque côté) pour qu'aucune face ne soit superposée.
	_post_mesh = BoxMesh.new()
	_post_mesh.size = Vector3(THICK + 0.03, HEIGHT + 0.03, THICK + 0.03)
	_post_mat = StandardMaterial3D.new()
	_post_mat.albedo_color = Color("#8A5F37")
	_post_mat.roughness = 1.0
	_ghost_mesh = BoxMesh.new()
	_ghost_mesh.size = Vector3(1.0 + THICK + 0.03, HEIGHT + 0.03, THICK + 0.03)
	var shader := Shader.new()
	shader.code = WALL_CODE
	_mat = ShaderMaterial.new()
	_mat.shader = shader
	_ghost_mat = StandardMaterial3D.new()
	_ghost_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_ghost_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_ghost = MeshInstance3D.new()
	_ghost.mesh = _ghost_mesh
	_ghost.material_override = _ghost_mat
	_ghost.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_ghost.visible = false
	add_child(_ghost)


# --- Géométrie des arêtes -------------------------------------------------------

static func edge_ends(e: Vector3i) -> Array:
	var a := Vector2(float(e.x), float(e.y))
	var b := Vector2(float(e.x + 1), float(e.y)) if e.z == 0 else Vector2(float(e.x), float(e.y + 1))
	return [a, b]


static func edge_mid(e: Vector3i) -> Vector2:
	var ends := edge_ends(e)
	return ((ends[0] as Vector2) + (ends[1] as Vector2)) * 0.5


## L'arête de la grille la plus proche d'un point du terrain. Si `player` est donné, on évite
## les arêtes collées au joueur (il ne pourrait pas y poser de mur) quand une autre est presque aussi proche.
static func nearest_edge(p: Vector3, player: Vector3 = Vector3.INF) -> Vector3i:
	var cx := int(floor(p.x))
	var cz := int(floor(p.z))
	var best := Vector3i(cx, cz, 0)
	var best_d := INF
	for e in [Vector3i(cx, cz, 0), Vector3i(cx, cz + 1, 0), Vector3i(cx, cz, 1), Vector3i(cx + 1, cz, 1)]:
		var d := edge_mid(e).distance_to(Vector2(p.x, p.z))
		if player != Vector3.INF:
			var ends := edge_ends(e)
			if seg_dist(Vector2(player.x, player.z), ends[0], ends[1]) < PLAYER_R + THICK * 0.5 + 0.25:
				d += 10.0 # trop près du joueur : on préfère une autre arête
		if d < best_d:
			best_d = d
			best = e
	return best


static func seg_dist(p: Vector2, a: Vector2, b: Vector2) -> float:
	var ab := b - a
	var t := clampf((p - a).dot(ab) / maxf(ab.length_squared(), 0.0001), 0.0, 1.0)
	return p.distance_to(a + ab * t)


# --- Poser / retirer -------------------------------------------------------------

func has_wall(e: Vector3i) -> bool:
	return _edges.has(e)


## "" si on peut poser le mur ; sinon la raison : "outside", "obstacle", "grass" ou "player".
func can_place(e: Vector3i, player: Vector3) -> String:
	var ends := edge_ends(e)
	var a: Vector2 = ends[0]
	var b: Vector2 = ends[1]
	if not land.plot_contains(a, 0.5) or not land.plot_contains(b, 0.5):
		return "outside"
	if land.blocked_by_obstacle(a, b, 0.2):
		return "obstacle"
	if land.tall_grass_near(edge_mid(e), 0.85):
		return "grass"
	if seg_dist(Vector2(player.x, player.z), a, b) < PLAYER_R + THICK * 0.5 + 0.2:
		return "player"
	return ""


func place(e: Vector3i, animate: bool) -> void:
	if _edges.has(e):
		return
	var wall := Node3D.new()
	var mi := MeshInstance3D.new()
	mi.mesh = _mesh
	mi.material_override = _mat
	mi.position.y = HEIGHT * 0.5
	wall.add_child(mi)
	var mid := edge_mid(e)
	wall.position = Vector3(mid.x, 0.0, mid.y)
	wall.rotation.y = 0.0 if e.z == 0 else PI * 0.5
	add_child(wall)
	_edges[e] = wall
	for v in _vertices(e):
		_add_post(v, animate)
	if animate:
		wall.scale = Vector3(1.0, 0.02, 1.0)
		var tw := wall.create_tween()
		tw.tween_property(wall, "scale", Vector3.ONE, 0.45).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		var base := Vector3(mid.x, 0.15, mid.y)
		HitEffects.burst(self, base, {"color": Color("#C9A06A"), "dark": Color("#8A5F37"), "amount": 10, "dir": Vector3.UP, "spread": 70.0, "vmin": 1.5, "vmax": 3.2, "life": 0.7, "gravity": 9.0, "size": Vector3(0.08, 0.05, 0.05)})
		HitEffects.burst(self, base, {"color": HitEffects.DUST, "amount": 8, "dir": Vector3.UP, "spread": 90.0, "vmin": 0.5, "vmax": 1.4, "life": 0.6, "gravity": 0.8, "size": Vector3(0.1, 0.1, 0.1)})


func remove(e: Vector3i) -> void:
	var wall := _edges.get(e) as Node3D
	if wall == null:
		return
	_edges.erase(e)
	for v in _vertices(e):
		_remove_post(v)
	var mid := edge_mid(e)
	HitEffects.burst(self, Vector3(mid.x, 1.0, mid.y), {"color": Color("#C9A06A"), "dark": Color("#8A5F37"), "amount": 14, "dir": Vector3.UP, "spread": 120.0, "vmin": 1.5, "vmax": 3.5, "life": 0.8, "gravity": 10.0, "size": Vector3(0.09, 0.05, 0.05)})
	var tw := wall.create_tween()
	tw.tween_property(wall, "scale", Vector3(1.0, 0.02, 1.0), 0.25).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	tw.tween_callback(wall.queue_free)


## Les deux sommets de la grille au bout d'un mur.
func _vertices(e: Vector3i) -> Array:
	return [Vector2i(e.x, e.y), Vector2i(e.x + 1, e.y) if e.z == 0 else Vector2i(e.x, e.y + 1)]


func _add_post(v: Vector2i, animate: bool) -> void:
	if _posts.has(v):
		_posts[v]["n"] = int(_posts[v]["n"]) + 1
		return
	var post := MeshInstance3D.new()
	post.mesh = _post_mesh
	post.material_override = _post_mat
	post.position = Vector3(float(v.x), (HEIGHT + 0.03) * 0.5, float(v.y))
	post.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(post)
	_posts[v] = {"n": 1, "node": post}
	if animate:
		post.scale = Vector3(1.0, 0.02, 1.0)
		post.position.y = 0.0
		var tw := post.create_tween().set_parallel(true)
		tw.tween_property(post, "scale", Vector3.ONE, 0.45).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		tw.tween_property(post, "position:y", (HEIGHT + 0.03) * 0.5, 0.45).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _remove_post(v: Vector2i) -> void:
	if not _posts.has(v):
		return
	var n := int(_posts[v]["n"]) - 1
	if n > 0:
		_posts[v]["n"] = n
		return
	var post := _posts[v]["node"] as Node3D
	_posts.erase(v)
	var tw := post.create_tween().set_parallel(true)
	tw.tween_property(post, "scale", Vector3(1.0, 0.02, 1.0), 0.25).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	tw.tween_property(post, "position:y", 0.0, 0.25).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	tw.chain().tween_callback(post.queue_free)


func get_edges() -> Array:
	return _edges.keys()


func restore(edges: Array) -> void:
	for e in edges:
		if e is Vector3i:
			place(e, false)


# --- Collision -----------------------------------------------------------------------

## Repousse un point (le joueur) hors des murs proches.
func push_out(flat: Vector2) -> Vector2:
	if _edges.is_empty():
		return flat
	var fx := int(floor(flat.x))
	var fz := int(floor(flat.y))
	var r := PLAYER_R + THICK * 0.5
	for dz in range(-2, 3):
		for dx in range(-2, 3):
			for axis in 2:
				var e := Vector3i(fx + dx, fz + dz, axis)
				if not _edges.has(e):
					continue
				var ends := edge_ends(e)
				var a: Vector2 = ends[0]
				var b: Vector2 = ends[1]
				var ab := b - a
				var t := clampf((flat - a).dot(ab) / ab.length_squared(), 0.0, 1.0)
				var closest := a + ab * t
				var away := flat - closest
				if away.length() < r:
					flat = closest + (away.normalized() * r if away.length() > 0.0001 else Vector2(0.0, r))
	return flat


# --- Aperçu du mur ------------------------------------------------------------------

## state : "ok" (vert, on peut poser), "remove" (orange, on retirerait ce mur), "bad" (rouge).
func show_ghost(e: Vector3i, state: String) -> void:
	var mid := edge_mid(e)
	_ghost.position = Vector3(mid.x, HEIGHT * 0.5 + 0.02, mid.y)
	_ghost.rotation.y = 0.0 if e.z == 0 else PI * 0.5
	match state:
		"ok":
			_ghost_mat.albedo_color = Color(0.35, 0.9, 0.45, 0.42)
		"remove":
			_ghost_mat.albedo_color = Color(1.0, 0.7, 0.25, 0.3)
		_:
			_ghost_mat.albedo_color = Color(1.0, 0.35, 0.3, 0.38)
	_ghost.visible = true


func hide_ghost() -> void:
	if _ghost != null:
		_ghost.visible = false
