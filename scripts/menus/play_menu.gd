extends BaseScreen
## Trois emplacements. Vide : « + » (ouvre la création de personnage).
## Rempli : mini-personnage, nom, anniversaire ; un appui lance la partie, « Supprimer » l'efface.

var _row: HBoxContainer
var _overlay: ColorRect


func _build(parent: Control) -> void:
	var center := parent.get_node("CenterContainer") as CenterContainer
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 44)
	center.add_child(box)

	_row = HBoxContainer.new()
	_row.add_theme_constant_override("separation", 40)
	box.add_child(_row)
	_refresh()

	var back := UIFactory.make_back_button()
	back.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	back.pressed.connect(_on_back_requested)
	box.add_child(back)


func _refresh() -> void:
	for c in _row.get_children():
		_row.remove_child(c)
		c.queue_free()
	for i in SaveManager.SLOT_COUNT:
		var data: Dictionary = SaveManager.get_slot(i)
		if data.is_empty():
			_row.add_child(_make_empty_slot(i))
		else:
			_row.add_child(_make_filled_slot(i, data))


func _make_empty_slot(index: int) -> Button:
	var b := Button.new()
	b.custom_minimum_size = Vector2(500, 520)
	b.focus_mode = Control.FOCUS_NONE
	var fill := StyleBoxFlat.new()
	fill.bg_color = Color("#F7F0E3")
	fill.set_corner_radius_all(48)
	var fill_hover := fill.duplicate() as StyleBoxFlat
	fill_hover.bg_color = Color("#FBF5EA")
	var fill_down := fill.duplicate() as StyleBoxFlat
	fill_down.bg_color = Color("#F1E6D0")
	b.add_theme_stylebox_override("normal", fill)
	b.add_theme_stylebox_override("hover", fill_hover)
	b.add_theme_stylebox_override("pressed", fill_down)
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())

	var dashes := DashedBorder.new()
	dashes.radius = 48.0
	b.add_child(dashes)
	dashes.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	var cc := CenterContainer.new()
	cc.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(cc)
	cc.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var circle := Panel.new()
	circle.custom_minimum_size = Vector2(124, 124)
	circle.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var cs := StyleBoxFlat.new()
	cs.bg_color = Color("#F0E1C4")
	cs.set_corner_radius_all(62)
	circle.add_theme_stylebox_override("panel", cs)
	cc.add_child(circle)
	var plus := IconRect.new()
	plus.kind = "plus"
	plus.color = Color("#8A7048")
	plus.mouse_filter = Control.MOUSE_FILTER_IGNORE
	circle.add_child(plus)
	plus.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	UIFactory.attach_press_anim(b)
	b.pressed.connect(_on_empty_pressed.bind(index))
	return b


func _make_filled_slot(index: int, data: Dictionary) -> Button:
	var b := Button.new()
	b.custom_minimum_size = Vector2(500, 520)
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_stylebox_override("normal", UIFactory.candy(UIFactory.CARD, UIFactory.CREAM_LIP, 48, 10.0, 6))
	b.add_theme_stylebox_override("hover", UIFactory.candy(UIFactory.CARD.lightened(0.04), UIFactory.CREAM_LIP, 48, 10.0, 6))
	b.add_theme_stylebox_override("pressed", UIFactory.candy(UIFactory.CARD.darkened(0.03), UIFactory.CREAM_LIP, 48, 4.0, 6))
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())

	var box := VBoxContainer.new()
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_theme_constant_override("separation", 4)
	b.add_child(box)
	box.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 22)

	var preview := CharacterPreview.new()
	preview.bg_color = UIFactory.CARD
	preview.antialias = false
	preview.shadows = false
	preview.start_yaw = 0.3
	preview.cam_distance = 2.7
	preview.appearance = data["appearance"]
	preview.custom_minimum_size = Vector2(0, 240)
	preview.size_flags_vertical = Control.SIZE_EXPAND_FILL
	box.add_child(preview)

	var name_label := UIFactory.make_label(str(data["name"]), 54, UIFactory.TEXT, "display")
	name_label.custom_minimum_size = Vector2(420, 0)
	name_label.autowrap_mode = TextServer.AUTOWRAP_ARBITRARY
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	name_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_child(name_label)
	var birthday := UIFactory.make_label(GameInfo.format_birthday(int(data["birth_day"]), int(data["birth_month"])), 36, UIFactory.GREEN, "body_bold")
	birthday.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	birthday.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_child(birthday)

	var del := UIFactory.make_icon_button("Supprimer", "", UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, Vector2(260, 64), 30)
	del.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	del.pressed.connect(_ask_delete.bind(index, str(data["name"])))
	box.add_child(del)

	UIFactory.attach_press_anim(b)
	b.pressed.connect(_play_slot.bind(index))
	return b


func _play_slot(index: int) -> void:
	SaveManager.playing_slot = index
	SceneManager.goto_with_splash(GameInfo.SCENE_GAME)


func _on_empty_pressed(index: int) -> void:
	SaveManager.creating_slot = index
	SceneManager.goto(GameInfo.SCENE_CHARACTER_CREATION)


func _ask_delete(index: int, player_name: String) -> void:
	if _overlay != null:
		return
	_overlay = ColorRect.new()
	_overlay.color = Color(UIFactory.TEXT, 0.35)
	_overlay.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(_overlay)
	_overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	var center := CenterContainer.new()
	_overlay.add_child(center)
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var card := UIFactory.make_card(900)
	center.add_child(card)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 26)
	card.add_child(col)

	var title := UIFactory.make_label("Supprimer ce personnage ?", 52, UIFactory.TEXT, "display")
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(title)
	var who := UIFactory.make_label(player_name, 42, UIFactory.GREEN, "body_bold")
	who.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(who)

	var buttons := HBoxContainer.new()
	buttons.alignment = BoxContainer.ALIGNMENT_CENTER
	buttons.add_theme_constant_override("separation", 30)
	col.add_child(buttons)
	var cancel := UIFactory.make_icon_button("Annuler", "", UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, Vector2(340, 110), 42)
	cancel.pressed.connect(_close_overlay)
	buttons.add_child(cancel)
	var confirm := UIFactory.make_icon_button("Supprimer", "", UIFactory.PINK, UIFactory.PINK_LIP, Vector2(340, 110), 42)
	confirm.pressed.connect(_confirm_delete.bind(index))
	buttons.add_child(confirm)


func _confirm_delete(index: int) -> void:
	SaveManager.delete_slot(index)
	_close_overlay()
	_refresh()


func _close_overlay() -> void:
	if _overlay != null:
		_overlay.queue_free()
		_overlay = null


func _on_back_requested() -> void:
	if _overlay != null:
		_close_overlay()
		return
	SceneManager.goto(GameInfo.SCENE_MAIN_MENU)
