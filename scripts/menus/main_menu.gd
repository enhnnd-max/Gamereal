extends BaseScreen


func _build(parent: Control) -> void:
	# La hiérarchie fixe (centrage et colonne) est déclarée dans main_menu.tscn.
	# Le script ne construit plus que le contenu et branche les actions.
	var box := parent.get_node("CenterContainer/MenuBox") as VBoxContainer

	# Titre avec feuille
	var row := HBoxContainer.new()
	row.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	row.add_theme_constant_override("separation", 18)
	var leaf := IconRect.new()
	leaf.kind = "leaf"
	leaf.color = UIFactory.GREEN_FILL
	leaf.custom_minimum_size = Vector2(96, 96)
	row.add_child(leaf)
	var title := UIFactory.make_label(GameInfo.TITLE, 124, UIFactory.TEXT, "display")
	title.add_theme_color_override("font_shadow_color", UIFactory.YELLOW)
	title.add_theme_constant_override("shadow_offset_y", 8)
	row.add_child(title)
	box.add_child(row)

	var gap := Control.new()
	gap.custom_minimum_size = Vector2(0, 22)
	box.add_child(gap)

	_add_button(box, "JOUER", "play", UIFactory.YELLOW, UIFactory.YELLOW_LIP, GameInfo.SCENE_PLAY_MENU)
	_add_button(box, "OPTIONS", "gear", UIFactory.BLUE, UIFactory.BLUE_LIP, GameInfo.SCENE_OPTIONS_MENU)
	_add_button(box, "CRÉDITS", "star", UIFactory.PINK, UIFactory.PINK_LIP, GameInfo.SCENE_CREDITS_MENU)


func _add_button(box: VBoxContainer, text: String, icon: String, color: Color, lip: Color, target: String) -> void:
	var b := UIFactory.make_icon_button(text, icon, color, lip, Vector2(600, 120), 46)
	b.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	b.pressed.connect(func(): SceneManager.goto(target))
	box.add_child(b)
