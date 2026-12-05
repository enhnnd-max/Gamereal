extends Node
## Navigation entre écrans avec fondu doux. Bloque les appuis pendant la transition.

const FADE_TIME := 0.22

var _fade: ColorRect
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
