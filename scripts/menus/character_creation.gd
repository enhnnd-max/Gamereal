extends BaseScreen
## Arrivée à l'aéroport : nom, date d'anniversaire, hémisphère de l'île.
## Trois pages ; l'enregistrement se fait à la validation de la dernière.

const QUESTIONS := [
	"Bonjour ! Comment t'appelles-tu ?",
	"Quelle est ta date d'anniversaire ?",
	"Dans quel hémisphère se trouve ton île ?",
]
const NAME_MAX := 12
## Clavier intégré (AZERTY) pour saisir le prénom sans le clavier du téléphone.
const KB_ROW1 := ["A", "Z", "E", "R", "T", "Y", "U", "I", "O", "P"]
const KB_ROW2 := ["Q", "S", "D", "F", "G", "H", "J", "K", "L", "M"]
const KB_ROW3 := ["W", "X", "C", "V", "B", "N"]
const KB_ACCENTS := ["É", "È", "Ê", "Ë", "Ï", "Ô", "Ç"]
const KEY_HEIGHT := 76.0

var _page := 0
var _player_name := ""
var _month := 1
var _day := 1
var _hemisphere := ""

var _question: Label
var _body: VBoxContainer
var _footer: HBoxContainer
var _edit: LineEdit
var _next: Button
var _day_label: Label
var _month_label: Label
var _shift := true # prochaine lettre en majuscule
var _shift_btn: Button
var _keys: Array = [] # lettres du clavier (pour changer majuscule/minuscule)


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
	mid.add_child(UIFactory.make_title_pill("AÉROPORT"))
	head.add_child(mid)
	var ghost := Control.new()
	ghost.custom_minimum_size = Vector2(300, 0)
	head.add_child(ghost)

	var section := UIFactory.add_section(col, "", 400)
	_question = UIFactory.make_label("", 50, UIFactory.TEXT, "display")
	_question.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	section.add_child(_question)
	_body = VBoxContainer.new()
	_body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	section.add_child(_body)

	_footer = HBoxContainer.new()
	col.add_child(_footer)


func _after_build() -> void:
	if SaveManager.creating_slot < 0 or SaveManager.creating_slot >= SaveManager.SLOT_COUNT:
		SceneManager.goto(GameInfo.SCENE_PLAY_MENU)
		return
	if not SaveManager.pending.is_empty():
		# Retour depuis l'écran d'apparence : on retrouve les réponses déjà données.
		_player_name = str(SaveManager.pending.get("name", ""))
		_month = int(SaveManager.pending.get("birth_month", 1))
		_day = int(SaveManager.pending.get("birth_day", 1))
		_hemisphere = str(SaveManager.pending.get("hemisphere", ""))
		_page = QUESTIONS.size() - 1
	_render()


func _render() -> void:
	_clear(_body)
	_clear(_footer)
	_edit = null
	_question.text = QUESTIONS[_page]
	match _page:
		0:
			_build_name_page()
		1:
			_build_birthday_page()
		2:
			_build_hemisphere_page()
	_build_footer()
	_refresh_next()


func _clear(node: Node) -> void:
	for c in node.get_children():
		node.remove_child(c)
		c.queue_free()


# --- Page 1 : nom ---------------------------------------------------------

func _build_name_page() -> void:
	_body.add_theme_constant_override("separation", 18)
	var center := CenterContainer.new()
	_body.add_child(center)
	_edit = LineEdit.new()
	_edit.custom_minimum_size = Vector2(800, 100)
	_edit.max_length = NAME_MAX
	_edit.placeholder_text = "Ton nom"
	_edit.alignment = HORIZONTAL_ALIGNMENT_CENTER
	_edit.text = _player_name
	_edit.virtual_keyboard_enabled = false # on utilise notre clavier intégré
	_edit.context_menu_enabled = false
	_edit.add_theme_font_size_override("font_size", 54)
	var f := UIFactory.font("display")
	if f != null:
		_edit.add_theme_font_override("font", f)
	_edit.add_theme_color_override("font_color", UIFactory.TEXT)
	_edit.add_theme_color_override("font_placeholder_color", UIFactory.TEXT_SOFT)
	_edit.add_theme_color_override("caret_color", UIFactory.GREEN)
	_edit.add_theme_stylebox_override("normal", _field_style(UIFactory.BEIGE))
	_edit.add_theme_stylebox_override("focus", _field_style(UIFactory.GREEN_FILL))
	_edit.text_changed.connect(_on_name_changed)
	_edit.text_submitted.connect(_on_name_submitted)
	center.add_child(_edit)
	_edit.caret_column = _player_name.length()
	_build_keyboard()


# --- Clavier intégré ------------------------------------------------------

func _build_keyboard() -> void:
	_keys.clear()
	_shift = _auto_shift()
	var kb := VBoxContainer.new()
	kb.add_theme_constant_override("separation", 10)
	kb.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_body.add_child(kb)

	var r1 := _key_row(kb)
	for ch in KB_ROW1:
		r1.add_child(_letter_key(ch))
	var r2 := _key_row(kb)
	for ch in KB_ROW2:
		r2.add_child(_letter_key(ch))

	var r3 := _key_row(kb)
	_shift_btn = _make_key("Maj", 1.6, UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, 32)
	_shift_btn.pressed.connect(_on_shift)
	r3.add_child(_shift_btn)
	for ch in KB_ROW3:
		r3.add_child(_letter_key(ch))
	var back := _make_key("Eff.", 1.6, UIFactory.BLUE, UIFactory.BLUE_LIP, 32)
	back.pressed.connect(_on_backspace)
	r3.add_child(back)

	var r4 := _key_row(kb)
	for ch in KB_ACCENTS:
		r4.add_child(_letter_key(ch))
	var dash := _make_key("-", 1.0, UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, 44)
	dash.pressed.connect(_type_char.bind("-"))
	r4.add_child(dash)
	var space := _make_key("Espace", 2.0, UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, 32)
	space.pressed.connect(_type_char.bind(" "))
	r4.add_child(space)
	_update_keys()


func _key_row(parent: Control) -> HBoxContainer:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	parent.add_child(row)
	return row


func _letter_key(ch: String) -> Button:
	var b := _make_key(ch, 1.0, UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, 42)
	b.pressed.connect(_type_char.bind(ch))
	_keys.append({"btn": b, "ch": ch})
	return b


func _make_key(text: String, ratio: float, color: Color, lip: Color, font_size: int) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(0, KEY_HEIGHT)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.size_flags_stretch_ratio = ratio
	_style_key(b, color, lip)
	var f := UIFactory.font("display")
	if f != null:
		b.add_theme_font_override("font", f)
	b.add_theme_font_size_override("font_size", font_size)
	for c in ["font_color", "font_hover_color", "font_pressed_color", "font_hover_pressed_color", "font_focus_color"]:
		b.add_theme_color_override(c, UIFactory.TEXT)
	UIFactory.attach_press_anim(b)
	return b


func _style_key(b: Button, color: Color, lip: Color) -> void:
	b.add_theme_stylebox_override("normal", _key_style(color, lip, 5.0))
	b.add_theme_stylebox_override("hover", _key_style(color.lightened(0.06), lip, 5.0))
	b.add_theme_stylebox_override("pressed", _key_style(color.darkened(0.04), lip, 2.0))
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())


func _key_style(color: Color, lip: Color, lip_h: float) -> StyleBoxFlat:
	var s := UIFactory.candy(color, lip, 24, lip_h, 3)
	s.content_margin_left = 6
	s.content_margin_right = 6
	s.content_margin_top = 4
	s.content_margin_bottom = 4
	return s


## Majuscule au début du prénom et après un espace ou un tiret.
func _auto_shift() -> bool:
	return _player_name == "" or _player_name.right(1) in [" ", "-", "'"]


func _update_keys() -> void:
	for k in _keys:
		var ch: String = k["ch"]
		(k["btn"] as Button).text = ch.to_upper() if _shift else ch.to_lower()
	if _shift_btn != null and is_instance_valid(_shift_btn):
		if _shift:
			_style_key(_shift_btn, UIFactory.YELLOW, UIFactory.YELLOW_LIP)
		else:
			_style_key(_shift_btn, UIFactory.CREAM_BTN, UIFactory.CREAM_LIP)


func _sync_name() -> void:
	_shift = _auto_shift()
	if _edit != null and is_instance_valid(_edit):
		_edit.text = _player_name
		_edit.caret_column = _player_name.length()
	_refresh_next()
	_update_keys()


func _type_char(ch: String) -> void:
	if _player_name.length() >= NAME_MAX:
		return
	var is_sep := ch == " " or ch == "-"
	if is_sep and (_player_name == "" or _player_name.right(1) in [" ", "-"]):
		return # pas de séparateur au début ni deux de suite
	if not is_sep:
		ch = ch.to_upper() if _shift else ch.to_lower()
	_player_name += ch
	_sync_name()


func _on_backspace() -> void:
	if _player_name != "":
		_player_name = _player_name.left(_player_name.length() - 1)
	_sync_name()


func _on_shift() -> void:
	_shift = not _shift
	_update_keys()


func _field_style(border: Color) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = UIFactory.CARD
	s.set_corner_radius_all(60)
	s.set_border_width_all(6)
	s.border_color = border
	s.content_margin_left = 40
	s.content_margin_right = 40
	s.content_margin_top = 14
	s.content_margin_bottom = 14
	return s


func _on_name_changed(text: String) -> void:
	_player_name = text
	_shift = _auto_shift()
	_refresh_next()
	_update_keys()


func _on_name_submitted(_text: String) -> void:
	if _is_valid():
		_on_next()


# --- Page 2 : anniversaire ------------------------------------------------

func _build_birthday_page() -> void:
	var center := CenterContainer.new()
	center.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_body.add_child(center)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 90)
	center.add_child(row)
	_day_label = _make_stepper(row, "JOUR", 150, _step_day)
	_month_label = _make_stepper(row, "MOIS", 420, _step_month)
	_update_date_labels()


func _make_stepper(row: HBoxContainer, caption: String, width: float, on_step: Callable) -> Label:
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 14)
	row.add_child(col)
	var cap := UIFactory.make_label(caption, 28, UIFactory.TEXT_SOFT, "body_spaced")
	cap.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(cap)
	var line := HBoxContainer.new()
	line.add_theme_constant_override("separation", 24)
	line.alignment = BoxContainer.ALIGNMENT_CENTER
	col.add_child(line)
	var left := UIFactory.make_round_button("chevron", UIFactory.CREAM_BTN, UIFactory.CREAM_LIP)
	left.pressed.connect(on_step.bind(-1))
	line.add_child(left)
	var value := UIFactory.make_label("", 60, UIFactory.TEXT, "display")
	value.custom_minimum_size = Vector2(width, 0)
	value.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	value.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	line.add_child(value)
	var right := UIFactory.make_round_button("chevron_r", UIFactory.CREAM_BTN, UIFactory.CREAM_LIP)
	right.pressed.connect(on_step.bind(1))
	line.add_child(right)
	return value


func _step_day(delta: int) -> void:
	var max_day := GameInfo.days_in_month(_month)
	_day = wrapi(_day - 1 + delta, 0, max_day) + 1
	_update_date_labels()


func _step_month(delta: int) -> void:
	_month = wrapi(_month - 1 + delta, 0, 12) + 1
	_day = mini(_day, GameInfo.days_in_month(_month))
	_update_date_labels()


func _update_date_labels() -> void:
	_day_label.text = str(_day)
	_month_label.text = GameInfo.MONTHS[_month - 1].capitalize()


# --- Page 3 : hémisphère --------------------------------------------------

func _build_hemisphere_page() -> void:
	var center := CenterContainer.new()
	center.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_body.add_child(center)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 50)
	center.add_child(row)
	var group := ButtonGroup.new()
	row.add_child(_make_choice("north", "Nord", "Hiver en décembre", group))
	row.add_child(_make_choice("south", "Sud", "Été en décembre", group))


func _make_choice(value: String, title: String, sub: String, group: ButtonGroup) -> Button:
	var b := Button.new()
	b.toggle_mode = true
	b.button_group = group
	b.custom_minimum_size = Vector2(520, 230)
	b.focus_mode = Control.FOCUS_NONE
	var off := UIFactory.candy(UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, 56)
	var off_hover := UIFactory.candy(UIFactory.CREAM_BTN.lightened(0.06), UIFactory.CREAM_LIP, 56)
	var on := UIFactory.candy(UIFactory.YELLOW, UIFactory.YELLOW_LIP, 56)
	b.add_theme_stylebox_override("normal", off)
	b.add_theme_stylebox_override("hover", off_hover)
	b.add_theme_stylebox_override("pressed", on)
	b.add_theme_stylebox_override("hover_pressed", on)
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())

	var box := VBoxContainer.new()
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.alignment = BoxContainer.ALIGNMENT_CENTER
	box.add_theme_constant_override("separation", 8)
	b.add_child(box)
	box.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var t := UIFactory.make_label(title, 66, UIFactory.TEXT, "display")
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_child(t)
	var s := UIFactory.make_label(sub, 34, UIFactory.TEXT, "body_bold")
	s.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	s.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_child(s)

	b.set_pressed_no_signal(_hemisphere == value)
	b.pressed.connect(_on_hemisphere.bind(value))
	UIFactory.attach_press_anim(b)
	return b


func _on_hemisphere(value: String) -> void:
	_hemisphere = value
	_refresh_next()


# --- Pied de page, navigation ---------------------------------------------

func _build_footer() -> void:
	var dots := HBoxContainer.new()
	dots.add_theme_constant_override("separation", 16)
	dots.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	dots.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_footer.add_child(dots)
	for i in QUESTIONS.size():
		var d := Panel.new()
		d.custom_minimum_size = Vector2(22, 22)
		d.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var sb := StyleBoxFlat.new()
		sb.bg_color = UIFactory.GREEN_FILL if i == _page else UIFactory.BEIGE
		sb.set_corner_radius_all(11)
		d.add_theme_stylebox_override("panel", sb)
		dots.add_child(d)

	_next = UIFactory.make_icon_button("Suivant", "", UIFactory.YELLOW, UIFactory.YELLOW_LIP, Vector2(420, 110), 44)
	_next.pressed.connect(_on_next)
	_footer.add_child(_next)


func _is_valid() -> bool:
	match _page:
		0:
			return _player_name.strip_edges() != ""
		2:
			return _hemisphere != ""
	return true


func _refresh_next() -> void:
	if _next == null or not is_instance_valid(_next):
		return
	var ok := _is_valid()
	_next.disabled = not ok
	_next.modulate.a = 1.0 if ok else 0.5


func _on_next() -> void:
	if not _is_valid():
		return
	if _edit != null and is_instance_valid(_edit):
		_edit.release_focus()
	if _page < QUESTIONS.size() - 1:
		_page += 1
		_render()
		return
	var appearance: Dictionary = SaveManager.pending.get("appearance", CharacterOptions.default_appearance())
	SaveManager.pending = {
		"name": _player_name.strip_edges(),
		"birth_month": _month,
		"birth_day": _day,
		"hemisphere": _hemisphere,
		"appearance": appearance,
	}
	SceneManager.goto(GameInfo.SCENE_CHARACTER_CUSTOMIZATION)


func _on_back_requested() -> void:
	if _page > 0:
		_page -= 1
		_render()
		return
	SaveManager.creating_slot = -1
	SaveManager.pending = {}
	SceneManager.goto(GameInfo.SCENE_PLAY_MENU)
