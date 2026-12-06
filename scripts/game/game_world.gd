extends Node3D
## Ton terrain au bord de la route : sol, forêt, ciel et ton personnage.
## Joystick à gauche pour marcher (dans la direction où regarde la caméra),
## glisser à droite pour tourner la caméra dans tous les sens.
## Clavier : ZQSD / flèches pour marcher, A et E pour tourner la caméra.

const Land := preload("res://scripts/game/land.gd")
const WALK_SPEED := 3.4
## Caméra libre à la troisième personne : elle tourne autour du personnage dans tous les sens.
const CAM_HEIGHT := 0.9 # point visé, à hauteur de poitrine
const CAM_DISTANCE := 7.0
const CAM_FOV := 48.0
const START_PITCH := 0.5 # hauteur de départ de la caméra (en radians)
const PITCH_MIN := 0.10 # presque à l'horizontale
const PITCH_MAX := 1.30 # presque vue du dessus
const LOOK_SENS := 0.0045 # radians par pixel glissé
const KEY_LOOK_SPEED := 1.8 # touches A / E sur ordinateur
const DEADZONE := 0.12

var _player: Node3D
var _model: CharacterModel
var _cam_pivot: Node3D
var _touch: TouchControls
var _back: Button
var _collect_hint: Label
var _ui_root: Control
var _inventory_button: Button
var _inventory_bubble: Control
var _inventory_grid: GridContainer
var _inventory_slots: Array[Button] = []
var _use_menu: PanelContainer
var _cam: Camera3D
var _yaw := 0.0 # 0 = caméra derrière le personnage, qui regarde vers le fond du terrain
var _pitch := START_PITCH
var _distance := CAM_DISTANCE
var _fov := CAM_FOV
var _island: Land # le décor : route, forêt et ton terrain
var _walk := 0.0
var _leaving := false
var _pickup_busy := false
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
	var audio := get_node_or_null("/root/AudioManager")
	if audio != null:
		audio.start_land_ambience()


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

	_island = Land.new()
	add_child(_island)


func _build_player(app: Dictionary) -> void:
	_player = Node3D.new()
	_player.position = _island.spawn_position() # à l'entrée du terrain
	add_child(_player)
	_model = CharacterModel.create(app)
	_model.rotation.y = PI # tourné dos à la caméra au départ
	_model.pickup_finished.connect(_on_pickup_finished)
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
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(root)
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_ui_root = root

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

	var slot_data: Dictionary = SaveManager.get_slot(SaveManager.playing_slot)
	_build_inventory(root, slot_data.get("items", {"shell": int(slot_data.get("shells", 0))}))

	_collect_hint = UIFactory.make_label("Touchez l'objet pour le ramasser", 30, UIFactory.TEXT, "body_bold")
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


func _build_inventory(root: Control, items: Dictionary) -> void:
	# Bouton permanent, comme l’accès à la poche dans Animal Crossing.
	_inventory_button = UIFactory.make_round_button("bag", UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, 88.0)
	_inventory_button.pressed.connect(_toggle_inventory)
	root.add_child(_inventory_button)
	_inventory_button.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	_inventory_button.offset_left = -158.0
	_inventory_button.offset_top = 52.0
	_inventory_button.offset_right = -70.0
	_inventory_button.offset_bottom = 140.0
	_touch.ignore_controls.append(_inventory_button)

	# Grande poche ovale : fermée au départ, vide jusqu’au premier objet.
	_inventory_bubble = Control.new()
	root.add_child(_inventory_bubble)
	_inventory_bubble.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_inventory_bubble.offset_left = -560.0
	_inventory_bubble.offset_top = 105.0
	_inventory_bubble.offset_right = 560.0
	_inventory_bubble.offset_bottom = 610.0
	_inventory_bubble.visible = false

	var cloud := PanelContainer.new()
	cloud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var cloud_style := UIFactory.candy(Color("#FFFBE8"), Color("#DCCEA4"), 210, 8.0, 6)
	cloud.add_theme_stylebox_override("panel", cloud_style)
	_inventory_bubble.add_child(cloud)

	var margin := MarginContainer.new()
	margin.add_theme_constant_override("margin_left", 74)
	margin.add_theme_constant_override("margin_top", 62)
	margin.add_theme_constant_override("margin_right", 74)
	margin.add_theme_constant_override("margin_bottom", 62)
	cloud.add_child(margin)
	var grid := GridContainer.new()
	grid.columns = 8
	grid.add_theme_constant_override("h_separation", 22)
	grid.add_theme_constant_override("v_separation", 22)
	margin.add_child(grid)
	_inventory_grid = grid

	_use_menu = PanelContainer.new()
	_use_menu.visible = false
	var menu_style := UIFactory.candy(Color("#FFFDF8"), UIFactory.CREAM_LIP, 34, 5.0, 4)
	_use_menu.add_theme_stylebox_override("panel", menu_style)
	root.add_child(_use_menu)
	_use_menu.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_use_menu.offset_left = -190.0
	_use_menu.offset_top = 625.0
	_use_menu.offset_right = 190.0
	_use_menu.offset_bottom = 715.0
	var use_button := UIFactory.make_icon_button("UTILISER", "", UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, Vector2(380, 82), 30)
	use_button.disabled = true
	_use_menu.add_child(use_button)
	_touch.ignore_controls.append(_use_menu)
	_refresh_inventory(items)


func _make_empty_inventory_slot() -> Control:
	var slot := Panel.new()
	slot.custom_minimum_size = Vector2(94, 74)
	var style := StyleBoxFlat.new()
	style.bg_color = Color("#E9E4D1")
	style.set_corner_radius_all(40)
	slot.add_theme_stylebox_override("panel", style)
	return slot


func _make_inventory_slot(item_id: String, item_count: int) -> Button:
	var slot := Button.new()
	slot.custom_minimum_size = Vector2(94, 74)
	slot.focus_mode = Control.FOCUS_NONE
	slot.add_theme_stylebox_override("normal", UIFactory.candy(UIFactory.BLUE, UIFactory.BLUE_LIP, 34, 4.0, 3))
	slot.add_theme_stylebox_override("hover", UIFactory.candy(UIFactory.BLUE.lightened(0.05), UIFactory.BLUE_LIP, 34, 4.0, 3))
	slot.add_theme_stylebox_override("pressed", UIFactory.candy(UIFactory.BLUE.darkened(0.04), UIFactory.BLUE_LIP, 34, 2.0, 3))
	slot.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
	var shell_icon := IconRect.new()
	shell_icon.kind = "shell" if item_id == "shell" else "object"
	shell_icon.color = UIFactory.TEXT
	shell_icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	slot.add_child(shell_icon)
	shell_icon.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 14)
	var count_label := UIFactory.make_label(str(item_count), 24, UIFactory.TEXT, "display")
	count_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	count_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	count_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	count_label.add_theme_color_override("font_outline_color", Color.WHITE)
	count_label.add_theme_constant_override("outline_size", 6)
	slot.add_child(count_label)
	count_label.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	count_label.offset_left = -38.0
	count_label.offset_top = 4.0
	count_label.offset_right = -7.0
	count_label.offset_bottom = 34.0
	slot.pressed.connect(_toggle_use_menu)
	return slot


func _refresh_inventory(items: Dictionary) -> void:
	if _inventory_grid == null:
		return
	for child in _inventory_grid.get_children():
		_touch.ignore_controls.erase(child)
		_inventory_grid.remove_child(child)
		child.queue_free()
	_inventory_slots.clear()
	var item_ids := items.keys()
	item_ids.sort()
	for raw_id in item_ids:
		var item_id := str(raw_id)
		var count := maxi(0, int(items[raw_id]))
		if count == 0 or _inventory_slots.size() >= 32:
			continue
		var slot := _make_inventory_slot(item_id, count)
		_inventory_grid.add_child(slot)
		_inventory_slots.append(slot)
		_touch.ignore_controls.append(slot)
	for i in range(32 - _inventory_slots.size()):
		_inventory_grid.add_child(_make_empty_inventory_slot())
	if _inventory_slots.is_empty():
		_use_menu.visible = false


func _toggle_inventory() -> void:
	_inventory_bubble.visible = not _inventory_bubble.visible
	_use_menu.visible = false


func _toggle_use_menu() -> void:
	if _inventory_bubble.visible and not _inventory_slots.is_empty():
		_use_menu.visible = not _use_menu.visible


func _process(delta: float) -> void:
	# Caméra : glisser sur la moitié droite de l'écran (ou A / E au clavier).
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
	if _pickup_busy:
		amount = 0.0
	if amount > 0.0:
		# « Haut » sur le joystick = tout droit devant la caméra, quelle que soit son orientation.
		var forward := Vector3(-sin(_yaw), 0.0, -cos(_yaw))
		var right := Vector3(cos(_yaw), 0.0, -sin(_yaw))
		var dir := (forward * v.y + right * v.x).normalized()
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
	_cam.fov = _fov
	_island.set_focus(_cam_pivot.position.z)
	_cam_pivot.rotation = Vector3(-_pitch, _yaw, 0.0)
	_cam.position.z = _distance


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch and not event.pressed:
		if _try_tap_pickup(event.position):
			get_viewport().set_input_as_handled()
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
		if _try_tap_pickup(event.position):
			get_viewport().set_input_as_handled()
	if event is InputEventKey and event.pressed and not event.echo:
		if event.physical_keycode == KEY_F or event.physical_keycode == KEY_SPACE:
			var item := _island.get_collectible_near(_player.position, 1.1)
			if item != null:
				_begin_pickup(item)
		if event.is_action_pressed("ui_cancel"):
			_leave()


func _update_interaction() -> void:
	if _collect_hint == null or not is_instance_valid(_collect_hint):
		return
	_collect_hint.visible = not _pickup_busy and _island.get_collectible_near(_player.position, 1.1) != null


func _try_tap_pickup(screen_position: Vector2) -> bool:
	if _pickup_busy or _island == null:
		return false
	var item := _island.get_collectible_near(_player.position, 1.1)
	if item == null:
		return false
	var target := item.global_position + Vector3(0.0, 0.15, 0.0)
	if _cam.is_position_behind(target):
		return false
	var target_screen := _cam.unproject_position(target)
	var tap_radius := float(item.get_meta("tap_radius_px", 88.0))
	if target_screen.distance_to(screen_position) > tap_radius:
		return false
	return _begin_pickup(item)


func _begin_pickup(item: Node3D) -> bool:
	if _pickup_busy or not _island.begin_collect(item):
		return false
	var item_data := _island.get_collectible_data(item)
	var item_id := str(item_data.get("id", "object"))
	var direction := Vector3(item.global_position.x - _player.global_position.x, 0.0, item.global_position.z - _player.global_position.z)
	if direction.length_squared() > 0.001:
		_model.rotation.y = atan2(direction.x, direction.z)
	_pickup_busy = true
	_model.walk_amount = 0.0
	_collect_hint.visible = false
	_model.play_pickup(item, item_id)
	return true


func _on_pickup_finished(item_id: String) -> void:
	_pickup_busy = false
	if SaveManager.playing_slot >= 0:
		var data: Dictionary = SaveManager.get_slot(SaveManager.playing_slot)
		var items: Dictionary = data.get("items", {"shell": int(data.get("shells", 0))})
		items[item_id] = int(items.get(item_id, 0)) + 1
		data["items"] = items
		data["shells"] = int(items.get("shell", data.get("shells", 0)))
		SaveManager.save_slot(SaveManager.playing_slot, data)
		_refresh_inventory(items)
	var audio := get_node_or_null("/root/AudioManager")
	if audio != null:
		audio.play_pickup()
	_update_interaction()


func _leave() -> void:
	if _leaving:
		return
	_leaving = true
	var audio := get_node_or_null("/root/AudioManager")
	if audio != null:
		audio.stop_island_ambience()
	SceneManager.goto(GameInfo.SCENE_PLAY_MENU)
