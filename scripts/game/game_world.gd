extends Node3D
## Terrain plat et vide : un sol, un ciel et ton personnage.
## Joystick à gauche pour marcher (le personnage se tourne vers la direction),
## glisser à droite pour orienter la caméra. Clavier : ZQSD / flèches, A-E pour la caméra.

const WALK_SPEED := 3.4
const CAM_DISTANCE := 4.4
const CAM_HEIGHT := 1.0
const LOOK_SENS := 0.0045
const PITCH_MIN := 0.08
const PITCH_MAX := 1.25
const DEADZONE := 0.12
const KEY_LOOK_SPEED := 1.8

const GROUND_SHADER := """
shader_type spatial;
render_mode cull_back, diffuse_lambert, specular_disabled;
uniform vec3 color_a = vec3(0.27, 0.60, 0.23);
uniform vec3 color_b = vec3(0.23, 0.54, 0.20);
varying vec3 wpos;
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}
void fragment() {
	vec2 c = floor(wpos.xz / 2.0);
	float k = mod(c.x + c.y, 2.0);
	vec3 col = mix(color_a, color_b, k);
	float d = length(wpos.xz - CAMERA_POSITION_WORLD.xz);
	col = mix(col, (color_a + color_b) * 0.5, smoothstep(25.0, 70.0, d));
	ALBEDO = col;
	ROUGHNESS = 1.0;
}
"""

var _player: Node3D
var _model: CharacterModel
var _cam_pivot: Node3D
var _touch: TouchControls
var _back: Button
var _yaw := 0.0
var _pitch := 0.38
var _walk := 0.0
var _leaving := false


func _ready() -> void:
	var data: Dictionary = {}
	if SaveManager.playing_slot >= 0:
		data = SaveManager.get_slot(SaveManager.playing_slot)
	var app: Dictionary = data.get("appearance", CharacterOptions.default_appearance())
	_build_world()
	_build_player(app)
	_build_ui(str(data.get("name", "")))


func _build_world() -> void:
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color("#5FAEF0")
	sky_mat.sky_horizon_color = Color("#D5ECFB")
	sky_mat.ground_horizon_color = Color("#D5ECFB")
	sky_mat.ground_bottom_color = Color("#BFE3B0")
	var sky := Sky.new()
	sky.sky_material = sky_mat
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 1.0
	env.fog_enabled = true
	env.fog_light_color = Color("#D5ECFB")
	env.fog_density = 0.010
	env.fog_sky_affect = 0.0
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-52.0, -30.0, 0.0)
	sun.light_color = Color("#FFF1D6")
	sun.light_energy = 1.1
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 25.0
	add_child(sun)

	var shader := Shader.new()
	shader.code = GROUND_SHADER
	var mat := ShaderMaterial.new()
	mat.shader = shader
	var plane := PlaneMesh.new()
	plane.size = Vector2(3000.0, 3000.0)
	var ground := MeshInstance3D.new()
	ground.mesh = plane
	ground.material_override = mat
	add_child(ground)


func _build_player(app: Dictionary) -> void:
	_player = Node3D.new()
	add_child(_player)
	_model = CharacterModel.create(app)
	_model.rotation.y = PI # tourné dos à la caméra au départ
	_player.add_child(_model)

	_cam_pivot = Node3D.new()
	_cam_pivot.position = Vector3(0.0, CAM_HEIGHT, 0.0)
	add_child(_cam_pivot)
	var cam := Camera3D.new()
	cam.fov = 55.0
	cam.near = 0.1
	cam.far = 1500.0
	cam.position = Vector3(0.0, 0.0, CAM_DISTANCE)
	_cam_pivot.add_child(cam)
	cam.make_current()
	_update_camera(1.0)


func _build_ui(player_name: String) -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	var root := Control.new()
	root.theme = UIFactory.get_theme()
	layer.add_child(root)
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	_touch = TouchControls.new()
	root.add_child(_touch)
	_touch.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	var margin := MarginContainer.new()
	margin.mouse_filter = Control.MOUSE_FILTER_IGNORE
	margin.add_theme_constant_override("margin_left", 70)
	margin.add_theme_constant_override("margin_right", 70)
	margin.add_theme_constant_override("margin_top", 50)
	root.add_child(margin)
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var top := HBoxContainer.new()
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	margin.add_child(top)

	_back = UIFactory.make_icon_button("Menu", "chevron", UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, Vector2(260, 90), 36)
	_back.pressed.connect(_leave)
	top.add_child(_back)
	_touch.ignore_controls.append(_back)

	var mid := CenterContainer.new()
	mid.mouse_filter = Control.MOUSE_FILTER_IGNORE
	mid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var who := UIFactory.make_label(player_name, 50, UIFactory.TEXT, "display")
	who.add_theme_constant_override("outline_size", 12)
	who.add_theme_color_override("font_outline_color", Color.WHITE)
	mid.add_child(who)
	top.add_child(mid)
	var ghost := Control.new()
	ghost.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ghost.custom_minimum_size = Vector2(260, 0)
	top.add_child(ghost)

	var hint := UIFactory.make_label("Glisse à gauche pour avancer · à droite pour tourner la caméra", 38, UIFactory.TEXT, "body_bold")
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hint.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hint.add_theme_constant_override("outline_size", 10)
	hint.add_theme_color_override("font_outline_color", Color.WHITE)
	root.add_child(hint)
	hint.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	hint.offset_top = -150.0
	hint.offset_bottom = -60.0
	var tw := create_tween()
	tw.tween_interval(7.0)
	tw.tween_property(hint, "modulate:a", 0.0, 1.5)


func _process(delta: float) -> void:
	# Caméra : glisser à droite (ou A / E au clavier).
	var look := _touch.consume_look()
	_yaw -= look.x * LOOK_SENS
	_pitch = clampf(_pitch + look.y * LOOK_SENS, PITCH_MIN, PITCH_MAX)
	if Input.is_physical_key_pressed(KEY_Q):
		_yaw += KEY_LOOK_SPEED * delta
	if Input.is_physical_key_pressed(KEY_E):
		_yaw -= KEY_LOOK_SPEED * delta

	# Déplacement : joystick + clavier (touches physiques : ZQSD sur un clavier AZERTY).
	var v := _touch.move_vector
	var kv := Vector2.ZERO
	if Input.is_physical_key_pressed(KEY_W) or Input.is_physical_key_pressed(KEY_UP):
		kv.y += 1.0
	if Input.is_physical_key_pressed(KEY_S) or Input.is_physical_key_pressed(KEY_DOWN):
		kv.y -= 1.0
	if Input.is_physical_key_pressed(KEY_D) or Input.is_physical_key_pressed(KEY_RIGHT):
		kv.x += 1.0
	if Input.is_physical_key_pressed(KEY_A) or Input.is_physical_key_pressed(KEY_LEFT):
		kv.x -= 1.0
	v = (v + kv).limit_length(1.0)

	var amount := v.length()
	if amount < DEADZONE:
		amount = 0.0
	if amount > 0.0:
		var forward := Vector3(-sin(_yaw), 0.0, -cos(_yaw))
		var right := Vector3(cos(_yaw), 0.0, -sin(_yaw))
		var dir := (forward * v.y + right * v.x).normalized()
		_player.position += dir * WALK_SPEED * amount * delta
		var target := atan2(dir.x, dir.z) # le modèle regarde vers +Z
		_model.rotation.y = lerp_angle(_model.rotation.y, target, 1.0 - exp(-12.0 * delta))
	_walk = move_toward(_walk, amount, delta * 6.0)
	_model.walk_amount = _walk
	_update_camera(delta)


func _update_camera(delta: float) -> void:
	var target := _player.position + Vector3(0.0, CAM_HEIGHT, 0.0)
	_cam_pivot.position = _cam_pivot.position.lerp(target, 1.0 - exp(-10.0 * delta))
	_cam_pivot.rotation = Vector3(-_pitch, _yaw, 0.0)


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		_leave()


func _leave() -> void:
	if _leaving:
		return
	_leaving = true
	SceneManager.goto(GameInfo.SCENE_PLAY_MENU)
