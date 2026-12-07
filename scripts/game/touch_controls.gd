class_name TouchControls
extends Control
## Commandes tactiles : un doigt sur la moitié gauche de l'écran = joystick flottant
## (avancer / reculer / côtés), un doigt sur la moitié droite = tourner la caméra.
## Sur ordinateur (sans écran tactile), la souris joue le même rôle.

const STICK_RADIUS := 140.0
const KNOB_RADIUS := 58.0
const MOUSE_ID := 1000

## x : droite positif, y : avant positif, longueur entre 0 et 1.
var move_vector := Vector2.ZERO
## Boutons de l'interface à ne pas traiter comme des commandes de jeu.
var ignore_controls: Array[Control] = []

var _look_delta := Vector2.ZERO
var _move_id := -1
var _look_id := -1
var _origin := Vector2.ZERO
var _stick := Vector2.ZERO
var _use_mouse := false


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_use_mouse = not DisplayServer.is_touchscreen_available()


## Mouvement de caméra accumulé depuis le dernier appel (en pixels).
func consume_look() -> Vector2:
	var d := _look_delta
	_look_delta = Vector2.ZERO
	return d


func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		if event.pressed:
			_press(event.index, event.position)
		else:
			_release(event.index)
	elif event is InputEventScreenDrag:
		_drag(event.index, event.position, event.relative)
	elif _use_mouse:
		if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
			if event.pressed:
				_press(MOUSE_ID, event.position)
			else:
				_release(MOUSE_ID)
		elif event is InputEventMouseMotion and (event.button_mask & MOUSE_BUTTON_MASK_LEFT) != 0:
			_drag(MOUSE_ID, event.position, event.relative)


func _press(id: int, pos: Vector2) -> void:
	for c in ignore_controls:
		if is_instance_valid(c) and c.is_visible_in_tree() and c.get_global_rect().grow(24.0).has_point(pos):
			return
	var half := get_viewport_rect().size.x * 0.5
	if pos.x < half:
		if _move_id == -1:
			_move_id = id
			_origin = pos
			_stick = Vector2.ZERO
			move_vector = Vector2.ZERO
			queue_redraw()
	elif _look_id == -1:
		_look_id = id


func _drag(id: int, pos: Vector2, rel: Vector2) -> void:
	if id == _move_id:
		_stick = (pos - _origin).limit_length(STICK_RADIUS)
		move_vector = Vector2(_stick.x, -_stick.y) / STICK_RADIUS
		queue_redraw()
	elif id == _look_id:
		_look_delta += rel


func _release(id: int) -> void:
	if id == _move_id:
		_move_id = -1
		_stick = Vector2.ZERO
		move_vector = Vector2.ZERO
		queue_redraw()
	elif id == _look_id:
		_look_id = -1


func _draw() -> void:
	if _move_id == -1:
		return
	draw_circle(_origin, STICK_RADIUS, Color(1, 1, 1, 0.22))
	draw_arc(_origin, STICK_RADIUS, 0.0, TAU, 48, Color(1, 1, 1, 0.65), 5.0, true)
	draw_circle(_origin + _stick, KNOB_RADIUS, Color(1, 1, 1, 0.8))
