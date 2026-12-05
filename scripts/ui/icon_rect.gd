class_name IconRect
extends Control
## Icônes vectorielles dessinées par code (aucune image).
## kind : play, gear, star, chevron, chevron_r, leaf, plus, bag, shell, object

var kind := "play":
	set(v):
		kind = v
		queue_redraw()
var color := Color("#5A3F2B")
var hole_color := Color.WHITE # couleur du trou de l'engrenage (= fond du bouton)


func _draw() -> void:
	var s := minf(size.x, size.y)
	var c := size / 2.0
	match kind:
		"play":
			var pts := PackedVector2Array([c + Vector2(-0.26, -0.36) * s, c + Vector2(0.4, 0.0) * s, c + Vector2(-0.26, 0.36) * s])
			draw_colored_polygon(pts, color)
			draw_polyline(PackedVector2Array([pts[0], pts[1], pts[2], pts[0]]), color, s * 0.1, true)
		"star":
			var pts := PackedVector2Array()
			for i in 10:
				var r := 0.46 if i % 2 == 0 else 0.2
				var a := -PI / 2.0 + i * PI / 5.0
				pts.append(c + Vector2(cos(a), sin(a)) * r * s)
			draw_colored_polygon(pts, color)
			draw_polyline(pts + PackedVector2Array([pts[0]]), color, s * 0.08, true)
		"gear":
			var pts := PackedVector2Array()
			var steps := 32
			for i in steps:
				var a := TAU * i / steps
				var tooth := int(floor(float(i) / 2.0)) % 2 == 0
				var r := 0.5 if tooth else 0.38
				pts.append(c + Vector2(cos(a), sin(a)) * r * s)
			draw_colored_polygon(pts, color)
			draw_circle(c, 0.16 * s, hole_color)
		"chevron":
			var w := s * 0.13
			var a := c + Vector2(0.12, -0.3) * s
			var b := c + Vector2(-0.16, 0.0) * s
			var d := c + Vector2(0.12, 0.3) * s
			draw_polyline(PackedVector2Array([a, b, d]), color, w, true)
			for p in [a, b, d]:
				draw_circle(p, w / 2.0, color)
		"chevron_r":
			var w := s * 0.13
			var a := c + Vector2(-0.12, -0.3) * s
			var b := c + Vector2(0.16, 0.0) * s
			var d := c + Vector2(-0.12, 0.3) * s
			draw_polyline(PackedVector2Array([a, b, d]), color, w, true)
			for p in [a, b, d]:
				draw_circle(p, w / 2.0, color)
		"leaf":
			var pts := PackedVector2Array()
			for i in 28:
				var a := TAU * i / 28.0
				var p := Vector2(cos(a) * 0.5, sin(a) * 0.26)
				pts.append(c + p.rotated(-0.6) * s)
			draw_colored_polygon(pts, color)
			draw_line(c + Vector2(-0.4, 0.0).rotated(-0.6) * s, c + Vector2(0.38, 0.0).rotated(-0.6) * s, Color(1, 1, 1, 0.55), s * 0.05, true)
		"plus":
			var w := s * 0.14
			var l := s * 0.28
			draw_line(c + Vector2(-l, 0), c + Vector2(l, 0), color, w, true)
			draw_line(c + Vector2(0, -l), c + Vector2(0, l), color, w, true)
			for p in [Vector2(-l, 0), Vector2(l, 0), Vector2(0, -l), Vector2(0, l)]:
				draw_circle(c + p, w / 2.0, color)
		"shell":
			var shell := PackedVector2Array()
			for i in 24:
				var a := PI * float(i) / 23.0
				shell.append(c + Vector2(cos(a) * 0.38, -sin(a) * 0.28) * s)
			draw_colored_polygon(shell, color)
			for i in 4:
				var x := -0.22 + float(i) * 0.145
				draw_line(c + Vector2(x, -0.18) * s, c + Vector2(x * 0.72, 0.20) * s, Color(1, 1, 1, 0.48), s * 0.035, true)
		"object":
			var package := PackedVector2Array([
				c + Vector2(-0.34, -0.20) * s,
				c + Vector2(0.0, -0.40) * s,
				c + Vector2(0.34, -0.20) * s,
				c + Vector2(0.34, 0.28) * s,
				c + Vector2(0.0, 0.42) * s,
				c + Vector2(-0.34, 0.28) * s
			])
			draw_colored_polygon(package, color)
			draw_polyline(PackedVector2Array([package[0], package[1], package[2]]), Color(1, 1, 1, 0.58), s * 0.045, true)
			draw_line(c + Vector2(0.0, -0.39) * s, c + Vector2(0.0, 0.40) * s, Color(1, 1, 1, 0.58), s * 0.045, true)
		"bag":
			var bag := Rect2(c + Vector2(-0.30, -0.18) * s, Vector2(0.60, 0.48) * s)
			draw_style_box(_rounded_icon_box(color, 0.10 * s), bag)
			draw_arc(c + Vector2(0, -0.17) * s, 0.18 * s, PI, TAU, 16, color, s * 0.07, true)
			draw_circle(c + Vector2(0, 0.04) * s, s * 0.045, Color(1, 1, 1, 0.55))


func _rounded_icon_box(fill: Color, radius: float) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = fill
	box.set_corner_radius_all(int(radius))
	return box
