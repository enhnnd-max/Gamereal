class_name InventoryPanel
extends Control
## Inventaire du jeu, habillé comme les menus : carte crème à pois, pastille de titre jaune,
## sections blanches et boutons « bonbon ». On touche un objet pour voir son détail ; pour un outil,
## le bouton ÉQUIPER / DÉSÉQUIPER est juste à côté. Un seul outil peut être équipé à la fois :
## en équiper un autre range celui qu'on avait en main.

signal equipped_changed(tool_id: String)
signal closed

const COLUMNS := 6
const ROWS := 4
const SLOT_SIZE := 120.0
const EMPTY_FILL := Color("#F3EAD6")

var _items: Dictionary = {}
var _equipped := ""
var _selected := ""
var _open := false

var _backdrop: ColorRect
var _card: PanelContainer
var _grid: GridContainer
var _detail_box: VBoxContainer
var _tile: PanelContainer
var _slots: Dictionary = {} # id -> Button
var _anim: Tween


## À appeler avant d'ajouter le panneau à l'arbre.
func setup(items: Dictionary, equipped: String) -> void:
	_items = items.duplicate()
	_equipped = equipped


func is_open() -> bool:
	return _open


func set_items(items: Dictionary) -> void:
	_items = items.duplicate()
	if _open:
		_ensure_selection()
		_refresh_grid(false)
		_rebuild_detail(false)


func toggle() -> void:
	if _open:
		close()
	else:
		open()


func open() -> void:
	if _open:
		return
	_open = true
	if _anim != null and _anim.is_valid():
		_anim.kill()
	_ensure_selection()
	_refresh_grid(true)
	_rebuild_detail(true)
	_backdrop.modulate.a = 0.0
	_card.modulate.a = 0.0
	visible = true
	# Les conteneurs ne calculent leurs tailles qu'une fois visibles : on attend une image.
	await get_tree().process_frame
	if not _open:
		return
	_card.pivot_offset = _card.size / 2.0
	_card.scale = Vector2(0.88, 0.88)
	_anim = create_tween().set_parallel(true)
	_anim.tween_property(_backdrop, "modulate:a", 1.0, 0.2)
	_anim.tween_property(_card, "modulate:a", 1.0, 0.18)
	_anim.tween_property(_card, "scale", Vector2.ONE, 0.36).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func close() -> void:
	if not _open:
		return
	_open = false
	if _anim != null and _anim.is_valid():
		_anim.kill()
	_card.pivot_offset = _card.size / 2.0
	_anim = create_tween().set_parallel(true)
	_anim.tween_property(_backdrop, "modulate:a", 0.0, 0.16)
	_anim.tween_property(_card, "modulate:a", 0.0, 0.14)
	_anim.tween_property(_card, "scale", Vector2(0.94, 0.94), 0.16).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	_anim.finished.connect(_on_close_finished)
	closed.emit()


func _on_close_finished() -> void:
	if not _open:
		visible = false


func _ready() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_build()


func _build() -> void:
	_backdrop = ColorRect.new()
	_backdrop.color = Color(UIFactory.TEXT, 0.38)
	_backdrop.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(_backdrop)
	_backdrop.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_backdrop.gui_input.connect(_on_backdrop_input)

	var center := CenterContainer.new()
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(center)
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	_card = UIFactory.make_card(1500)
	center.add_child(_card)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 26)
	_card.add_child(col)

	# En-tête : Fermer | titre | espace (comme les écrans des menus)
	var head := HBoxContainer.new()
	col.add_child(head)
	var back := UIFactory.make_icon_button("Fermer", "chevron", UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, Vector2(300, 96), 38)
	back.pressed.connect(close)
	head.add_child(back)
	var mid := CenterContainer.new()
	mid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	mid.add_child(UIFactory.make_title_pill("INVENTAIRE"))
	head.add_child(mid)
	var ghost := Control.new()
	ghost.custom_minimum_size = Vector2(300, 0)
	head.add_child(ghost)

	var body := HBoxContainer.new()
	body.add_theme_constant_override("separation", 28)
	col.add_child(body)

	var bag := UIFactory.add_section(body, "SAC")
	_grid = GridContainer.new()
	_grid.columns = COLUMNS
	_grid.add_theme_constant_override("h_separation", 14)
	_grid.add_theme_constant_override("v_separation", 14)
	bag.add_child(_grid)

	var info := UIFactory.add_section(body, "DÉTAILS")
	var info_panel := info.get_parent() as Control
	info_panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	info_panel.custom_minimum_size = Vector2(500, 0)
	_detail_box = VBoxContainer.new()
	_detail_box.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_detail_box.add_theme_constant_override("separation", 16)
	info.add_child(_detail_box)


func _on_backdrop_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		close()


# --- Sac -----------------------------------------------------------------------

func _ensure_selection() -> void:
	var ids := ItemDB.sorted_ids(_items)
	if _selected != "" and ids.has(_selected):
		return
	if _equipped != "" and ids.has(_equipped):
		_selected = _equipped
	elif not ids.is_empty():
		_selected = str(ids[0])
	else:
		_selected = ""


func _refresh_grid(animate: bool) -> void:
	for c in _grid.get_children():
		_grid.remove_child(c)
		c.queue_free()
	_slots.clear()
	var ids := ItemDB.sorted_ids(_items)
	var i := 0
	for raw_id in ids:
		if i >= COLUMNS * ROWS:
			break
		var id := str(raw_id)
		var slot := _make_slot(id, int(_items[id]))
		_grid.add_child(slot)
		_slots[id] = slot
		if animate:
			_pop(slot, 0.55, 0.36, 0.05 + float(i) * 0.03)
		i += 1
	while i < COLUMNS * ROWS:
		_grid.add_child(_make_empty_slot())
		i += 1


func _make_empty_slot() -> Control:
	var slot := Panel.new()
	slot.custom_minimum_size = Vector2(SLOT_SIZE, SLOT_SIZE)
	slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var style := StyleBoxFlat.new()
	style.bg_color = EMPTY_FILL
	style.set_corner_radius_all(40)
	slot.add_theme_stylebox_override("panel", style)
	return slot


func _make_slot(id: String, count: int) -> Button:
	var info := ItemDB.info(id)
	var b := Button.new()
	b.custom_minimum_size = Vector2(SLOT_SIZE, SLOT_SIZE)
	b.focus_mode = Control.FOCUS_NONE
	_style_slot(b, id)

	var icon := IconRect.new()
	icon.kind = str(info["icon"])
	icon.color = UIFactory.TEXT
	icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(icon)
	icon.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 22)

	if not ItemDB.is_tool_id(id) and count > 1:
		var count_label := UIFactory.make_label(str(count), 26, UIFactory.TEXT, "display")
		count_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
		count_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		count_label.add_theme_color_override("font_outline_color", Color.WHITE)
		count_label.add_theme_constant_override("outline_size", 7)
		b.add_child(count_label)
		count_label.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
		count_label.offset_left = -50.0
		count_label.offset_top = -40.0
		count_label.offset_right = -10.0
		count_label.offset_bottom = -6.0

	# Pastille verte « équipé » sur l'angle de la case.
	var badge := Panel.new()
	badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	badge.custom_minimum_size = Vector2(46, 46)
	var badge_style := StyleBoxFlat.new()
	badge_style.bg_color = UIFactory.GREEN_FILL
	badge_style.set_corner_radius_all(23)
	badge_style.set_border_width_all(4)
	badge_style.border_color = Color.WHITE
	badge.add_theme_stylebox_override("panel", badge_style)
	b.add_child(badge)
	badge.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	badge.offset_left = -38.0
	badge.offset_top = -8.0
	badge.offset_right = 8.0
	badge.offset_bottom = 38.0
	var check := IconRect.new()
	check.kind = "check"
	check.color = Color.WHITE
	check.mouse_filter = Control.MOUSE_FILTER_IGNORE
	badge.add_child(check)
	check.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 6)
	badge.visible = id == _equipped
	b.set_meta("badge", badge)

	UIFactory.attach_press_anim(b)
	b.pressed.connect(_on_slot_pressed.bind(id))
	return b


func _style_slot(b: Button, id: String) -> void:
	var equipped := id == _equipped
	var selected := id == _selected
	var fill: Color = UIFactory.YELLOW if equipped else UIFactory.BLUE
	var lip: Color = UIFactory.YELLOW_LIP if equipped else UIFactory.BLUE_LIP
	b.add_theme_stylebox_override("normal", _slot_style(fill, lip, selected, 6.0))
	b.add_theme_stylebox_override("hover", _slot_style(fill.lightened(0.05), lip, selected, 6.0))
	b.add_theme_stylebox_override("pressed", _slot_style(fill.darkened(0.04), lip, selected, 2.0))
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())


## Style « bonbon » ; la case sélectionnée a un anneau vert au lieu du blanc.
func _slot_style(fill: Color, lip: Color, selected: bool, lip_height: float) -> StyleBoxFlat:
	var s := UIFactory.candy(fill, lip, 40, lip_height, 6 if selected else 4)
	if selected:
		s.border_color = UIFactory.GREEN
	return s


func _restyle_slots() -> void:
	for id in _slots.keys():
		var b := _slots[id] as Button
		_style_slot(b, str(id))
		var badge := b.get_meta("badge", null) as Control
		if badge != null:
			badge.visible = str(id) == _equipped


func _on_slot_pressed(id: String) -> void:
	if id == _selected:
		return
	_selected = id
	_restyle_slots()
	_rebuild_detail(true)


# --- Détail de l'objet ----------------------------------------------------------

func _rebuild_detail(animate: bool) -> void:
	for c in _detail_box.get_children():
		_detail_box.remove_child(c)
		c.queue_free()
	_tile = null
	if _selected == "":
		var empty := UIFactory.make_label("Ton sac est vide pour l'instant.\nRamasse des objets sur ton terrain !", 30, UIFactory.TEXT_SOFT, "body_bold")
		empty.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		empty.custom_minimum_size = Vector2(400, 0)
		_detail_box.add_child(empty)
		return

	var info := ItemDB.info(_selected)
	var is_tool := ItemDB.is_tool_id(_selected)
	var can_equip := ItemDB.is_equippable(_selected)
	var equipped := _selected == _equipped

	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 22)
	_detail_box.add_child(top)

	_tile = PanelContainer.new()
	_tile.custom_minimum_size = Vector2(150, 150)
	var tile_style := UIFactory.candy(
		UIFactory.YELLOW if equipped else UIFactory.BLUE,
		UIFactory.YELLOW_LIP if equipped else UIFactory.BLUE_LIP,
		46, 6.0, 4)
	tile_style.set_content_margin_all(20)
	_tile.add_theme_stylebox_override("panel", tile_style)
	var icon := IconRect.new()
	icon.kind = str(info["icon"])
	icon.color = UIFactory.TEXT
	icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tile.add_child(icon)
	top.add_child(_tile)

	var names := VBoxContainer.new()
	names.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	names.alignment = BoxContainer.ALIGNMENT_CENTER
	names.add_theme_constant_override("separation", 6)
	top.add_child(names)
	names.add_child(UIFactory.make_label(str(info["name"]), 46, UIFactory.TEXT, "display"))
	names.add_child(UIFactory.make_label("OUTIL" if is_tool else ("SEMIS" if can_equip else "OBJET"), 26, UIFactory.GREEN, "body_spaced"))
	if equipped:
		names.add_child(_make_chip("ÉQUIPÉE"))

	var desc := UIFactory.make_label(str(info["desc"]), 30, UIFactory.TEXT, "body")
	desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	desc.custom_minimum_size = Vector2(400, 0)
	_detail_box.add_child(desc)

	if not is_tool:
		var qty := UIFactory.make_label("Quantité : %d" % int(_items.get(_selected, 0)), 32, UIFactory.GREEN, "body_bold")
		_detail_box.add_child(qty)

	var spacer := Control.new()
	spacer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_detail_box.add_child(spacer)

	var action: Button
	if can_equip and equipped:
		action = UIFactory.make_icon_button("DÉSÉQUIPER", "", UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, Vector2(0, 104), 38)
		action.pressed.connect(_on_action_pressed)
	elif can_equip:
		action = UIFactory.make_icon_button("ÉQUIPER", "check", UIFactory.YELLOW, UIFactory.YELLOW_LIP, Vector2(0, 104), 38)
		action.pressed.connect(_on_action_pressed)
	else:
		action = UIFactory.make_icon_button("UTILISER", "", UIFactory.CREAM_BTN, UIFactory.CREAM_LIP, Vector2(0, 104), 38)
		action.disabled = true
		action.modulate = Color(1, 1, 1, 0.55)
	_detail_box.add_child(action)

	if animate:
		_detail_box.modulate.a = 0.0
		var tw := create_tween()
		tw.tween_property(_detail_box, "modulate:a", 1.0, 0.2)
		_pop(_tile, 0.7, 0.36)
	else:
		_detail_box.modulate.a = 1.0


func _make_chip(text: String) -> PanelContainer:
	var chip := PanelContainer.new()
	chip.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	var s := UIFactory.candy(UIFactory.GREEN_FILL, UIFactory.GREEN, 24, 4.0, 0)
	s.content_margin_left = 20
	s.content_margin_right = 20
	s.content_margin_top = 2
	s.content_margin_bottom = 4
	chip.add_theme_stylebox_override("panel", s)
	chip.add_child(UIFactory.make_label(text, 26, Color.WHITE, "body_spaced"))
	return chip


## Équipe l'objet affiché, ou le déséquipe s'il l'est déjà. Comme il n'y a qu'un seul
## emplacement « en main », équiper un outil range automatiquement l'ancien.
func _on_action_pressed() -> void:
	# Différé : le bouton qu'on vient d'appuyer est remplacé par la reconstruction du détail.
	_toggle_equip.call_deferred()


func _toggle_equip() -> void:
	if not ItemDB.is_equippable(_selected):
		return
	var equipping := _selected != _equipped
	_equipped = _selected if equipping else ""
	_restyle_slots()
	_rebuild_detail(false)
	if _tile != null:
		_wiggle(_tile)
	if equipping and _slots.has(_selected):
		var slot := _slots[_selected] as Control
		_pop(slot, 1.2, 0.36)
		var badge := slot.get_meta("badge", null) as Control
		if badge != null:
			_pop(badge, 0.2, 0.42)
		_sparkles(slot)
	equipped_changed.emit(_equipped)


# --- Animations ----------------------------------------------------------------

## Petit rebond : part de `from_scale` et revient à 1 en dépassant un peu.
func _pop(c: Control, from_scale: float, duration: float, delay: float = 0.0) -> void:
	if not is_instance_valid(c):
		return
	var sz := c.size if c.size.x > 0.0 else c.custom_minimum_size
	c.pivot_offset = sz / 2.0
	c.scale = Vector2.ONE * from_scale
	var tw := c.create_tween()
	if delay > 0.0:
		tw.tween_interval(delay)
	tw.tween_property(c, "scale", Vector2.ONE, duration).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


## Petit balancement joyeux de la vignette.
func _wiggle(c: Control) -> void:
	c.pivot_offset = c.custom_minimum_size / 2.0
	_pop(c, 0.8, 0.34)
	var tw := c.create_tween()
	tw.tween_property(c, "rotation", 0.14, 0.07).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	tw.tween_property(c, "rotation", -0.12, 0.1).set_trans(Tween.TRANS_SINE)
	tw.tween_property(c, "rotation", 0.06, 0.09).set_trans(Tween.TRANS_SINE)
	tw.tween_property(c, "rotation", 0.0, 0.09).set_trans(Tween.TRANS_SINE)


## Gerbe d'étoiles qui s'envolent autour de la case équipée.
func _sparkles(source: Control) -> void:
	var center := source.get_global_rect().get_center() - global_position
	var colors := [UIFactory.YELLOW_LIP, UIFactory.PINK_LIP, UIFactory.BLUE_LIP, UIFactory.GREEN_FILL]
	for i in 8:
		var star := IconRect.new()
		star.kind = "star"
		star.color = colors[i % colors.size()]
		star.mouse_filter = Control.MOUSE_FILTER_IGNORE
		star.size = Vector2(30, 30)
		star.pivot_offset = star.size / 2.0
		star.position = center - star.size / 2.0
		star.scale = Vector2.ONE * 0.4
		add_child(star)
		var angle := TAU * float(i) / 8.0 + randf_range(-0.2, 0.2)
		var target := star.position + Vector2.from_angle(angle) * randf_range(80.0, 125.0)
		var tw := star.create_tween().set_parallel(true)
		tw.tween_property(star, "position", target, 0.5).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		tw.tween_property(star, "scale", Vector2.ONE, 0.2).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		tw.tween_property(star, "rotation", randf_range(-1.5, 1.5), 0.5)
		tw.tween_property(star, "modulate:a", 0.0, 0.25).set_delay(0.3)
		tw.chain().tween_callback(star.queue_free)
