class_name BaseScreen
extends Control
## Base commune des écrans : fond uni, marges de zone sûre (encoche iPhone),
## thème pastel, apparition en fondu. Les écrans implémentent _build().

var content: MarginContainer

## Accès explicites aux services de l’application. Les noms restent identiques
## pour ne pas modifier le code métier des écrans hérités.
var SaveManager: Node:
	get:
		return get_node("/root/SaveManager")
var SceneManager: Node:
	get:
		return get_node("/root/SceneManager")
var GameSettings: Node:
	get:
		return get_node("/root/GameSettings")
var AudioManager: Node:
	get:
		return get_node("/root/AudioManager")


func _ready() -> void:
	theme = UIFactory.get_theme()
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	var bg := ColorRect.new()
	bg.color = _bg_color()
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(bg)
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	# Les écrans simples continuent à créer leur contenu en code.
	# Les écrans dont la structure est fixe peuvent fournir un nœud `Content`
	# dans leur .tscn et ne laisser au script que le comportement dynamique.
	content = get_node_or_null("Content") as MarginContainer
	if content == null:
		content = MarginContainer.new()
		add_child(content)
	else:
		content.move_to_front()
	var ins := _safe_insets()
	content.add_theme_constant_override("margin_left", int(ins.x) + 60)
	content.add_theme_constant_override("margin_top", int(ins.y) + 50)
	content.add_theme_constant_override("margin_right", int(ins.z) + 60)
	content.add_theme_constant_override("margin_bottom", int(ins.w) + 50)
	content.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	_build(content)
	_after_build()
	_intro()


## À surcharger : couleur du fond uni.
func _bg_color() -> Color:
	return UIFactory.BG


## À surcharger : construit l'interface dans `parent`.
func _build(_parent: Control) -> void:
	pass


## À surcharger : appelé une fois l'interface construite.
func _after_build() -> void:
	pass


## À surcharger : action du retour (touche Échap sur ordinateur).
func _on_back_requested() -> void:
	pass


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		_on_back_requested()


func _intro() -> void:
	content.modulate.a = 0.0
	content.resized.connect(func(): content.pivot_offset = content.size / 2.0)
	content.scale = Vector2(0.985, 0.985)
	var tw := create_tween().set_parallel(true)
	tw.set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	tw.tween_property(content, "modulate:a", 1.0, 0.3)
	tw.tween_property(content, "scale", Vector2.ONE, 0.3)


func _safe_insets() -> Vector4:
	var screen := DisplayServer.screen_get_size()
	var safe := DisplayServer.get_display_safe_area()
	if screen.x <= 0 or screen.y <= 0 or safe.size.x <= 0 or safe.size.y <= 0:
		return Vector4.ZERO
	var vp := get_viewport_rect().size
	var sx := vp.x / float(screen.x)
	var sy := vp.y / float(screen.y)
	var left := clampf(safe.position.x * sx, 0.0, 150.0)
	var top := clampf(safe.position.y * sy, 0.0, 150.0)
	var right := clampf((screen.x - safe.end.x) * sx, 0.0, 150.0)
	var bottom := clampf((screen.y - safe.end.y) * sy, 0.0, 150.0)
	return Vector4(left, top, right, bottom)
