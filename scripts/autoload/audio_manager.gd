extends Node
## Petits sons générés par code (aucun fichier audio requis).
## Sert au clic des boutons et à l'aperçu sonore des curseurs de volume.

var _click: AudioStreamWAV
var _chime: AudioStreamWAV
var _players: Dictionary = {}


func _ready() -> void:
	_click = _make_tone(660.0, 0.09, 0.45, 38.0)
	_chime = _make_tone(880.0, 0.40, 0.45, 8.0)


func play_click() -> void:
	_play("SFX", _click)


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
	var player: AudioStreamPlayer = _players.get(bus_name)
	if player == null:
		player = AudioStreamPlayer.new()
		player.bus = bus_name
		add_child(player)
		_players[bus_name] = player
	player.stream = stream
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
