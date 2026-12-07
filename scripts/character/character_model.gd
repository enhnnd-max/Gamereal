class_name CharacterModel
extends Node3D
signal pickup_finished(item_id: String)
## Un coup d'outil : `swing_hit` au moment de l'impact, `swing_finished` quand le bras est revenu.
signal swing_hit
signal swing_finished
## Personnage : un seul maillage skinné (assets/models/player_rigged.glb, fabriqué par
## tools/build_player_glb.py) découpé en surfaces Skin / Top / SleeveShort / SleeveLong /
## Pants / Shoes, que l'on colore par matériaux. Le squelette a des os SANS rotation de repos :
## tourner un os autour de X / Y / Z fait tourner autour de l'axe X / Y / Z du personnage.
## Visage (yeux, sourcils, nez, bouche, joues, lunettes) et cheveux sont construits en code
## et accrochés à l'os de la tête, donc ils suivent la tête quand le buste tourne.
## Le même modèle sert pour les femmes et les hommes : coiffures, barbes, sourcils, haut... font la différence.
## Il regarde vers +Z, les pieds sont à y = 0, taille 1,2 m. Animations : respiration,
## clignement des yeux, marche / course, ramassage, coups d'outil, petit rebond (bounce()).

const FULL_SPEED := 3.4 # vitesse (m/s) quand walk_amount vaut 1
const BASE_SCENE := "res://assets/models/player_rigged.glb"
## Ordre des surfaces dans le GLB (repli si les noms de matériaux ne sont pas conservés à l'import).
const SURFACE_ORDER := ["Skin", "Top", "SleeveShort", "SleeveLong", "Pants", "Shoes"]
const BONE_NAMES := ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head",
	"LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand",
	"LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot"]

## Bras baissés depuis la pose en T (rad). 1,30 rad = bras à ~15° du corps.
const ARM_DOWN := 1.30
## Centre de la tête (le crâne va de y = 0,93 à 1,20).
const HEAD_CENTER := Vector3(0.0, 1.065, 0.0)
## Yeux : hauteur et demi-écartement. Les autres éléments du visage sont placés relativement.
const EYE_Y := 1.07
const EYE_X := 0.05
const MOUTH_Y := 1.0
const NOSE_Y := 1.03
const CHEEK_Y := 1.02
const CHEEK_X := 0.07
## Les formes d'yeux / sourcils / bouche sont dessinées en « unités de conception » ; ces
## facteurs les ramènent à la taille de la tête.
const EYE_UNIT := 0.5
const BROW_UNIT := 0.6
const MOUTH_UNIT := 0.6
const FACE_UNIT := 0.5
## Rayon de courbure horizontale du visage et profondeur (z) du visage au centre selon la hauteur.
const FACE_R := 0.095
const FACE_YS := [0.94, 0.96, 0.98, 1.0, 1.02, 1.04, 1.06, 1.08, 1.10, 1.12, 1.14, 1.16, 1.18]
const FACE_ZS := [0.060, 0.079, 0.088, 0.095, 0.098, 0.099, 0.100, 0.098, 0.100, 0.099, 0.094, 0.085, 0.062]
const EYE_SCALES := [0.85, 1.0, 1.2]
const PANTS := Color("#6F5B4B")
const SHOES := Color("#8B6B52")
const MOUTH := Color("#6B3B3B")
const PUPIL := Color("#1E1616")
## Outil en main : position de la poignée (repère du bras droit) et inclinaison au repos (degrés).
const TOOL_GRIP := Vector3(0.0, -0.018, 0.035)
const TOOL_REST_TILT := -75.0
## Les coups : angles du bras droit (rad) au début du geste (wind) et à l'impact (hit),
## inclinaison du buste, torsion, inclinaison de l'outil (degrés), accroupissement et durées (s).
const SWINGS := {
	"axe": {"wind_x": -2.55, "hit_x": -0.8, "wind_z": -0.12, "hit_z": 0.0, "lean_wind": -0.10, "lean_hit": 0.30, "twist_wind": 0.25, "twist_hit": -0.25, "tilt_wind": -20.0, "tilt_hit": -75.0, "crouch_wind": 0.0, "crouch_hit": 0.35, "wind_t": 0.2, "hit_t": 0.09},
	"pickaxe": {"wind_x": -2.7, "hit_x": -0.7, "wind_z": -0.12, "hit_z": 0.0, "lean_wind": -0.14, "lean_hit": 0.34, "twist_wind": 0.25, "twist_hit": -0.25, "tilt_wind": -20.0, "tilt_hit": -78.0, "crouch_wind": 0.0, "crouch_hit": 0.4, "wind_t": 0.24, "hit_t": 0.1},
	"shovel": {"wind_x": -1.75, "hit_x": -0.5, "wind_z": 0.0, "hit_z": 0.0, "lean_wind": -0.04, "lean_hit": 0.28, "twist_wind": 0.0, "twist_hit": 0.0, "tilt_wind": -35.0, "tilt_hit": -88.0, "crouch_wind": 0.2, "crouch_hit": 0.9, "wind_t": 0.2, "hit_t": 0.1},
	"hammer": {"wind_x": -2.3, "hit_x": -0.7, "wind_z": -0.1, "hit_z": 0.0, "lean_wind": -0.08, "lean_hit": 0.26, "twist_wind": 0.2, "twist_hit": -0.2, "tilt_wind": -25.0, "tilt_hit": -78.0, "crouch_wind": 0.0, "crouch_hit": 0.3, "wind_t": 0.18, "hit_t": 0.09},
	"grass_seed": {"wind_x": -0.9, "hit_x": -1.5, "wind_z": 0.35, "hit_z": -0.1, "lean_wind": -0.04, "lean_hit": 0.2, "twist_wind": 0.2, "twist_hit": -0.2, "tilt_wind": -75.0, "tilt_hit": -75.0, "crouch_wind": 0.0, "crouch_hit": 0.3, "wind_t": 0.16, "hit_t": 0.16},
	"scythe": {"wind_x": -1.3, "hit_x": -1.3, "wind_z": 1.1, "hit_z": -0.6, "lean_wind": 0.0, "lean_hit": 0.12, "twist_wind": 0.5, "twist_hit": -0.5, "tilt_wind": -60.0, "tilt_hit": -60.0, "crouch_wind": 0.0, "crouch_hit": 0.1, "wind_t": 0.22, "hit_t": 0.12},
}


var _skin_mat: StandardMaterial3D
var _hair_mat: StandardMaterial3D
var _eye_mat: StandardMaterial3D
var _top_mat: StandardMaterial3D
var _pants_mat: StandardMaterial3D
var _shoe_mat: StandardMaterial3D
var _dark_mat: StandardMaterial3D
var _pupil_mat: StandardMaterial3D
var _white_mat: StandardMaterial3D
var _cheek_mat: StandardMaterial3D
var _brow_mat: StandardMaterial3D
var _tongue_mat: StandardMaterial3D
var _freckle_mat: StandardMaterial3D
var _frame_mat: StandardMaterial3D
var _lens_clear_mat: StandardMaterial3D
var _lens_dark_mat: StandardMaterial3D
var _lens_tint_mat: StandardMaterial3D

var _body_root: Node3D
var _rig_instance: Node3D
var _skeleton: Skeleton3D
var _bone_ids: Dictionary = {}
var _bone_rest_pos: Dictionary = {}
var _lateral := {"Left": 1.0, "Right": -1.0} # côté (signe de x) de chaque bras dans le repère du personnage
var _sleeve_long_surfaces: Array = []         # [MeshInstance3D, indice de surface]
var _sleeve_short_surfaces: Array = []        # idem (manches courtes : cachées par le débardeur)
var _head_offset := Vector3.ZERO
var _upper: Node3D     # pilote : torsion du buste (rotation.y)
var _head: Node3D      # accroché à l'os de la tête ; origine = centre du crâne
var _hair_root: Node3D
var _eyes_root: Node3D
var _brows_root: Node3D
var _mouth_root: Node3D
var _cheeks_root: Node3D
var _glasses_root: Node3D
var _beard_root: Node3D
var _nose_pivot: Node3D
var _eye_scale := 1.0
# Pilotes d'animation (jamais dans l'arbre de rendu) : leurs rotations sont recopiées sur les os.
var _leg_l: Node3D
var _leg_r: Node3D
var _foot_l: Node3D
var _foot_r: Node3D
var _arm_l: Node3D
var _arm_r: Node3D
var _grip_r: Node3D    # paume de la main droite : repère du personnage (Y haut, Z devant) quand le bras pend
var _eye_nodes: Array[Node3D] = []

var _time := 0.0
var _breath := 0.0
var _blink_in := 2.5
var _blink_t := -1.0
var _bounce_tween: Tween
## 0 = immobile, 1 = marche à pleine vitesse (petit rebond et balancement du corps).
var walk_amount := 0.0
var _walk_t := 0.0
var _pickup_active := false
var _pickup_pose := 0.0
var _pickup_tween: Tween
var _tool_id := ""
var _tool_pivot: Node3D
var _tool_tween: Tween
var _swing_active := false
var _swing_pose := 0.0 # 0 -> 1 : armer le geste, 1 -> 2 : frapper, 2 -> 3 : revenir
var _swing_params: Dictionary = {}
var _swing_tween: Tween


static func create(app: Dictionary) -> CharacterModel:
	var m := CharacterModel.new()
	m._build()
	m.apply(app)
	return m


## Applique une apparence (voir CharacterOptions). Reconstruit cheveux, yeux et haut.
func apply(app: Dictionary) -> void:
	var a := CharacterOptions.sanitize(app)
	var skin: Color = CharacterOptions.colors_for("skin")[a["skin"]]
	var hair: Color = CharacterOptions.colors_for("hair_color")[a["hair_color"]]
	var blush: Color = CharacterOptions.colors_for("blush_color")[a["blush_color"]]
	var glasses: Color = CharacterOptions.colors_for("glasses_color")[a["glasses_color"]]
	_skin_mat.albedo_color = skin
	_cheek_mat.albedo_color = skin.lerp(blush, 0.45)
	_freckle_mat.albedo_color = skin.darkened(0.32)
	_hair_mat.albedo_color = hair
	_brow_mat.albedo_color = hair.darkened(0.25)
	_eye_mat.albedo_color = CharacterOptions.colors_for("eye_color")[a["eye_color"]]
	_top_mat.albedo_color = CharacterOptions.colors_for("top_color")[a["top_color"]]
	_frame_mat.albedo_color = glasses
	_lens_tint_mat.albedo_color = Color(glasses.r, glasses.g, glasses.b, 0.55)
	_eye_scale = float(EYE_SCALES[int(a["eye_size"])])
	_build_hair(int(a["hair_style"]))
	_build_eyes(int(a["eye_style"]))
	_build_brows(int(a["brow_style"]))
	_build_mouth(int(a["mouth_style"]))
	_build_cheeks(int(a["cheek_style"]))
	_build_glasses(int(a["glasses_style"]))
	_build_beard(int(a["beard_style"]))
	_apply_nose(int(a["nose_style"]))
	_apply_top(int(a["top_style"]))


## Petit saut joyeux.
func bounce() -> void:
	if not is_inside_tree():
		return
	if _bounce_tween != null and _bounce_tween.is_valid():
		_bounce_tween.kill()
	_body_root.position.y = 0.0
	_bounce_tween = create_tween()
	_bounce_tween.tween_property(_body_root, "position:y", 0.07, 0.12).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	_bounce_tween.tween_property(_body_root, "position:y", 0.0, 0.25).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)


## Le bras descend vers l’objet, le saisit, puis le ramène à la poche.
func play_pickup(item: Node3D, item_id: String) -> void:
	if not is_inside_tree() or _pickup_active or not is_instance_valid(item):
		return
	_pickup_active = true
	_pickup_pose = 0.0
	_pickup_tween = create_tween()
	_pickup_tween.tween_property(self, "_pickup_pose", 1.0, 0.34).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	_pickup_tween.tween_callback(_attach_pickup_item.bind(item))
	_pickup_tween.tween_property(self, "_pickup_pose", 2.0, 0.36).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	_pickup_tween.tween_property(item, "scale", Vector3.ZERO, 0.18).set_delay(0.08)
	_pickup_tween.tween_property(self, "_pickup_pose", 0.0, 0.25).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	_pickup_tween.tween_callback(_finish_pickup.bind(item, item_id))


## Met un outil en main (ou le range avec ""). Apparition et rangement en douceur.
func set_tool(tool_id: String, animate: bool = true) -> void:
	if tool_id == _tool_id:
		return
	_tool_id = tool_id
	if _tool_tween != null and _tool_tween.is_valid():
		_tool_tween.kill()
	# L'ancien outil rétrécit puis disparaît.
	if _tool_pivot != null:
		var old := _tool_pivot
		_tool_pivot = null
		if animate and is_inside_tree():
			var out := old.create_tween()
			out.tween_property(old, "scale", Vector3.ZERO, 0.14).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
			out.tween_callback(old.queue_free)
		else:
			old.queue_free()
	if tool_id == "":
		return
	_tool_pivot = Node3D.new()
	_tool_pivot.position = TOOL_GRIP
	_tool_pivot.rotation_degrees.x = TOOL_REST_TILT
	_tool_pivot.add_child(ToolModels.build(tool_id))
	_grip_r.add_child(_tool_pivot)
	if animate and is_inside_tree():
		_tool_pivot.scale = Vector3.ZERO
		_tool_tween = _tool_pivot.create_tween()
		_tool_tween.tween_property(_tool_pivot, "scale", Vector3.ONE, 0.32).set_delay(0.08).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		bounce()


## Un coup d'outil : le bras se lève, frappe, puis revient. Renvoie false si on ne peut pas frapper.
func play_swing(tool_id: String) -> bool:
	if not is_inside_tree() or _swing_active or _pickup_active or _tool_pivot == null:
		return false
	_swing_params = SWINGS.get(tool_id, SWINGS["axe"])
	_swing_active = true
	_swing_pose = 0.0
	_swing_tween = create_tween()
	_swing_tween.tween_property(self, "_swing_pose", 1.0, float(_swing_params["wind_t"])).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	_swing_tween.tween_property(self, "_swing_pose", 2.0, float(_swing_params["hit_t"])).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	_swing_tween.tween_callback(swing_hit.emit)
	_swing_tween.tween_interval(0.08)
	_swing_tween.tween_property(self, "_swing_pose", 3.0, 0.26).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	_swing_tween.tween_callback(_finish_swing)
	return true


func _finish_swing() -> void:
	_swing_active = false
	_swing_pose = 0.0
	swing_finished.emit()


func _attach_pickup_item(item: Node3D) -> void:
	if is_instance_valid(item):
		item.reparent(_grip_r, true)
		var catch_tween := create_tween()
		catch_tween.tween_property(item, "position", Vector3(0.0, -0.02, 0.035), 0.12).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)


func _finish_pickup(item: Node3D, item_id: String) -> void:
	if is_instance_valid(item):
		item.queue_free()
	_pickup_active = false
	_pickup_pose = 0.0
	pickup_finished.emit(item_id)




func _ready() -> void:
	# Pose de repos immédiate (bras baissés) : indispensable quand _process est coupé (vignettes).
	_animate_limbs(0.0)
	_update_head_attachment(0.0)


func _process(delta: float) -> void:
	_time += delta
	_breath = sin(_time * 2.2)
	_update_blink(delta)
	_animate_limbs(delta)
	var run := smoothstep(0.5, 0.9, walk_amount)
	var move := smoothstep(0.0, 0.3, walk_amount)
	var head_bob := 0.006 * _breath + sin(_walk_t * 2.0 - 1.2) * lerpf(0.008, 0.018, run) * move
	_update_head_attachment(head_bob)


## Marche et course dans le style Animal Crossing. La cadence suit la vitesse réelle pour que
## les pieds ne glissent pas. Joystick peu poussé : marche ; à fond : petite course bondissante.
## (rotation.x négative = membre qui part vers l'avant, le modèle regarde vers +Z)
## Les nœuds _leg_*, _foot_*, _arm_*, _upper ne servent qu'à stocker les angles : _apply_rig_pose()
## les recopie sur les os.
func _animate_limbs(delta: float) -> void:
	var w := walk_amount
	var move := smoothstep(0.0, 0.3, w) # 0 = au repos, 1 = en mouvement
	var run := smoothstep(0.5, 0.9, w) # 0 = marche, 1 = course
	if w > 0.01:
		# Une demi-période = un pas ; la foulée s'allonge en courant.
		var stride := lerpf(0.42, 0.80, run)
		_walk_t = fmod(_walk_t + delta * PI * maxf(w * FULL_SPEED, 1.0) / stride, TAU)
	else:
		_walk_t = 0.0
	var sn := sin(_walk_t)
	var cs := cos(_walk_t)

	# Jambes : balancement, genou « levé » quand la jambe revient vers l'avant.
	var leg_swing := lerpf(0.55, 0.95, run) * move
	var lift := lerpf(0.045, 0.11, run) * move
	var angle_l := -sn * leg_swing
	var angle_r := sn * leg_swing
	_leg_l.rotation.x = angle_l
	_leg_r.rotation.x = angle_r
	_leg_l.position.y = maxf(0.0, cs) * lift
	_leg_r.position.y = maxf(0.0, -cs) * lift
	# Pieds : à plat à l'appui, pointe vers le bas quand ils quittent le sol.
	_foot_l.rotation.x = -angle_l * 0.7 + maxf(0.0, cs) * 0.5 * run * move
	_foot_r.rotation.x = -angle_r * 0.7 + maxf(0.0, -cs) * 0.5 * run * move

	# Bras : opposés aux jambes, écartés et ramenés vers l'arrière en courant.
	var arm_swing := lerpf(0.55, 0.9, run) * move
	var idle := (1.0 - move) * 0.03
	_arm_l.rotation.x = sn * arm_swing + 0.25 * run + sin(_time * 1.3) * idle
	var right_x := -sn * arm_swing + 0.25 * run + sin(_time * 1.3 + 1.2) * idle
	var spread := (0.10 + 0.28 * run) * move
	_arm_l.rotation.z = -spread
	var right_z := spread
	var crouch := 0.0
	if _pickup_active:
		if _pickup_pose <= 1.0:
			right_x = lerpf(right_x, -1.18, _pickup_pose)
			right_z = lerpf(right_z, 0.06, _pickup_pose)
			crouch = _pickup_pose
		else:
			var tuck := _pickup_pose - 1.0
			right_x = lerpf(-1.18, -0.48, tuck)
			right_z = lerpf(0.06, -0.82, tuck)
			crouch = 1.0 - tuck
	# Coup d'outil : le bras droit, le buste et l'inclinaison de l'outil suivent le geste.
	var lean := 0.0
	var twist := 0.0
	var tilt := TOOL_REST_TILT
	if _swing_active:
		var sp := _swing_params
		var from_x := right_x
		var from_z := right_z
		var wind_x := float(sp["wind_x"])
		var hit_x := float(sp["hit_x"])
		var wind_z := float(sp["wind_z"])
		var hit_z := float(sp["hit_z"])
		if _swing_pose <= 1.0:
			var k := _swing_pose
			right_x = lerpf(from_x, wind_x, k)
			right_z = lerpf(from_z, wind_z, k)
			lean = float(sp["lean_wind"]) * k
			twist = float(sp["twist_wind"]) * k
			tilt = lerpf(TOOL_REST_TILT, float(sp["tilt_wind"]), k)
			crouch = maxf(crouch, float(sp["crouch_wind"]) * k)
		elif _swing_pose <= 2.0:
			var k := _swing_pose - 1.0
			right_x = lerpf(wind_x, hit_x, k)
			right_z = lerpf(wind_z, hit_z, k)
			lean = lerpf(float(sp["lean_wind"]), float(sp["lean_hit"]), k)
			twist = lerpf(float(sp["twist_wind"]), float(sp["twist_hit"]), k)
			tilt = lerpf(float(sp["tilt_wind"]), float(sp["tilt_hit"]), k)
			crouch = maxf(crouch, lerpf(float(sp["crouch_wind"]), float(sp["crouch_hit"]), k))
		else:
			var k := _swing_pose - 2.0
			right_x = lerpf(hit_x, from_x, k)
			right_z = lerpf(hit_z, from_z, k)
			lean = lerpf(float(sp["lean_hit"]), 0.0, k)
			twist = lerpf(float(sp["twist_hit"]), 0.0, k)
			tilt = lerpf(float(sp["tilt_hit"]), TOOL_REST_TILT, k)
			crouch = maxf(crouch, lerpf(float(sp["crouch_hit"]), 0.0, k))
	if _tool_pivot != null:
		_tool_pivot.rotation_degrees.x = tilt
	_arm_r.rotation.x = right_x
	_arm_r.rotation.z = right_z

	# Corps : en marchant il descend quand les jambes s'écartent (pieds au sol) ;
	# en courant il décolle à chaque foulée et s'écrase un peu à la réception.
	var walk_y := -0.59 * (1.0 - cos(angle_l))
	var run_y := absf(sn) * 0.085 - 0.025
	if _bounce_tween == null or not _bounce_tween.is_running(): # laisse jouer bounce()
		_body_root.position.y = lerpf(walk_y, run_y, run) * move - 0.075 * crouch
	var squash := (1.0 - absf(sn)) * 0.05 * run * move
	_body_root.scale = Vector3(1.0 + squash * 0.6, 1.0 - squash, 1.0 + squash * 0.6)
	_body_root.rotation.x = lerpf(0.04, 0.17, run) * move + 0.12 * crouch + lean # légère inclinaison pendant la saisie et les coups
	_body_root.rotation.z = sn * lerpf(0.055, 0.035, run) * move # dandinement
	_upper.rotation.y = -sn * lerpf(0.10, 0.18, run) * move + twist
	# La tête compense le buste (elle est déjà portée par l'os de la tête).
	_head.rotation.x = -0.08 * run * move
	_head.rotation.z = -sn * 0.035 * move
	_apply_rig_pose()


## Recopie les angles des pilotes sur les os. Les os n'ont aucune rotation de repos : un
## Quaternion(axe, angle) tourne donc exactement autour de l'axe du personnage.
func _apply_rig_pose() -> void:
	if _skeleton == null:
		return
	for side in ["Left", "Right"]:
		var arm: Node3D = _arm_l if side == "Left" else _arm_r
		var lat: float = _lateral[side]
		# Pose en T -> bras baissés (rotation autour de Z), puis balancement avant/arrière (autour de X).
		# arm.rotation.z > 0 écarte le bras droit du corps ; < 0 écarte le bras gauche.
		# `out` = écart vers l'extérieur (négatif = bras ramené vers le corps, limité pour ne pas traverser le buste).
		var out := maxf(-lat * arm.rotation.z, -0.6)
		var phi := -lat * (ARM_DOWN - out)
		_set_pose(side + "Arm", Quaternion(Vector3.RIGHT, arm.rotation.x) * Quaternion(Vector3.BACK, phi))
		# Le coude se plie vers l'avant quand le bras monte ; l'axe de pliage reste l'axe X du personnage.
		var bend := minf(0.0, arm.rotation.x * 0.22)
		_set_pose(side + "ForeArm", Quaternion(Vector3.BACK, -phi) * Quaternion(Vector3.RIGHT, bend) * Quaternion(Vector3.BACK, phi))
	var legs := [["Left", _leg_l, _foot_l], ["Right", _leg_r, _foot_r]]
	for entry in legs:
		var side: String = entry[0]
		var leg: Node3D = entry[1]
		var foot: Node3D = entry[2]
		_set_pose(side + "UpLeg", Quaternion(Vector3.RIGHT, leg.rotation.x))
		var up_id := int(_bone_ids.get(side + "UpLeg", -1))
		if up_id >= 0:
			_skeleton.set_bone_pose_position(up_id, Vector3(_bone_rest_pos[side + "UpLeg"]) + Vector3(0.0, leg.position.y, 0.0))
		_set_pose(side + "Leg", Quaternion(Vector3.RIGHT, maxf(0.0, foot.rotation.x)))
		_set_pose(side + "Foot", Quaternion(Vector3.RIGHT, foot.rotation.x * 0.35))
	_set_pose("Spine1", Quaternion(Vector3.RIGHT, _body_root.rotation.x * 0.25))
	_set_pose("Spine2", Quaternion(Vector3.UP, _upper.rotation.y) * Quaternion(Vector3.RIGHT, _breath * 0.012))
	_skeleton.force_update_all_bone_transforms()


func _set_pose(bone_name: String, pose: Quaternion) -> void:
	var bone_id := int(_bone_ids.get(bone_name, -1))
	if bone_id >= 0:
		_skeleton.set_bone_pose_rotation(bone_id, pose)


func _update_head_attachment(bob: float) -> void:
	if _head != null:
		_head.position = _head_offset + Vector3.UP * bob


func _update_blink(delta: float) -> void:
	if _blink_t < 0.0:
		_blink_in -= delta
		if _blink_in <= 0.0:
			_blink_t = 0.0
		return
	_blink_t += delta
	var k := 1.0 - 0.92 * sin(clampf(_blink_t / 0.16, 0.0, 1.0) * PI)
	for e in _eye_nodes:
		e.scale = Vector3(_eye_unit(), _eye_unit() * k, _eye_unit())
	if _blink_t >= 0.16:
		_blink_t = -1.0
		_blink_in = randf_range(2.0, 5.0)
		for e in _eye_nodes:
			e.scale = Vector3.ONE * _eye_unit()




# --- Construction du corps (une seule fois) ---------------------------------

func _build() -> void:
	_skin_mat = _new_mat(Color.WHITE)
	_hair_mat = _new_mat(Color.WHITE)
	_eye_mat = _new_mat(Color.WHITE)
	_eye_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_top_mat = _new_mat(Color.WHITE)
	_pants_mat = _new_mat(PANTS)
	_shoe_mat = _new_mat(SHOES)
	_dark_mat = _new_mat(MOUTH)
	_dark_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_pupil_mat = _new_mat(PUPIL)
	_white_mat = _new_mat(Color.WHITE)
	_white_mat.emission_enabled = true
	_white_mat.emission = Color.WHITE
	_white_mat.emission_energy_multiplier = 0.7
	_cheek_mat = _new_mat(Color.WHITE)
	_brow_mat = _new_mat(Color.WHITE)
	_brow_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_tongue_mat = _new_mat(Color("#F08A9B"))
	_tongue_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_freckle_mat = _new_mat(Color.WHITE)
	_frame_mat = _new_mat(Color.WHITE)
	_frame_mat.roughness = 0.4
	_frame_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_lens_clear_mat = _lens_material(Color(1, 1, 1, 0.14))
	_lens_dark_mat = _lens_material(Color(0.08, 0.08, 0.12, 0.72))
	_lens_tint_mat = _lens_material(Color(1, 1, 1, 0.55))

	_body_root = Node3D.new()
	_body_root.name = "BodyRoot"
	add_child(_body_root)

	# Pilotes d'animation : de simples Node3D qui stockent des angles.
	_upper = Node3D.new()
	_body_root.add_child(_upper)
	_leg_l = Node3D.new()
	_body_root.add_child(_leg_l)
	_leg_r = Node3D.new()
	_body_root.add_child(_leg_r)
	_foot_l = Node3D.new()
	_body_root.add_child(_foot_l)
	_foot_r = Node3D.new()
	_body_root.add_child(_foot_r)
	_arm_l = Node3D.new()
	_body_root.add_child(_arm_l)
	_arm_r = Node3D.new()
	_body_root.add_child(_arm_r)

	var scene_path := BASE_SCENE
	var packed := load(scene_path) as PackedScene
	if packed != null:
		_rig_instance = packed.instantiate() as Node3D
		_rig_instance.name = "RiggedCharacter"
		_body_root.add_child(_rig_instance)
		var skeletons := _rig_instance.find_children("*", "Skeleton3D", true, false)
		if not skeletons.is_empty():
			_skeleton = skeletons[0] as Skeleton3D
	else:
		push_error("CharacterModel : impossible de charger " + scene_path)
	if _skeleton == null:
		push_error("CharacterModel : Skeleton3D absent de " + scene_path)

	# Têtes et mains : repères attachés aux os.
	_head = Node3D.new()
	_head.name = "Head"
	if _skeleton != null:
		for bone_name in BONE_NAMES:
			var id := _skeleton.find_bone(bone_name)
			_bone_ids[bone_name] = id
			if id >= 0:
				_bone_rest_pos[bone_name] = _skeleton.get_bone_rest(id).origin
			else:
				push_warning("CharacterModel : os manquant : " + bone_name)
		for side in ["Left", "Right"]:
			var arm_id := int(_bone_ids.get(side + "Arm", -1))
			if arm_id >= 0:
				var rest_x := _skeleton.get_bone_global_rest(arm_id).origin.x
				if absf(rest_x) > 0.001:
					_lateral[side] = signf(rest_x)
			_paint_surfaces()
		var head_id := int(_bone_ids.get("Head", -1))
		var head_att := _bone_attachment("Head", "HeadAttachment")
		if head_att != null and head_id >= 0:
			_head_offset = HEAD_CENTER - _skeleton.get_bone_global_rest(head_id).origin
			head_att.add_child(_head)
		var hand_att := _bone_attachment("RightHand", "RightHandAttachment")
		_grip_r = Node3D.new()
		_grip_r.name = "RightGrip"
		if hand_att != null:
			# Paume : un peu au-delà du poignet, le long de la main (qui part vers le côté du bras).
			_grip_r.position = Vector3(0.045 * float(_lateral["Right"]), 0.0, 0.0)
			# Annule la rotation du bras baissé : ce repère reste « Y haut, Z devant » quand le bras pend.
			var rest_phi := -float(_lateral["Right"]) * ARM_DOWN
			_grip_r.basis = Basis(Vector3.BACK, -rest_phi)
			hand_att.add_child(_grip_r)
	if _head.get_parent() == null:
		_head_offset = HEAD_CENTER
		_body_root.add_child(_head)
	if _grip_r == null:
		_grip_r = Node3D.new()
	if _grip_r.get_parent() == null:
		_body_root.add_child(_grip_r)

	_nose_pivot = Node3D.new()
	_nose_pivot.position = Vector3(0.0, NOSE_Y - HEAD_CENTER.y, _face_z(0.0, NOSE_Y) + 0.004 - HEAD_CENTER.z)
	_head.add_child(_nose_pivot)
	var nose := _add(_nose_pivot, _sphere(0.016), _skin_mat, Vector3.ZERO, Vector3(1.0, 0.9, 0.95))
	nose.name = "Nose"
	_cheeks_root = Node3D.new()
	_head.add_child(_cheeks_root)
	_mouth_root = Node3D.new()
	_head.add_child(_mouth_root)
	_brows_root = Node3D.new()
	_head.add_child(_brows_root)
	_glasses_root = Node3D.new()
	_head.add_child(_glasses_root)
	_beard_root = Node3D.new()
	_head.add_child(_beard_root)
	_eyes_root = Node3D.new()
	_head.add_child(_eyes_root)
	_hair_root = Node3D.new()
	# La calotte est une demi-sphère de rayon 0,345 « unités » : on l'ajuste au crâne (≈ 0,12 x 0,14 x 0,12).
	_hair_root.scale = Vector3(0.355, 0.40, 0.355)
	_head.add_child(_hair_root)


func _bone_attachment(bone_name: String, node_name: String) -> BoneAttachment3D:
	if _skeleton == null or int(_bone_ids.get(bone_name, -1)) < 0:
		return null
	var attachment := BoneAttachment3D.new()
	attachment.name = node_name
	attachment.bone_name = bone_name
	_skeleton.add_child(attachment)
	return attachment


## Associe chaque surface du GLB à son matériau (couleurs changées par apply()).
func _paint_surfaces() -> void:
	for n in _rig_instance.find_children("*", "MeshInstance3D", true, false):
		var mi := n as MeshInstance3D
		if mi == null or mi.mesh == null:
			continue
		for s in mi.mesh.get_surface_count():
			var source := mi.mesh.surface_get_material(s)
			var surface_name := String(source.resource_name) if source != null else ""
			var kind := ""
			for candidate in SURFACE_ORDER:
				if surface_name.begins_with(candidate) and candidate.length() > kind.length():
					kind = candidate
			if kind == "" and s < SURFACE_ORDER.size():
				kind = SURFACE_ORDER[s]
			match kind:
				"Top":
					mi.set_surface_override_material(s, _top_mat)
				"SleeveShort":
					mi.set_surface_override_material(s, _top_mat)
					_sleeve_short_surfaces.append([mi, s])
				"SleeveLong":
					mi.set_surface_override_material(s, _skin_mat)
					_sleeve_long_surfaces.append([mi, s])
				"Pants":
					mi.set_surface_override_material(s, _pants_mat)
				"Shoes":
					mi.set_surface_override_material(s, _shoe_mat)
				_:
					mi.set_surface_override_material(s, _skin_mat)


func _eye_unit() -> float:
	return EYE_UNIT * _eye_scale


## Profondeur (z) de la surface du visage pour un point (x, y) : courbe verticale mesurée
## sur le maillage, arrondie horizontalement.
func _face_z(x: float, y: float) -> float:
	var yy := clampf(y, FACE_YS[0], FACE_YS[FACE_YS.size() - 1])
	var base: float = FACE_ZS[FACE_ZS.size() - 1]
	for i in FACE_YS.size() - 1:
		if yy <= FACE_YS[i + 1]:
			base = lerpf(FACE_ZS[i], FACE_ZS[i + 1], (yy - FACE_YS[i]) / (FACE_YS[i + 1] - FACE_YS[i]))
			break
	var ax := minf(absf(x), FACE_R * 0.95)
	return base - (FACE_R - sqrt(FACE_R * FACE_R - ax * ax))


## Angle d'un élément posé sur la joue à l'abscisse x (il suit la courbure du visage).
func _face_yaw(x: float) -> float:
	return asin(minf(absf(x) / FACE_R, 0.95)) * 0.85 * signf(x)


# --- Parties variables ---------------------------------------------------------

func _build_hair(style: int) -> void:
	_clear(_hair_root)
	# Calotte : demi-sphère inclinée (front plus haut, nuque couverte)
	var cap := SphereMesh.new()
	cap.radius = 0.345
	cap.height = 0.345
	cap.is_hemisphere = true
	cap.radial_segments = 32
	cap.rings = 16
	var cap_node := _add(_hair_root, cap, _hair_mat, Vector3(0, 0.01, 0))
	cap_node.rotation_degrees = Vector3(-25, 0, 0)
	if style != 4 and style != 5 and style != 7: # ni frange pour : bouclé, ras, hérissé
		_add(_hair_root, _sphere(0.12), _hair_mat, Vector3(0, 0.14, 0.27), Vector3(1.2, 0.45, 0.55)) # frange
	match style:
		1: # Mi-long
			_add(_hair_root, _sphere(0.22), _hair_mat, Vector3(0, -0.17, -0.2), Vector3(1.1, 1.3, 0.7))
		2: # Chignon
			_add(_hair_root, _sphere(0.12), _hair_mat, Vector3(0, 0.37, -0.06))
		3: # Couettes
			for i in 2:
				var side := -1.0 if i == 0 else 1.0
				var tail := _add(_hair_root, _capsule(0.075, 0.36), _hair_mat, Vector3(side * 0.33, -0.12, -0.05))
				tail.rotation_degrees = Vector3(0, 0, side * 12.0)
		4: # Bouclé
			var dirs := [
				Vector3(0, 1, -0.2), Vector3(0.7, 0.7, -0.15), Vector3(-0.7, 0.7, -0.15),
				Vector3(0.97, 0.2, -0.1), Vector3(-0.97, 0.2, -0.1),
				Vector3(0.5, 0.45, -0.75), Vector3(-0.5, 0.45, -0.75), Vector3(0, 0.3, -1.0),
			]
			for d in dirs:
				var dir: Vector3 = d
				_add(_hair_root, _sphere(0.10), _hair_mat, dir.normalized() * 0.34 + Vector3(0, 0.01, 0))
		5: # Ras : seulement la calotte, sans frange
			pass
		6: # Coiffé : mèche relevée sur le front
			var quiff := _add(_hair_root, _sphere(0.15), _hair_mat, Vector3(0, 0.26, 0.17), Vector3(1.15, 0.55, 1.3))
			quiff.rotation_degrees = Vector3(-15, 0, 0)
		7: # Hérissé : petits piquants tout autour de la calotte
			var spikes := [
				Vector3(0, 1, 0), Vector3(0.5, 0.85, 0.1), Vector3(-0.5, 0.85, 0.1),
				Vector3(0.9, 0.45, 0.0), Vector3(-0.9, 0.45, 0.0),
				Vector3(0, 0.8, 0.55), Vector3(0.5, 0.7, 0.5), Vector3(-0.5, 0.7, 0.5),
				Vector3(0, 0.8, -0.55), Vector3(0.6, 0.6, -0.5), Vector3(-0.6, 0.6, -0.5),
			]
			for sp in spikes:
				var dir: Vector3 = (sp as Vector3).normalized()
				var cone := CylinderMesh.new()
				cone.top_radius = 0.0
				cone.bottom_radius = 0.075
				cone.height = 0.2
				cone.radial_segments = 12
				var spike := _add(_hair_root, cone, _hair_mat, dir * 0.38 + Vector3(0, 0.01, 0))
				spike.quaternion = Quaternion(Vector3.UP, dir)
		8: # Sur le côté : grosse mèche rabattue vers la gauche
			var sweep := _add(_hair_root, _sphere(0.16), _hair_mat, Vector3(0.12, 0.2, 0.2), Vector3(1.5, 0.6, 0.9))
			sweep.rotation_degrees = Vector3(0, 0, -18)
		9: # Queue de cheval : attachée haut derrière la tête
			var tail := _add(_hair_root, _capsule(0.08, 0.5), _hair_mat, Vector3(0, -0.12, -0.4))
			tail.rotation_degrees = Vector3(15, 0, 0)
			_add(_hair_root, _sphere(0.06), _hair_mat, Vector3(0, 0.11, -0.33))
		10: # Long : tombe dans le dos, avec deux mèches devant les oreilles
			_add(_hair_root, _sphere(0.22), _hair_mat, Vector3(0, -0.38, -0.22), Vector3(1.1, 1.55, 0.6))
			for i in 2:
				var side := -1.0 if i == 0 else 1.0
				_add(_hair_root, _sphere(0.12), _hair_mat, Vector3(side * 0.3, -0.2, -0.05), Vector3(0.5, 1.6, 0.8))


## Moustache, bouc, barbe : de petites ellipsoïdes posées sur le menton / la mâchoire, dans la
## couleur des cheveux. Chaque touffe suit la profondeur et la courbure du visage.
func _build_beard(style: int) -> void:
	_clear(_beard_root)
	if style <= 0:
		return
	var tufts: Array = [] # [x, y, rayon, échelle x, échelle y]
	if style == 1 or style == 3: # moustache (au-dessus de la bouche)
		for side in [-1.0, 1.0]:
			tufts.append([side * 0.017, 1.018, 0.013, 1.5, 0.7])
	if style == 2: # bouc : petit toupet sous la lèvre
		tufts.append([0.0, 0.972, 0.016, 1.1, 1.3])
		tufts.append([0.0, 0.955, 0.013, 1.0, 1.0])
	if style == 3: # barbe : menton, mâchoire et pattes
		tufts.append([0.0, 0.962, 0.024, 1.4, 0.95])
		for side in [-1.0, 1.0]:
			tufts.append([side * 0.03, 0.968, 0.02, 1.2, 1.0])
			tufts.append([side * 0.055, 0.985, 0.02, 1.0, 1.1])
			tufts.append([side * 0.075, 1.0, 0.02, 0.8, 1.3])
			tufts.append([side * 0.088, 1.022, 0.017, 0.7, 1.4])
			tufts.append([side * 0.096, 1.045, 0.014, 0.6, 1.2])
	for t in tufts:
		var x: float = t[0]
		var y: float = t[1]
		var r: float = t[2]
		var tuft := _add(_beard_root, _sphere(r), _hair_mat,
				Vector3(x, y - HEAD_CENTER.y, _face_z(x, y) + 0.003 - HEAD_CENTER.z),
				Vector3(float(t[3]), float(t[4]), 0.55))
		tuft.rotation.y = _face_yaw(x)


func _build_eyes(style: int) -> void:
	_clear(_eyes_root)
	_eye_nodes.clear()
	for i in 2:
		var side := -1.0 if i == 0 else 1.0
		var x := side * EYE_X
		var g := Node3D.new()
		g.position = Vector3(x, EYE_Y - HEAD_CENTER.y, _face_z(x, EYE_Y) - 0.002 - HEAD_CENTER.z)
		g.rotation.y = _face_yaw(x) # tourné pour épouser la rondeur du visage
		g.scale = Vector3.ONE * _eye_unit()
		_eyes_root.add_child(g)
		_eye_nodes.append(g)
		var st := style
		if style == 9: # Clin d'œil : un œil brillant, un œil joyeux
			st = 1 if i == 0 else 2
		match st:
			0: # Ronds
				_add(g, _sphere(0.045), _eye_mat, Vector3.ZERO, Vector3(1.0, 1.3, 0.5))
				_add(g, _sphere(0.014), _white_mat, Vector3(0.014, 0.024, 0.02), Vector3(1.0, 1.0, 0.6))
			1: # Brillants
				_add(g, _sphere(0.058), _eye_mat, Vector3.ZERO, Vector3(1.0, 1.25, 0.5))
				_add(g, _sphere(0.032), _pupil_mat, Vector3(0, -0.004, 0.016), Vector3(1.0, 1.25, 0.5))
				_add(g, _sphere(0.017), _white_mat, Vector3(0.018, 0.028, 0.026), Vector3(1.0, 1.0, 0.6))
				_add(g, _sphere(0.009), _white_mat, Vector3(-0.016, -0.022, 0.026), Vector3(1.0, 1.0, 0.6))
			2: # Joyeux ( ^ ^ )
				_add(g, _arc_mesh(0.05, 0.017, 25.0, 155.0), _eye_mat, Vector3(0, -0.025, 0.012))
			3: # Paisibles ( ‿ ‿ )
				_add(g, _arc_mesh(0.05, 0.017, 205.0, 335.0), _eye_mat, Vector3(0, 0.025, 0.012))
			4: # Grands : très grands yeux de dessin animé
				_add(g, _sphere(0.068), _eye_mat, Vector3.ZERO, Vector3(1.0, 1.18, 0.5))
				_add(g, _sphere(0.041), _pupil_mat, Vector3(0, -0.006, 0.018), Vector3(1.0, 1.18, 0.5))
				_add(g, _sphere(0.022), _white_mat, Vector3(0.02, 0.032, 0.03), Vector3(1.0, 1.0, 0.6))
				_add(g, _sphere(0.011), _white_mat, Vector3(-0.02, -0.03, 0.03), Vector3(1.0, 1.0, 0.6))
			5: # Étoiles
				_add(g, _star_mesh(0.068, 0.03), _eye_mat, Vector3(0, 0, 0.012))
				_add(g, _sphere(0.011), _white_mat, Vector3(0.012, 0.012, 0.02), Vector3(1.0, 1.0, 0.6))
			6: # Cœurs
				_add(g, _heart_mesh(0.062), _eye_mat, Vector3(0, 0, 0.012))
				_add(g, _sphere(0.011), _white_mat, Vector3(-0.02, 0.016, 0.02), Vector3(1.0, 1.0, 0.6))
			7: # Cils
				_add(g, _sphere(0.05), _eye_mat, Vector3.ZERO, Vector3(1.0, 1.25, 0.5))
				_add(g, _sphere(0.027), _pupil_mat, Vector3(0, -0.004, 0.014), Vector3(1.0, 1.25, 0.5))
				_add(g, _sphere(0.014), _white_mat, Vector3(0.014, 0.024, 0.022), Vector3(1.0, 1.0, 0.6))
				_add_bar(g, Vector3(side * 0.042, 0.045, 0.01), Vector3(side * 0.078, 0.06, 0.01), 0.0055, _pupil_mat)
				_add_bar(g, Vector3(side * 0.05, 0.026, 0.01), Vector3(side * 0.088, 0.034, 0.01), 0.0055, _pupil_mat)
				_add_bar(g, Vector3(side * 0.036, 0.058, 0.01), Vector3(side * 0.058, 0.088, 0.01), 0.0055, _pupil_mat)
			_: # 8 : Sommeil (paupières à moitié fermées)
				_add(g, _sector_mesh(0.05, 180.0, 360.0), _eye_mat, Vector3(0, 0.012, 0.012))
				_add(g, _sphere(0.011), _white_mat, Vector3(0.014, -0.014, 0.02), Vector3(1.0, 1.0, 0.6))
				_add_bar(g, Vector3(-0.054, 0.012, 0.014), Vector3(0.054, 0.012, 0.014), 0.006, _pupil_mat)




func _build_brows(style: int) -> void:
	_clear(_brows_root)
	if style >= 5:
		return
	for i in 2:
		var side := -1.0 if i == 0 else 1.0
		var x := side * EYE_X
		var y := EYE_Y + 0.052
		var g := Node3D.new()
		g.position = Vector3(x, y - HEAD_CENTER.y, _face_z(x, y) + 0.003 - HEAD_CENTER.z)
		g.rotation.y = _face_yaw(x)
		g.scale = Vector3.ONE * BROW_UNIT
		_brows_root.add_child(g)
		match style:
			0: # Fins
				_add(g, _arc_mesh(0.14, 0.011, 72.0, 108.0, 8), _brow_mat, Vector3(0, -0.13, 0))
			1: # Épais
				_add(g, _arc_mesh(0.14, 0.024, 70.0, 110.0, 8), _brow_mat, Vector3(0, -0.13, 0))
			2: # Arqués
				_add(g, _arc_mesh(0.07, 0.012, 42.0, 138.0, 10), _brow_mat, Vector3(0, -0.047, 0))
			3: # Doux : bout intérieur relevé
				_add_bar(g, Vector3(-side * 0.04, 0.014, 0), Vector3(side * 0.04, -0.012, 0), 0.0065, _brow_mat)
			_: # 4 : Vifs : bout intérieur abaissé
				_add_bar(g, Vector3(-side * 0.04, -0.012, 0), Vector3(side * 0.04, 0.014, 0), 0.0065, _brow_mat)




func _build_mouth(style: int) -> void:
	_clear(_mouth_root)
	var g := Node3D.new()
	g.position = Vector3(0, MOUTH_Y - HEAD_CENTER.y, _face_z(0.0, MOUTH_Y) + 0.002 - HEAD_CENTER.z)
	g.scale = Vector3.ONE * MOUTH_UNIT
	_mouth_root.add_child(g)
	match style:
		0: # Sourire
			_add(g, _arc_mesh(0.045, 0.012, 215.0, 325.0), _dark_mat)
		1: # Rieur (bouche ouverte)
			_add(g, _sector_mesh(0.052, 180.0, 360.0), _dark_mat, Vector3(0, 0.012, 0))
			_add(g, _sphere(0.022), _tongue_mat, Vector3(0, -0.032, 0.002), Vector3(1.4, 0.75, 0.1))
		2: # Petit « o »
			_add(g, _sphere(0.017), _dark_mat, Vector3(0, -0.018, 0), Vector3(1.0, 1.25, 0.1))
		3: # Neutre
			_add(g, _arc_mesh(0.1, 0.012, 252.0, 288.0, 6), _dark_mat, Vector3(0, 0.085, 0))
		4: # Chat « :3 »
			_add(g, _arc_mesh(0.022, 0.011, 185.0, 355.0, 10), _dark_mat, Vector3(-0.021, 0.0, 0))
			_add(g, _arc_mesh(0.022, 0.011, 185.0, 355.0, 10), _dark_mat, Vector3(0.021, 0.0, 0))
		5: # Taquin (langue tirée)
			_add(g, _arc_mesh(0.045, 0.012, 215.0, 325.0), _dark_mat)
			_add(g, _sphere(0.021), _tongue_mat, Vector3(0.012, -0.05, 0.004), Vector3(1.0, 1.3, 0.12))
		_: # 6 : Triste
			_add(g, _arc_mesh(0.045, 0.012, 35.0, 145.0), _dark_mat, Vector3(0, -0.068, 0))




func _build_cheeks(style: int) -> void:
	_clear(_cheeks_root)
	for i in 2:
		var side := -1.0 if i == 0 else 1.0
		match style:
			0, 1: # Rondes / Larges
				var big := style == 1
				var x := side * CHEEK_X
				var c := _add(_cheeks_root, _sphere(0.027 if big else 0.022), _cheek_mat,
					Vector3(x, CHEEK_Y - HEAD_CENTER.y, _face_z(x, CHEEK_Y) - 0.003 - HEAD_CENTER.z),
					Vector3(1.45 if big else 1.2, 0.85, 0.3))
				c.rotation.y = _face_yaw(x)
			2: # Rousseurs
				for p in [Vector2(0.035, -0.035), Vector2(0.050, -0.030), Vector2(0.045, -0.052), Vector2(0.060, -0.047), Vector2(0.025, -0.047), Vector2(0.055, -0.065)]:
					var x: float = side * (0.03 + p.x * 0.9)
					var y: float = 1.03 + p.y * 0.6
					var f := _add(_cheeks_root, _sphere(0.006), _freckle_mat,
						Vector3(x, y - HEAD_CENTER.y, _face_z(x, y) + 0.001 - HEAD_CENTER.z),
						Vector3(1.0, 1.0, 0.3))
					f.rotation.y = _face_yaw(x)


func _build_glasses(style: int) -> void:
	_clear(_glasses_root)
	if style == 0:
		return
	var yy := EYE_Y - HEAD_CENTER.y
	var zf := _face_z(EYE_X, EYE_Y) + 0.012 - HEAD_CENTER.z
	for i in 2:
		var side := -1.0 if i == 0 else 1.0
		var lens := Node3D.new()
		lens.position = Vector3(side * EYE_X, yy, zf)
		lens.rotation.y = _face_yaw(side * EYE_X) * 0.8
		lens.scale = Vector3.ONE * 0.5 # formes dessinées en unités de conception
		_glasses_root.add_child(lens)
		match style:
			1, 3: # Rondes / Soleil
				var ring := TorusMesh.new()
				ring.inner_radius = 0.056
				ring.outer_radius = 0.068
				ring.rings = 32
				ring.ring_segments = 8
				var rn := _add(lens, ring, _frame_mat)
				rn.rotation_degrees = Vector3(90, 0, 0)
				var disc := CylinderMesh.new()
				disc.top_radius = 0.062
				disc.bottom_radius = 0.062
				disc.height = 0.003
				disc.radial_segments = 32
				disc.rings = 1
				var dn := _add(lens, disc, _lens_dark_mat if style == 3 else _lens_clear_mat)
				dn.rotation_degrees = Vector3(90, 0, 0)
			2: # Carrées (coins arrondis)
				var hw := 0.06
				var hh := 0.048
				var pts := [Vector3(-hw, hh, 0), Vector3(hw, hh, 0), Vector3(hw, -hh, 0), Vector3(-hw, -hh, 0)]
				for k in 4:
					_add_bar(lens, pts[k], pts[(k + 1) % 4], 0.0065, _frame_mat)
					_add(lens, _sphere(0.0065), _frame_mat, pts[k])
				var box := BoxMesh.new()
				box.size = Vector3(hw * 2.0, hh * 2.0, 0.003)
				_add(lens, box, _lens_clear_mat)
			_: # 4 : Cœurs (verres teintés)
				_add(lens, _heart_mesh(0.075), _lens_tint_mat, Vector3(0, 0.004, 0))
	# Pont et branches (coordonnées en mètres)
	_add_bar(_glasses_root, Vector3(-0.022, yy + 0.008, zf), Vector3(0.022, yy + 0.008, zf), 0.003, _frame_mat)
	for i in 2:
		var side := -1.0 if i == 0 else 1.0
		_add_bar(_glasses_root, Vector3(side * (EYE_X + 0.034), yy + 0.004, zf - 0.006), Vector3(side * 0.112, yy + 0.0, -0.01), 0.003, _frame_mat)


func _apply_nose(style: int) -> void:
	match style:
		0:
			_nose_pivot.scale = Vector3(0.75, 0.75, 0.75)
		2:
			_nose_pivot.scale = Vector3(1.25, 1.25, 1.4)
		3:
			_nose_pivot.scale = Vector3(1.5, 1.25, 1.1)
		_:
			_nose_pivot.scale = Vector3.ONE


func _apply_top(style: int) -> void:
	style = clampi(style, 0, 2)
	# T-shirt : manches courtes ; pull : manches longues ; débardeur : bras nus.
	# Les manches sont de la couleur du haut, ou de la peau quand elles « n'existent pas ».
	for entry in _sleeve_short_surfaces:
		var mi := entry[0] as MeshInstance3D
		if is_instance_valid(mi):
			mi.set_surface_override_material(int(entry[1]), _skin_mat if style == 2 else _top_mat)
	for entry in _sleeve_long_surfaces:
		var mi := entry[0] as MeshInstance3D
		if is_instance_valid(mi):
			mi.set_surface_override_material(int(entry[1]), _top_mat if style == 1 else _skin_mat)


# --- Utilitaires ---------------------------------------------------------------

func _clear(node: Node) -> void:
	for c in node.get_children():
		node.remove_child(c)
		c.queue_free()


func _new_mat(c: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = 0.9
	return m


func _sphere(r: float) -> SphereMesh:
	var s := SphereMesh.new()
	s.radius = r
	s.height = r * 2.0
	s.radial_segments = 32
	s.rings = 16
	return s


func _capsule(r: float, h: float) -> CapsuleMesh:
	var c := CapsuleMesh.new()
	c.radius = r
	c.height = h
	c.radial_segments = 24
	c.rings = 8
	return c


func _add(parent: Node3D, mesh: Mesh, mat: Material, pos: Vector3 = Vector3.ZERO, scl: Vector3 = Vector3.ONE) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = pos
	mi.scale = scl
	parent.add_child(mi)
	return mi


## Ruban plat en arc de cercle (yeux joyeux, bouche). Angles en degrés, 0° = droite.
func _arc_mesh(radius: float, width: float, a0_deg: float, a1_deg: float, segs: int = 12) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_normal(Vector3(0, 0, 1))
	var inner := radius - width * 0.5
	var outer := radius + width * 0.5
	for i in segs:
		var aa := deg_to_rad(lerpf(a0_deg, a1_deg, float(i) / segs))
		var ab := deg_to_rad(lerpf(a0_deg, a1_deg, float(i + 1) / segs))
		var p0 := Vector3(cos(aa) * inner, sin(aa) * inner, 0.0)
		var p1 := Vector3(cos(aa) * outer, sin(aa) * outer, 0.0)
		var p2 := Vector3(cos(ab) * outer, sin(ab) * outer, 0.0)
		var p3 := Vector3(cos(ab) * inner, sin(ab) * inner, 0.0)
		st.add_vertex(p0)
		st.add_vertex(p1)
		st.add_vertex(p2)
		st.add_vertex(p0)
		st.add_vertex(p2)
		st.add_vertex(p3)
	return st.commit()


## Matériau de verre (transparent, visible des deux côtés).
func _lens_material(c: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.roughness = 0.2
	return m


## Barre arrondie entre deux points (monture, cils, sourcils).
func _add_bar(parent: Node3D, a: Vector3, b: Vector3, r: float, mat: Material) -> MeshInstance3D:
	var dir := b - a
	var length := dir.length()
	var cap := CapsuleMesh.new()
	cap.radius = r
	cap.height = length + 2.0 * r
	cap.radial_segments = 8
	cap.rings = 2
	var mi := _add(parent, cap, mat, (a + b) * 0.5)
	if length > 0.0001:
		mi.basis = Basis(Quaternion(Vector3.UP, dir / length))
	return mi


## Secteur plein (demi-disque de bouche ou d'œil). Angles en degrés, 0° = droite.
func _sector_mesh(radius: float, a0_deg: float, a1_deg: float, segs: int = 16) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_normal(Vector3(0, 0, 1))
	for i in segs:
		var aa := deg_to_rad(lerpf(a0_deg, a1_deg, float(i) / segs))
		var ab := deg_to_rad(lerpf(a0_deg, a1_deg, float(i + 1) / segs))
		st.add_vertex(Vector3.ZERO)
		st.add_vertex(Vector3(cos(aa) * radius, sin(aa) * radius, 0.0))
		st.add_vertex(Vector3(cos(ab) * radius, sin(ab) * radius, 0.0))
	return st.commit()


## Étoile à 5 branches pleine, pointe vers le haut.
func _star_mesh(r_out: float, r_in: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_normal(Vector3(0, 0, 1))
	for i in 10:
		var ra := r_out if i % 2 == 0 else r_in
		var rb := r_in if i % 2 == 0 else r_out
		var aa := deg_to_rad(90.0 + i * 36.0)
		var ab := deg_to_rad(90.0 + (i + 1) * 36.0)
		st.add_vertex(Vector3.ZERO)
		st.add_vertex(Vector3(cos(aa) * ra, sin(aa) * ra, 0.0))
		st.add_vertex(Vector3(cos(ab) * rb, sin(ab) * rb, 0.0))
	return st.commit()


## Cœur plein ; `size` ≈ demi-largeur.
func _heart_mesh(size: float, segs: int = 28) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_normal(Vector3(0, 0, 1))
	var k := size / 16.0
	var center := Vector3(0, 2.0 * k, 0)
	for i in segs:
		var ta := TAU * float(i) / segs
		var tb := TAU * float(i + 1) / segs
		st.add_vertex(center)
		st.add_vertex(_heart_point(tb, k))
		st.add_vertex(_heart_point(ta, k))
	return st.commit()


func _heart_point(t: float, k: float) -> Vector3:
	var x := 16.0 * pow(sin(t), 3.0)
	var y := 13.0 * cos(t) - 5.0 * cos(2.0 * t) - 2.0 * cos(3.0 * t) - cos(4.0 * t)
	return Vector3(x * k, y * k, 0.0)
