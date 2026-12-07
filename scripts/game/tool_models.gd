class_name ToolModels
extends RefCounted
## Les outils en 3D tenus en main, construits en code (aucun fichier).
## L'origine du nœud = la poignée dans la main ; le manche part vers -Y, la tête est au bout.

const WOOD := Color("#A9764B")
const WOOD_DARK := Color("#7A5233")
const STEEL := Color("#AEB9C2")
const EDGE := Color("#E8EEF2")


static func build(tool_id: String) -> Node3D:
	var root := Node3D.new()
	match tool_id:
		"axe":
			_axe(root)
		"pickaxe":
			_pickaxe(root)
		"shovel":
			_shovel(root)
		"scythe":
			_scythe(root)
		"hammer":
			_hammer(root)
		"grass_seed":
			_seed_pouch(root)
	return root


static func _hammer(root: Node3D) -> void:
	_rod(root, 0.34, 0.015, Vector3(0.0, -0.12, 0.0), _mat(WOOD))
	_box(root, Vector3(0.07, 0.08, 0.17), Vector3(0.0, -0.3, 0.0), _mat(STEEL))
	_box(root, Vector3(0.075, 0.05, 0.03), Vector3(0.0, -0.3, 0.1), _mat(EDGE))


## Petit sac de graines tenu au creux de la main.
static func _seed_pouch(root: Node3D) -> void:
	var sack := SphereMesh.new()
	sack.radius = 0.085
	sack.height = 0.15
	sack.radial_segments = 12
	sack.rings = 6
	var mi := MeshInstance3D.new()
	mi.mesh = sack
	mi.material_override = _mat(Color("#D8B778"))
	mi.position = Vector3(0.0, -0.07, 0.04)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(mi)
	_box(root, Vector3(0.1, 0.02, 0.02), Vector3(0.0, -0.005, 0.04), _mat(Color("#4E8530")))


static func _axe(root: Node3D) -> void:
	var wood := _mat(WOOD)
	var steel := _mat(STEEL)
	_rod(root, 0.46, 0.014, Vector3(0.0, -0.15, 0.0), wood)
	_box(root, Vector3(0.03, 0.05, 0.05), Vector3(0.0, -0.31, -0.01), steel)
	_box(root, Vector3(0.022, 0.12, 0.17), Vector3(0.0, -0.31, 0.07), steel)
	_box(root, Vector3(0.012, 0.13, 0.02), Vector3(0.0, -0.31, 0.16), _mat(EDGE))


static func _pickaxe(root: Node3D) -> void:
	var wood := _mat(WOOD)
	var steel := _mat(STEEL)
	_rod(root, 0.46, 0.014, Vector3(0.0, -0.15, 0.0), wood)
	_box(root, Vector3(0.032, 0.032, 0.34), Vector3(0.0, -0.35, 0.0), steel)
	_cone(root, Vector3(0.0, -0.35, 0.2), Vector3(90.0, 0.0, 0.0), steel)
	_cone(root, Vector3(0.0, -0.35, -0.2), Vector3(-90.0, 0.0, 0.0), steel)


static func _shovel(root: Node3D) -> void:
	var wood := _mat(WOOD)
	var steel := _mat(STEEL)
	_rod(root, 0.42, 0.014, Vector3(0.0, -0.12, 0.0), wood)
	_box(root, Vector3(0.1, 0.022, 0.022), Vector3(0.0, 0.09, 0.0), _mat(WOOD_DARK))
	_box(root, Vector3(0.13, 0.17, 0.014), Vector3(0.0, -0.40, 0.0), steel)
	_box(root, Vector3(0.092, 0.092, 0.014), Vector3(0.0, -0.485, 0.0), steel, Vector3(0.0, 0.0, 45.0))


static func _scythe(root: Node3D) -> void:
	var wood := _mat(WOOD)
	var steel := _mat(STEEL)
	_rod(root, 0.62, 0.014, Vector3(0.0, -0.2, 0.0), wood)
	_box(root, Vector3(0.07, 0.02, 0.02), Vector3(0.035, -0.05, 0.0), _mat(WOOD_DARK))
	_box(root, Vector3(0.07, 0.02, 0.02), Vector3(0.035, -0.22, 0.0), _mat(WOOD_DARK))
	# Lame courbe : une courbe de Bézier découpée en petits segments.
	var p0 := Vector3(0.0, -0.5, 0.0)
	var p1 := Vector3(0.0, -0.6, 0.22)
	var p2 := Vector3(0.0, -0.4, 0.38)
	var prev := p0
	for i in range(1, 7):
		var t := float(i) / 6.0
		var u := 1.0 - t
		var p := p0 * (u * u) + p1 * (2.0 * u * t) + p2 * (t * t)
		_bar(root, prev, p, 0.014, steel)
		prev = p


static func _mat(color: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = 0.85
	return m


static func _box(parent: Node3D, size: Vector3, pos: Vector3, mat: Material, rot_deg: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var mesh := BoxMesh.new()
	mesh.size = size
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = pos
	mi.rotation_degrees = rot_deg
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


## Manche : cylindre le long de Y.
static func _rod(parent: Node3D, length: float, radius: float, center: Vector3, mat: Material) -> MeshInstance3D:
	var mesh := CylinderMesh.new()
	mesh.top_radius = radius
	mesh.bottom_radius = radius
	mesh.height = length
	mesh.radial_segments = 8
	mesh.rings = 1
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = center
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


## Pointe de pioche : petit cône (rot_deg tourne l'axe Y vers l'extérieur).
static func _cone(parent: Node3D, pos: Vector3, rot_deg: Vector3, mat: Material) -> MeshInstance3D:
	var mesh := CylinderMesh.new()
	mesh.top_radius = 0.0
	mesh.bottom_radius = 0.03
	mesh.height = 0.09
	mesh.radial_segments = 8
	mesh.rings = 1
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = pos
	mi.rotation_degrees = rot_deg
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


## Barre arrondie entre deux points.
static func _bar(parent: Node3D, a: Vector3, b: Vector3, radius: float, mat: Material) -> MeshInstance3D:
	var dir := b - a
	var length := dir.length()
	var cap := CapsuleMesh.new()
	cap.radius = radius
	cap.height = length + 2.0 * radius
	cap.radial_segments = 8
	cap.rings = 2
	var mi := MeshInstance3D.new()
	mi.mesh = cap
	mi.material_override = mat
	mi.position = (a + b) * 0.5
	if length > 0.0001:
		mi.basis = Basis(Quaternion(Vector3.UP, dir / length))
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi
