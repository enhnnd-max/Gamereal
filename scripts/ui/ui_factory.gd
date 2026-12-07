class_name UIFactory
extends RefCounted
## Palette, polices, thème et composants « bonbon » (boutons avec relief, cartes, titres).

const BG := Color("#F1E8D6")
const CARD := Color("#FDF8EE")
const DOT := Color("#F0E6CF")
const SECTION := Color("#FFFEFA")
const TEXT := Color("#5A3F2B")
const TEXT_SOFT := Color("#8A7355")
const GREEN := Color("#2E9C78")
const GREEN_FILL := Color("#3DB08C")
const YELLOW := Color("#FFD966")
const YELLOW_LIP := Color("#E8B63A")
const BLUE := Color("#BFE6F7")
const BLUE_LIP := Color("#8CC7E3")
const PINK := Color("#FFC6D6")
const PINK_LIP := Color("#E08AA5")
const CREAM_BTN := Color("#FFFDF8")
const CREAM_LIP := Color("#E6D3A6")
const BEIGE := Color("#EADFC4")
const DASH := Color("#CDAF84")
const DARK_BG := Color("#34332F")

const FONT_DISPLAY := "res://assets/fonts/Fredoka.ttf"
const FONT_BODY := "res://assets/fonts/Nunito.ttf"
const TAG_WGHT := 2003265652 # axe de graisse « wght »

static var _theme: Theme
static var _fonts := {}


## kind : display, display_spaced, body, body_bold, body_spaced
static func font(kind: String) -> Font:
	if _fonts.has(kind):
		return _fonts[kind]
	var path: String = FONT_DISPLAY if kind.begins_with("display") else FONT_BODY
	var weight := 600 if kind == "body" else 700
	var spacing := 5 if kind.ends_with("_spaced") else 0
	var f: Font = null
	if ResourceLoader.exists(path):
		var base := load(path) as Font
		if base != null:
			var fv := FontVariation.new()
			fv.base_font = base
			fv.variation_opentype = {TAG_WGHT: weight}
			fv.spacing_glyph = spacing
			f = fv
	_fonts[kind] = f
	return f


static func get_theme() -> Theme:
	if _theme == null:
		_theme = _build_theme()
	return _theme


static func _build_theme() -> Theme:
	var t := Theme.new()
	var body := font("body")
	if body != null:
		t.default_font = body
	t.default_font_size = 40
	t.set_color("font_color", "Label", TEXT)

	var track := StyleBoxFlat.new()
	track.bg_color = BEIGE
	track.set_corner_radius_all(12)
	track.content_margin_top = 12
	track.content_margin_bottom = 12
	var fill := StyleBoxFlat.new()
	fill.bg_color = GREEN_FILL
	fill.set_corner_radius_all(12)
	fill.content_margin_top = 12
	fill.content_margin_bottom = 12
	t.set_stylebox("slider", "HSlider", track)
	t.set_stylebox("grabber_area", "HSlider", fill)
	t.set_stylebox("grabber_area_highlight", "HSlider", fill)
	var knob := make_circle_texture(32, YELLOW, Color.WHITE, 7.0)
	t.set_icon("grabber", "HSlider", knob)
	t.set_icon("grabber_highlight", "HSlider", knob)
	t.set_icon("grabber_disabled", "HSlider", knob)
	return t


static func make_circle_texture(radius: int, fill: Color, border: Color, border_w: float) -> ImageTexture:
	var size := radius * 2
	var img := Image.create(size, size, false, Image.FORMAT_RGBA8)
	var c := Vector2(radius - 0.5, radius - 0.5)
	for y in size:
		for x in size:
			var d := Vector2(x, y).distance_to(c)
			var a := clampf(float(radius) - d, 0.0, 1.0)
			if a <= 0.0:
				img.set_pixel(x, y, Color(0, 0, 0, 0))
				continue
			var col: Color = fill if d < float(radius) - border_w else border
			col.a *= a
			img.set_pixel(x, y, col)
	return ImageTexture.create_from_image(img)


## Style « bonbon » : fond plein, anneau blanc, lèvre colorée dessous.
static func candy(color: Color, lip: Color, radius: int, lip_h: float = 8.0, ring: int = 4) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = color
	s.set_corner_radius_all(radius)
	s.set_border_width_all(ring)
	s.border_color = Color(1, 1, 1, 0.95)
	s.shadow_color = lip
	s.shadow_size = 1
	s.shadow_offset = Vector2(0, lip_h)
	s.content_margin_left = 30
	s.content_margin_right = 30
	s.content_margin_top = 12
	s.content_margin_bottom = 12
	return s


static func make_label(text: String, font_size: int = 40, color: Color = TEXT, kind: String = "body_bold") -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", font_size)
	l.add_theme_color_override("font_color", color)
	var f := font(kind)
	if f != null:
		l.add_theme_font_override("font", f)
	return l


static func make_icon_button(text: String, icon: String, color: Color, lip: Color, min_size: Vector2, font_size: int = 44) -> Button:
	var b := Button.new()
	b.custom_minimum_size = min_size
	b.focus_mode = Control.FOCUS_NONE
	var radius := int(min_size.y / 2.0)
	b.add_theme_stylebox_override("normal", candy(color, lip, radius))
	b.add_theme_stylebox_override("hover", candy(color.lightened(0.06), lip, radius))
	b.add_theme_stylebox_override("pressed", candy(color.darkened(0.04), lip, radius, 3.0))
	b.add_theme_stylebox_override("disabled", candy(color, lip, radius))
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())

	var row := HBoxContainer.new()
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 16)
	b.add_child(row)
	row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	if icon != "":
		var ic := IconRect.new()
		ic.kind = icon
		ic.color = TEXT
		ic.hole_color = color
		ic.custom_minimum_size = Vector2(font_size * 0.95, 0)
		ic.mouse_filter = Control.MOUSE_FILTER_IGNORE
		row.add_child(ic)
	var l := make_label(text, font_size, TEXT, "display_spaced")
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	row.add_child(l)
	attach_press_anim(b)
	return b


## Bouton rond avec une icône centrée (ex. flèches de sélection).
static func make_round_button(icon: String, color: Color, lip: Color, diameter: float = 96.0) -> Button:
	var b := Button.new()
	b.custom_minimum_size = Vector2(diameter, diameter)
	b.focus_mode = Control.FOCUS_NONE
	var radius := int(diameter / 2.0)
	b.add_theme_stylebox_override("normal", candy(color, lip, radius))
	b.add_theme_stylebox_override("hover", candy(color.lightened(0.06), lip, radius))
	b.add_theme_stylebox_override("pressed", candy(color.darkened(0.04), lip, radius, 3.0))
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
	var ic := IconRect.new()
	ic.kind = icon
	ic.color = TEXT
	ic.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(ic)
	ic.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 26)
	attach_press_anim(b)
	return b


static func make_back_button() -> Button:
	return make_icon_button("Retour", "chevron", CREAM_BTN, CREAM_LIP, Vector2(300, 96), 38)


## Pastille de titre jaune (ex. OPTIONS).
static func make_title_pill(text: String) -> PanelContainer:
	var p := PanelContainer.new()
	var s := candy(YELLOW, YELLOW_LIP, 48, 8.0, 0)
	s.content_margin_left = 64
	s.content_margin_right = 64
	s.content_margin_top = 10
	s.content_margin_bottom = 14
	p.add_theme_stylebox_override("panel", s)
	p.add_child(make_label(text, 54, TEXT, "display_spaced"))
	return p


## Grande carte crème à pois. Ajoute ensuite le contenu comme enfant.
static func make_card(min_width: float = 1400.0) -> PanelContainer:
	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(min_width, 0)
	var s := candy(CARD, CREAM_LIP, 64, 10.0, 6)
	s.content_margin_left = 44
	s.content_margin_right = 44
	s.content_margin_top = 34
	s.content_margin_bottom = 44
	card.add_theme_stylebox_override("panel", s)
	var dots := DotPattern.new()
	dots.dot_color = DOT
	card.add_child(dots)
	return card


## Carte blanche de section avec titre vert ; renvoie le conteneur interne.
static func add_section(parent: Control, title: String, min_height: float = 0.0) -> VBoxContainer:
	var panel := PanelContainer.new()
	panel.custom_minimum_size = Vector2(0, min_height)
	var s := candy(SECTION, BEIGE, 44, 6.0, 0)
	s.content_margin_left = 44
	s.content_margin_right = 44
	s.content_margin_top = 30
	s.content_margin_bottom = 34
	panel.add_theme_stylebox_override("panel", s)
	parent.add_child(panel)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 16)
	panel.add_child(box)
	if title != "":
		box.add_child(make_label(title, 32, GREEN, "body_spaced"))
	return box


## Animation tactile (rétrécit puis rebondit) + clic sonore.
static func attach_press_anim(b: BaseButton) -> void:
	b.resized.connect(func(): b.pivot_offset = b.size / 2.0)
	b.button_down.connect(func(): _scale_to(b, Vector2(0.95, 0.95), 0.08))
	b.button_up.connect(func(): _scale_to(b, Vector2.ONE, 0.22))
	# Résolution au runtime : évite que la classe UI dépende du chargement de l’autoload audio.
	b.pressed.connect(func():
		var audio := b.get_tree().root.get_node_or_null("AudioManager")
		if audio != null:
			audio.play_click()
	)


static func _scale_to(c: Control, target: Vector2, duration: float) -> void:
	if c.has_meta("press_tween"):
		var old = c.get_meta("press_tween")
		if old is Tween and old.is_valid():
			old.kill()
	var tw := c.create_tween()
	tw.set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(c, "scale", target, duration)
	c.set_meta("press_tween", tw)
