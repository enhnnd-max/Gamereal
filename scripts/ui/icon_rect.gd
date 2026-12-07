class_name IconRect
extends Control
## Icônes vectorielles dessinées par code (aucune image).
## kind : play, gear, star, chevron, chevron_r, leaf, plus, bag, shell, object,
## check, axe, scythe, pickaxe, shovel

var kind := "play":
	set(v):
		kind = v
		queue_redraw()
var color := Color("#5A3F2B")
var hole_color := Color.WHITE # couleur du trou de l'engrenage (= fond du bouton)
var accent := Color("#E9EFF3") # métal des outils (la tête), le manche prend `color`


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
		"hammer":
			var rot := 0.5
			var bottom := _rp(Vector2(0.0, 0.44), rot, c, s)
			var top := _rp(Vector2(0.0, -0.2), rot, c, s)
			draw_line(bottom, top, color, s * 0.1, true)
			draw_circle(bottom, s * 0.05, color)
			var head := PackedVector2Array()
			for pt in [Vector2(-0.3, -0.46), Vector2(0.3, -0.46), Vector2(0.3, -0.2), Vector2(-0.3, -0.2)]:
				head.append(_rp(pt, rot, c, s))
			draw_colored_polygon(head, accent)
			draw_polyline(head + PackedVector2Array([head[0]]), color, s * 0.045, true)
			draw_line(_rp(Vector2(-0.22, -0.4), rot, c, s), _rp(Vector2(0.1, -0.4), rot, c, s), Color(1, 1, 1, 0.9), s * 0.035, true)
		"seeds":
			var sack := PackedVector2Array()
			for pt in [Vector2(-0.3, 0.38), Vector2(-0.36, 0.1), Vector2(-0.18, -0.1), Vector2(0.18, -0.1), Vector2(0.36, 0.1), Vector2(0.3, 0.38)]:
				sack.append(c + pt * s)
			draw_colored_polygon(sack, Color("#E3C68E"))
			draw_polyline(sack + PackedVector2Array([sack[0]]), color, s * 0.045, true)
			draw_line(c + Vector2(-0.16, -0.1) * s, c + Vector2(0.16, -0.1) * s, color, s * 0.06, true)
			draw_line(c + Vector2(0.0, -0.12) * s, c + Vector2(0.0, -0.34) * s, Color("#4E8530"), s * 0.05, true)
			draw_circle(c + Vector2(-0.1, -0.34) * s, s * 0.07, Color("#6FA83B"))
			draw_circle(c + Vector2(0.1, -0.3) * s, s * 0.07, Color("#86BC40"))
			draw_circle(c + Vector2(0.0, 0.22) * s, s * 0.05, Color("#86BC40"))
		"wood":
			var rot := -0.5
			var a := _rp(Vector2(-0.34, 0.0), rot, c, s)
			var b := _rp(Vector2(0.3, 0.0), rot, c, s)
			draw_line(a, b, Color("#A9764B"), s * 0.3, true)
			draw_circle(a, s * 0.15, Color("#A9764B"))
			draw_circle(b, s * 0.15, Color("#E9C79A"))
			draw_arc(b, s * 0.08, 0.0, TAU, 16, Color("#A9764B"), s * 0.03, true)
		"stone":
			var rock := PackedVector2Array()
			for p in [Vector2(-0.38, 0.22), Vector2(-0.3, -0.12), Vector2(-0.06, -0.3), Vector2(0.24, -0.2), Vector2(0.4, 0.06), Vector2(0.3, 0.28)]:
				rock.append(c + p * s)
			draw_colored_polygon(rock, Color("#A7A39B"))
			draw_polyline(rock + PackedVector2Array([rock[0]]), color, s * 0.045, true)
			draw_line(c + Vector2(-0.08, -0.22) * s, c + Vector2(0.06, 0.0) * s, Color(1, 1, 1, 0.7), s * 0.04, true)
		"fiber":
			for i in 5:
				var x := -0.24 + float(i) * 0.12
				var tip := c + Vector2(x * 1.5, -0.36 + absf(float(i) - 2.0) * 0.06) * s
				draw_line(c + Vector2(x * 0.5, 0.34) * s, tip, Color("#6FA83B"), s * 0.08, true)
		"check":
			var w := s * 0.15
			var a := c + Vector2(-0.24, 0.02) * s
			var b := c + Vector2(-0.06, 0.2) * s
			var d := c + Vector2(0.26, -0.2) * s
			draw_polyline(PackedVector2Array([a, b, d]), color, w, true)
			for p in [a, b, d]:
				draw_circle(p, w / 2.0, color)
		"axe":
			var rot := 0.45
			var bottom := _rp(Vector2(0.0, 0.42), rot, c, s)
			var top := _rp(Vector2(0.0, -0.36), rot, c, s)
			draw_line(bottom, top, color, s * 0.1, true)
			draw_circle(bottom, s * 0.05, color)
			var head := PackedVector2Array()
			for p in [Vector2(0.04, -0.42), Vector2(0.24, -0.46), Vector2(0.36, -0.40), Vector2(0.31, -0.24), Vector2(0.36, -0.08), Vector2(0.24, -0.02), Vector2(0.04, -0.07)]:
				head.append(_rp(p, rot, c, s))
			draw_colored_polygon(head, accent)
			draw_polyline(head + PackedVector2Array([head[0]]), color, s * 0.045, true)
			draw_line(_rp(Vector2(0.33, -0.36), rot, c, s), _rp(Vector2(0.33, -0.12), rot, c, s), Color(1, 1, 1, 0.9), s * 0.035, true)
		"pickaxe":
			var rot := 0.45
			var bottom := _rp(Vector2(0.0, 0.44), rot, c, s)
			var top := _rp(Vector2(0.0, -0.32), rot, c, s)
			draw_line(bottom, top, color, s * 0.1, true)
			draw_circle(bottom, s * 0.05, color)
			var arc := PackedVector2Array()
			for i in 15:
				var a := lerpf(-2.65, -0.49, float(i) / 14.0)
				arc.append(_rp(Vector2(cos(a), sin(a)) * 0.44 + Vector2(0.0, 0.12), rot, c, s))
			draw_polyline(arc, color, s * 0.17, true)
			draw_polyline(arc, accent, s * 0.09, true)
			for p in [arc[0], arc[arc.size() - 1]]:
				draw_circle(p, s * 0.085, color)
				draw_circle(p, s * 0.045, accent)
		"shovel":
			var rot := 0.35
			var top := _rp(Vector2(0.0, -0.3), rot, c, s)
			draw_line(top, _rp(Vector2(0.0, 0.08), rot, c, s), color, s * 0.1, true)
			var grip_a := _rp(Vector2(-0.13, -0.34), rot, c, s)
			var grip_b := _rp(Vector2(0.13, -0.34), rot, c, s)
			draw_line(grip_a, grip_b, color, s * 0.09, true)
			draw_circle(grip_a, s * 0.045, color)
			draw_circle(grip_b, s * 0.045, color)
			var blade := PackedVector2Array()
			for p in [Vector2(-0.17, 0.04), Vector2(0.17, 0.04), Vector2(0.19, 0.24), Vector2(0.0, 0.47), Vector2(-0.19, 0.24)]:
				blade.append(_rp(p, rot, c, s))
			draw_colored_polygon(blade, accent)
			draw_polyline(blade + PackedVector2Array([blade[0]]), color, s * 0.045, true)
			draw_line(_rp(Vector2(-0.09, 0.11), rot, c, s), _rp(Vector2(-0.09, 0.26), rot, c, s), Color(1, 1, 1, 0.9), s * 0.035, true)
		"scythe":
			var rot := 0.2
			var bottom := _rp(Vector2(0.14, 0.44), rot, c, s)
			var top := _rp(Vector2(0.14, -0.32), rot, c, s)
			draw_line(bottom, top, color, s * 0.1, true)
			draw_circle(bottom, s * 0.05, color)
			for y in [-0.02, 0.2]:
				draw_line(_rp(Vector2(0.14, y), rot, c, s), _rp(Vector2(0.27, y + 0.03), rot, c, s), color, s * 0.07, true)
			var p0 := Vector2(0.14, -0.32)
			var p1 := Vector2(-0.34, -0.58)
			var p2 := Vector2(-0.42, -0.04)
			var blade := PackedVector2Array()
			for i in 15:
				var t := float(i) / 14.0
				var u := 1.0 - t
				blade.append(_rp(p0 * (u * u) + p1 * (2.0 * u * t) + p2 * (t * t), rot, c, s))
			draw_polyline(blade, color, s * 0.15, true)
			draw_polyline(blade, accent, s * 0.085, true)
			draw_circle(blade[blade.size() - 1], s * 0.075, color)
			draw_circle(blade[blade.size() - 1], s * 0.04, accent)


## Point du dessin (repère « manche vertical ») incliné de `rot` autour du centre.
func _rp(p: Vector2, rot: float, c: Vector2, s: float) -> Vector2:
	return c + p.rotated(rot) * s


func _rounded_icon_box(fill: Color, radius: float) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = fill
	box.set_corner_radius_all(int(radius))
	return box
