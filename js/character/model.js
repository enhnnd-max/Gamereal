// Personnage (port de character_model.gd) : maillage skinné player_rigged.glb coloré par surface,
// visage et cheveux construits en code et accrochés à l'os de la tête. Il regarde vers +Z,
// les pieds à y = 0, taille 1,2 m. Appeler update(delta) à chaque image.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { COLORS, sanitize } from './options.js';
import { add, addBar, sphere, capsule, disc, cone, box, torus, arc, sector, star, heart, dome, domeBase } from './meshes.js';

const FULL_SPEED = 1.5; // vitesse de marche (m/s) quand walkAmount vaut 1 (même valeur que WALK_SPEED dans screens/game.js)
const TAU = Math.PI * 2;
const LEG_LEN = 0.571; // cuisse + jambe, en unités du modèle
const ASIN_SOFT = Math.asin(0.7); // onde de cuisse presque triangulaire (vitesse régulière → le pied ne glisse pas sur le sol)
const MODEL_URL = 'assets/models/player_rigged.glb';
const ARM_DOWN = 1.30; // bras baissés depuis la pose en T (rad)
const HEAD_Y = 1.065;
const EYE_Y = 1.07;
const EYE_X = 0.05;
const MOUTH_Y = 1.0;
const NOSE_Y = 1.03;
const CHEEK_Y = 1.02;
const CHEEK_X = 0.07;
const EYE_UNIT = 0.5;
const BROW_UNIT = 0.6;
const MOUTH_UNIT = 0.6;
const FACE_R = 0.095;
const FACE_YS = [0.94, 0.96, 0.98, 1.0, 1.02, 1.04, 1.06, 1.08, 1.10, 1.12, 1.14, 1.16, 1.18];
const FACE_ZS = [0.060, 0.079, 0.088, 0.095, 0.098, 0.099, 0.100, 0.098, 0.100, 0.099, 0.094, 0.085, 0.062];
const EYE_SCALES = [0.85, 1.0, 1.2];
const TOOL_GRIP = [0.0, -0.018, 0.035];
const TOOL_REST_TILT = -75;
const BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];

// Poses d'un coup d'outil. Bras : [x, écart, coude] — x < 0 = bras vers l'avant (≈ -3 = tendu en l'air),
// écart > 0 = loin du corps (< 0 = vers le centre, mains jointes), coude < 0 = avant-bras plié vers l'avant.
// tool = angle de l'outil dans le plan vertical (0 = tête vers le bas, -1,57 = tête vers l'avant, -3,14 = tête en haut).
// lean = buste penché en avant, twist = rotation des épaules, crouch = genoux fléchis, step = pas d'écart des jambes.
const pose = (o) => ({ r: [0, 0, 0], l: [0, 0, 0], tool: -2.7, lean: 0, twist: 0, crouch: 0, step: 0, ...o });
const both = (x, out, bend) => ({ r: [x, out, bend], l: [x, out, bend] });
export const SWINGS = {
  axe: {
    windT: 0.3, hitT: 0.1,
    wind: pose({ ...both(-2.75, -0.55, -0.75), tool: -3.6, lean: -0.16, twist: 0.4, crouch: 0.05 }),
    hit: pose({ ...both(-1.15, -0.55, -0.35), tool: -1.4, lean: 0.34, twist: -0.32, crouch: 0.35, step: 0.18 }),
  },
  pickaxe: {
    windT: 0.34, hitT: 0.11,
    wind: pose({ ...both(-2.9, -0.55, -0.6), tool: -3.5, lean: -0.2, twist: 0.3, crouch: 0.05 }),
    hit: pose({ ...both(-0.95, -0.55, -0.25), tool: -1.0, lean: 0.42, twist: -0.25, crouch: 0.45, step: 0.2 }),
  },
  shovel: {
    windT: 0.28, hitT: 0.12,
    wind: pose({ ...both(-0.95, -0.5, -0.45), tool: -2.2, lean: 0.04, twist: 0.1, crouch: 0.12 }),
    hit: pose({ ...both(-0.7, -0.5, -0.25), tool: -0.35, lean: 0.4, twist: -0.1, crouch: 0.6, step: 0.12 }),
  },
  scythe: {
    windT: 0.22, hitT: 0.22,
    wind: pose({ ...both(-0.9, -0.45, -0.45), tool: -0.7, lean: 0.12, twist: 0.95, crouch: 0.2, step: 0.12 }),
    hit: pose({ ...both(-0.9, -0.45, -0.45), tool: -0.7, lean: 0.16, twist: -0.95, crouch: 0.25, step: 0.12 }),
  },
  grass_seed: {
    windT: 0.22, hitT: 0.16,
    wind: pose({ r: [0.5, 0.35, -0.55], l: [-0.3, 0.2, -0.3], tool: -0.3, lean: -0.05, twist: 0.3, crouch: 0.1 }),
    hit: pose({ r: [-1.45, 0.2, -0.3], l: [0.35, 0.3, -0.2], tool: -0.2, lean: 0.2, twist: -0.3, crouch: 0.2, step: 0.1 }),
  },
};
/** Cloche périodique centrée sur c (phase u dans [0, 1[), de largeur w : sert à dessiner le genou et le pied pendant un pas. */
const bump = (u, c, w) => {
  const d = Math.abs(u - c);
  const e = Math.min(d, 1 - d);
  return Math.exp(-((e / w) ** 2));
};
const mixArr = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const mixPose = (a, b, k) => ({
  r: mixArr(a.r, b.r, k), l: mixArr(a.l, b.l, k), tool: a.tool + (b.tool - a.tool) * k, lean: a.lean + (b.lean - a.lean) * k,
  twist: a.twist + (b.twist - a.twist) * k, crouch: a.crouch + (b.crouch - a.crouch) * k, step: a.step + (b.step - a.step) * k,
});

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const quat = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis, a);
const { lerp, clamp, degToRad: rad } = THREE.MathUtils;
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const sineInOut = (k) => -(Math.cos(Math.PI * k) - 1) / 2;
const sineOut = (k) => Math.sin((k * Math.PI) / 2);
const quadOut = (k) => 1 - (1 - k) * (1 - k);
const quadIn = (k) => k * k;
const backOut = (k) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;
function bounceOut(k) {
  const n = 7.5625; const d = 2.75;
  if (k < 1 / d) return n * k * k;
  if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75;
  if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375;
  return n * (k -= 2.625 / d) * k + 0.984375;
}

/** Suite d'étapes jouées l'une après l'autre : { d: durée, ease, set(k), end() }. */
function sequence(steps) {
  let i = 0;
  let t = 0;
  return (delta) => {
    t += delta;
    while (i < steps.length) {
      const s = steps[i];
      const d = s.d || 0;
      const k = d ? Math.min(1, t / d) : 1;
      s.set?.((s.ease || ((x) => x))(k));
      if (t < d) return false;
      t -= d;
      s.end?.();
      i++;
    }
    return true;
  };
}

let rigPromise = null;
/** Charge le modèle une seule fois (à appeler avant de créer un CharacterModel). */
export function loadCharacterAssets() {
  rigPromise ||= new GLTFLoader().loadAsync(MODEL_URL).then((g) => { rig = g.scene; }, (e) => { rigPromise = null; throw e; });
  return rigPromise;
}
let rig = null;

const material = (color = '#ffffff', extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, ...extra });
const lens = (color, opacity) => material(color, { transparent: true, opacity, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false });
const group = (parent, pos = [0, 0, 0]) => {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.rotation.order = 'YXZ';
  parent.add(g);
  return g;
};

/** Profondeur (z) de la surface du visage au point (x, y). */
function faceZ(x, y) {
  const yy = clamp(y, FACE_YS[0], FACE_YS[FACE_YS.length - 1]);
  let base = FACE_ZS[FACE_ZS.length - 1];
  for (let i = 0; i < FACE_YS.length - 1; i++) {
    if (yy <= FACE_YS[i + 1]) {
      base = lerp(FACE_ZS[i], FACE_ZS[i + 1], (yy - FACE_YS[i]) / (FACE_YS[i + 1] - FACE_YS[i]));
      break;
    }
  }
  const ax = Math.min(Math.abs(x), FACE_R * 0.95);
  return base - (FACE_R - Math.sqrt(FACE_R * FACE_R - ax * ax));
}
const faceYaw = (x) => Math.asin(Math.min(Math.abs(x) / FACE_R, 0.95)) * 0.85 * Math.sign(x);
/** Position relative au centre de la tête d'un élément posé sur le visage. */
const onFace = (x, y, depth) => [x, y - HEAD_Y, faceZ(x, y) + depth];

export class CharacterModel extends THREE.Group {
  constructor(appearance) {
    super();
    if (!rig) throw new Error('Appeler loadCharacterAssets() avant de créer un personnage.');
    this.walkAmount = 0; // 0 = immobile, 1 = pleine vitesse
    this.onPickupFinished = null;
    this.onSwingHit = null;
    this.onSwingFinished = null;
    /** Fabrique d'un outil 3D : (toolId) => Object3D (branchée à l'étape 7). */
    this.toolBuilder = null;
    this._time = 0;
    this._breath = 0;
    this._blinkIn = 2.5;
    this._blinkT = -1;
    this._walkT = 0;
    this._bounce = null;
    this._pickup = null;
    this._pickupPose = 0;
    this._swing = null;
    this._swingPose = 0;
    this._swingParams = null;
    this._bounceY = 0;
    this._holdK = 0; // 0 = mains libres, 1 = outil tenu
    this._basePose = null;
    this._toolId = '';
    this._tool = null;
    this._extra = []; // petites animations indépendantes
    this._eyeNodes = [];
    this._eyeScale = 1;
    this._build();
    this.apply(appearance);
    this._animateLimbs(0);
    this._head.position.copy(this._headOffset);
  }

  // --- Construction (une seule fois) -------------------------------------

  _build() {
    const double = { side: THREE.DoubleSide };
    this.mats = {
      skin: material(), hair: material(), eye: material('#ffffff', double), top: material(), topShadow: material(),
      pants: material('#6F5B4B'), shoes: material('#8B6B52'), dark: material('#6B3B3B', double),
      pupil: material('#1E1616'), white: material('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.7 }),
      cheek: material(), brow: material('#ffffff', double), tongue: material('#F08A9B', double),
      freckle: material(), frame: material('#ffffff', { roughness: 0.4, side: THREE.DoubleSide }),
      lensClear: lens('#ffffff', 0.14), lensDark: lens('#14141f', 0.72), lensTint: lens('#ffffff', 0.55),
    };

    const body = this._body = group(this);
    // Pilotes d'animation : stockent des angles, recopiés ensuite sur les os.
    this._upper = new THREE.Object3D();
    this._legL = new THREE.Object3D(); this._legR = new THREE.Object3D();
    this._footL = new THREE.Object3D(); this._footR = new THREE.Object3D();
    this._armL = new THREE.Object3D(); this._armR = new THREE.Object3D();

    const instance = cloneRig(rig);
    body.add(instance);
    instance.updateMatrixWorld(true);

    this._sleeveShort = [];
    this._sleeveLong = [];
    const paint = { Top: 'top', SleeveShort: 'top', SleeveLong: 'skin', Pants: 'pants', Shoes: 'shoes', Skin: 'skin' };
    instance.traverse((o) => {
      if (!o.isMesh) return;
      const kind = o.material.name;
      o.material = this.mats[paint[kind] || 'skin'];
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false; // la boîte englobante ne suit pas les os
      if (kind === 'SleeveShort') this._sleeveShort.push(o);
      if (kind === 'SleeveLong') this._sleeveLong.push(o);
    });

    this._bones = {};
    for (const name of BONES) {
      const bone = instance.getObjectByName(name);
      if (bone) this._bones[name] = bone;
    }
    // Position de repos des os dans le repère du personnage.
    const toLocal = instance.matrixWorld.clone().invert();
    const restPos = (name) => new THREE.Vector3().setFromMatrixPosition(this._bones[name].matrixWorld).applyMatrix4(toLocal);
    this._lateral = { Left: Math.sign(restPos('LeftArm').x) || 1, Right: Math.sign(restPos('RightArm').x) || -1 };
    this._legRest = { Left: this._bones.LeftUpLeg.position.clone(), Right: this._bones.RightUpLeg.position.clone() };

    this._headOffset = new THREE.Vector3(0, HEAD_Y, 0).sub(restPos('Head'));
    this._head = group(this._bones.Head);

    // Paume : repère « Y haut, Z devant » quand le bras pend.
    this._grip = group(this._bones.RightHand, [0.045 * this._lateral.Right, 0, 0]);
    this._grip.quaternion.setFromAxisAngle(AXIS_Z, this._lateral.Right * ARM_DOWN);

    this._nose = group(this._head, [0, NOSE_Y - HEAD_Y, faceZ(0, NOSE_Y) + 0.004]);
    add(this._nose, sphere(0.016), this.mats.skin, [0, 0, 0], [1, 0.9, 0.95]);
    this._cheeks = group(this._head);
    this._mouth = group(this._head);
    this._brows = group(this._head);
    this._glasses = group(this._head);
    this._beard = group(this._head);
    this._eyes = group(this._head);
    this._hair = group(this._head);
    this._hair.scale.set(0.355, 0.40, 0.355);
  }

  // --- Apparence ----------------------------------------------------------

  apply(appearance) {
    const a = sanitize(appearance);
    const m = this.mats;
    const color = (key) => new THREE.Color(COLORS[key][a[key]]);
    // Les mélanges se font en sRGB, comme dans Godot.
    const mix = (hexA, hexB, k) => {
      const ca = new THREE.Color(hexA).convertLinearToSRGB();
      return ca.lerp(new THREE.Color(hexB).convertLinearToSRGB(), k).convertSRGBToLinear();
    };
    const skin = COLORS.skin[a.skin];
    const hair = COLORS.hair_color[a.hair_color];
    m.skin.color.set(skin);
    m.cheek.color.copy(mix(skin, COLORS.blush_color[a.blush_color], 0.45));
    m.freckle.color.copy(mix(skin, '#000000', 0.32));
    m.hair.color.set(hair);
    m.hair.roughness = 0.72; // un léger reflet pour éviter l'aspect plastique
    m.hair.metalness = 0;
    m.brow.color.copy(mix(hair, '#000000', 0.25));
    m.eye.color.copy(color('eye_color'));
    const topColor = color('top_color');
    m.top.color.copy(topColor);
    m.top.roughness = a.top_style === 1 ? 1 : 0.86; // le pull est plus mat qu'un t-shirt
    m.topShadow.color.copy(topColor).offsetHSL(0, -0.02, -0.10);
    m.topShadow.roughness = 1;
    m.frame.color.copy(color('glasses_color'));
    m.lensTint.color.copy(color('glasses_color'));
    this._eyeScale = EYE_SCALES[a.eye_size];
    this._buildHair(a.hair_style);
    this._buildEyes(a.eye_style);
    this._buildBrows(a.brow_style);
    this._buildMouth(a.mouth_style);
    this._buildCheeks(a.cheek_style);
    this._buildGlasses(a.glasses_style);
    this._buildBeard(a.beard_style);
    this._nose.scale.set(...([[0.75, 0.75, 0.75], [1, 1, 1], [1.25, 1.25, 1.4], [1.5, 1.25, 1.1]][a.nose_style]));
    // T-shirt : manches courtes ; pull : manches longues avec une teinte d'ombre ; débardeur : bras nus.
    for (const s of this._sleeveShort) s.material = a.top_style === 2 ? m.skin : m.top;
    for (const s of this._sleeveLong) s.material = a.top_style === 1 ? m.topShadow : m.skin;
  }

  _buildHair(style) {
    const root = this._hair;
    const m = this.mats.hair;
    root.clear();
    // Un peu reculée et agrandie vers l'arrière, sinon le haut du crâne traverse les cheveux.
    const cap = group(root, [0, 0.02, -0.025]);
    cap.rotation.x = rad(-25);
    cap.scale.set(1.03, 1.07, 1.07);
    add(cap, dome(0.345), m);
    add(cap, domeBase(0.345), m);
    if (![4, 5, 7].includes(style)) add(root, sphere(0.12), m, [0, 0.14, 0.27], [1.2, 0.45, 0.55]); // frange
    switch (style) {
      case 1: add(root, sphere(0.22), m, [0, -0.17, -0.2], [1.1, 1.3, 0.7]); break;
      case 2: add(root, sphere(0.12), m, [0, 0.37, -0.06]); break;
      case 3:
        for (const side of [-1, 1]) add(root, capsule(0.075, 0.36), m, [side * 0.33, -0.12, -0.05]).rotation.z = rad(side * 12);
        break;
      case 4:
        for (const d of [[0, 1, -0.2], [0.7, 0.7, -0.15], [-0.7, 0.7, -0.15], [0.97, 0.2, -0.1], [-0.97, 0.2, -0.1],
          [0.5, 0.45, -0.75], [-0.5, 0.45, -0.75], [0, 0.3, -1]]) {
          const p = new THREE.Vector3(...d).normalize().multiplyScalar(0.34);
          add(root, sphere(0.10), m, [p.x, p.y + 0.01, p.z]);
        }
        break;
      case 6:
        add(root, sphere(0.15), m, [0, 0.26, 0.17], [1.15, 0.55, 1.3]).rotation.x = rad(-15);
        add(root, capsule(0.055, 0.28), m, [-0.29, -0.08, 0.01]).rotation.z = rad(-10);
        break;
      case 7:
        for (const d of [[0, 1, 0], [0.5, 0.85, 0.1], [-0.5, 0.85, 0.1], [0.9, 0.45, 0], [-0.9, 0.45, 0],
          [0, 0.8, 0.55], [0.5, 0.7, 0.5], [-0.5, 0.7, 0.5], [0, 0.8, -0.55], [0.6, 0.6, -0.5], [-0.6, 0.6, -0.5]]) {
          const dir = new THREE.Vector3(...d).normalize();
          add(root, cone(0.075, 0.2), m, [dir.x * 0.38, dir.y * 0.38 + 0.01, dir.z * 0.38]).quaternion.setFromUnitVectors(AXIS_Y, dir);
        }
        break;
      case 8:
        add(root, sphere(0.16), m, [0.12, 0.2, 0.2], [1.5, 0.6, 0.9]).rotation.z = rad(-18);
        add(root, capsule(0.06, 0.3), m, [0.29, -0.08, 0.02]).rotation.z = rad(12);
        break;
      case 9:
        add(root, capsule(0.08, 0.5), m, [0, -0.12, -0.4]).rotation.x = rad(15);
        add(root, sphere(0.06), m, [0, 0.11, -0.33]);
        break;
      case 10:
        add(root, sphere(0.22), m, [0, -0.38, -0.22], [1.1, 1.55, 0.6]);
        for (const side of [-1, 1]) add(root, sphere(0.12), m, [side * 0.3, -0.2, -0.05], [0.5, 1.6, 0.8]);
        break;
      default: break;
    }
  }

  _buildBeard(style) {
    this._beard.clear();
    if (style <= 0) return;
    const tufts = []; // [x, y, rayon, échelle x, échelle y]
    if (style === 1 || style === 3) for (const s of [-1, 1]) tufts.push([s * 0.017, 1.018, 0.013, 1.5, 0.7]);
    if (style === 2) tufts.push([0, 0.972, 0.016, 1.1, 1.3], [0, 0.955, 0.013, 1, 1]);
    if (style === 3) {
      tufts.push([0, 0.962, 0.024, 1.4, 0.95]);
      for (const s of [-1, 1]) {
        tufts.push([s * 0.03, 0.968, 0.02, 1.2, 1], [s * 0.055, 0.985, 0.02, 1, 1.1], [s * 0.075, 1.0, 0.02, 0.8, 1.3],
          [s * 0.088, 1.022, 0.017, 0.7, 1.4], [s * 0.096, 1.045, 0.014, 0.6, 1.2]);
      }
    }
    for (const [x, y, r, sx, sy] of tufts) {
      add(this._beard, sphere(r), this.mats.hair, onFace(x, y, 0.003), [sx, sy, 0.55]).rotation.y = faceYaw(x);
    }
  }

  _eyeUnit() { return EYE_UNIT * this._eyeScale; }

  _buildEyes(style) {
    const { eye, white, pupil } = this.mats;
    this._eyes.clear();
    this._eyeNodes = [];
    const glint = (g, r, pos) => add(g, sphere(r), white, pos, [1, 1, 0.6]);
    [-1, 1].forEach((side, i) => {
      const x = side * EYE_X;
      const g = group(this._eyes, onFace(x, EYE_Y, -0.002));
      g.rotation.y = faceYaw(x);
      g.scale.setScalar(this._eyeUnit());
      this._eyeNodes.push(g);
      const st = style === 9 ? (i === 0 ? 1 : 2) : style; // clin d'œil
      switch (st) {
        case 0:
          add(g, sphere(0.045), eye, [0, 0, 0], [1, 1.3, 0.5]);
          glint(g, 0.014, [0.014, 0.024, 0.02]);
          break;
        case 1:
          add(g, sphere(0.058), eye, [0, 0, 0], [1, 1.25, 0.5]);
          add(g, sphere(0.032), pupil, [0, -0.004, 0.016], [1, 1.25, 0.5]);
          glint(g, 0.017, [0.018, 0.028, 0.026]);
          glint(g, 0.009, [-0.016, -0.022, 0.026]);
          break;
        case 2: add(g, arc(0.05, 0.017, 25, 155), eye, [0, -0.025, 0.012]); break;
        case 3: add(g, arc(0.05, 0.017, 205, 335), eye, [0, 0.025, 0.012]); break;
        case 4:
          add(g, sphere(0.068), eye, [0, 0, 0], [1, 1.18, 0.5]);
          add(g, sphere(0.041), pupil, [0, -0.006, 0.018], [1, 1.18, 0.5]);
          glint(g, 0.022, [0.02, 0.032, 0.03]);
          glint(g, 0.011, [-0.02, -0.03, 0.03]);
          break;
        case 5:
          add(g, star(0.068, 0.03), eye, [0, 0, 0.012]);
          glint(g, 0.011, [0.012, 0.012, 0.02]);
          break;
        case 6:
          add(g, heart(0.062), eye, [0, 0, 0.012]);
          glint(g, 0.011, [-0.02, 0.016, 0.02]);
          break;
        case 7:
          add(g, sphere(0.05), eye, [0, 0, 0], [1, 1.25, 0.5]);
          add(g, sphere(0.027), pupil, [0, -0.004, 0.014], [1, 1.25, 0.5]);
          glint(g, 0.014, [0.014, 0.024, 0.022]);
          addBar(g, [side * 0.042, 0.045, 0.01], [side * 0.078, 0.06, 0.01], 0.0055, pupil);
          addBar(g, [side * 0.05, 0.026, 0.01], [side * 0.088, 0.034, 0.01], 0.0055, pupil);
          addBar(g, [side * 0.036, 0.058, 0.01], [side * 0.058, 0.088, 0.01], 0.0055, pupil);
          break;
        default:
          add(g, sector(0.05, 180, 360), eye, [0, 0.012, 0.012]);
          glint(g, 0.011, [0.014, -0.014, 0.02]);
          addBar(g, [-0.054, 0.012, 0.014], [0.054, 0.012, 0.014], 0.006, pupil);
      }
    });
  }

  _buildBrows(style) {
    this._brows.clear();
    if (style >= 5) return;
    const m = this.mats.brow;
    for (const side of [-1, 1]) {
      const x = side * EYE_X;
      const g = group(this._brows, onFace(x, EYE_Y + 0.052, 0.003));
      g.rotation.y = faceYaw(x);
      g.scale.setScalar(BROW_UNIT);
      if (style === 0) add(g, arc(0.14, 0.011, 72, 108, 8), m, [0, -0.13, 0]);
      else if (style === 1) add(g, arc(0.14, 0.024, 70, 110, 8), m, [0, -0.13, 0]);
      else if (style === 2) add(g, arc(0.07, 0.012, 42, 138, 10), m, [0, -0.047, 0]);
      else if (style === 3) addBar(g, [-side * 0.04, 0.014, 0], [side * 0.04, -0.012, 0], 0.0065, m);
      else addBar(g, [-side * 0.04, -0.012, 0], [side * 0.04, 0.014, 0], 0.0065, m);
    }
  }

  _buildMouth(style) {
    const { dark, tongue } = this.mats;
    this._mouth.clear();
    const g = group(this._mouth, [0, MOUTH_Y - HEAD_Y, faceZ(0, MOUTH_Y) + 0.002]);
    g.scale.setScalar(MOUTH_UNIT);
    switch (style) {
      case 0: add(g, arc(0.045, 0.012, 215, 325), dark); break;
      case 1:
        add(g, sector(0.052, 180, 360), dark, [0, 0.012, 0]);
        add(g, sphere(0.022), tongue, [0, -0.032, 0.002], [1.4, 0.75, 0.1]);
        break;
      case 2: add(g, sphere(0.017), dark, [0, -0.018, 0], [1, 1.25, 0.1]); break;
      case 3: add(g, arc(0.1, 0.012, 252, 288, 6), dark, [0, 0.085, 0]); break;
      case 4:
        add(g, arc(0.022, 0.011, 185, 355, 10), dark, [-0.021, 0, 0]);
        add(g, arc(0.022, 0.011, 185, 355, 10), dark, [0.021, 0, 0]);
        break;
      case 5:
        add(g, arc(0.045, 0.012, 215, 325), dark);
        add(g, sphere(0.021), tongue, [0.012, -0.05, 0.004], [1, 1.3, 0.12]);
        break;
      default: add(g, arc(0.045, 0.012, 35, 145), dark, [0, -0.068, 0]);
    }
  }

  _buildCheeks(style) {
    this._cheeks.clear();
    for (const side of [-1, 1]) {
      if (style === 0 || style === 1) {
        const big = style === 1;
        const x = side * CHEEK_X;
        add(this._cheeks, sphere(big ? 0.027 : 0.022), this.mats.cheek, onFace(x, CHEEK_Y, -0.003),
          [big ? 1.45 : 1.2, 0.85, 0.3]).rotation.y = faceYaw(x);
      } else if (style === 2) {
        for (const [px, py] of [[0.035, -0.035], [0.05, -0.03], [0.045, -0.052], [0.06, -0.047], [0.025, -0.047], [0.055, -0.065]]) {
          const x = side * (0.03 + px * 0.9);
          add(this._cheeks, sphere(0.006), this.mats.freckle, onFace(x, 1.03 + py * 0.6, 0.001), [1, 1, 0.3]).rotation.y = faceYaw(x);
        }
      }
    }
  }

  _buildGlasses(style) {
    this._glasses.clear();
    if (style === 0) return;
    const { frame, lensClear, lensDark, lensTint } = this.mats;
    const yy = EYE_Y - HEAD_Y;
    const zf = faceZ(EYE_X, EYE_Y) + 0.012;
    for (const side of [-1, 1]) {
      const g = group(this._glasses, [side * EYE_X, yy, zf]);
      g.rotation.y = faceYaw(side * EYE_X) * 0.8;
      g.scale.setScalar(0.5);
      if (style === 1 || style === 3) {
        add(g, torus(0.056, 0.068), frame);
        add(g, disc(0.062, 0.003), style === 3 ? lensDark : lensClear).rotation.x = Math.PI / 2;
      } else if (style === 2) {
        const hw = 0.06; const hh = 0.048;
        const pts = [[-hw, hh, 0], [hw, hh, 0], [hw, -hh, 0], [-hw, -hh, 0]];
        pts.forEach((p, k) => {
          addBar(g, p, pts[(k + 1) % 4], 0.0065, frame);
          add(g, sphere(0.0065), frame, p);
        });
        add(g, box(hw * 2, hh * 2, 0.003), lensClear);
      } else {
        add(g, heart(0.075), lensTint, [0, 0.004, 0]);
      }
    }
    addBar(this._glasses, [-0.022, yy + 0.008, zf], [0.022, yy + 0.008, zf], 0.003, frame);
    for (const side of [-1, 1]) {
      addBar(this._glasses, [side * (EYE_X + 0.034), yy + 0.004, zf - 0.006], [side * 0.112, yy, -0.01], 0.003, frame);
    }
  }

  // --- Actions ------------------------------------------------------------

  /** Petit saut joyeux. */
  bounce() {
    this._bounceY = 0;
    this._bounce = sequence([
      { d: 0.12, ease: quadOut, set: (k) => { this._bounceY = 0.07 * k; } },
      { d: 0.25, ease: bounceOut, set: (k) => { this._bounceY = 0.07 * (1 - k); } },
    ]);
  }

  /** Le bras descend vers l'objet, le saisit, puis le ramène à la poche. */
  playPickup(item, itemId) {
    if (this._pickup || !item) return;
    this._pickupPose = 0;
    const pose = (from, to, d) => ({ d, ease: sineInOut, set: (k) => { this._pickupPose = lerp(from, to, k); } });
    let base = null;
    this._pickup = sequence([
      { ...pose(0, 1, 0.34), end: () => {
        this.updateMatrixWorld(true);
        this._grip.attach(item);
        const from = item.position.clone();
        const to = new THREE.Vector3(0, -0.02, 0.035);
        this._extra.push(sequence([{ d: 0.12, ease: sineOut, set: (k) => item.position.lerpVectors(from, to, k) }]));
      } },
      pose(1, 2, 0.36),
      { d: 0.08 },
      { d: 0.18, set: (k) => { base ||= item.scale.clone(); item.scale.copy(base).multiplyScalar(1 - k); } },
      { ...pose(2, 0, 0.25), end: () => {
        item.removeFromParent();
        this._pickup = null;
        this._pickupPose = 0;
        this.onPickupFinished?.(itemId);
      } },
    ]);
  }

  /** Met un outil en main (ou le range avec ""). */
  setTool(toolId, animate = true) {
    if (toolId === this._toolId) return;
    this._toolId = toolId;
    const old = this._tool;
    this._tool = null;
    if (old) {
      if (animate) {
        const s = old.scale.x;
        this._extra.push(sequence([{ d: 0.14, ease: quadIn, set: (k) => old.scale.setScalar(s * (1 - k)), end: () => old.removeFromParent() }]));
      } else old.removeFromParent();
    }
    if (!toolId || !this.toolBuilder) return;
    const pivot = group(this._grip, TOOL_GRIP);
    pivot.rotation.x = rad(TOOL_REST_TILT);
    pivot.add(this.toolBuilder(toolId));
    this._tool = pivot;
    if (animate) {
      pivot.scale.setScalar(0);
      this._extra.push(sequence([{ d: 0.08 }, { d: 0.32, ease: backOut, set: (k) => pivot.scale.setScalar(k) }]));
      this.bounce();
    }
  }

  /** Un coup d'outil. Renvoie false si on ne peut pas frapper. */
  playSwing(toolId) {
    if (this._swing || this._pickup || !this._tool) return false;
    this._swing = { t: 0, p: SWINGS[toolId] || SWINGS.axe, from: this._basePose, hitDone: false };
    return true;
  }

  // --- Animation ------------------------------------------------------------

  update(delta) {
    this._time += delta;
    this._breath = Math.sin(this._time * 2.2);
    this._pickup?.(delta);
    if (this._bounce?.(delta)) { this._bounce = null; this._bounceY = 0; }
    this._extra = this._extra.filter((step) => !step(delta));
    this._updateBlink(delta);
    this._animateLimbs(delta);
    const move = smooth(0, 0.3, this.walkAmount);
    const bob = 0.006 * this._breath + Math.sin(this._walkT * 2 - 1.2) * 0.004 * move;
    this._head.position.copy(this._headOffset).y += bob;
  }

  _updateBlink(delta) {
    if (this._blinkT < 0) {
      this._blinkIn -= delta;
      if (this._blinkIn <= 0) this._blinkT = 0;
      return;
    }
    this._blinkT += delta;
    const k = 1 - 0.92 * Math.sin(clamp(this._blinkT / 0.16, 0, 1) * Math.PI);
    const u = this._eyeUnit();
    for (const e of this._eyeNodes) e.scale.set(u, u * k, u);
    if (this._blinkT >= 0.16) {
      this._blinkT = -1;
      this._blinkIn = 2 + Math.random() * 3;
      for (const e of this._eyeNodes) e.scale.setScalar(u);
    }
  }

  // Marche, repos et coups d'outil. Tout est calculé en angles puis recopié sur les os (_applyRig).
  // Convention : rotation x négative = membre vers l'avant ; buste penché en avant = x positif.
  //
  // Déplacement (refait) : un seul cycle de pas de phase ph (0 = talon gauche posé devant, π = talon droit posé).
  //  - la cadence est calculée à partir de la vitesse réelle et de la longueur du pas : les pieds ne patinent pas ;
  //  - cuisses en cosinus (pas de saccade), genou en « cloches » (amorti à l'appui, plié en balancier) ;
  //  - pied remis à plat par rapport au sol : talon, pied plat, puis décollage par la pointe ;
  //  - bras en opposition avec les jambes, épaules en contre-rotation du bassin, appui qui déplace le bassin.
  _animateLimbs(delta) {
    const w = this.walkAmount;
    const move = smooth(0, 0.3, w); // 0 = immobile, 1 = marche établie
    const A = move * 0.45; // ouverture de la cuisse
    const speed = (FULL_SPEED * w) / Math.max(0.2, this.scale.x); // m/s dans le repère du modèle
    const stride = 4 * LEG_LEN * Math.sin(Math.max(A, 0.12)); // longueur d'un cycle complet (deux pas)
    this._walkT = (this._walkT + delta * Math.min(14, (TAU * speed) / stride)) % TAU;
    const ph = this._walkT;
    const sn = Math.sin(ph);
    const cs = Math.cos(ph);
    const lat = this._lateral.Left; // côté du monde où se trouve la jambe « Left »
    this._holdK = this._tool ? Math.min(1, this._holdK + delta * 5) : Math.max(0, this._holdK - delta * 5);
    const hold = this._holdK;
    const still = (1 - move) * (this._swing || this._pickup ? 0 : 1);

    // --- Pose de base : bras en opposition avec les jambes, ou outil porté devant soi ---
    const B = move * 0.8; // balancement d'épaule
    const spread = 0.06 + 0.06 * move;
    const idle = (1 - move) * 0.03;
    const armX = (side) => -side * B * Math.cos(ph - 0.35)
      + Math.sin(this._time * 1.3 + (side > 0 ? 0 : 1.2)) * idle;
    const elbow = (x) => -(0.16 + 0.4 * move) - Math.max(0, -x) * 0.5;
    const xl = armX(-1); // le bras « Left » part à l'inverse de la jambe « Left »
    const xr = armX(1);
    const free = { r: [xr, spread, elbow(xr)], l: [xl, spread, elbow(xl)] };
    const carryR = [-0.35 - 0.05 * sn * move, 0.08, -0.85];
    let base = {
      r: mixArr(free.r, carryR, hold), l: free.l,
      tool: -2.7 + 0.12 * cs * move + Math.sin(this._time * 1.7) * 0.03 * (1 - move),
      lean: 0.09 * move, twist: lat * cs * 0.5 * move, crouch: 0, step: 0,
    };
    this._basePose = base;

    if (this._pickup) {
      const p = this._pickupPose;
      if (p <= 1) { base = { ...base, r: mixArr(base.r, [-1.2, 0.05, -0.3], p), crouch: p, lean: base.lean + 0.1 * p }; } else {
        const tuck = p - 1;
        base = { ...base, r: mixArr([-1.2, 0.05, -0.3], [-0.5, -0.5, -1.3], tuck), crouch: 1 - tuck };
      }
    }

    // --- Coup d'outil : repos → armer → frapper → revenir ---
    let pose = base;
    const sw = this._swing;
    if (sw) {
      sw.t += delta;
      const p = sw.p;
      const t1 = p.windT;
      const t2 = t1 + p.hitT;
      const t3 = t2 + 0.1;
      const t4 = t3 + 0.32;
      if (sw.t < t1) pose = mixPose(sw.from || base, p.wind, sineInOut(sw.t / t1));
      else if (sw.t < t2) pose = mixPose(p.wind, p.hit, quadIn((sw.t - t1) / p.hitT));
      else {
        if (!sw.hitDone) { sw.hitDone = true; this.onSwingHit?.(); }
        if (sw.t < t3) {
          // le choc : petit tassement du corps juste après l'impact
          const k = (sw.t - t2) / 0.1;
          pose = { ...p.hit, lean: p.hit.lean + 0.05 * Math.sin(k * Math.PI), crouch: p.hit.crouch + 0.08 * Math.sin(k * Math.PI) };
        } else if (sw.t < t4) pose = mixPose(p.hit, base, sineInOut((sw.t - t3) / (t4 - t3)));
        else {
          this._swing = null;
          this.onSwingFinished?.();
        }
      }
    }
    const crouch = pose.crouch;
    const lean = pose.lean + 0.22 * crouch;

    // --- Jambes : u = avancement du pas de cette jambe (0 = talon posé devant, ~0,6 = décollage, ~0,72 = genou le plus plié) ---
    const kSwing = move * 0.95;
    const kLoad = move * 0.16;
    const comp = Math.max(move, 0.8 * Math.min(1, crouch * 8)); // part de l'angle de jambe retirée au pied
    const legPose = (phase, front) => {
      const u = (phase / TAU) % 1;
      const thigh = -A * Math.asin(0.7 * Math.cos(TAU * u)) / ASIN_SOFT - 0.04 * move - 0.6 * crouch - pose.step * front;
      const kneeBend = 0.04 * move + kLoad * bump(u, 0.1, 0.09) + kSwing * bump(u, 0.72, 0.15)
        + 1.2 * crouch + pose.step * 0.3 * Math.max(0, front);
      // Angle voulu du pied par rapport au sol : pointe relevée au contact, à plat, talon qui se lève, puis pointe relevée en balancier.
      const footAbs = move * (-0.2 * bump(u, 0, 0.06) + 0.5 * bump(u, 0.58, 0.09) - 0.1 * bump(u, 0.88, 0.07));
      return { thigh, kneeBend, foot: footAbs - (thigh + kneeBend) * comp };
    };
    this._legL.pose = legPose(ph, 1);
    this._legR.pose = legPose(ph + Math.PI, -0.8);
    const L1 = 0.291;
    const L2 = 0.28;
    const hipY = ({ thigh, kneeBend }) => L1 * Math.cos(thigh) + L2 * Math.cos(thigh + kneeBend);
    const lowest = Math.max(hipY(this._legL.pose), hipY(this._legR.pose));
    // Le bassin descend quand les jambes sont écartées et remonte quand elles se croisent ; en course, il flotte un peu entre deux appuis.
    const baseY = (lowest - (L1 + L2)) * 1.1;

    // --- Bassin et buste : le bassin tourne avec la jambe avant, retombe côté balancier et se décale sur l'appui ---
    const shift = Math.sin(this._time * 0.7) * still; // petit transfert de poids à l'arrêt
    const gait = {
      sn, cs, move,
      hipYaw: -lat * cs * 0.14 * move,
      hipRoll: lat * (sn * 0.06 * move + 0.012 * shift),
      sway: lat * (sn * 0.02 * move + 0.01 * shift),
    };

    this._pose = pose;
    this._lean = lean;
    this._baseY = baseY;
    this._applyRig(pose, lean, gait);
  }

  _setArm(side, x, out, bend) {
    const lat = this._lateral[side];
    const phi = -lat * (ARM_DOWN - clamp(out, -1.0, 1.0));
    this._bones[`${side}Arm`]?.quaternion.copy(quat(AXIS_X, x).multiply(quat(AXIS_Z, phi)));
    this._bones[`${side}ForeArm`]?.quaternion.copy(quat(AXIS_Z, -phi).multiply(quat(AXIS_X, bend)).multiply(quat(AXIS_Z, phi)));
  }

  // Les os n'ont aucune rotation de repos : on tourne directement autour des axes du personnage.
  _applyRig(pose, lean, g) {
    const set = (name, q) => this._bones[name]?.quaternion.copy(q);
    const { sn, move, hipYaw, hipRoll } = g;
    this._setArm('Left', pose.l[0], pose.l[1], pose.l[2]);
    this._setArm('Right', pose.r[0], pose.r[1], pose.r[2]);
    for (const [side, leg] of [['Left', this._legL], ['Right', this._legR]]) {
      const { thigh, kneeBend, foot } = leg.pose;
      set(`${side}UpLeg`, quat(AXIS_X, thigh));
      this._bones[`${side}UpLeg`].position.copy(this._legRest[side]);
      set(`${side}Leg`, quat(AXIS_X, kneeBend));
      set(`${side}Foot`, quat(AXIS_X, foot));
    }
    const q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    set('Hips', q(0, hipYaw, hipRoll));
    const breath = this._breath * 0.012;
    const twist = pose.twist;
    // Le buste se redresse : il annule la bascule du bassin pour que les épaules restent presque horizontales.
    set('Spine', q(lean * 0.3, -twist * 0.3, -hipRoll * 0.5));
    set('Spine1', q(lean * 0.35 + breath, twist * 0.4, -hipRoll * 0.4));
    set('Spine2', q(lean * 0.35 + breath, twist * 0.6, -hipRoll * 0.3));
    // La tête reste droite quand le buste se penche, avec un léger regard autour au repos.
    const look = Math.sin(this._time * 0.55) * 0.14 * (1 - move) * (this._swing ? 0 : 1);
    set('Neck', q(-lean * 0.35, -twist * 0.25 - hipYaw * 0.3, 0));
    set('Head', q(-lean * 0.3, look - twist * 0.2 - hipYaw * 0.3, -sn * 0.01 * move));
    this._body.position.set(g.sway, this._baseY + this._bounceY, 0);
    this._body.rotation.x = 0;
    this._body.scale.set(1, 1, 1);
    if (this._tool) {
      // Pour que l'outil garde l'angle voulu dans le plan vertical, on retire ce que le buste et le bras ajoutent déjà.
      const tilt = pose.tool - (pose.r[0] + pose.r[2] + lean);
      this._tool.quaternion.copy(quat(AXIS_Z, -this._lateral.Right * pose.r[1]).multiply(quat(AXIS_X, tilt)));
    }
  }

  /** Sac à dos dans le dos (visible en jeu seulement). Idempotent. */
  setBackpack(on = true) {
    if (!on) { if (this._pack) { this.remove(this._pack); this._pack = null; } return; }
    if (this._pack) return;
    const cloth = material('#C98B4B');
    const dark = material('#8A5A2E');
    this._packMats = [cloth, dark];
    const g = new THREE.Group();
    g.position.set(0, 0.76, -0.125);
    add(g, box(0.2, 0.25, 0.1), cloth);
    add(g, box(0.21, 0.07, 0.11), dark, [0, 0.12, 0]);
    add(g, box(0.12, 0.09, 0.04), dark, [0, -0.04, -0.06]);
    for (const x of [-0.065, 0.065]) add(g, box(0.03, 0.26, 0.012), dark, [x, 0.0, 0.054]);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.add(g);
    this._pack = g;
  }

  /** Libère les matériaux propres à ce personnage (les formes sont partagées). */
  dispose() {
    Object.values(this.mats).forEach((m) => m.dispose());
    (this._packMats || []).forEach((m) => m.dispose());
  }
}
