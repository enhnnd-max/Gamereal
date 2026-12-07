class_name HitEffects
extends RefCounted
## Effets des coups d'outil : éclats, poussière, texte flottant et réaction de la cible.
## Rien n'est détruit pour l'instant : la cible encaisse le coup puis reprend sa place.

const WOOD := Color("#A9764B")
const WOOD_DARK := Color("#7A5233")
const LEAF := Color("#6FA83B")
const LEAF_DARK := Color("#4E8530")
const STONE := Color("#A7A39B")
const STONE_DARK := Color("#7E7C78")
const BLADE := Color("#86B536")
const DIRT := Color("#8A6440")
const DIRT_DARK := Color("#6B4A2D")
const SPARK := Color("#FFF2B0")
const DUST := Color("#EDE6D2")


## Force de la secousse de caméra selon la cible.
static func shake_for(kind: String) -> float:
	match kind:
		"tree":
			return 0.05
		"rock":
			return 0.08
		_:
			return 0.022


## Le bon outil touche sa cible (arbre, caillou, haute herbe).
static func hit(world: Node3D, target: Node3D, from: Vector3) -> void:
	var kind := str(target.get_meta("kind", ""))
	var radius := float(target.get_meta("radius", 0.4))
	var pos := target.global_position
	var away := Vector3(pos.x - from.x, 0.0, pos.z - from.z)
	away = away.normalized() if away.length_squared() > 0.0001 else Vector3(0.0, 0.0, -1.0)
	var contact := pos - away * radius
	var toward := Vector3(-away.x, 0.7, -away.z) # les éclats partent vers le joueur
	match kind:
		"tree":
			var base_scale: Vector3 = target.get_meta("base_scale", target.scale)
			contact.y = 0.95
			burst(world, contact, {"color": WOOD, "dark": WOOD_DARK, "amount": 8, "dir": toward, "spread": 55.0, "vmin": 1.8, "vmax": 3.6, "life": 0.7, "gravity": 10.0, "size": Vector3(0.09, 0.05, 0.05)})
			burst(world, Vector3(pos.x, 2.9 * base_scale.y, pos.z), {"color": LEAF, "dark": LEAF_DARK, "amount": 12, "dir": Vector3.UP, "spread": 180.0, "vmin": 0.5, "vmax": 1.8, "life": 1.2, "gravity": 2.5, "size": Vector3(0.13, 0.02, 0.09)})
			react(target, 0.055, 0.06)
			pop_text(world, Vector3(contact.x, 1.7, contact.z), "Toc !", UIFactory.TEXT)
		"rock":
			contact.y = 0.45
			burst(world, contact, {"color": STONE, "dark": STONE_DARK, "amount": 9, "dir": toward, "spread": 70.0, "vmin": 2.0, "vmax": 4.0, "life": 0.65, "gravity": 12.0, "size": Vector3(0.08, 0.06, 0.07)})
			burst(world, contact, {"color": SPARK, "amount": 5, "dir": toward, "spread": 120.0, "vmin": 3.0, "vmax": 5.0, "life": 0.25, "gravity": 4.0, "size": Vector3(0.04, 0.04, 0.04), "unshaded": true})
			react(target, 0.03, 0.12)
			pop_text(world, Vector3(contact.x, 1.2, contact.z), "Clang !", UIFactory.TEXT_SOFT)
		"tall_grass":
			contact.y = 0.5
			burst(world, contact, {"color": BLADE, "dark": LEAF_DARK, "amount": 14, "dir": Vector3.UP, "spread": 75.0, "vmin": 1.5, "vmax": 3.2, "life": 0.8, "gravity": 7.0, "size": Vector3(0.025, 0.16, 0.025)})
			react(target, 0.45, 0.28)
			pop_text(world, Vector3(contact.x, 1.3, contact.z), "Fshh !", UIFactory.GREEN)


## Un coup de pelle : poussière de terre et petit tas qui apparaît puis s'efface.
static func dig(world: Node3D, pos: Vector3) -> void:
	pos.y = 0.05
	burst(world, pos, {"color": DIRT, "dark": DIRT_DARK, "amount": 16, "dir": Vector3.UP, "spread": 40.0, "vmin": 2.2, "vmax": 4.0, "life": 0.75, "gravity": 12.0, "size": Vector3(0.09, 0.09, 0.09)})
	var mound := MeshInstance3D.new()
	var mesh := SphereMesh.new()
	mesh.radius = 0.34
	mesh.height = 0.68
	mesh.radial_segments = 12
	mesh.rings = 6
	var mat := StandardMaterial3D.new()
	mat.albedo_color = DIRT
	mat.roughness = 1.0
	mesh.material = mat
	mound.mesh = mesh
	mound.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mound.position = Vector3(pos.x, 0.0, pos.z)
	mound.scale = Vector3.ZERO
	world.add_child(mound)
	var tw := mound.create_tween()
	tw.tween_property(mound, "scale", Vector3(1.0, 0.35, 1.0), 0.18).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_interval(1.0)
	tw.tween_property(mound, "scale", Vector3.ZERO, 0.25).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	tw.tween_callback(mound.queue_free)
	pop_text(world, Vector3(pos.x, 1.0, pos.z), "Pof !", UIFactory.TEXT)


## Mauvais outil : étincelles, la cible ne bouge pas.
static func wrong(world: Node3D, target: Node3D, from: Vector3) -> void:
	var radius := float(target.get_meta("radius", 0.4))
	var pos := target.global_position
	var away := Vector3(pos.x - from.x, 0.0, pos.z - from.z)
	away = away.normalized() if away.length_squared() > 0.0001 else Vector3(0.0, 0.0, -1.0)
	var contact := pos - away * radius
	contact.y = 0.7
	burst(world, contact, {"color": SPARK, "amount": 7, "dir": Vector3(-away.x, 0.6, -away.z), "spread": 90.0, "vmin": 2.5, "vmax": 4.5, "life": 0.28, "gravity": 4.0, "size": Vector3(0.035, 0.035, 0.035), "unshaded": true})
	pop_text(world, Vector3(contact.x, 1.3, contact.z), "Tink…", UIFactory.TEXT_SOFT)


## Coup dans le vide : un petit nuage de poussière.
static func air(world: Node3D, pos: Vector3) -> void:
	pos.y = 0.15
	burst(world, pos, {"color": DUST, "amount": 6, "dir": Vector3.UP, "spread": 90.0, "vmin": 0.6, "vmax": 1.5, "life": 0.4, "gravity": 1.0, "size": Vector3(0.06, 0.06, 0.06)})


## Éclats : une gerbe de petits cubes qui retombent en rétrécissant.
## Options : color, dark (2e teinte au hasard), amount, dir, spread, vmin, vmax, life, gravity, size, unshaded.
static func burst(world: Node3D, pos: Vector3, o: Dictionary) -> void:
	var p := CPUParticles3D.new()
	var mesh := BoxMesh.new()
	mesh.size = o.get("size", Vector3(0.07, 0.07, 0.07))
	var mat := StandardMaterial3D.new()
	mat.roughness = 1.0
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	if o.get("unshaded", false):
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.vertex_color_use_as_albedo = true
	mesh.material = mat
	p.mesh = mesh
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	p.amount = int(o.get("amount", 8))
	p.lifetime = float(o.get("life", 0.7))
	p.one_shot = true
	p.explosiveness = 1.0
	p.direction = o.get("dir", Vector3.UP)
	p.spread = float(o.get("spread", 60.0))
	p.initial_velocity_min = float(o.get("vmin", 1.5))
	p.initial_velocity_max = float(o.get("vmax", 3.5))
	p.gravity = Vector3(0.0, -float(o.get("gravity", 9.0)), 0.0)
	p.angle_min = 0.0
	p.angle_max = 360.0
	p.angular_velocity_min = -360.0
	p.angular_velocity_max = 360.0
	p.scale_amount_min = 0.7
	p.scale_amount_max = 1.3
	p.scale_amount_curve = _shrink_curve()
	# Deux teintes mélangées pour des éclats moins uniformes.
	var base: Color = o.get("color", Color.WHITE)
	var dark: Color = o.get("dark", base)
	var ramp := Gradient.new()
	ramp.set_color(0, base)
	ramp.set_color(1, dark)
	p.color_initial_ramp = ramp
	world.add_child(p)
	p.global_position = pos
	p.emitting = true
	world.get_tree().create_timer(p.lifetime + 0.4).timeout.connect(p.queue_free)


## Mot flottant (« Toc ! », « Clang ! »…) qui monte en s'effaçant.
static func pop_text(world: Node3D, pos: Vector3, text: String, color: Color) -> void:
	var l := Label3D.new()
	l.text = text
	l.font_size = 72
	l.pixel_size = 0.0065
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.no_depth_test = true
	l.modulate = color
	l.outline_size = 18
	l.outline_modulate = Color.WHITE
	l.render_priority = 5
	l.outline_render_priority = 4
	var f := UIFactory.font("display")
	if f != null:
		l.font = f
	l.position = pos
	l.scale = Vector3.ONE * 0.4
	world.add_child(l)
	var tw := l.create_tween().set_parallel(true)
	tw.tween_property(l, "scale", Vector3.ONE, 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(l, "position:y", pos.y + 0.8, 0.8).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.tween_property(l, "modulate:a", 0.0, 0.3).set_delay(0.5)
	tw.tween_property(l, "outline_modulate:a", 0.0, 0.3).set_delay(0.5)
	tw.chain().tween_callback(l.queue_free)


## La cible encaisse : elle penche, s'écrase un peu, puis reprend sa place en rebondissant.
static func react(target: Node3D, tilt: float, squash: float) -> void:
	if target.has_meta("hit_tweens"):
		for old in target.get_meta("hit_tweens"):
			if old is Tween and old.is_valid():
				old.kill()
	if not target.has_meta("base_rot"):
		target.set_meta("base_rot", target.rotation)
		target.set_meta("base_scale", target.scale)
	var rot0: Vector3 = target.get_meta("base_rot")
	var scale0: Vector3 = target.get_meta("base_scale")
	target.rotation = rot0
	target.scale = scale0
	var dir := 1.0 if randf() < 0.5 else -1.0
	var tw := target.create_tween()
	tw.tween_property(target, "rotation", rot0 + Vector3(tilt * 0.6 * dir, 0.0, tilt * dir), 0.07).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	tw.tween_property(target, "rotation", rot0, 0.6).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)
	var tw2 := target.create_tween()
	tw2.tween_property(target, "scale", scale0 * Vector3(1.0 + squash * 0.4, 1.0 - squash, 1.0 + squash * 0.4), 0.07).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	tw2.tween_property(target, "scale", scale0, 0.5).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)
	target.set_meta("hit_tweens", [tw, tw2])


static func _shrink_curve() -> Curve:
	var c := Curve.new()
	c.add_point(Vector2(0.0, 1.0))
	c.add_point(Vector2(0.6, 0.9))
	c.add_point(Vector2(1.0, 0.0))
	return c


## Dernier coup : l'arbre bascule, le caillou éclate, la touffe s'envole. Puis l'élément disparaît.
static func destroy(world: Node3D, target: Node3D, from: Vector3) -> void:
	var kind := str(target.get_meta("kind", ""))
	var pos := target.global_position
	var away := Vector3(pos.x - from.x, 0.0, pos.z - from.z)
	away = away.normalized() if away.length_squared() > 0.0001 else Vector3(0.0, 0.0, -1.0)
	if target.has_meta("hit_tweens"):
		for old in target.get_meta("hit_tweens"):
			if old is Tween and old.is_valid():
				old.kill()
		target.remove_meta("hit_tweens")
	var tw := target.create_tween()
	match kind:
		"tree":
			var fall := Vector3(away.z, 0.0, -away.x) # axe de bascule : l'arbre tombe loin du joueur
			var rot_from := target.basis
			tw.tween_method(func(a: float): target.basis = Basis(fall, a) * rot_from, 0.0, 1.45, 0.7).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
			tw.tween_callback(func():
				burst(world, pos + Vector3(0.0, 0.3, 0.0), {"color": LEAF, "dark": LEAF_DARK, "amount": 18, "dir": Vector3.UP, "spread": 180.0, "vmin": 1.0, "vmax": 3.0, "life": 1.0, "gravity": 5.0, "size": Vector3(0.13, 0.02, 0.09)})
				burst(world, pos + Vector3(0.0, 0.2, 0.0), {"color": WOOD, "dark": WOOD_DARK, "amount": 10, "dir": Vector3.UP, "spread": 120.0, "vmin": 1.5, "vmax": 3.5, "life": 0.8, "gravity": 10.0, "size": Vector3(0.09, 0.05, 0.05)})
				pop_text(world, pos + Vector3(0.0, 1.3, 0.0), "Timber !", UIFactory.TEXT))
			tw.tween_property(target, "scale", Vector3.ZERO, 0.3).set_delay(0.25).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
		"rock":
			burst(world, pos + Vector3(0.0, 0.4, 0.0), {"color": STONE, "dark": STONE_DARK, "amount": 16, "dir": Vector3.UP, "spread": 110.0, "vmin": 2.0, "vmax": 4.5, "life": 0.8, "gravity": 12.0, "size": Vector3(0.1, 0.08, 0.09)})
			burst(world, pos + Vector3(0.0, 0.4, 0.0), {"color": SPARK, "amount": 8, "dir": Vector3.UP, "spread": 150.0, "vmin": 3.0, "vmax": 5.0, "life": 0.3, "gravity": 4.0, "size": Vector3(0.04, 0.04, 0.04), "unshaded": true})
			pop_text(world, pos + Vector3(0.0, 1.1, 0.0), "Crac !", UIFactory.TEXT_SOFT)
			tw.tween_property(target, "scale", Vector3.ZERO, 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_IN)
		_:
			burst(world, pos + Vector3(0.0, 0.3, 0.0), {"color": BLADE, "dark": LEAF_DARK, "amount": 18, "dir": Vector3.UP, "spread": 90.0, "vmin": 1.5, "vmax": 3.5, "life": 0.9, "gravity": 6.0, "size": Vector3(0.025, 0.16, 0.025)})
			tw.tween_property(target, "scale", Vector3.ZERO, 0.18).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	tw.tween_callback(target.queue_free)
