class_name CharacterOptions
extends RefCounted
## Palettes et styles proposés pour l'apparence, valeurs par défaut, validation.
## Une apparence est un Dictionary d'indices : {"skin": 1, "hair_style": 0, ...}

const KEYS := [
	"gender",
	"skin", "cheek_style", "blush_color",
	"hair_style", "hair_color",
	"eye_style", "eye_size", "eye_color",
	"brow_style", "mouth_style", "nose_style", "beard_style",
	"glasses_style", "glasses_color",
	"top_style", "top_color",
]
const DEFAULTS := {
	"gender": 0,
	"skin": 1, "cheek_style": 0, "blush_color": 0,
	"hair_style": 0, "hair_color": 1,
	"eye_style": 0, "eye_size": 1, "eye_color": 0,
	"brow_style": 0, "mouth_style": 0, "nose_style": 1, "beard_style": 0,
	"glasses_style": 0, "glasses_color": 0,
	"top_style": 0, "top_color": 0,
}

const SKIN_COLORS := [Color("#FFDCC2"), Color("#F5C29A"), Color("#E0A074"), Color("#C07F54"), Color("#96603C"), Color("#6B4429")]
const HAIR_COLORS := [Color("#3B2A20"), Color("#6B4429"), Color("#B5773A"), Color("#E8C26B"), Color("#D9534F"), Color("#F29CB7"), Color("#7FB7E6"), Color("#EDEDED")]
const EYE_COLORS := [Color("#2B2020"), Color("#6B4429"), Color("#2F6FB0"), Color("#2E8B66"), Color("#7A5BA6"), Color("#D9638A"), Color("#C9962B"), Color("#7C8A94")]
const BLUSH_COLORS := [Color("#FF8FA3"), Color("#FFA98A"), Color("#E8574F"), Color("#C79BE8"), Color("#8ED1E8")]
const GLASSES_COLORS := [Color("#2B2020"), Color("#8B5A3C"), Color("#E8574F"), Color("#F29CB7"), Color("#4F8FD9"), Color("#E8B63A"), Color("#FFFDF8")]
const TOP_COLORS := [Color("#FFD966"), Color("#FFC6D6"), Color("#BFE6F7"), Color("#8ED1A9"), Color("#F4A261"), Color("#B8A1E3"), Color("#FFFDF8"), Color("#E76F6F")]

const HAIR_STYLES := ["Court", "Mi-long", "Chignon", "Couettes", "Bouclé", "Ras", "Coiffé", "Hérissé", "Sur le côté", "Queue de cheval", "Long"]
const EYE_STYLES := ["Ronds", "Brillants", "Joyeux", "Paisibles", "Grands", "Étoiles", "Cœurs", "Cils", "Sommeil", "Clin d'œil"]
const TOP_STYLES := ["T-shirt", "Pull", "Débardeur"]
const EYE_SIZES := ["Petits", "Moyens", "Grands"]
const BROW_STYLES := ["Fins", "Épais", "Arqués", "Doux", "Vifs", "Aucun"]
const MOUTH_STYLES := ["Sourire", "Rieur", "Petit o", "Neutre", "Chat", "Taquin", "Triste"]
const NOSE_STYLES := ["Petit", "Normal", "Grand", "Rond"]
const CHEEK_STYLES := ["Rondes", "Larges", "Rousseurs", "Aucune"]
const GLASSES_STYLES := ["Aucune", "Rondes", "Carrées", "Soleil", "Cœurs"]
const BEARD_STYLES := ["Aucune", "Moustache", "Bouc", "Barbe"]
## « gender » n'est plus un modèle 3D : c'est un préréglage de départ (Femme / Homme). Le même
## personnage sert pour les deux ; choisir un préréglage règle coiffure, sourcils, bouche, nez,
## joues, yeux, barbe et couleur du haut. Teint, couleur des cheveux et des yeux, lunettes et
## rougeurs ne sont pas touchés. Tout reste modifiable ensuite.
const GENDER_STYLES := ["Femme", "Homme"]
const PRESETS := [
	{"hair_style": 1, "brow_style": 0, "mouth_style": 0, "cheek_style": 0, "nose_style": 0,
		"eye_style": 7, "eye_size": 1, "beard_style": 0, "top_style": 0, "top_color": 1},
	{"hair_style": 6, "brow_style": 1, "mouth_style": 0, "cheek_style": 3, "nose_style": 1,
		"eye_style": 0, "eye_size": 1, "beard_style": 3, "top_style": 0, "top_color": 2},
]


static func default_appearance() -> Dictionary:
	return DEFAULTS.duplicate()


## Palette de couleurs pour une clé (tableau vide si la clé est un style).
static func colors_for(key: String) -> Array:
	match key:
		"skin":
			return SKIN_COLORS
		"hair_color":
			return HAIR_COLORS
		"eye_color":
			return EYE_COLORS
		"top_color":
			return TOP_COLORS
		"blush_color":
			return BLUSH_COLORS
		"glasses_color":
			return GLASSES_COLORS
	return []


## Noms de styles pour une clé (tableau vide si la clé est une couleur).
static func names_for(key: String) -> Array:
	match key:
		"gender":
			return GENDER_STYLES
		"beard_style":
			return BEARD_STYLES
		"hair_style":
			return HAIR_STYLES
		"eye_style":
			return EYE_STYLES
		"top_style":
			return TOP_STYLES
		"eye_size":
			return EYE_SIZES
		"brow_style":
			return BROW_STYLES
		"mouth_style":
			return MOUTH_STYLES
		"nose_style":
			return NOSE_STYLES
		"cheek_style":
			return CHEEK_STYLES
		"glasses_style":
			return GLASSES_STYLES
	return []


static func count_for(key: String) -> int:
	return maxi(colors_for(key).size(), names_for(key).size())


## Complète et corrige une apparence (clé manquante ou indice invalide → défaut).
static func sanitize(app: Dictionary) -> Dictionary:
	var out := {}
	for key in KEYS:
		var v := int(app.get(key, DEFAULTS[key]))
		if v < 0 or v >= count_for(key):
			v = int(DEFAULTS[key])
		out[key] = v
	return out


## Applique un préréglage (0 = Femme, 1 = Homme) sur une apparence ; renvoie une copie.
static func apply_preset(app: Dictionary, preset: int) -> Dictionary:
	var out := app.duplicate()
	out["gender"] = preset
	var values: Dictionary = PRESETS[clampi(preset, 0, PRESETS.size() - 1)]
	for key in values:
		out[key] = values[key]
	return out


## Apparence entièrement aléatoire (les lunettes restent rares).
static func random_appearance() -> Dictionary:
	var out := {}
	for key in KEYS:
		out[key] = randi() % count_for(key)
	if randf() < 0.65:
		out["glasses_style"] = 0
	if randf() < 0.7:
		out["beard_style"] = 0
	return out
