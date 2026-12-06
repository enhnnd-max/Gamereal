extends Node
## Petits sons générés par code (aucun fichier audio requis).
## Sert au clic des boutons et à l'aperçu sonore des curseurs de volume.

var _click: AudioStreamWAV
var _chime: AudioStreamWAV
var _pocket: AudioStreamWAV
var _players: Dictionary = {}
var _ambient_players: Dictionary = {}


func _ready() -> void:
	_click = _make_tone(660.0, 0.09, 0.45, 38.0)
	_chime = _make_tone(880.0, 0.40, 0.45, 8.0)
	_pocket = load("res://assets/audio/pocket.wav") as AudioStreamWAV


func start_island_ambience() -> void:
	_start_loop("sea", "res://assets/audio/sea.wav", -30.0)


## Ambiance du terrain : un vent léger dans les arbres.
func start_land_ambience() -> void:
	_start_loop("wind", "res://assets/audio/wind.wav", -30.0)


func stop_island_ambience() -> void:
	for player in _ambient_players.values():
		(player as AudioStreamPlayer).stop()


## La mer porte davantage près du rivage et devient presque imperceptible au centre.
func update_island_ambience(player_position: Vector3) -> void:
	var sea: AudioStreamPlayer = _ambient_players.get("sea")
	if sea == null:
		return
	var island_distance := Vector2(player_position.x, player_position.z).length()
	var shore := clampf((island_distance - 6.0) / 11.0, 0.0, 1.0)
	sea.volume_db = lerpf(-32.0, -19.0, shore)


func play_click() -> void:
	_play("SFX", _click)


## Petit son ascendant de poche lorsqu’un objet est rangé.
func play_pickup() -> void:
	_play("SFX", _pocket)


## Aperçu sonore quand on relâche un curseur de volume.
func play_preview(kind: String) -> void:
	match kind:
		"music":
			_play("Music", _chime)
		"master":
			_play("Master", _click)
		_:
			_play("SFX", _click)


func _play(bus_name: String, stream: AudioStream) -> void:
	if stream == null:
		return
	var player: AudioStreamPlayer = _players.get(bus_name)
	if player == null:
		player = AudioStreamPlayer.new()
		player.bus = bus_name
		add_child(player)
		_players[bus_name] = player
	player.stream = stream
	player.play()


func _start_loop(kind: String, path: String, volume_db: float) -> void:
	var player: AudioStreamPlayer = _ambient_players.get(kind)
	if player == null:
		player = AudioStreamPlayer.new()
		player.bus = "Music"
		add_child(player)
		_ambient_players[kind] = player
	var stream := load(path) as AudioStreamWAV
	if stream == null:
		return
	stream.loop_mode = AudioStreamWAV.LOOP_FORWARD
	stream.loop_begin = 0
	stream.loop_end = stream.get_length() * stream.mix_rate
	player.stream = stream
	player.volume_db = volume_db
	if not player.playing:
		player.play()


func _make_tone(freq: float, duration: float, volume: float, decay: float) -> AudioStreamWAV:
	var rate := 22050
	var count := int(rate * duration)
	var data := PackedByteArray()
	data.resize(count * 2)
	for i in count:
		var t := float(i) / rate
		var env := exp(-t * decay) * minf(1.0, t * 300.0)
		var s := (sin(TAU * freq * t) + 0.3 * sin(TAU * freq * 2.0 * t)) * 0.77 * env * volume
		data.encode_s16(i * 2, int(clampf(s, -1.0, 1.0) * 32767.0))
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = rate
	wav.stereo = false
	wav.data = data
	return wav
