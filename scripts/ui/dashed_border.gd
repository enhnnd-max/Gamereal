class_name DashedBorder
extends Control
## Contour arrondi en tirets, dessiné par code.

var border_color := Color("#CDAF84")
var radius := 44.0
var dash := 28.0
var gap := 20.0
var line_width := 5.0


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func _draw() -> void:
	var half := line_width * 0.5
	var r := Rect2(Vector2(half, half), size - Vector2(line_width, line_width))
	var pts := _outline(r, radius)
	var seg := PackedVector2Array([pts[0]])
	var drawing := true
	var remaining := dash
	var cur := pts[0]
	for i in range(1, pts.size()):
		var target := pts[i]
		var d := cur.distance_to(target)
		while d > 0.001:
			var step := minf(d, remaining)
			var nxt := cur.move_toward(target, step)
			if drawing:
				seg.append(nxt)
			cur = nxt
			d -= step
			remaining -= step
			if remaining <= 0.001:
				if drawing:
					draw_polyline(seg, border_color, line_width, true)
					seg = PackedVector2Array()
				else:
					seg = PackedVector2Array([cur])
				drawing = not drawing
				remaining = dash if drawing else gap
	if drawing and seg.size() > 1:
		draw_polyline(seg, border_color, line_width, true)


func _outline(r: Rect2, rad: float) -> PackedVector2Array:
	var pts := PackedVector2Array()
	var centers := [
		Vector2(r.end.x - rad, r.position.y + rad),
		Vector2(r.end.x - rad, r.end.y - rad),
		Vector2(r.position.x + rad, r.end.y - rad),
		Vector2(r.position.x + rad, r.position.y + rad),
	]
	for k in 4:
		var start := -PI / 2.0 + k * PI / 2.0
		for i in 13:
			var a := start + (PI / 2.0) * i / 12.0
			pts.append(centers[k] + Vector2(cos(a), sin(a)) * rad)
	pts.append(pts[0])
	return pts
