extends Node3D
## Une île entourée d'eau, un ciel et ton personnage.
## Joystick à gauche pour marcher (le personnage se tourne vers la direction),
## Caméra façon Animal Crossing : toujours orientée dans le même sens, elle suit le personnage.
## Glisser à droite vers le haut ou le bas change de vue. Clavier : ZQSD / flèches, A-E pour la vue.

const Island := preload("res://scripts/game/island.gd")
const WALK_SPEED := 3.4
const CAM_HEIGHT := 0.42 # point visé : place les pieds un peu sous le milieu de l'écran
## Les trois vues d'Animal Crossing : ciel, normale, plongeante.
## pitch : hauteur de la caméra autour du personnage ; tilt : redresse le regard vers le ciel.
const VIEWS: Array[Dictionary] = [
	{"pitch": 0.12, "distance": 8.0, "tilt": 0.22, "fov": 40.0},
	{"pitch": 0.55, "distance": 8.9, "tilt": 0.0, "fov": 28.0},
	{"pitch": 0.90, "distance": 10.5, "tilt": 0.0, "fov": 28.0},
]
const DEFAULT_VIEW := 1
const SWIPE_STEP := 110.0 # pixels à glisser pour changer de vue
const DEADZONE := 0.12

var _player: Node3D
var _model: CharacterModel
var _cam_pivot: Node3D
var _touch: TouchControls
var _back: Button
var _collect: Button
var _shell_count: Label
var _collect_hint: Label
var _cam: Camera3D
var _view := DEFAULT_VIEW
var _swipe := 0.0
var _pitch: float = VIEWS[DEFAULT_VIEW]["pitch"]
var _distance: float = VIEWS[DEFAULT_VIEW]["distance"]
var _tilt: float = VIEWS[DEFAULT_VIEW]["tilt"]
var _fov: float = VIEWS[DEFAULT_VIEW]["fov"]
var _island: Island
var _walk := 0.0
var _leaving := false
var SaveManager: Node:
	get:
		return get_node("/root/SaveManager")
var SceneManager: Node:
	get:
		return get_node("/root/SceneManager")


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
	sky_mat.sky_top_color = Color("#93AFD8")
	sky_mat.sky_horizon_color = Color("#F3C6C0")
	sky_mat.ground_horizon_color = Color("#F3C6C0")
	sky_mat.ground_bottom_color = Color("#F3C6C0")
	var sky := Sky.new()
	sky.sky_material = sky_mat
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.9
	env.fog_enabled = true
	env.fog_light_color = Color("#EBC3BC")
	env.fog_density = 0.009
	env.fog_sky_affect = 0.0
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-34.0, -58.0, 0.0) # soleil bas : ombres longues
	sun.light_color = Color("#FFD596")
	sun.light_energy = 1.25
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 30.0
	add_child(sun)

	_island = Island.new()
	add_child(_island)


func _build_player(app: Dictionary) -> void:
	_player = Node3D.new()
	add_child(_player)
	_model = CharacterModel.create(app)
	_model.rotation.y = PI # tourné dos à la caméra au départ
	_player.add_child(_model)

	_cam_pivot = Node3D.new()
	_cam_pivot.position = Vector3(0.0, CAM_HEIGHT, 0.0)
	add_child(_cam_pivot)
	_cam = Camera3D.new()
	_cam.fov = _fov
	_cam.near = 0.1
	_cam.far = 1500.0
	_cam.position = Vector3(0.0, 0.0, _distance)
	_cam_pivot.add_child(_cam)
	_cam.make_current()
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

	_shell_count = UIFactory.make_label("Coquillages : %d" % int(SaveManager.get_slot(SaveManager.playing_slot).get("shells", 0)), 34, UIFactory.TEXT, "body_bold")
	_shell_count.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_shell_count.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_shell_count)
	_shell_count.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	_shell_count.offset_left = -390.0
	_shell_count.offset_top = 66.0
	_shell_count.offset_right = -70.0
	_shell_count.offset_bottom = 120.0

	_collect = UIFactory.make_icon_button("RAMASSER", "plus", UIFactory.YELLOW, UIFactory.YELLOW_LIP, Vector2(330, 96), 36)
	_collect.visible = false
	_collect.pressed.connect(_collect_shell)
	root.add_child(_collect)
	_collect.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
	_collect.offset_left = -400.0
	_collect.offset_top = -190.0
	_collect.offset_right = -70.0
	_collect.offset_bottom = -94.0
	_touch.ignore_controls.append(_collect)

	_collect_hint = UIFactory.make_label("Un coquillage est tout près", 30, UIFactory.TEXT, "body_bold")
	_collect_hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_collect_hint.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_collect_hint.visible = false
	root.add_child(_collect_hint)
	_collect_hint.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
	_collect_hint.offset_left = -650.0
	_collect_hint.offset_top = -250.0
	_collect_hint.offset_right = -70.0
	_collect_hint.offset_bottom = -205.0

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

	var hint := UIFactory.make_label("Glisse à gauche pour avancer · à droite, haut ou bas, pour changer de vue", 38, UIFactory.TEXT, "body_bold")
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
	# Vue : glisser vers le bas pour prendre de la hauteur, vers le haut pour voir l'horizon.
	_swipe += _touch.consume_look().y
	if absf(_swipe) >= SWIPE_STEP:
		_change_view(int(signf(_swipe)))
		_swipe = 0.0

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
		# La caméra ne tourne pas : « haut » va toujours vers le fond de l'écran.
		var dir := Vector3(v.x, 0.0, -v.y).normalized()
		var next := _island.walkable(_player.position + dir * WALK_SPEED * amount * delta)
		next.y = lerpf(_player.position.y, next.y, 1.0 - exp(-14.0 * delta)) # descente en douceur
		_player.position = next
		var target := atan2(dir.x, dir.z) # le modèle regarde vers +Z
		_model.rotation.y = lerp_angle(_model.rotation.y, target, 1.0 - exp(-12.0 * delta))
	_walk = move_toward(_walk, amount, delta * 6.0)
	_model.walk_amount = _walk
	_update_camera(delta)
	_update_interaction()


func _update_camera(delta: float) -> void:
	var target := _player.position + Vector3(0.0, CAM_HEIGHT, 0.0)
	_cam_pivot.position = _cam_pivot.position.lerp(target, 1.0 - exp(-10.0 * delta))
	var k := 1.0 - exp(-6.0 * delta)
	var view: Dictionary = VIEWS[_view]
	_pitch = lerpf(_pitch, view["pitch"], k)
	_distance = lerpf(_distance, view["distance"], k)
	_tilt = lerpf(_tilt, view["tilt"], k)
	_fov = lerpf(_fov, view["fov"], k)
	_cam.rotation.x = _tilt
	_cam.fov = _fov
	_island.set_focus(_cam_pivot.position.z)
	_cam_pivot.rotation = Vector3(-_pitch, 0.0, 0.0)
	_cam.position.z = _distance


func _change_view(step: int) -> void:
	_view = clampi(_view + step, 0, VIEWS.size() - 1)


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		if event.physical_keycode == KEY_Q:
			_change_view(1)
		elif event.physical_keycode == KEY_E:
			_change_view(-1)
		elif event.physical_keycode == KEY_F or event.physical_keycode == KEY_SPACE:
			_collect_shell()
		if event.is_action_pressed("ui_cancel"):
			_leave()


func _update_interaction() -> void:
	if _collect == null or not is_instance_valid(_collect):
		return
	var near := _island.has_collectible_near(_player.position)
	_collect.visible = near
	_collect_hint.visible = near


func _collect_shell() -> void:
	if _island == null or not _island.collect_near(_player.position):
		return
	if SaveManager.playing_slot >= 0:
		var data: Dictionary = SaveManager.get_slot(SaveManager.playing_slot)
		data["shells"] = int(data.get("shells", 0)) + 1
		SaveManager.save_slot(SaveManager.playing_slot, data)
		_shell_count.text = "Coquillages : %d" % int(data["shells"])
	_update_interaction()


func _leave() -> void:
	if _leaving:
		return
	_leaving = true
	SceneManager.goto(GameInfo.SCENE_PLAY_MENU)
