extends BaseScreen
## Écran de chargement : la progression affichée vient de ResourceLoader
## (chargement threadé réel). La barre suit la valeur réelle sans jamais la dépasser.

const FILL_SPEED := 1.5
const LIGHT := Color("#F3EBDD")
const SOFT := Color("#9A978F")

var _paths: Array[String] = [
	GameInfo.SCENE_MAIN_MENU,
	GameInfo.SCENE_PLAY_MENU,
	GameInfo.SCENE_OPTIONS_MENU,
	GameInfo.SCENE_CREDITS_MENU,
	GameInfo.SCENE_CHARACTER_CREATION,
	GameInfo.SCENE_CHARACTER_CUSTOMIZATION,
]
var _bar: ProgressBar
var _percent: Label
var _status: Label
var _shown := 0.0
var _finished := false
var _failed := false


func _bg_color() -> Color:
	return UIFactory.DARK_BG


func _build(parent: Control) -> void:
	var root := VBoxContainer.new()
	root.add_theme_constant_override("separation", 26)
	parent.add_child(root)

	var center := CenterContainer.new()
	center.size_flags_vertical = Control.SIZE_EXPAND_FILL
	root.add_child(center)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 18)
	center.add_child(row)
	var leaf := IconRect.new()
	leaf.kind = "leaf"
	leaf.color = UIFactory.GREEN_FILL
	leaf.custom_minimum_size = Vector2(84, 84)
	row.add_child(leaf)
	row.add_child(UIFactory.make_label(GameInfo.TITLE, 108, LIGHT, "display"))

	_bar = ProgressBar.new()
	_bar.custom_minimum_size = Vector2(0, 12)
	_bar.show_percentage = false
	_bar.min_value = 0.0
	_bar.max_value = 100.0
	var bg := StyleBoxFlat.new()
	bg.bg_color = Color("#4A4842")
	bg.set_corner_radius_all(6)
	var fill := StyleBoxFlat.new()
	fill.bg_color = UIFactory.YELLOW
	fill.set_corner_radius_all(6)
	_bar.add_theme_stylebox_override("background", bg)
	_bar.add_theme_stylebox_override("fill", fill)
	root.add_child(_bar)

	var bottom := HBoxContainer.new()
	bottom.alignment = BoxContainer.ALIGNMENT_END
	root.add_child(bottom)
	var right := VBoxContainer.new()
	right.add_theme_constant_override("separation", 0)
	bottom.add_child(right)
	_status = UIFactory.make_label("Chargement…", 28, SOFT, "body_spaced")
	_status.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	right.add_child(_status)
	_percent = UIFactory.make_label("0 %", 60, LIGHT, "display")
	_percent.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	right.add_child(_percent)


func _after_build() -> void:
	for p in _paths:
		ResourceLoader.load_threaded_request(p)


func _process(delta: float) -> void:
	if _finished or _failed:
		return
	var total := 0.0
	var all_loaded := true
	for p in _paths:
		var progress: Array = []
		var status := ResourceLoader.load_threaded_get_status(p, progress)
		match status:
			ResourceLoader.THREAD_LOAD_LOADED:
				total += 1.0
			ResourceLoader.THREAD_LOAD_IN_PROGRESS:
				all_loaded = false
				if progress.size() > 0:
					total += float(progress[0])
			_:
				_failed = true
				_status.text = "ERREUR DE CHARGEMENT"
				push_error("Échec du chargement : %s" % p)
				return
	var real := total / float(_paths.size())
	_shown = move_toward(_shown, real, delta * FILL_SPEED)
	_bar.value = _shown * 100.0
	_percent.text = "%d %%" % int(round(_shown * 100.0))
	if all_loaded and _shown >= 0.999:
		_finish()


func _finish() -> void:
	_finished = true
	for p in _paths:
		ResourceLoader.load_threaded_get(p)
	await get_tree().create_timer(0.25).timeout
	SceneManager.goto(GameInfo.SCENE_MAIN_MENU, UIFactory.DARK_BG)
