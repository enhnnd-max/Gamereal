extends Node3D
## Ton terrain au bord de la route : sol, forêt, ciel et ton personnage.
## Joystick à gauche pour marcher (dans la direction où regarde la caméra),
## glisser à droite pour tourner la caméra dans tous les sens.
## Clavier : ZQSD / flèches pour marcher, A et E pour tourner la caméra,
## F ou Espace pour ramasser / frapper avec l'outil en main, I pour ouvrir le sac.

const Land := preload("res://scripts/game/land.gd")
const WALK_SPEED := 3.4
## Caméra libre à la troisième personne : elle tourne autour du personnage dans tous les sens.
const CAM_HEIGHT := 0.9 # point visé, à hauteur de poitrine
const CAM_DISTANCE := 4.8 # cadrage rapproché : le personnage doit rester lisible sur mobile
const CAM_FOV := 46.0
const START_PITCH := 0.45 # vue trois-quarts, sans trop écraser le personnage
const PITCH_MIN := 0.10 # presque à l'horizontale
const PITCH_MAX := 1.30 # presque vue du dessus
const LOOK_SENS := 0.0045 # radians par pixel glissé
const KEY_LOOK_SPEED := 1.8 # touches A / E sur ordinateur
const DEADZONE := 0.12
const SWING_REACH := 1.4 # distance (bord de la cible) à laquelle un coup d'outil porte
const WRONG_REACH := 1.1 # distance à laquelle on remarque qu'on a pris le mauvais outil

var _player: Node3D
var _model: CharacterModel
var _cam_pivot: Node3D
var _touch: TouchControls
var _back: Button
var _collect_hint: Label
var _ui_root: Control
var _inventory_button: Button
var _inventory: InventoryPanel
var _equipped := "" # l'outil en main ("" = les mains vides)
var _action_button: Button
var _items_cache: Dictionary = {} # le contenu du sac, pour l'aperçu (évite de relire la sauvegarde à chaque image)
var _celebrated := false
var _build_edge := Vector3i.ZERO # l'arête visée par le marteau pour le coup en cours
var _progress_pill: PanelContainer
var _progress_label: Label
var _toast: Label
var _toast_tween: Tween
var _cam: Camera3D
var _yaw := 0.0 # 0 = caméra derrière le personnage, qui regarde vers le fond du terrain
var _pitch := START_PITCH
var _distance := CAM_DISTANCE
var _fov := CAM_FOV
var _island: Land # le décor : route, forêt et ton terrain
var _walk := 0.0
var _leaving := false
var _pickup_busy := false
var _swing_busy := false
var _swing_target: Node3D # la cible du coup en cours (le bon outil)
var _swing_wrong: Node3D # ou l'élément touché avec le mauvais outil
var _shake := 0.0 # secousse de caméra, décroît toute seule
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
	_equipped = str(data.get("equipped", ""))
	if not ItemDB.is_equippable(_equipped):
		_equipped = ""
	_build_world()
	_island.restore_dug(data.get("dug", []))
	_island.restore_lawn(data.get("lawn", []))
	_island.walls().restore(data.get("walls", []))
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
	_model.swing_hit.connect(_on_swing_hit)
	_model.swing_finished.connect(_on_swing_finished)
	_player.add_child(_model)
	_model.set_tool(_equipped, false) # l'outil équipé à la dernière partie est déjà en main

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

	# Le bouton d'action de l'outil en main (visible seulement quand un outil est équipé).
	_action_button = UIFactory.make_round_button("axe", UIFactory.YELLOW, UIFactory.YELLOW_LIP, 150.0)
	_action_button.pressed.connect(_try_swing)
	root.add_child(_action_button)
	_action_button.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
	_action_button.offset_left = -260.0
	_action_button.offset_top = -270.0
	_action_button.offset_right = -110.0
	_action_button.offset_bottom = -120.0
	_touch.ignore_controls.append(_action_button)
	_refresh_action_button(false)

	_collect_hint = UIFactory.make_label("Touchez l'objet pour le ramasser", 30, UIFactory.TEXT, "body_bold")
	_collect_hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_collect_hint.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_collect_hint.visible = false
	root.add_child(_collect_hint)
	_collect_hint.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
	_collect_hint.offset_left = -820.0
	_collect_hint.offset_top = -210.0
	_collect_hint.offset_right = -290.0
	_collect_hint.offset_bottom = -165.0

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

	# Compteur de progression : part du terrain refaite en gazon.
	_progress_pill = PanelContainer.new()
	_progress_pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var pill_style := UIFactory.candy(UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, 34, 5.0, 4)
	pill_style.content_margin_left = 30
	pill_style.content_margin_right = 30
	pill_style.content_margin_top = 6
	pill_style.content_margin_bottom = 10
	_progress_pill.add_theme_stylebox_override("panel", pill_style)
	var pill_row := HBoxContainer.new()
	pill_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pill_row.add_theme_constant_override("separation", 12)
	_progress_pill.add_child(pill_row)
	var pill_icon := IconRect.new()
	pill_icon.kind = "leaf"
	pill_icon.color = UIFactory.GREEN_FILL
	pill_icon.custom_minimum_size = Vector2(36, 36)
	pill_icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pill_row.add_child(pill_icon)
	_progress_label = UIFactory.make_label("", 32, UIFactory.TEXT, "display")
	_progress_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pill_row.add_child(_progress_label)
	root.add_child(_progress_pill)
	_progress_pill.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP, Control.PRESET_MODE_MINSIZE)
	_progress_pill.offset_top = 150.0
	_refresh_progress(false)

	# Petit message qui apparaît puis s'efface (mauvais outil, etc.).
	_toast = UIFactory.make_label("", 42, UIFactory.TEXT, "display")
	_toast.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_toast.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_toast.add_theme_constant_override("outline_size", 12)
	_toast.add_theme_color_override("font_outline_color", Color.WHITE)
	_toast.modulate.a = 0.0
	root.add_child(_toast)
	_toast.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	_toast.offset_top = -340.0
	_toast.offset_bottom = -280.0

	var slot_data: Dictionary = SaveManager.get_slot(SaveManager.playing_slot)
	var items: Dictionary = slot_data.get("items", {"shell": int(slot_data.get("shells", 0))})
	for tool_id in ItemDB.TOOL_IDS: # les outils du départ sont toujours dans le sac
		items[tool_id] = maxi(1, int(items.get(tool_id, 0)))
	# Ajouté en dernier : l'inventaire se dessine par-dessus tout le reste.
	_build_inventory(root, items)


func _build_inventory(root: Control, items: Dictionary) -> void:
	# Bouton permanent, comme l'accès à la poche dans Animal Crossing.
	_inventory_button = UIFactory.make_round_button("bag", UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, 88.0)
	_inventory_button.pressed.connect(_toggle_inventory)
	root.add_child(_inventory_button)
	_inventory_button.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	_inventory_button.offset_left = -158.0
	_inventory_button.offset_top = 52.0
	_inventory_button.offset_right = -70.0
	_inventory_button.offset_bottom = 140.0
	_touch.ignore_controls.append(_inventory_button)

	_inventory = InventoryPanel.new()
	_items_cache = items.duplicate()
	_inventory.setup(items, _equipped)
	_inventory.equipped_changed.connect(_on_equipped_changed)
	root.add_child(_inventory)
	_inventory.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_touch.ignore_controls.append(_inventory) # ouvert, il bloque joystick et caméra


func _toggle_inventory() -> void:
	_inventory.toggle()
	_bounce_control(_inventory_button)


## Petit rebond d'un bouton (nouvel objet dans le sac, ouverture…).
func _bounce_control(c: Control) -> void:
	c.pivot_offset = c.size / 2.0
	var tw := c.create_tween()
	tw.tween_property(c, "scale", Vector2(1.18, 1.18), 0.08).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.tween_property(c, "scale", Vector2.ONE, 0.35).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)


# --- Outil en main ----------------------------------------------------------------

## Appelé quand on (dé)équipe un outil dans l'inventaire. Un seul outil à la fois :
## l'inventaire a déjà rangé l'ancien, on met à jour la main, le bouton d'action et la sauvegarde.
func _on_equipped_changed(tool_id: String) -> void:
	_equipped = tool_id
	_model.set_tool(tool_id)
	_refresh_action_button(true)
	if SaveManager.playing_slot >= 0:
		var data: Dictionary = SaveManager.get_slot(SaveManager.playing_slot)
		if not data.is_empty():
			data["equipped"] = tool_id
			SaveManager.save_slot(SaveManager.playing_slot, data)
	var audio := get_node_or_null("/root/AudioManager")
	if audio != null:
		audio.play_equip()


func _refresh_action_button(animate: bool) -> void:
	if _action_button == null:
		return
	if _equipped == "":
		_action_button.visible = false
		return
	var icon := _action_button.get_child(0) as IconRect
	if icon != null:
		icon.kind = str(ItemDB.info(_equipped)["icon"])
	_action_button.visible = true
	_action_button.pivot_offset = _action_button.custom_minimum_size / 2.0
	if animate:
		_action_button.scale = Vector2.ONE * 0.4
		var tw := _action_button.create_tween()
		tw.tween_property(_action_button, "scale", Vector2.ONE, 0.4).set_delay(0.1).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	else:
		_action_button.scale = Vector2.ONE


## Le bouton d'action (ou F / Espace) : on frappe avec l'outil en main.
func _try_swing() -> void:
	if _equipped == "" or _pickup_busy or _swing_busy or _leaving or _inventory.is_open():
		return
	var target_group := str(ItemDB.info(_equipped).get("target", ""))
	_swing_wrong = null
	if _equipped == "hammer":
		_swing_target = null
		_build_edge = _hammer_edge()
		var walls := _island.walls()
		if not walls.has_wall(_build_edge):
			var why := walls.can_place(_build_edge, _player.position)
			if why != "":
				_show_toast(_wall_problem(why))
				return
			if _item_count("wood") < Walls.COST:
				_show_toast("Il te faut %d bois pour un mur" % Walls.COST)
				return
	elif _equipped == "grass_seed":
		_swing_target = null
		if _item_count("grass_seed") <= 0:
			_show_toast("Tu n'as plus de graines")
			return
	else:
		_swing_target = _nearest_in_group(target_group, SWING_REACH)
		if _swing_target == null:
			_swing_wrong = _nearest_other(target_group)
	# Le personnage se tourne vers ce qu'il va frapper.
	var face: Node3D = _swing_target if _swing_target != null else _swing_wrong
	if face != null:
		var d := Vector3(face.global_position.x - _player.global_position.x, 0.0, face.global_position.z - _player.global_position.z)
		if d.length_squared() > 0.001:
			_model.rotation.y = atan2(d.x, d.z)
	if not _model.play_swing(_equipped):
		return
	_swing_busy = true
	_model.walk_amount = 0.0
	_collect_hint.visible = false


## Le décor du groupe donné (tree, rock, tall_grass) le plus proche, à portée de coup.
func _nearest_in_group(group: String, reach: float) -> Node3D:
	var best: Node3D = null
	var best_d := reach
	if group == "":
		return null
	for n in get_tree().get_nodes_in_group(group):
		var node := n as Node3D
		if node == null:
			continue
		var d := Vector2(node.global_position.x - _player.position.x, node.global_position.z - _player.position.z).length()
		d -= float(node.get_meta("radius", 0.0))
		if d < best_d:
			best = node
			best_d = d
	return best


## Un élément du décor tout proche qui demande un autre outil que celui en main.
func _nearest_other(own_group: String) -> Node3D:
	var best: Node3D = null
	var best_d := WRONG_REACH
	for group in ["tree", "rock", "tall_grass"]:
		if group == own_group:
			continue
		var node := _nearest_in_group(group, best_d)
		if node == null:
			continue
		best = node
		best_d = Vector2(node.global_position.x - _player.position.x, node.global_position.z - _player.position.z).length() - float(node.get_meta("radius", 0.0))
	return best


## L'impact du coup : effets sur la cible, secousse de caméra, bruit.
func _on_swing_hit() -> void:
	var forward := Vector3(sin(_model.rotation.y), 0.0, cos(_model.rotation.y))
	var audio := get_node_or_null("/root/AudioManager")
	if _equipped == "grass_seed":
		_sow(forward, audio)
		return
	if _equipped == "hammer":
		_hammer_hit(audio)
		return
	if is_instance_valid(_swing_target):
		var kind := str(_swing_target.get_meta("kind", ""))
		var hp := int(_swing_target.get_meta("hp", 1)) - 1
		_swing_target.set_meta("hp", hp)
		if audio != null:
			audio.play_hit("wood" if kind == "tree" else ("stone" if kind == "rock" else "grass"))
		if hp <= 0:
			_destroy_decor(_swing_target, kind)
		else:
			HitEffects.hit(self, _swing_target, _player.position)
			_shake = maxf(_shake, HitEffects.shake_for(kind))
	elif _equipped == "shovel":
		var dig: Dictionary = _island.dig_area(_player.position + forward * 1.2)
		var status := str(dig["status"])
		var spot: Vector3 = dig["pos"]
		if status == "ok":
			HitEffects.dig(self, spot)
			_shake = maxf(_shake, 0.035)
			_save_terrain()
			if audio != null:
				audio.play_hit("dig")
		else:
			HitEffects.air(self, spot)
			if status == "already":
				_show_toast("Cette terre est déjà retournée")
			elif status == "lawn":
				_show_toast("Le gazon pousse ici, c'est tout propre !")
			elif status == "grass":
				_show_toast("Fauche d'abord les hautes herbes")
			elif status == "blocked":
				_show_toast("Il y a quelque chose sur le passage")
			else:
				_show_toast("Creuse plutôt sur ton terrain")
			if audio != null:
				audio.play_hit("miss")
	elif is_instance_valid(_swing_wrong):
		var needed := ItemDB.tool_for_target(str(_swing_wrong.get_meta("kind", "")))
		HitEffects.wrong(self, _swing_wrong, _player.position)
		_shake = maxf(_shake, 0.025)
		if needed != "":
			_show_toast("Il te faut %s pour ça" % str(ItemDB.info(needed)["the"]))
		if audio != null:
			audio.play_hit("wrong")
	else:
		HitEffects.air(self, _player.position + forward * 0.9)
		if audio != null:
			audio.play_hit("miss")


func _save_terrain() -> void:
	if SaveManager.playing_slot < 0:
		return
	var data: Dictionary = SaveManager.get_slot(SaveManager.playing_slot)
	data["dug"] = _island.get_dug()
	data["lawn"] = _island.get_lawn()
	data["walls"] = _island.walls().get_edges()
	SaveManager.save_slot(SaveManager.playing_slot, data)


## Met à jour le compteur « terrain refait » ; il rebondit quand il change.
func _refresh_progress(animate: bool) -> void:
	if _progress_label == null:
		return
	var ratio := _island.lawn_ratio()
	var percent := int(floor(ratio * 100.0))
	if ratio > 0.0 and percent == 0:
		_progress_label.text = "Gazon < 1 %"
	else:
		_progress_label.text = "Gazon %d %%" % percent
	_progress_pill.visible = true
	if animate and ratio >= 1.0 and not _celebrated:
		_celebrated = true
		_celebrate()
	if animate:
		_progress_pill.reset_size()
		_progress_pill.pivot_offset = _progress_pill.size / 2.0
		var tw := _progress_pill.create_tween()
		tw.tween_property(_progress_pill, "scale", Vector2(1.14, 1.14), 0.1).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		tw.tween_property(_progress_pill, "scale", Vector2.ONE, 0.4).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)


## Terrain entièrement refait : pluie d'étoiles autour du joueur et message.
func _celebrate() -> void:
	_show_toast("Ton terrain est tout neuf !")
	await get_tree().create_timer(2.2).timeout # laisse le dernier gazon finir de pousser
	var colors := [Color("#FFD966"), Color("#FFC6D6"), Color("#BFE6F7"), Color("#B7E06A")]
	for i in 5:
		for c in colors:
			var angle := randf() * TAU
			var pos := _player.position + Vector3(cos(angle) * randf_range(0.5, 2.5), 0.2, sin(angle) * randf_range(0.5, 2.5))
			HitEffects.burst(self, pos, {"color": c, "amount": 10, "dir": Vector3.UP, "spread": 35.0, "vmin": 3.0, "vmax": 6.0, "life": 1.4, "gravity": 4.0, "size": Vector3(0.09, 0.09, 0.09), "unshaded": true})
		await get_tree().create_timer(0.25).timeout


## L'arête de la grille visée par le marteau : juste devant le joueur.
func _hammer_edge() -> Vector3i:
	var forward := Vector3(sin(_model.rotation.y), 0.0, cos(_model.rotation.y))
	return Walls.nearest_edge(_player.position + forward * 1.5, _player.position)


func _wall_problem(why: String) -> String:
	match why:
		"outside":
			return "Construis plutôt sur ton terrain"
		"obstacle":
			return "Un arbre ou un caillou gêne"
		"grass":
			return "Fauche d'abord les hautes herbes"
		_:
			return "Recule un peu, tu es sur l'emplacement"


## L'aperçu du mur suit le joueur tant que le marteau est en main.
func _update_wall_ghost(ui_open: bool) -> void:
	var walls := _island.walls()
	if _equipped != "hammer" or ui_open or _leaving:
		walls.hide_ghost()
		return
	var e := _hammer_edge()
	if walls.has_wall(e):
		walls.show_ghost(e, "remove")
	elif walls.can_place(e, _player.position) == "" and _item_count_cached("wood") >= Walls.COST:
		walls.show_ghost(e, "ok")
	else:
		walls.show_ghost(e, "bad")


## Le coup de marteau tombe : pose le mur visé, ou retire celui qui y est.
func _hammer_hit(audio: Node) -> void:
	var walls := _island.walls()
	var e := _build_edge
	var mid := Walls.edge_mid(e)
	var at := Vector3(mid.x, 0.0, mid.y)
	if walls.has_wall(e):
		walls.remove(e)
		_give_item("wood", Walls.COST, at)
		if audio != null:
			audio.play_hit("wood")
	elif walls.can_place(e, _player.position) == "":
		walls.place(e, true)
		_spend_item("wood", Walls.COST)
		_shake = maxf(_shake, 0.03)
		if audio != null:
			audio.play_hit("wood")
	else:
		HitEffects.air(self, at)
		return
	_save_terrain()


func _item_count_cached(item_id: String) -> int:
	return int(_items_cache.get(item_id, 0))


func _item_count(item_id: String) -> int:
	if SaveManager.playing_slot < 0:
		return 0
	var data: Dictionary = SaveManager.get_slot(SaveManager.playing_slot)
	return int(data.get("items", {}).get(item_id, 0))


## Sème des graines de gazon sur la terre labourée devant le joueur (3 x 3 cases, une graine par case).
func _sow(forward: Vector3, audio: Node) -> void:
	var res: Dictionary = _island.sow_area(_player.position + forward * 1.2, 9 if _item_count("grass_seed") > 0 else 0)
	var status := str(res["status"])
	var spot: Vector3 = res["pos"]
	if status == "ok":
		HitEffects.sow(self, spot, _player.position)
		_spend_item("grass_seed", 1) # une poignée par geste, quel que soit le nombre de cases
		_save_terrain()
		_refresh_progress(true)
		_show_toast("Le gazon va pousser…")
		if audio != null:
			audio.play_hit("grass")
	else:
		HitEffects.air(self, spot)
		_show_toast("Le gazon a déjà poussé ici" if status == "lawn" else "Laboure d'abord la terre avec la pelle")
		if audio != null:
			audio.play_hit("miss")


## Retire des objets du sac (graines semées…) et sauvegarde.
func _spend_item(item_id: String, amount: int) -> void:
	if SaveManager.playing_slot < 0:
		return
	var data: Dictionary = SaveManager.get_slot(SaveManager.playing_slot)
	var items: Dictionary = data.get("items", {})
	items[item_id] = maxi(0, int(items.get(item_id, 0)) - amount)
	data["items"] = items
	SaveManager.save_slot(SaveManager.playing_slot, data)
	_items_cache = items.duplicate()
	_inventory.set_items(items)


## Dernier coup : l'élément tombe, disparaît du terrain et donne des ressources.
func _destroy_decor(target: Node3D, kind: String) -> void:
	var big := float(target.get_meta("radius", 0.0)) > 0.75
	var drop := ItemDB.drop_for(kind, big)
	_island.remove_decor(target)
	HitEffects.destroy(self, target, _player.position)
	_shake = maxf(_shake, HitEffects.shake_for(kind) * 1.8)
	var item_id := str(drop[0])
	var amount := int(drop[1])
	if item_id != "":
		var pos := target.global_position
		await get_tree().create_timer(0.35 if kind == "tree" else 0.1).timeout
		_give_item(item_id, amount, pos)
		if kind == "tall_grass":
			_give_item("grass_seed", 3, pos + Vector3(0.0, 0.5, 0.0))


## Ajoute des objets au sac, sauvegarde, et fait réagir le bouton sac.
func _give_item(item_id: String, amount: int, at: Vector3) -> void:
	if SaveManager.playing_slot < 0:
		return
	var data: Dictionary = SaveManager.get_slot(SaveManager.playing_slot)
	var items: Dictionary = data.get("items", {})
	items[item_id] = int(items.get(item_id, 0)) + amount
	data["items"] = items
	data["shells"] = int(items.get("shell", data.get("shells", 0)))
	SaveManager.save_slot(SaveManager.playing_slot, data)
	_items_cache = items.duplicate()
	_inventory.set_items(items)
	_bounce_control(_inventory_button)
	HitEffects.pop_text(self, at + Vector3(0.0, 1.5, 0.0), "+%d %s" % [amount, str(ItemDB.info(item_id)["name"])], UIFactory.GREEN)
	var audio := get_node_or_null("/root/AudioManager")
	if audio != null:
		audio.play_pickup()


func _on_swing_finished() -> void:
	_swing_busy = false
	_swing_target = null
	_swing_wrong = null
	_update_interaction()


func _show_toast(text: String) -> void:
	if _toast == null:
		return
	_toast.text = text
	if _toast_tween != null and _toast_tween.is_valid():
		_toast_tween.kill()
	_toast.modulate.a = 0.0
	_toast_tween = create_tween()
	_toast_tween.tween_property(_toast, "modulate:a", 1.0, 0.15)
	_toast_tween.tween_interval(1.6)
	_toast_tween.tween_property(_toast, "modulate:a", 0.0, 0.4)


# --- Boucle de jeu ------------------------------------------------------------------

func _process(delta: float) -> void:
	var ui_open := _inventory != null and _inventory.is_open()

	# Caméra : glisser sur la moitié droite de l'écran (ou A / E au clavier).
	var look := _touch.consume_look()
	if ui_open:
		look = Vector2.ZERO
	_yaw -= look.x * LOOK_SENS
	_pitch = clampf(_pitch + look.y * LOOK_SENS, PITCH_MIN, PITCH_MAX)
	if not ui_open:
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
	if _pickup_busy or _swing_busy or ui_open:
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
	_update_wall_ghost(ui_open)


func _update_camera(delta: float) -> void:
	var target := _player.position + Vector3(0.0, CAM_HEIGHT, 0.0)
	_cam_pivot.position = _cam_pivot.position.lerp(target, 1.0 - exp(-10.0 * delta))
	_cam.fov = _fov
	_island.set_focus(_cam_pivot.position.z)
	_cam_pivot.rotation = Vector3(-_pitch, _yaw, 0.0)
	_cam.position.z = _distance
	# Secousse des coups : décroît vite, jamais au repos.
	_shake = lerpf(_shake, 0.0, 1.0 - exp(-12.0 * delta))
	if _shake < 0.002:
		_shake = 0.0
	_cam.h_offset = randf_range(-1.0, 1.0) * _shake
	_cam.v_offset = randf_range(-1.0, 1.0) * _shake


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch and not event.pressed:
		if _try_tap_pickup(event.position):
			get_viewport().set_input_as_handled()
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
		if _try_tap_pickup(event.position):
			get_viewport().set_input_as_handled()
	if event is InputEventKey and event.pressed and not event.echo:
		if event.is_action_pressed("ui_cancel"):
			if _inventory.is_open():
				_inventory.close()
			else:
				_leave()
			get_viewport().set_input_as_handled()
			return
		if event.physical_keycode == KEY_I or event.physical_keycode == KEY_TAB:
			_toggle_inventory()
			get_viewport().set_input_as_handled()
			return
		if _inventory.is_open():
			return
		if event.physical_keycode == KEY_F or event.physical_keycode == KEY_SPACE:
			var item := _island.get_collectible_near(_player.position, 1.1)
			if item != null:
				_begin_pickup(item)
			else:
				_try_swing()


func _update_interaction() -> void:
	if _collect_hint == null or not is_instance_valid(_collect_hint):
		return
	var ui_open := _inventory != null and _inventory.is_open()
	_collect_hint.visible = not _pickup_busy and not _swing_busy and not ui_open and _island.get_collectible_near(_player.position, 1.1) != null


func _try_tap_pickup(screen_position: Vector2) -> bool:
	if _pickup_busy or _swing_busy or _island == null or _inventory.is_open():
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
	if _pickup_busy or _swing_busy or not _island.begin_collect(item):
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
		_items_cache = items.duplicate()
		_inventory.set_items(items)
		_bounce_control(_inventory_button) # le sac tressaute : il y a du nouveau dedans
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
