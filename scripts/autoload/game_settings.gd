extends Node
## Réglages du joueur (volumes) : application sur les bus audio + sauvegarde locale.

signal volume_changed(kind: String, value: float)

const SAVE_PATH := "user://settings.cfg"
const BUS_NAMES := {"master": "Master", "music": "Music", "sfx": "SFX"}
const DEFAULTS := {"master": 0.8, "music": 0.7, "sfx": 0.8}

var volumes: Dictionary = DEFAULTS.duplicate()


func _ready() -> void:
	_ensure_bus("Music")
	_ensure_bus("SFX")
	load_settings()
	for kind in BUS_NAMES:
		_apply(kind)


func get_volume(kind: String) -> float:
	return float(volumes.get(kind, 1.0))


func set_volume(kind: String, value: float) -> void:
	volumes[kind] = clampf(value, 0.0, 1.0)
	_apply(kind)
	volume_changed.emit(kind, volumes[kind])


func load_settings() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(SAVE_PATH) != OK:
		return
	for kind in volumes.keys():
		volumes[kind] = clampf(float(cfg.get_value("audio", kind, DEFAULTS[kind])), 0.0, 1.0)


func save_settings() -> void:
	var cfg := ConfigFile.new()
	for kind in volumes.keys():
		cfg.set_value("audio", kind, volumes[kind])
	var err := cfg.save(SAVE_PATH)
	if err != OK:
		push_error("Impossible de sauvegarder les réglages (code %d)" % err)


func _apply(kind: String) -> void:
	var idx := AudioServer.get_bus_index(BUS_NAMES[kind])
	if idx == -1:
		return
	var v := get_volume(kind)
	AudioServer.set_bus_mute(idx, v <= 0.001)
	AudioServer.set_bus_volume_db(idx, linear_to_db(maxf(v, 0.0001)))


func _ensure_bus(bus_name: String) -> void:
	if AudioServer.get_bus_index(bus_name) != -1:
		return
	AudioServer.add_bus()
	var idx := AudioServer.bus_count - 1
	AudioServer.set_bus_name(idx, bus_name)
	AudioServer.set_bus_send(idx, "Master")
