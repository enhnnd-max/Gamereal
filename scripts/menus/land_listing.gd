extends BaseScreen
## L'annonce du terrain, affichée une fois le personnage créé : photo (vue aérienne à venir),
## description et caractéristiques. « Commencer l'aventure » lance la partie.

var _starting := false


func _build(parent: Control) -> void:
	var land: Dictionary = GameInfo.LAND
	var center := parent.get_node("CenterContainer") as CenterContainer
	var card := UIFactory.make_card(1700)
	center.add_child(card)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 22)
	card.add_child(col)

	var head := CenterContainer.new()
	head.add_child(UIFactory.make_title_pill("ANNONCE"))
	col.add_child(head)

	var section := UIFactory.add_section(col, "", 0)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 44)
	section.add_child(row)
	row.add_child(_make_image_slot(str(land.get("image", ""))))

	var info := VBoxContainer.new()
	info.add_theme_constant_override("separation", 8)
	info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(info)
	info.add_child(UIFactory.make_label(str(land["title"]), 52, UIFactory.TEXT, "display"))
	var tagline := UIFactory.make_label(str(land["tagline"]), 32, UIFactory.GREEN, "body_bold")
	info.add_child(tagline)
	for fact in land["facts"]:
		info.add_child(_make_fact(str(fact[0]), str(fact[1])))
	info.add_child(_make_fact("Prix", str(land["price"])))
	var desc := UIFactory.make_label(str(land["description"]), 28, UIFactory.TEXT, "body")
	desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	desc.custom_minimum_size = Vector2(900, 0)
	info.add_child(desc)
	var tools := UIFactory.make_label("Dans ton sac : " + ", ".join(PackedStringArray(GameInfo.START_TOOLS)).to_lower() + ".", 28, UIFactory.TEXT_SOFT, "body_bold")
	tools.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	tools.custom_minimum_size = Vector2(900, 0)
	info.add_child(tools)

	var go := UIFactory.make_icon_button("Commencer l'aventure", "play", UIFactory.YELLOW, UIFactory.YELLOW_LIP, Vector2(640, 120), 46)
	go.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	go.pressed.connect(_on_start)
	col.add_child(go)


## Emplacement de la photo. Tant qu'il n'y a pas d'image : un cadre vide en pointillés.
func _make_image_slot(image_path: String) -> Control:
	var slot := PanelContainer.new()
	slot.custom_minimum_size = Vector2(520, 400)
	var fill := StyleBoxFlat.new()
	fill.bg_color = Color("#F7F0E3")
	fill.set_corner_radius_all(36)
	slot.add_theme_stylebox_override("panel", fill)
	if image_path != "" and ResourceLoader.exists(image_path):
		var pic := TextureRect.new()
		pic.texture = load(image_path) as Texture2D
		pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		slot.add_child(pic)
		return slot
	var dashes := DashedBorder.new()
	dashes.radius = 36.0
	slot.add_child(dashes)
	var hint := UIFactory.make_label("Vue aérienne\ndu terrain\n(bientôt)", 34, UIFactory.TEXT_SOFT, "body_bold")
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hint.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	hint.mouse_filter = Control.MOUSE_FILTER_IGNORE
	slot.add_child(hint)
	return slot


func _make_fact(label_text: String, value_text: String) -> HBoxContainer:
	var line := HBoxContainer.new()
	line.add_theme_constant_override("separation", 16)
	var k := UIFactory.make_label(label_text, 30, UIFactory.TEXT_SOFT, "body_bold")
	k.custom_minimum_size = Vector2(170, 0)
	line.add_child(k)
	var v := UIFactory.make_label(value_text, 30, UIFactory.TEXT, "body_bold")
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	line.add_child(v)
	return line


func _on_start() -> void:
	if _starting:
		return
	_starting = true
	SceneManager.goto(GameInfo.SCENE_GAME)


## Pas de retour : le personnage est déjà créé.
func _on_back_requested() -> void:
	pass
