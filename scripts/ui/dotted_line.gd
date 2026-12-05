class_name DottedLine
extends Control
## Séparateur en pointillés.

var dot_color := Color("#E2D5B8")


func _init() -> void:
	custom_minimum_size = Vector2(0, 6)
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func _draw() -> void:
	var x := 3.0
	while x < size.x:
		draw_circle(Vector2(x, size.y / 2.0), 2.5, dot_color)
		x += 13.0
