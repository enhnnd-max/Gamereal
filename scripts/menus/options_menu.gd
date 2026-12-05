extends BaseScreen
## Volumes général / musique / effets. Appliqués en direct, sauvegardés dans user://settings.cfg.

const ROWS := [
	{"kind": "master", "label": "Volume général"},
	{"kind": "music", "label": "Musique"},
	{"kind": "sfx", "label": "Effets sonores"},
]


func _build(parent: Control) -> void:
	var center := parent.get_node("CenterContainer") as CenterContainer
	var card := UIFactory.make_card(1400)
	center.add_child(card)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 30)
	card.add_child(col)

	# En-tête : Retour | titre | espace
	var head := HBoxContainer.new()
	col.add_child(head)
	var back := UIFactory.make_back_button()
	back.pressed.connect(_on_back_requested)
	head.add_child(back)
	var mid := CenterContainer.new()
	mid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	mid.add_child(UIFactory.make_title_pill("OPTIONS"))
	head.add_child(mid)
	var ghost := Control.new()
	ghost.custom_minimum_size = Vector2(300, 0)
	head.add_child(ghost)

	var audio := UIFactory.add_section(col, "AUDIO")
	for i in ROWS.size():
		if i > 0:
			audio.add_child(DottedLine.new())
		audio.add_child(_make_row(ROWS[i]["kind"], ROWS[i]["label"]))


func _make_row(kind: String, label_text: String) -> VBoxContainer:
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 6)

	var top := HBoxContainer.new()
	box.add_child(top)
	var name_label := UIFactory.make_label(label_text, 42, UIFactory.TEXT, "body_bold")
	name_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(name_label)
	var value_label := UIFactory.make_label("", 40, UIFactory.GREEN, "display")
	top.add_child(value_label)

	var slider := HSlider.new()
	slider.min_value = 0
	slider.max_value = 100
	slider.step = 1
	slider.custom_minimum_size = Vector2(0, 76)
	slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	slider.focus_mode = Control.FOCUS_NONE
	slider.scrollable = false
	slider.value = roundf(GameSettings.get_volume(kind) * 100.0)
	value_label.text = "%d %%" % int(slider.value)
	slider.value_changed.connect(_on_value_changed.bind(kind, value_label))
	slider.drag_ended.connect(_on_drag_ended.bind(kind))
	box.add_child(slider)
	return box


func _on_value_changed(value: float, kind: String, value_label: Label) -> void:
	GameSettings.set_volume(kind, value / 100.0)
	value_label.text = "%d %%" % int(value)


func _on_drag_ended(_changed: bool, kind: String) -> void:
	GameSettings.save_settings()
	AudioManager.play_preview(kind)


func _on_back_requested() -> void:
	GameSettings.save_settings()
	SceneManager.goto(GameInfo.SCENE_MAIN_MENU)
