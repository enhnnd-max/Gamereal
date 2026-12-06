class_name GameInfo
extends RefCounted
## Constantes globales du projet (nom provisoire, chemins de scènes).

const TITLE := "Lumies"

const SCENE_LOADING := "res://scenes/boot/loading_screen.tscn"
const SCENE_MAIN_MENU := "res://scenes/menus/main_menu.tscn"
const SCENE_PLAY_MENU := "res://scenes/menus/play_menu.tscn"
const SCENE_OPTIONS_MENU := "res://scenes/menus/options_menu.tscn"
const SCENE_CREDITS_MENU := "res://scenes/menus/credits_menu.tscn"
const SCENE_GAME := "res://scenes/game/game_world.tscn"
const SCENE_LAND_LISTING := "res://scenes/menus/land_listing.tscn"
const SCENE_CHARACTER_CREATION := "res://scenes/menus/character_creation.tscn"
const SCENE_CHARACTER_CUSTOMIZATION := "res://scenes/menus/character_customization.tscn"

## L'annonce du terrain. Pour l'instant un seul terrain ; plus tard on pourra en choisir un.
## `image` : chemin d'une vue aérienne du terrain (res://...), vide tant qu'elle n'existe pas.
const LAND := {
	"title": "Terrain à défricher",
	"tagline": "Bord de route · face à la forêt",
	"price": "Prix cassé",
	"facts": [
		["Surface", "1 760 m²"],
		["Accès", "Bord de route, portail en bois"],
		["Village", "À quelques minutes à pied"],
		["État", "Tout est à défricher"],
	],
	"description": "Grand terrain en bordure de route, face à une immense forêt et à deux pas d'un petit village. Arbres, hautes herbes et gros cailloux : tout est à faire. Idéal pour repartir de zéro et bâtir sa maison de ses propres mains.",
	"image": "",
}
## Ce que le personnage a dans son sac en arrivant.
const START_TOOLS := ["Hache", "Faux", "Pioche", "Pelle"]

const MONTHS := ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]
const DAYS_IN_MONTH := [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] # février : 29 (années bissextiles)


static func days_in_month(month: int) -> int:
	return DAYS_IN_MONTH[clampi(month, 1, 12) - 1]


static func format_birthday(day: int, month: int) -> String:
	var d := "1er" if day == 1 else str(day)
	return "%s %s" % [d, MONTHS[clampi(month, 1, 12) - 1]]


static func hemisphere_label(hemisphere: String) -> String:
	return "Hémisphère sud" if hemisphere == "south" else "Hémisphère nord"
