extends Node
## Navigation entre écrans avec fondu doux. Bloque les appuis pendant la transition.

const FADE_TIME := 0.22
const SPLASH_IN := 0.4
const SPLASH_OUT := 0.7
const SPLASH_MIN_MS := 1600 # durée minimale du chargement, pour avoir le temps de voir le titre

var _fade: ColorRect
var _splash: Control
var _busy := false


func _ready() -> void:
	var layer := CanvasLayer.new()
	layer.layer = 100
	add_child(layer)
	_fade = ColorRect.new()
	_fade.color = Color(UIFactory.BG, 0.0)
	_fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(_fade)
	_fade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_build_splash(layer)


## Écran « Lumies » affiché au lancement d'une partie.
func _build_splash(layer: CanvasLayer) -> void:
	_splash = ColorRect.new()
	(_splash as ColorRect).color = UIFactory.DARK_BG
	_splash.visible = false
	layer.add_child(_splash)
	_splash.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	var center := CenterContainer.new()
	_splash.add_child(center)
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 20)
	center.add_child(col)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 18)
	col.add_child(row)
	var leaf := IconRect.new()
	leaf.kind = "leaf"
	leaf.color = UIFactory.GREEN_FILL
	leaf.custom_minimum_size = Vector2(110, 110)
	row.add_child(leaf)
	row.add_child(UIFactory.make_label(GameInfo.TITLE, 144, Color("#F3EBDD"), "display"))
	var status := UIFactory.make_label("Chargement…", 32, Color("#9A978F"), "body_spaced")
	status.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(status)
	var pulse := status.create_tween().set_loops()
	pulse.tween_property(status, "modulate:a", 0.35, 0.6)
	pulse.tween_property(status, "modulate:a", 1.0, 0.6)


## Fondu vers l'écran « Lumies », chargement de la scène, puis fondu vers le jeu.
func goto_with_splash(path: String) -> void:
	if _busy:
		return
	_busy = true
	_splash.modulate.a = 0.0
	_splash.visible = true
	var fade_in := create_tween()
	fade_in.tween_property(_splash, "modulate:a", 1.0, SPLASH_IN)
	await fade_in.finished

	var start := Time.get_ticks_msec()
	ResourceLoader.load_threaded_request(path)
	while ResourceLoader.load_threaded_get_status(path) == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
		await get_tree().process_frame
	var scene := ResourceLoader.load_threaded_get(path) as PackedScene
	if scene == null or get_tree().change_scene_to_packed(scene) != OK:
		push_error("Changement de scène impossible : %s" % path)
	await get_tree().process_frame
	await get_tree().process_frame
	var remaining := SPLASH_MIN_MS - (Time.get_ticks_msec() - start)
	if remaining > 0:
		await get_tree().create_timer(remaining / 1000.0).timeout

	var fade_out := create_tween()
	fade_out.tween_property(_splash, "modulate:a", 0.0, SPLASH_OUT)
	await fade_out.finished
	_splash.visible = false
	_busy = false


func goto(path: String, fade_color: Color = UIFactory.BG) -> void:
	if _busy:
		return
	_busy = true
	_fade.color = Color(fade_color, 0.0)
	_fade.mouse_filter = Control.MOUSE_FILTER_STOP
	var out := create_tween()
	out.tween_property(_fade, "color:a", 1.0, FADE_TIME)
	await out.finished
	var err := get_tree().change_scene_to_file(path)
	if err != OK:
		push_error("Changement de scène impossible : %s (code %d)" % [path, err])
	await get_tree().process_frame
	await get_tree().process_frame
	var back := create_tween()
	back.tween_property(_fade, "color:a", 0.0, FADE_TIME)
	await back.finished
	_fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_busy = false
