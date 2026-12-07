class_name CharacterPreview
extends SubViewportContainer
## Petit studio 3D isolé (monde à part) : socle, lumière chaude, caméra fixe,
## et un CharacterModel qui tourne doucement. À utiliser comme un simple Control.
## Régler les propriétés AVANT d'ajouter le nœud à la scène.

var bg_color := Color("#D9EEF7")  # doit être la même couleur que le fond derrière
var antialias := true
var shadows := true
var spin_speed := 0.0             # rad/s ; 0 = immobile
var start_yaw := 0.0
var cam_distance := 3.1
var appearance: Dictionary = {}

var model: CharacterModel
var _pivot: Node3D
var _dragging := false


func _init() -> void:
	stretch = true
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func _ready() -> void:
	var vp := SubViewport.new()
	vp.own_world_3d = true
	vp.size = Vector2i(256, 256)
	vp.msaa_3d = Viewport.MSAA_4X if antialias else Viewport.MSAA_DISABLED
	add_child(vp)

	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = bg_color
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#FFF4E0")
	env.ambient_light_energy = 0.85
	var we := WorldEnvironment.new()
	we.environment = env
	vp.add_child(we)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-50, 35, 0)
	sun.light_color = Color("#FFF1D6")
	sun.light_energy = 1.0
	sun.shadow_enabled = shadows
	vp.add_child(sun)

	var cam := Camera3D.new()
	cam.fov = 30.0
	cam.position = Vector3(0.0, 0.62, cam_distance)
	vp.add_child(cam)

	_pivot = Node3D.new()
	_pivot.rotation.y = start_yaw
	vp.add_child(_pivot)

	var disc := CylinderMesh.new()
	disc.top_radius = 0.55
	disc.bottom_radius = 0.55
	disc.height = 0.04
	disc.radial_segments = 48
	var disc_mat := StandardMaterial3D.new()
	disc_mat.albedo_color = bg_color.darkened(0.07)
	disc_mat.roughness = 1.0
	var disc_node := MeshInstance3D.new()
	disc_node.mesh = disc
	disc_node.material_override = disc_mat
	disc_node.position = Vector3(0, -0.02, 0)
	_pivot.add_child(disc_node)

	model = CharacterModel.create(appearance)
	_pivot.add_child(model)
	set_process(spin_speed != 0.0)


func _process(delta: float) -> void:
	if not _dragging:
		_pivot.rotation.y += spin_speed * delta


## Change l'apparence ; `animate` déclenche le petit rebond.
func set_appearance(app: Dictionary, animate: bool = true) -> void:
	var old_gender := int(appearance.get("gender", 0))
	appearance = app
	if model != null and old_gender != int(app.get("gender", 0)):
		model.queue_free()
		model = CharacterModel.create(appearance)
		_pivot.add_child(model)
		return
	if model != null:
		model.apply(app)
		if animate:
			model.bounce()


func set_dragging(value: bool) -> void:
	_dragging = value


func rotate_by(angle: float) -> void:
	if _pivot != null:
		_pivot.rotation.y += angle
