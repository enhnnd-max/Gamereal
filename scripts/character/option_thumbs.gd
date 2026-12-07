class_name OptionThumbs
extends Node
## Fabrique les vignettes de l'écran de personnalisation : chaque option est
## dessinée par le vrai CharacterModel, cadré sur la bonne partie du corps
## (visage, tête, corps entier...). Les vignettes sont rendues une par image
## dans un petit studio caché, puis déposées dans un TextureRect.

const SIZE := 192
## Cadrage par clé : [hauteur de la caméra, distance]
const FRAMES := {
	"gender": [0.62, 1.65],
	"hair_style": [1.12, 1.55],
	"eye_style": [1.07, 0.85],
	"eye_size": [1.07, 0.85],
	"brow_style": [1.09, 0.9],
	"mouth_style": [1.0, 0.7],
	"nose_style": [1.03, 0.65],
	"cheek_style": [1.03, 1.0],
	"glasses_style": [1.07, 1.0],
	"top_style": [0.72, 2.4],
}

var _vp: SubViewport
var _cam: Camera3D
var _model: CharacterModel
var _queue: Array = []
var _busy := false


func _ready() -> void:
	_vp = SubViewport.new()
	_vp.own_world_3d = true
	_vp.size = Vector2i(SIZE, SIZE)
	_vp.transparent_bg = true
	_vp.msaa_3d = Viewport.MSAA_4X
	_vp.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(_vp)

	var env := Environment.new()
	env.background_mode = Environment.BG_CLEAR_COLOR
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#FFF4E0")
	env.ambient_light_energy = 0.9
	var we := WorldEnvironment.new()
	we.environment = env
	_vp.add_child(we)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-35, 25, 0)
	sun.light_color = Color("#FFF1D6")
	sun.light_energy = 0.9
	_vp.add_child(sun)

	_cam = Camera3D.new()
	_cam.fov = 30.0
	_vp.add_child(_cam)

	_model = CharacterModel.create(CharacterOptions.default_appearance())
	_vp.add_child(_model)
	_model.set_process(false) # pas de clignement ni de respiration pendant la capture


## Demande la vignette de l'option `index` de `key`, avec le reste de l'apparence `app`.
func request(key: String, index: int, app: Dictionary, target: TextureRect) -> void:
	_queue.append({"key": key, "index": index, "app": app.duplicate(), "target": target})
	if not _busy:
		_run()


## Abandonne les vignettes en attente (changement d'onglet).
func clear() -> void:
	_queue.clear()


func _run() -> void:
	_busy = true
	if not is_node_ready():
		await ready
	while not _queue.is_empty():
		var job: Dictionary = _queue.pop_front()
		var target = job["target"]
		if not is_instance_valid(target):
			continue
		var app: Dictionary = job["app"]
		app[job["key"]] = job["index"]
		if job["key"] == "gender":
			_model.queue_free()
			_model = CharacterModel.create(app)
			_vp.add_child(_model)
			await get_tree().process_frame
		else:
			_model.apply(app)
		var frame: Array = FRAMES.get(job["key"], [1.0, 1.5])
		_cam.position = Vector3(0.0, float(frame[0]), float(frame[1]))
		_vp.render_target_update_mode = SubViewport.UPDATE_ONCE
		await RenderingServer.frame_post_draw
		var img := _vp.get_texture().get_image()
		if is_instance_valid(target) and img != null:
			var rect := target as TextureRect
			rect.texture = ImageTexture.create_from_image(img)
			rect.modulate.a = 0.0
			rect.create_tween().tween_property(rect, "modulate:a", 1.0, 0.15)
	_busy = false
