extends BaseScreen
## Personnalisation : aperçu 3D (qu'on fait tourner du doigt) + choix de peau,
## cheveux, yeux et haut. Enregistre le personnage complet à la validation.

const PREVIEW_BG := Color("#D9EEF7")
const CATEGORIES := [
	{"label": "Départ", "rows": [["gender", "Préréglage"]]},
	{"label": "Peau", "rows": [["skin", "Teint"], ["cheek_style", "Joues"], ["blush_color", "Rougeurs"]]},
	{"label": "Cheveux", "rows": [["hair_style", "Coiffure"], ["hair_color", "Couleur"]]},
	{"label": "Yeux", "rows": [["eye_style", "Forme"], ["eye_size", "Taille"], ["eye_color", "Couleur"]]},
	{"label": "Visage", "rows": [["brow_style", "Sourcils"], ["mouth_style", "Bouche"], ["nose_style", "Nez"], ["beard_style", "Barbe"]]},
	{"label": "Lunettes", "rows": [["glasses_style", "Monture"], ["glasses_color", "Couleur"]]},
	{"label": "Haut", "rows": [["top_style", "Style"], ["top_color", "Couleur"]]},
]

var _appearance: Dictionary
var _preview: CharacterPreview
var _options_box: VBoxContainer
var _scroll: ScrollContainer
var _thumbs: OptionThumbs
var _tiles: Array = [] # {"key", "index", "rect"} des vignettes affichées
var _hint: Label
var _category := 0


func _build(parent: Control) -> void:
	_appearance = CharacterOptions.sanitize(SaveManager.pending.get("appearance", {}))
	_thumbs = OptionThumbs.new()
	add_child(_thumbs)

	var root := HBoxContainer.new()
	root.add_theme_constant_override("separation", 40)
	parent.add_child(root)

	# --- Aperçu 3D (à gauche)
	var left := PanelContainer.new()
	left.custom_minimum_size = Vector2(700, 0)
	left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var ls := UIFactory.candy(PREVIEW_BG, UIFactory.BLUE_LIP, 56, 10.0, 6)
	ls.content_margin_left = 28
	ls.content_margin_right = 28
	ls.content_margin_top = 28
	ls.content_margin_bottom = 34
	left.add_theme_stylebox_override("panel", ls)
	root.add_child(left)
	var lcol := VBoxContainer.new()
	lcol.add_theme_constant_override("separation", 6)
	left.add_child(lcol)

	var holder := Control.new()
	holder.size_flags_vertical = Control.SIZE_EXPAND_FILL
	holder.custom_minimum_size = Vector2(0, 480)
	lcol.add_child(holder)
	_preview = CharacterPreview.new()
	_preview.bg_color = PREVIEW_BG
	_preview.spin_speed = 0.5
	_preview.appearance = _appearance
	holder.add_child(_preview)
	_preview.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var drag := Control.new()
	drag.mouse_filter = Control.MOUSE_FILTER_STOP
	drag.gui_input.connect(_on_preview_input)
	holder.add_child(drag)
	drag.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	var name_label := UIFactory.make_label(str(SaveManager.pending.get("name", "")), 60, UIFactory.TEXT, "display")
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lcol.add_child(name_label)
	_hint = UIFactory.make_label("Glisse pour faire tourner", 28, UIFactory.TEXT_SOFT, "body")
	_hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lcol.add_child(_hint)

	# --- Choix (à droite)
	var card := UIFactory.make_card(1000)
	root.add_child(card)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 26)
	card.add_child(col)

	var head := HBoxContainer.new()
	col.add_child(head)
	var back := UIFactory.make_back_button()
	back.pressed.connect(_on_back_requested)
	head.add_child(back)
	var mid := CenterContainer.new()
	mid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	mid.add_child(UIFactory.make_title_pill("APPARENCE"))
	head.add_child(mid)
	var random_btn := UIFactory.make_icon_button("Surprise", "", UIFactory.PINK, UIFactory.PINK_LIP, Vector2(300, 100), 40)
	random_btn.pressed.connect(_on_random)
	head.add_child(random_btn)

	var tabs := HBoxContainer.new()
	tabs.add_theme_constant_override("separation", 14)
	col.add_child(tabs)
	var tab_group := ButtonGroup.new()
	for i in CATEGORIES.size():
		var t := Button.new()
		t.text = CATEGORIES[i]["label"]
		_style_toggle(t, 28)
		t.clip_text = true
		t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		t.button_group = tab_group
		t.set_pressed_no_signal(i == _category)
		t.pressed.connect(_on_tab.bind(i))
		tabs.add_child(t)

	var section := UIFactory.add_section(col, "", 0)
	(section.get_parent() as Control).size_flags_vertical = Control.SIZE_EXPAND_FILL
	# Les lignes d'options défilent (au doigt) quand il y en a beaucoup.
	_scroll = ScrollContainer.new()
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_scroll.custom_minimum_size = Vector2(0, 300)
	_scroll.scroll_deadzone = 16
	section.add_child(_scroll)
	_options_box = VBoxContainer.new()
	_options_box.add_theme_constant_override("separation", 26)
	_options_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_scroll.add_child(_options_box)

	var confirm := UIFactory.make_icon_button("Valider", "", UIFactory.YELLOW, UIFactory.YELLOW_LIP, Vector2(420, 110), 44)
	confirm.size_flags_horizontal = Control.SIZE_SHRINK_END
	confirm.pressed.connect(_on_confirm)
	col.add_child(confirm)

	_render_options()


func _after_build() -> void:
	if SaveManager.creating_slot < 0 or SaveManager.creating_slot >= SaveManager.SLOT_COUNT or SaveManager.pending.is_empty():
		SceneManager.goto(GameInfo.SCENE_PLAY_MENU)


func _on_preview_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_LEFT:
			_preview.set_dragging(mb.pressed)
	elif event is InputEventMouseMotion:
		var mm := event as InputEventMouseMotion
		if (mm.button_mask & MOUSE_BUTTON_MASK_LEFT) != 0:
			_preview.rotate_by(mm.relative.x * 0.012)


func _on_tab(index: int) -> void:
	_category = index
	_render_options()


func _render_options() -> void:
	_thumbs.clear()
	_tiles.clear()
	for c in _options_box.get_children():
		_options_box.remove_child(c)
		c.queue_free()
	_scroll.scroll_vertical = 0
	var rows: Array = CATEGORIES[_category]["rows"]
	for r in rows:
		_options_box.add_child(_make_row(r[0], r[1]))
	_refresh_thumbs()


## (Re)demande les vignettes de l'onglet ; `skip_key` = rangée dont les vignettes ne changent pas.
func _refresh_thumbs(skip_key: String = "") -> void:
	_thumbs.clear()
	for t in _tiles:
		if t["key"] != skip_key:
			_thumbs.request(t["key"], t["index"], _appearance, t["rect"])


func _make_row(key: String, title: String) -> VBoxContainer:
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 12)
	box.add_child(UIFactory.make_label(title.to_upper(), 28, UIFactory.GREEN, "body_spaced"))
	var flow := HFlowContainer.new()
	flow.add_theme_constant_override("h_separation", 14)
	flow.add_theme_constant_override("v_separation", 14)
	box.add_child(flow)

	var group := ButtonGroup.new()
	var current := int(_appearance[key])
	var colors := CharacterOptions.colors_for(key)
	if colors.size() > 0:
		for i in colors.size():
			var c: Color = colors[i]
			flow.add_child(_make_swatch(key, i, c, group, i == current))
	else:
		var count := CharacterOptions.names_for(key).size()
		for i in count:
			flow.add_child(_make_tile(key, i, group, i == current))
	return box


func _make_swatch(key: String, index: int, c: Color, group: ButtonGroup, selected: bool) -> Button:
	var b := Button.new()
	b.toggle_mode = true
	b.button_group = group
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(88, 88)
	b.add_theme_stylebox_override("normal", _swatch_style(c, false))
	b.add_theme_stylebox_override("hover", _swatch_style(c.lightened(0.05), false))
	b.add_theme_stylebox_override("pressed", _swatch_style(c, true))
	b.add_theme_stylebox_override("hover_pressed", _swatch_style(c, true))
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
	b.set_pressed_no_signal(selected)
	b.pressed.connect(_on_option.bind(key, index))
	UIFactory.attach_press_anim(b)
	return b


func _swatch_style(c: Color, selected: bool) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = c
	s.set_corner_radius_all(44)
	s.set_border_width_all(8 if selected else 5)
	s.border_color = UIFactory.TEXT if selected else Color(1, 1, 1, 0.95)
	s.shadow_color = Color(0, 0, 0, 0.12)
	s.shadow_size = 3
	s.shadow_offset = Vector2(0, 3)
	return s


## Vignette cliquable : aperçu 3D de l'option (rempli plus tard par OptionThumbs).
func _make_tile(key: String, index: int, group: ButtonGroup, selected: bool) -> Button:
	var b := Button.new()
	b.button_group = group
	_style_toggle(b, 32)
	b.custom_minimum_size = Vector2(150, 150)
	b.set_pressed_no_signal(selected)
	b.pressed.connect(_on_option.bind(key, index))
	var rect := TextureRect.new()
	rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	rect.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	rect.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	b.add_child(rect)
	rect.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 14)
	_tiles.append({"key": key, "index": index, "rect": rect})
	return b


## Bouton « bonbon » à bascule : crème au repos, jaune quand il est choisi.
func _style_toggle(b: Button, font_size: int) -> void:
	b.toggle_mode = true
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(0, 84)
	var off := UIFactory.candy(UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, 42, 6.0, 4)
	var off_hover := UIFactory.candy(UIFactory.CREAM_BTN.lightened(0.05), UIFactory.CREAM_LIP, 42, 6.0, 4)
	var on := UIFactory.candy(UIFactory.YELLOW, UIFactory.YELLOW_LIP, 42, 6.0, 4)
	b.add_theme_stylebox_override("normal", off)
	b.add_theme_stylebox_override("hover", off_hover)
	b.add_theme_stylebox_override("pressed", on)
	b.add_theme_stylebox_override("hover_pressed", on)
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
	b.add_theme_font_size_override("font_size", font_size)
	var f := UIFactory.font("display")
	if f != null:
		b.add_theme_font_override("font", f)
	for color_name in ["font_color", "font_hover_color", "font_pressed_color", "font_hover_pressed_color", "font_focus_color"]:
		b.add_theme_color_override(color_name, UIFactory.TEXT)
	UIFactory.attach_press_anim(b)


func _on_option(key: String, index: int) -> void:
	if key == "gender":
		# Préréglage Femme / Homme : règle d'un coup coiffure, sourcils, barbe, etc.
		_appearance = CharacterOptions.apply_preset(_appearance, index)
		_preview.set_appearance(_appearance)
		_render_options()
		return
	_appearance[key] = index
	_preview.set_appearance(_appearance)
	_refresh_thumbs(key) # les autres vignettes tiennent compte du nouveau choix


## Tire une apparence au hasard.
func _on_random() -> void:
	_appearance = CharacterOptions.random_appearance()
	_preview.set_appearance(_appearance)
	_render_options()


func _on_confirm() -> void:
	var data: Dictionary = SaveManager.pending.duplicate()
	data["appearance"] = _appearance.duplicate()
	if SaveManager.save_slot(SaveManager.creating_slot, data):
		SaveManager.playing_slot = SaveManager.creating_slot
		SaveManager.pending = {}
		SaveManager.creating_slot = -1
		SceneManager.goto(GameInfo.SCENE_LAND_LISTING) # l'annonce du terrain, puis l'aventure
	else:
		_hint.text = "Oups, sauvegarde impossible. Réessaie."


func _on_back_requested() -> void:
	SaveManager.pending["appearance"] = _appearance.duplicate()
	SceneManager.goto(GameInfo.SCENE_CHARACTER_CREATION)
