extends BaseScreen
## Page minimaliste. `credits_list` est le conteneur prévu pour les crédits futurs.

var credits_list: VBoxContainer


func _build(parent: Control) -> void:
	var center := parent.get_node("CenterContainer") as CenterContainer
	var card := UIFactory.make_card(1400)
	center.add_child(card)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 30)
	card.add_child(col)

	var head := HBoxContainer.new()
	col.add_child(head)
	var back := UIFactory.make_back_button()
	back.pressed.connect(_on_back_requested)
	head.add_child(back)
	var mid := CenterContainer.new()
	mid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	mid.add_child(UIFactory.make_title_pill("CRÉDITS"))
	head.add_child(mid)
	var ghost := Control.new()
	ghost.custom_minimum_size = Vector2(300, 0)
	head.add_child(ghost)

	credits_list = UIFactory.add_section(col, "", 380)
	var credit := UIFactory.make_label(
		"Modèle 3D du personnage : « Animal Crossing Character » par fdgthctyc (CC BY 4.0) — sketchfab.com/3d-models/animal-crossing-character-1f7ef922a93b42259261fb753e922715",
		30, UIFactory.TEXT)
	credit.autowrap_mode = TextServer.AUTOWRAP_ARBITRARY
	credit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	credits_list.add_child(credit)


func _on_back_requested() -> void:
	SceneManager.goto(GameInfo.SCENE_MAIN_MENU)
