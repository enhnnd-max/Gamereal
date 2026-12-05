class_name DotPattern
extends Control
## Fond à petits points décalés (style carnet), dessiné par code.

var dot_color := Color("#F0E6CF")
var spacing := 48.0
var radius := 5.0
var edge := 34.0


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func _draw() -> void:
	var row := 0
	var y := edge
	while y < size.y - edge * 0.5:
		var x := edge + (spacing * 0.5 if row % 2 == 1 else 0.0)
		while x < size.x - edge * 0.5:
			draw_circle(Vector2(x, y), radius, dot_color)
			x += spacing
		y += spacing * 0.5
		row += 1
