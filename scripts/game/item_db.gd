class_name ItemDB
extends RefCounted
## Catalogue des objets du sac : nom, description, icône et, pour les outils,
## ce sur quoi ils servent (`target` = groupe du décor : tree, rock, tall_grass, ground).

## Les outils du départ (voir GameInfo.START_TOOLS), dans l'ordre d'affichage.
const TOOL_IDS := ["axe", "scythe", "pickaxe", "shovel", "hammer"]
## Tout ce qu'on peut tenir en main : les outils et les graines de gazon.
const EQUIPPABLE := ["axe", "scythe", "pickaxe", "shovel", "hammer", "grass_seed"]
const START_SEEDS := 120

const ITEMS := {
	"axe": {
		"name": "Hache",
		"the": "la hache",
		"desc": "Pour s'attaquer aux arbres de ton terrain.",
		"icon": "axe",
		"target": "tree",
	},
	"scythe": {
		"name": "Faux",
		"the": "la faux",
		"desc": "Pour faucher les hautes herbes.",
		"icon": "scythe",
		"target": "tall_grass",
	},
	"pickaxe": {
		"name": "Pioche",
		"the": "la pioche",
		"desc": "Pour briser les gros cailloux.",
		"icon": "pickaxe",
		"target": "rock",
	},
	"shovel": {
		"name": "Pelle",
		"the": "la pelle",
		"desc": "Pour creuser la terre.",
		"icon": "shovel",
		"target": "ground",
	},
	"hammer": {
		"name": "Marteau",
		"the": "le marteau",
		"desc": "Pour construire ta maison mur par mur. Frappe devant toi pour poser un mur (2 bois), frappe un mur pour le retirer.",
		"icon": "hammer",
	},
	"grass_seed": {
		"name": "Graines de gazon",
		"the": "les graines de gazon",
		"desc": "À semer sur la terre labourée pour refaire une belle pelouse. Une poignée couvre jusqu'à 9 cases.",
		"icon": "seeds",
	},
	"wood": {
		"name": "Bois",
		"the": "le bois",
		"desc": "Une bûche coupée sur ton terrain.",
		"icon": "wood",
	},
	"stone": {
		"name": "Pierre",
		"the": "la pierre",
		"desc": "Un morceau de caillou brisé.",
		"icon": "stone",
	},
	"fiber": {
		"name": "Herbe",
		"the": "l'herbe",
		"desc": "Une poignée de hautes herbes fauchées.",
		"icon": "fiber",
	},
	"shell": {
		"name": "Coquillage",
		"the": "le coquillage",
		"desc": "Un joli coquillage ramassé en chemin.",
		"icon": "shell",
	},
}


## Ce que donne un élément détruit : [id de l'objet, quantité].
static func drop_for(kind: String, big: bool) -> Array:
	match kind:
		"tree":
			return ["wood", 2]
		"rock":
			return ["stone", 3 if big else 2]
		"tall_grass":
			return ["fiber", 1]
	return ["", 0]


static func info(id: String) -> Dictionary:
	if ITEMS.has(id):
		return ITEMS[id]
	return {"name": "Objet", "the": "l'objet", "desc": "Un objet ramassé sur ton terrain.", "icon": "object"}


static func is_tool_id(id: String) -> bool:
	return TOOL_IDS.has(id)


static func is_equippable(id: String) -> bool:
	return EQUIPPABLE.has(id)


## L'outil qui sert sur un élément du décor (groupe « tree », « rock »…), ou "" s'il n'y en a pas.
static func tool_for_target(group: String) -> String:
	for tool_id in TOOL_IDS:
		if str(ITEMS[tool_id].get("target", "")) == group:
			return str(tool_id)
	return ""


## Les objets présents dans le sac (quantité > 0) : les outils d'abord, puis le reste par ordre alphabétique.
static func sorted_ids(items: Dictionary) -> Array:
	var tools: Array = []
	var others: Array = []
	for tool_id in TOOL_IDS:
		if int(items.get(tool_id, 0)) > 0:
			tools.append(tool_id)
	for raw in items.keys():
		var id := str(raw)
		if int(items[raw]) <= 0 or is_tool_id(id):
			continue
		others.append(id)
	others.sort()
	return tools + others
