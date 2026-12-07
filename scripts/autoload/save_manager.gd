extends Node
## Emplacements de partie : un fichier user://slot_N.cfg par emplacement.

const SLOT_COUNT := 3

## Emplacement en cours de création (-1 = aucun).
var creating_slot := -1
## Emplacement de la partie lancée (-1 = aucun).
var playing_slot := -1
## Données du personnage en cours de création (nom, anniversaire, hémisphère, apparence).
var pending: Dictionary = {}


func _path(slot: int) -> String:
	return "user://slot_%d.cfg" % slot


func has_slot(slot: int) -> bool:
	return FileAccess.file_exists(_path(slot))


## Renvoie {} si l'emplacement est vide.
func get_slot(slot: int) -> Dictionary:
	var cfg := ConfigFile.new()
	if cfg.load(_path(slot)) != OK:
		return {}
	var app := {}
	for key in CharacterOptions.KEYS:
		app[key] = int(cfg.get_value("appearance", key, -1))
	var shells := maxi(0, int(cfg.get_value("progress", "shells", 0)))
	var items: Dictionary = cfg.get_value("progress", "items", {"shell": shells})
	items["shell"] = maxi(0, int(items.get("shell", shells)))
	# Les outils du départ sont toujours dans le sac.
	for tool_id in ItemDB.TOOL_IDS:
		items[tool_id] = maxi(1, int(items.get(tool_id, 0)))
	if not items.has("grass_seed"): # de quoi refaire un bout de terrain au départ
		items["grass_seed"] = ItemDB.START_SEEDS
	var equipped := str(cfg.get_value("progress", "equipped", ""))
	if not ItemDB.is_equippable(equipped):
		equipped = ""
	var dug: Array = []
	for cell in cfg.get_value("progress", "dug", []):
		if cell is Vector2i:
			dug.append(cell)
	var walls: Array = []
	for edge in cfg.get_value("progress", "walls", []):
		if edge is Vector3i:
			walls.append(edge)
	var lawn: Array = []
	for cell in cfg.get_value("progress", "lawn", []):
		if cell is Vector2i:
			lawn.append(cell)
	return {
		"name": str(cfg.get_value("player", "name", "")),
		"birth_month": int(cfg.get_value("player", "birth_month", 1)),
		"birth_day": int(cfg.get_value("player", "birth_day", 1)),
		"hemisphere": str(cfg.get_value("player", "hemisphere", "north")),
		"shells": shells,
		"items": items,
		"equipped": equipped,
		"dug": dug,
		"lawn": lawn,
		"walls": walls,
		"appearance": CharacterOptions.sanitize(app),
	}


func save_slot(slot: int, data: Dictionary) -> bool:
	var cfg := ConfigFile.new()
	for key in ["name", "birth_month", "birth_day", "hemisphere"]:
		cfg.set_value("player", key, data[key])
	var items: Dictionary = data.get("items", {"shell": int(data.get("shells", 0))})
	for key in items.keys():
		items[key] = maxi(0, int(items[key]))
	var shells := maxi(0, int(items.get("shell", data.get("shells", 0))))
	items["shell"] = shells
	cfg.set_value("progress", "shells", shells)
	cfg.set_value("progress", "items", items)
	cfg.set_value("progress", "equipped", str(data.get("equipped", "")))
	cfg.set_value("progress", "dug", data.get("dug", []))
	cfg.set_value("progress", "lawn", data.get("lawn", []))
	cfg.set_value("progress", "walls", data.get("walls", []))
	var app := CharacterOptions.sanitize(data.get("appearance", {}))
	for key in CharacterOptions.KEYS:
		cfg.set_value("appearance", key, app[key])
	var err := cfg.save(_path(slot))
	if err != OK:
		push_error("Impossible de sauvegarder l'emplacement %d (code %d)" % [slot, err])
		return false
	return true


func delete_slot(slot: int) -> void:
	if has_slot(slot):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(_path(slot)))
