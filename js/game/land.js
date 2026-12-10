// Le terrain acheté (port de land.gd) : une route en bas de l'écran, une grande forêt de l'autre côté,
// et ton terrain clôturé, envahi d'arbres, de hautes herbes et de gros cailloux.
// La caméra regarde vers -Z au départ : le terrain s'étend vers le haut de l'écran.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let rockAssetsPromise;
let fenceAssetPromise;

function loadRockAssets() {
  if (!rockAssetsPromise) {
    const loader = new GLTFLoader();
    rockAssetsPromise = Promise.all([
      new URL('../../assets/models/rock_compact.glb', import.meta.url).href,
      new URL('../../assets/models/rock_irregular.glb', import.meta.url).href,
    ].map((url) => loader.loadAsync(url).then((gltf) => gltf.scene)));
  }
  return rockAssetsPromise;
}

function loadFenceAsset() {
  if (!fenceAssetPromise) {
    const loader = new GLTFLoader();
    const url = new URL('../../assets/models/wooden_fence_light_20261208.glb', import.meta.url).href;
    fenceAssetPromise = loader.loadAsync(url).then((gltf) => gltf.scene);
  }
  return fenceAssetPromise;
}

export const PLAYER_RADIUS = 0.28;
export const ROAD_HALF = 3.6; // demi-largeur de la chaussée
export const FENCE_Z = -6.0; // clôture côté route
export const PLOT_X = 22.0; // demi-largeur du terrain
export const PLOT_BACK = -46.0; // fond du terrain
export const GATE_HALF = 2.6; // demi-largeur du portail
export const VILLAGE = { x0: -78, x1: -40 }; // le petit village, le long de la route, à l'ouest
export const STALL_POS = { x: -47.8, z: 6.6 }; // l'étal du marchand de bois, à l'entrée du village
export const CAR_POS = { x: 8.5, z: -4.4 }; // pick-up garé sur le bas-côté, à droite du portail
const BOUND_X = 60.0;
const ROAD_EDGE = 5.4; // limite praticable de chaque côté de la route
export const SPAWN = new THREE.Vector3(0, 0, -8); // juste derrière le portail
const SPAWN_CLEAR = { x: -3.2, y: -18.0, w: 6.4, h: 12.0 }; // allée dégagée devant l'entrée
const GROUND_SIZE = 1600;

// Carte du sol du terrain (une case = 1 m) : 0 = rien, 0.25 = labouré, 0.5 -> 1.0 = le gazon germe puis pousse.
export const SOIL_X0 = -22;
export const SOIL_Z0 = -46;
export const SOIL_W = 44;
export const SOIL_H = 40;

/** Les trois boules d'un feuillu : (taille, hauteur). */
const CANOPY_CORES = [
  [[0.66, 0.62, 0.68], 3.48],
  [[0.97, 0.69, 0.98], 2.94],
  [[1.16, 0.66, 1.18], 2.37],
];

const NOISE_GLSL = /* glsl */ `
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

// Couleurs en linéaire, comme dans le shader Godot. Si tu changes les mesures plus haut, change aussi ce shader.
const GROUND_GLSL = /* glsl */ `
vec3 groundColor(vec2 p) {
  vec3 col = mix(vec3(0.49, 0.62, 0.22), vec3(0.63, 0.69, 0.25), smoothstep(0.35, 0.75, noise(p * 0.28)));
  vec2 g = p / 0.36;
  g.x += mod(floor(g.y), 2.0) * 0.5;
  vec2 cell = floor(g);
  vec2 f = fract(g) - 0.5;
  float up = hash(cell + 7.0) > 0.5 ? 1.0 : -1.0;
  f.y *= up;
  float tri = step(-0.28, f.y) * step(abs(f.x) * 1.7 + f.y, 0.28);
  float density = noise(p * 0.55 + 11.0);
  float pick = hash(cell);
  col = mix(col, vec3(0.72, 0.76, 0.31), tri * step(pick, density * 0.7));
  col = mix(col, vec3(0.41, 0.55, 0.20), tri * step(0.9, pick));
  // Ton terrain : végétation plus sauvage, un peu plus sombre.
  float inside = step(-22.0, p.x) * step(p.x, 22.0) * step(-46.0, p.y) * step(p.y, -6.0);
  col = mix(col, col * vec3(0.78, 0.88, 0.70), inside);
  // Terre labourée et gazon semé : la carte du sol change la texture du terrain (bords irréguliers).
  vec2 wob = (vec2(noise(p * 2.3), noise(p * 2.3 + 9.0)) - 0.5) * 0.3;
  vec2 q = p + wob - vec2(-22.0, -46.0);
  vec2 suv = q / vec2(44.0, 40.0);
  float soil = (suv.x < 0.0 || suv.y < 0.0 || suv.x > 1.0 || suv.y > 1.0) ? 0.0 : texture2D(soilMap, suv).r;
  soil *= inside;
  float tilled = step(0.1, soil);
  float furrow = smoothstep(0.30, 0.5, abs(fract(p.y * 3.2) - 0.5));
  vec3 soilCol = mix(vec3(0.43, 0.29, 0.17), vec3(0.52, 0.36, 0.22), noise(p * 5.0));
  soilCol = mix(soilCol, soilCol * 0.72, furrow);
  col = mix(col, soilCol, tilled);
  float cover = step(noise(p * 7.0) * 0.8 + 0.1, smoothstep(0.4, 0.95, soil));
  vec3 lawnCol = mix(vec3(0.45, 0.72, 0.21), vec3(0.58, 0.81, 0.29), noise(p * 0.9));
  lawnCol *= 0.92 + 0.16 * hash(floor(p * 9.0));
  col = mix(col, lawnCol, cover * tilled);
  // Route : bas-côtés en terre, chaussée, lignes.
  float az = abs(p.y);
  float shoulder = step(3.6, az) * step(az, 5.2);
  vec3 dirt = mix(vec3(0.76, 0.62, 0.42), vec3(0.68, 0.54, 0.36), noise(p * 1.3));
  col = mix(col, dirt, shoulder);
  float road = 1.0 - step(3.6, az);
  vec3 asphalt = vec3(0.33, 0.33, 0.37) * (0.95 + 0.1 * noise(p * 2.0));
  col = mix(col, asphalt, road);
  float edge = step(3.0, az) * step(az, 3.18);
  float dash = step(az, 0.09) * step(mod(p.x, 5.0), 2.6);
  col = mix(col, vec3(0.95, 0.93, 0.85), max(edge, dash) * road);
  return col;
}
`;

/** Petit générateur pseudo-aléatoire à graine (le décor est identique à chaque partie). */
function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    randf: next,
    range: (a0, b0) => a0 + (b0 - a0) * next(),
    randi: (n) => Math.floor(next() * n),
  };
}

/** Matériau mat sans reflets (diffuse_lambert + specular_disabled dans Godot). */
export function propMaterial(color = '#FFFFFF') {
  return new THREE.MeshLambertMaterial({ color });
}

/** Boule de rayon 1, découpée comme une SphereMesh Godot (segments, anneaux). */
const ball = (segments, rings) => new THREE.SphereGeometry(1, segments, rings + 1);

function canopyGeometry(segments, rings) {
  const parts = CANOPY_CORES.map(([s, y]) => {
    const g = ball(segments, rings);
    g.scale(s[0], s[1], s[2]);
    g.translate(0, y, 0);
    return g;
  });
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

const trunkGeometry = (segments) => new THREE.CylinderGeometry(0.17, 0.31, 1.72, segments, 1);

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function compose(x, y, z, yaw, sx, sy = sx, sz = sx) {
  return _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s.set(sx, sy, sz));
}

/** Distance du point p au segment a-b (vecteurs 2D {x, y}). */
export function segDist(p, a, b) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  let t = len2 > 0 ? ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2 : 0;
  t = Math.min(1, Math.max(0, t));
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}

export class Land extends THREE.Group {
  constructor() {
    super();
    this._rng = makeRng(4242);
    /** Obstacles ronds : {x, z, r}. */
    this.obstacles = [];
    /** Éléments du décor qu'on peut frapper (arbres, cailloux, hautes herbes) : Object3D avec userData.kind. */
    this.decor = [];
    this.dug = new Set(); // "x,z" : terre retournée
    this.lawn = new Set(); // "x,z" : gazon semé
    this.removedDecor = new Set(); // identifiants déterministes des arbres, rochers et herbes récoltés
    this._decorCounts = {};
    this._growth = new Map(); // cellule -> temps écoulé depuis le semis
    this._disposables = [];
    this._rockInstances = [];
    this._rockGeometries = new Set();
    this._fallbackRockGeometry = null;
    this._disposed = false;
    this._bark = this._mat('#96602F');
    this._buildGround();
    this._buildFence();
    this._buildCar();
    this._buildForest();
    this._buildVillage();
    this._buildStall();
    this._buildPlotTrees();
    this._buildRocks();
    this._loadRockAssets();
    this._buildGrass();
  }

  // --- Interface commune -------------------------------------------------------

  spawnPosition() { return SPAWN.clone(); }

  /** Le point (x, z) est-il sur ton terrain, à au moins `margin` des clôtures ? */
  plotContains(x, z, margin) {
    return x >= -PLOT_X + margin && x <= PLOT_X - margin && z >= PLOT_BACK + margin && z <= FENCE_Z - margin;
  }

  /** Un arbre ou un caillou touche-t-il le segment a-b ? */
  blockedByObstacle(a, b, margin) {
    return this.obstacles.some((o) => segDist({ x: o.x, y: o.z }, a, b) < o.r + margin);
  }

  tallGrassNear(x, z, radius) {
    return this.decor.some((d) => d.userData.kind === 'tall_grass' && Math.hypot(d.position.x - x, d.position.z - z) < radius);
  }

  /** Retire les éléments déjà récoltés lors d'une partie précédente. */
  restoreRemoved(ids = []) {
    const removed = new Set((Array.isArray(ids) ? ids : []).map(String));
    for (const node of [...this.decor]) {
      if (!removed.has(String(node.userData.id))) continue;
      this.removeDecor(node);
      node.removeFromParent();
    }
  }

  /** Cases du terrain enregistrées sous la forme [[x, z], ...]. */
  getDug() { return [...this.dug].map((k) => k.split(',').map(Number)); }
  getLawn() { return [...this.lawn].map((k) => k.split(',').map(Number)); }
  getRemovedDecor() { return [...this.removedDecor]; }

  /** Part des cases labourables recouvertes de gazon, entre 0 et 1. */
  lawnRatio() {
    if (!this._reachableCells) {
      let count = 0;
      for (let x = 0; x < SOIL_W; x++) for (let z = 0; z < SOIL_H; z++) {
        if (this._inPlotCell(x + SOIL_X0, z + SOIL_Z0)) count++;
      }
      this._reachableCells = Math.max(1, count);
    }
    return this.lawn.size / this._reachableCells;
  }

  _inPlotCell(x, z) {
    return this.plotContains(x + 0.5, z + 0.5, 0.6)
      && x >= SOIL_X0 && z >= SOIL_Z0 && x < SOIL_X0 + SOIL_W && z < SOIL_Z0 + SOIL_H;
  }

  /** Creuse une zone 3 x 3 devant le joueur. Refuse les bords, obstacles et herbes hautes. */
  digArea(pos) {
    const mx = Math.floor(pos.x);
    const mz = Math.floor(pos.z);
    let done = 0;
    let centerStatus = 'outside';
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const x = mx + dx;
      const z = mz + dz;
      const key = `${x},${z}`;
      let status = 'ok';
      if (!this._inPlotCell(x, z)) status = 'outside';
      else if (this.lawn.has(key)) status = 'lawn';
      else if (this.dug.has(key)) status = 'already';
      else {
        const cx = x + 0.5;
        const cz = z + 0.5;
        if (this.obstacles.some((o) => Math.hypot(o.x - cx, o.z - cz) < o.r + 0.45)) status = 'blocked';
        else if (this.tallGrassNear(cx, cz, 0.72)) status = 'grass';
      }
      if (status === 'ok') {
        this.dug.add(key);
        this.setSoil(x, z, 0.25);
        done++;
      } else if (dx === 0 && dz === 0) centerStatus = status;
    }
    return { done, status: done ? 'ok' : centerStatus, pos: { x: mx + 0.5, y: 0, z: mz + 0.5 } };
  }

  /** Sème jusqu'à neuf cases labourées d'une zone 3 x 3. Une graine par geste. */
  sowArea(pos, maxSeeds = 9) {
    const mx = Math.floor(pos.x);
    const mz = Math.floor(pos.z);
    let done = 0;
    let sawLawn = false;
    const limit = Math.max(0, Math.min(9, maxSeeds | 0));
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const x = mx + dx;
      const z = mz + dz;
      const key = `${x},${z}`;
      if (this.lawn.has(key)) sawLawn = true;
      else if (this.dug.has(key) && done < limit) {
        this.dug.delete(key);
        this.lawn.add(key);
        this._growth.set(key, Math.hypot(dx, dz) * 0.08);
        this.setSoil(x, z, 0.5);
        done++;
      }
    }
    return {
      done,
      status: done ? 'ok' : sawLawn ? 'lawn' : limit <= 0 ? 'no_seeds' : 'not_dug',
      pos: { x: mx + 0.5, y: 0, z: mz + 0.5 },
    };
  }

  /** Avance la pousse du gazon et renvoie les cellules qui viennent de finir. */
  update(delta) {
    const finished = [];
    for (const [key, age] of this._growth) {
      const next = age + delta;
      const [x, z] = key.split(',').map(Number);
      const t = THREE.MathUtils.clamp((next - 1) / 3, 0, 1);
      const smooth = t * t * (3 - 2 * t);
      this.setSoil(x, z, 0.5 + 0.5 * smooth);
      if (next >= 4) { this._growth.delete(key); finished.push({ x: x + 0.5, y: 0.2, z: z + 0.5 }); }
      else this._growth.set(key, next);
    }
    return finished;
  }

  /** Retire un arbre, un caillou ou une touffe du décor : il ne bloque plus le passage. */
  removeDecor(node) {
    if (node.userData.id) this.removedDecor.add(node.userData.id);
    const i = this.obstacles.findIndex((o) => Math.abs(o.x - node.position.x) < 0.01 && Math.abs(o.z - node.position.z) < 0.01);
    if (i >= 0) this.obstacles.splice(i, 1);
    const j = this.decor.indexOf(node);
    if (j >= 0) this.decor.splice(j, 1);
  }

  /**
   * Position praticable la plus proche : contourne les obstacles, la clôture (portail
   * excepté) et ne sort pas de la route, du terrain ou des bas-côtés.
   * `pushOut` (facultatif) : (x, z) => {x, z}, pour les murs (étape 8).
   */
  walkable(pos, pushOut = null) {
    let fx = pos.x;
    let fz = pos.z;
    for (const o of this.obstacles) {
      const ax = fx - o.x;
      const az = fz - o.z;
      const d = Math.hypot(ax, az);
      const min = o.r + PLAYER_RADIUS;
      if (d < min && d > 0.0001) {
        fx = o.x + (ax / d) * min;
        fz = o.z + (az / d) * min;
      }
    }
    if (pushOut) ({ x: fx, z: fz } = pushOut(fx, fz));
    const clamp = THREE.MathUtils.clamp;
    let x = clamp(fx, -BOUND_X, BOUND_X);
    let z = fz;
    if (Math.abs(x) > PLOT_X + 0.3) {
      z = clamp(z, -ROAD_EDGE - 0.2, ROAD_EDGE);
    } else {
      z = clamp(z, PLOT_BACK + 0.4, ROAD_EDGE);
      if (Math.abs(x) > GATE_HALF) {
        z = z > FENCE_Z ? Math.max(z, FENCE_Z + 0.3) : Math.min(z, FENCE_Z - 0.3);
      }
      if (z < FENCE_Z) x = clamp(x, -(PLOT_X - 0.4), PLOT_X - 0.4);
    }
    return new THREE.Vector3(x, 0, z);
  }

  /** Écrit l'état d'une case dans la carte du sol : le shader change la texture du terrain. */
  setSoil(cx, cz, value) {
    const ix = cx - SOIL_X0;
    const iy = cz - SOIL_Z0;
    if (ix < 0 || iy < 0 || ix >= SOIL_W || iy >= SOIL_H) return;
    this._soilData[iy * SOIL_W + ix] = Math.round(THREE.MathUtils.clamp(value, 0, 1) * 255);
    this._soilTex.needsUpdate = true;
  }

  /** Remet les cases d'une partie sauvegardée, sans animation. `cells` : [[x, z], ...]. */
  restoreDug(cells = []) {
    for (const c of cells) {
      if (!Array.isArray(c)) continue;
      const k = `${c[0]},${c[1]}`;
      if (this.dug.has(k) || this.lawn.has(k)) continue;
      this.dug.add(k);
      this.setSoil(c[0], c[1], 0.25);
    }
  }

  restoreLawn(cells = []) {
    for (const c of cells) {
      if (!Array.isArray(c)) continue;
      const k = `${c[0]},${c[1]}`;
      if (this.dug.has(k) || this.lawn.has(k)) continue;
      this.lawn.add(k);
      this.setSoil(c[0], c[1], 1.0);
    }
  }

  dispose() {
    this._disposed = true;
    this.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    this._rockGeometries.forEach((geometry) => geometry.dispose());
    this._rockGeometries.clear();
    this._fallbackRockGeometry?.dispose();
    this._disposables.forEach((d) => d.dispose());
  }

  // --- Matériaux --------------------------------------------------------------

  _mat(color) {
    const m = propMaterial(color);
    this._disposables.push(m);
    return m;
  }

  _mesh(geometry, material, parent = this) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // --- Sol, route -------------------------------------------------------------

  _buildGround() {
    this._soilData = new Uint8Array(SOIL_W * SOIL_H);
    this._soilTex = new THREE.DataTexture(this._soilData, SOIL_W, SOIL_H, THREE.RedFormat, THREE.UnsignedByteType);
    this._soilTex.magFilter = THREE.NearestFilter;
    this._soilTex.minFilter = THREE.NearestFilter;
    this._soilTex.needsUpdate = true;
    this._disposables.push(this._soilTex);

    const mat = this._mat('#FFFFFF');
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.soilMap = { value: this._soilTex };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWpos;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWpos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWpos;\nuniform sampler2D soilMap;\n${NOISE_GLSL}\n${GROUND_GLSL}`)
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( groundColor(vWpos.xz), opacity );');
    };
    mat.customProgramCacheKey = () => 'lumies-ground';
    const plane = new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE);
    plane.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(plane, mat);
    ground.position.set(0, 0, -20);
    ground.receiveShadow = true;
    this.add(ground);
    this.ground = ground;
  }

  /** Pick-up garé sur le bas-côté, devant le terrain : on y dépose le bois. */
  _buildCar() {
    const car = new THREE.Group();
    car.position.set(CAR_POS.x, 0, CAR_POS.z);
    const body = this._mat('#D96B4A');
    const dark = this._mat('#3A3A40');
    const glass = this._mat('#A9D4E6');
    const wood = this._mat('#B98B54');
    const part = (w, h, d, x, y, z, m) => {
      const mesh = this._mesh(new THREE.BoxGeometry(w, h, d), m, car);
      mesh.position.set(x, y, z);
      return mesh;
    };
    part(3.6, 0.55, 1.6, 0, 0.62, 0, body); // châssis
    part(1.4, 0.5, 1.5, -0.75, 1.15, 0, body); // cabine
    part(0.05, 0.34, 1.3, -1.46, 1.17, 0, glass); // pare-brise
    part(1.5, 0.08, 1.4, 0.95, 0.94, 0, wood); // plateau
    for (const sz of [-0.7, 0.7]) part(1.5, 0.28, 0.08, 0.95, 1.1, sz, body); // ridelles
    part(0.08, 0.28, 1.4, 1.7, 1.1, 0, body);
    for (const x of [-1.1, 1.1]) for (const z of [-0.82, 0.82]) {
      const wheel = this._mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14), dark, car);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(x, 0.34, z);
    }
    this.add(car);
    this.car = car;
    this.carState = { x: CAR_POS.x, z: CAR_POS.z, h: -Math.PI / 2 }; // h : cap (l'avant regarde vers (sin h, cos h))
    this._carObstacles = [-1.1, 0, 1.1].map((d) => ({ x: CAR_POS.x + d, z: CAR_POS.z, r: 0.95, d }));
    this.obstacles.push(...this._carObstacles);
  }

  /** Pose le pick-up (position, cap) et déplace ses obstacles avec lui. */
  placeCar(x, z, h) {
    this.carState = { x, z, h };
    this.car.position.set(x, 0, z);
    this.car.rotation.y = h + Math.PI / 2; // la cabine (l'avant) est du côté -X du modèle
    for (const o of this._carObstacles) { o.x = x + Math.sin(h) * o.d; o.z = z + Math.cos(h) * o.d; }
  }

  /** Remet le pick-up où il était à la dernière partie. */
  restoreCar(c) {
    if (c && Number.isFinite(c.x) && Number.isFinite(c.z) && Number.isFinite(c.h)) this.placeCar(c.x, c.z, c.h);
  }

  /** Quelques maisons au bord de la route (décor seulement pour l'instant). */
  _buildVillage() {
    const walls = ['#F1E3C6', '#E9C9B0', '#CFE0D2', '#F0D7A8'].map((c) => this._mat(c));
    const roofs = ['#B5543B', '#9B4A3A', '#6F7F9B'].map((c) => this._mat(c));
    const doorMat = this._mat('#7A4E2D');
    const glass = this._mat('#A9D4E6');
    const spots = [[-44, 10, 0], [-52, 11.5, 1], [-60, 10, 2], [-68, 11.5, 3], [-75, 10, 0]];
    spots.forEach(([x, z, i]) => {
      const w = 4.4 + (i % 2) * 0.8;
      const d = 3.8;
      const h = 2.6;
      const house = new THREE.Group();
      house.position.set(x, 0, z);
      house.rotation.y = (i % 2 ? -0.08 : 0.06);
      const body = this._mesh(new THREE.BoxGeometry(w, h, d), walls[i % walls.length], house);
      body.position.y = h / 2;
      const roof = this._mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 0.35, 1.7, 4), roofs[i % roofs.length], house);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(w / Math.hypot(w, d) * 1.45, 1, d / Math.hypot(w, d) * 1.45);
      roof.position.y = h + 0.85;
      const door = this._mesh(new THREE.BoxGeometry(0.8, 1.5, 0.1), doorMat, house);
      door.position.set(0, 0.75, -d / 2 - 0.04); // la porte donne sur la route
      for (const sx of [-1.3, 1.3]) {
        const win = this._mesh(new THREE.BoxGeometry(0.7, 0.7, 0.1), glass, house);
        win.position.set(sx, 1.5, -d / 2 - 0.04);
      }
      this.add(house);
    });
    const post = this._mat('#C8C0AE');
    const sign = this._mesh(new THREE.BoxGeometry(2.0, 0.7, 0.1), this._mat('#D8D0BE'), this);
    sign.position.set(VILLAGE.x1 + 2.5, 1.5, 6.2);
    for (const dx of [-0.8, 0.8]) {
      const p = this._mesh(new THREE.BoxGeometry(0.14, 1.5, 0.14), post, this);
      p.position.set(VILLAGE.x1 + 2.5 + dx, 0.75, 6.2);
    }
  }

  /** Étal du marchand de bois : table, auvent rayé, bûches. */
  _buildStall() {
    const g = new THREE.Group();
    g.position.set(STALL_POS.x, 0, STALL_POS.z);
    const woodMat = this._mat('#B98B54');
    const dark = this._mat('#8A5A2E');
    const red = this._mat('#D9534F');
    const cream = this._mat('#F6EEDC');
    const box = (w, h, d, x, y, z, m, parent = g) => {
      const mesh = this._mesh(new THREE.BoxGeometry(w, h, d), m, parent);
      mesh.position.set(x, y, z);
      return mesh;
    };
    box(2.6, 0.12, 1.1, 0, 0.95, 0, woodMat); // comptoir
    box(2.5, 0.9, 0.9, 0, 0.45, 0.02, dark);
    for (const x of [-1.2, 1.2]) box(0.12, 2.3, 0.12, x, 1.15, 0.45, dark); // poteaux
    for (let i = 0; i < 6; i++) { // auvent à rayures
      const stripe = box(0.43, 0.08, 1.5, -1.07 + i * 0.43, 2.35, 0.2, i % 2 ? cream : red);
      stripe.rotation.x = 0.18;
    }
    for (let i = 0; i < 4; i++) { // bûches sur le comptoir
      const log = this._mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.7, 8), woodMat, g);
      log.rotation.z = Math.PI / 2;
      log.position.set(-0.7 + (i % 2) * 0.2, 1.12 + Math.floor(i / 2) * 0.2, 0);
    }
    this.add(g);
  }

  /** Le joueur est-il assez près de l'étal du marchand ? */
  nearStall(x, z) {
    return Math.hypot(x - STALL_POS.x, z - STALL_POS.z) < 5.5;
  }

  /** Le joueur est-il assez près du pick-up pour y déposer du bois ? */
  nearCar(x, z) {
    return Math.hypot(x - this.carState.x, z - this.carState.z) < 4.2;
  }

  /** Clôture en GLB, portail ouvert, poteaux et panneau conservés. */
  _buildFence() {
    this._fenceRuns = [
      [[-PLOT_X, FENCE_Z], [-GATE_HALF, FENCE_Z]],
      [[GATE_HALF, FENCE_Z], [PLOT_X, FENCE_Z]],
      [[-PLOT_X, FENCE_Z], [-PLOT_X, PLOT_BACK]],
      [[PLOT_X, FENCE_Z], [PLOT_X, PLOT_BACK]],
      [[-PLOT_X, PLOT_BACK], [PLOT_X, PLOT_BACK]],
    ];
    const posts = [];
    const post = (x, y, z, sx, sy, sz) => {
      const geometry = new THREE.BoxGeometry(sx, sy, sz);
      geometry.translate(x, y, z);
      posts.push(geometry);
    };
    for (const x of [-GATE_HALF, GATE_HALF]) post(x, 0.7, FENCE_Z, 0.3, 1.4, 0.3);
    post(-4.6, 0.6, FENCE_Z + 0.6, 0.14, 1.2, 0.14);
    post(-3.2, 0.6, FENCE_Z + 0.6, 0.14, 1.2, 0.14);
    this._mesh(mergeGeometries(posts), this._mat('#C8C0AE'));
    posts.forEach((geometry) => geometry.dispose());
    const plank = new THREE.BoxGeometry(1.7, 0.7, 0.08);
    plank.translate(-3.9, 0.95, FENCE_Z + 0.6);
    this._mesh(plank, this._mat('#D8D0BE'));
    this._loadFenceAsset();
  }

  _loadFenceAsset() {
    loadFenceAsset().then((source) => {
      if (this._disposed) return;
      source.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(source);
      const size = bounds.getSize(new THREE.Vector3());
      const width = Math.max(size.z, 0.001); // le modèle est orienté dans le plan local YZ
      const height = Math.max(size.y, 0.001);
      const thickness = Math.max(size.x, 0.001);
      const targetHeight = 1.65;
      const targetWidth = targetHeight * width / height;
      const baseScale = new THREE.Vector3(0.22 / thickness, targetHeight / height, targetWidth / width);
      const centerX = (bounds.min.x + bounds.max.x) * 0.5;
      const baseY = bounds.min.y;
      const centerZ = (bounds.min.z + bounds.max.z) * 0.5;

      for (const [a, b] of this._fenceRuns) {
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const count = Math.max(1, Math.round(length / targetWidth));
        const dx = (b[0] - a[0]) / length;
        const dz = (b[1] - a[1]) / length;
        const panelWidth = length / count;
        const yaw = Math.atan2(dx, dz); // l'axe local +Z suit chaque tronçon
        for (let i = 0; i < count; i++) {
          const t = (i + 0.5) / count;
          const panel = source.clone(true);
          panel.scale.set(baseScale.x, baseScale.y, baseScale.z * panelWidth / targetWidth);
          panel.rotation.y = yaw;
          panel.position.set(
            a[0] + (b[0] - a[0]) * t - centerX * panel.scale.x,
            -baseY * panel.scale.y,
            a[1] + (b[1] - a[1]) * t - centerZ * panel.scale.z,
          );
          panel.traverse((object) => {
            if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; }
          });
          this.add(panel);
        }
      }
    }).catch((error) => {
      console.warn('Chargement du modèle de clôture impossible ; seuls les poteaux restent visibles.', error);
    });
  }

  // --- Forêt (de l'autre côté de la route et autour du terrain) ----------------

  _buildForest() {
    const rng = this._rng;
    const cell = 5.5;
    const spots = []; // [x, z, taille]
    for (let x = -85; x < 85; x += cell) {
      for (let z = -95; z < 40; z += cell) {
        const px = x + rng.range(0, cell);
        const pz = z + rng.range(0, cell);
        const onRoad = Math.abs(pz) < 7.0;
        const inPlot = px > -24.5 && px < 24.5 && pz > -48.5 && pz < -4.0;
        const inVillage = px > VILLAGE.x0 - 4 && px < VILLAGE.x1 + 4 && pz > 5.0 && pz < 20.0;
        if (!onRoad && !inPlot) {
          const size = rng.range(1.0, 1.9); // tiré même dans le village : le décor du terrain reste identique aux sauvegardes
          if (!inVillage) spots.push([px, pz, size]);
        }
      }
    }
    const palette = ['#3F7A2E', '#4E8530', '#5B9132', '#6FA83B'].map((c) => new THREE.Color(c));
    this._buildFarForest(palette);
    const trunks = new THREE.InstancedMesh(trunkGeometry(6), this._bark, spots.length);
    const canopies = new THREE.InstancedMesh(canopyGeometry(8, 4), this._mat('#FFFFFF'), spots.length);
    spots.forEach(([x, z, s], i) => {
      const yaw = rng.range(0, Math.PI * 2);
      trunks.setMatrixAt(i, compose(x, 0.86 * s, z, yaw, s));
      canopies.setMatrixAt(i, compose(x, 0, z, yaw, s));
      canopies.setColorAt(i, palette[rng.randi(palette.length)]);
    });
    for (const m of [trunks, canopies]) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.computeBoundingSphere();
      this.add(m);
    }
  }

  /** Forêt lointaine : de simples boules vertes, pour que la forêt continue jusqu'à l'horizon. */
  _buildFarForest(palette) {
    const rng = this._rng;
    const spots = [];
    const cell = 10.0;
    for (let x = -250; x < 250; x += cell) {
      for (let z = -260; z < 130; z += cell) {
        const px = x + rng.range(0, cell);
        const pz = z + rng.range(0, cell);
        const near = px > -90 && px < 90 && pz > -100 && pz < 45;
        if (!near && Math.abs(pz) > 7.0) spots.push([px, pz, rng.range(1.2, 2.2)]);
      }
    }
    const mm = new THREE.InstancedMesh(ball(6, 3), this._mat('#FFFFFF'), spots.length);
    spots.forEach(([x, z, s], i) => {
      mm.setMatrixAt(i, compose(x, 3.1 * s, z, 0, 2.4 * s, 2.6 * s, 2.4 * s));
      mm.setColorAt(i, palette[rng.randi(palette.length)]);
    });
    mm.computeBoundingSphere();
    this.add(mm); // trop loin pour porter une ombre visible
  }

  // --- Sur ton terrain : arbres, cailloux, hautes herbes ------------------------

  /** Cherche une place libre (hors allée d'entrée et loin des autres obstacles). */
  _freeSpot(ax, ay, aw, ah, radius) {
    const rng = this._rng;
    const c = SPAWN_CLEAR;
    for (let i = 0; i < 60; i++) {
      const x = rng.range(ax, ax + aw);
      const y = rng.range(ay, ay + ah);
      if (x >= c.x - radius && x <= c.x + c.w + radius && y >= c.y - radius && y <= c.y + c.h + radius) continue;
      if (this.obstacles.every((o) => Math.hypot(x - o.x, y - o.z) >= o.r + radius + 0.9)) return [x, y];
    }
    return null;
  }

  _addDecor(node, kind, hp, radius, solid) {
    const index = this._decorCounts[kind] || 0;
    this._decorCounts[kind] = index + 1;
    node.userData = { kind, hp, radius, id: `${kind}:${index}` };
    this.decor.push(node);
    if (solid) this.obstacles.push({ x: node.position.x, z: node.position.z, r: radius });
  }

  _buildPlotTrees() {
    const rng = this._rng;
    const canopy = canopyGeometry(12, 6);
    const trunk = trunkGeometry(10);
    const leaves = ['#4E8530', '#5F9A36', '#3F7A2E'].map((c) => this._mat(c));
    for (let i = 0; i < 26; i++) {
      const scale = rng.range(1.0, 1.6);
      const spot = this._freeSpot(-20, -44, 40, 34, 0.4 * scale);
      if (!spot) continue;
      const tree = new THREE.Group();
      tree.position.set(spot[0], 0, spot[1]);
      tree.scale.setScalar(scale);
      tree.rotation.y = rng.range(0, Math.PI * 2);
      this.add(tree);
      this._mesh(trunk, this._bark, tree).position.y = 0.86;
      this._mesh(canopy, leaves[rng.randi(leaves.length)], tree);
      this._addDecor(tree, 'tree', 3, 0.38 * scale, true);
    }
  }

  _buildRocks() {
    const rng = this._rng;
    const stone = ball(7, 4);
    this._fallbackRockGeometry = stone;
    const mats = [this._mat('#8E7667'), this._mat('#7E7C78')];
    const tints = ['#E1D7C7', '#D1D0C8', '#C9B49A', '#B9ABA0'];
    for (let i = 0; i < 16; i++) {
      const size = rng.range(0.48, 1.35);
      const modelIndex = rng.randi(2);
      const stretchX = rng.range(0.84, 1.18);
      const stretchY = rng.range(0.80, 1.16);
      const stretchZ = rng.range(0.84, 1.18);
      const radius = size * Math.max(stretchX, stretchZ) * 0.88;
      const spot = this._freeSpot(-20, -44, 40, 36, radius);
      if (!spot) continue;
      const rock = new THREE.Group();
      rock.position.set(spot[0], 0, spot[1]);
      rock.rotation.y = rng.range(0, Math.PI * 2);
      this.add(rock);
      const mesh = this._mesh(stone, mats[rng.randi(mats.length)], rock);
      mesh.position.y = size * 0.25;
      mesh.scale.set(size, size * 0.65, size * 0.85);
      this._addDecor(rock, 'rock', size < 1.0 ? 3 : 5, radius, true);
      this._rockInstances.push({
        node: rock,
        fallback: mesh,
        modelIndex,
        size,
        stretchX,
        stretchY,
        stretchZ,
        tint: new THREE.Color(tints[rng.randi(tints.length)]),
        roughnessDelta: rng.range(-0.06, 0.08),
        provisionalRadius: radius,
      });
    }
  }

  _loadRockAssets() {
    loadRockAssets().then((models) => {
      if (this._disposed) return;
      const bounds = models.map((model) => {
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        return { box, width: size.x, height: Math.max(size.y, 0.001), depth: size.z };
      });

      for (const placement of this._rockInstances) {
        const { node, fallback } = placement;
        if (!node.parent) continue; // une pierre supprimée avant la fin du chargement ne réapparaît pas
        const boundsForModel = bounds[placement.modelIndex];
        const source = models[placement.modelIndex];
        const scaleX = placement.size * placement.stretchX / boundsForModel.height;
        const scaleY = placement.size * placement.stretchY / boundsForModel.height;
        const scaleZ = placement.size * placement.stretchZ / boundsForModel.height;
        const model = source.clone(true);
        const fit = new THREE.Group();
        fit.scale.set(scaleX, scaleY, scaleZ);
        fit.position.set(
          -(boundsForModel.box.min.x + boundsForModel.box.max.x) * 0.5 * scaleX,
          -boundsForModel.box.min.y * scaleY,
          -(boundsForModel.box.min.z + boundsForModel.box.max.z) * 0.5 * scaleZ,
        );
        fit.add(model);
        model.traverse((object) => {
          if (!object.isMesh) return;
          object.geometry = object.geometry.clone();
          this._rockGeometries.add(object.geometry);
          const tintMaterial = (material) => {
            const variant = material.clone();
            if (variant.color) variant.color.multiply(placement.tint);
            if (typeof variant.metalness === 'number') variant.metalness = 0;
            if (typeof variant.roughness === 'number') {
              variant.roughness = THREE.MathUtils.clamp(0.92 + placement.roughnessDelta, 0.84, 1);
            }
            this._disposables.push(variant);
            return variant;
          };
          object.material = Array.isArray(object.material)
            ? object.material.map(tintMaterial)
            : tintMaterial(object.material);
          object.castShadow = true;
          object.receiveShadow = true;
        });
        node.remove(fallback);
        node.add(fit);

        const actualRadius = Math.max(
          placement.provisionalRadius,
          boundsForModel.width * scaleX * 0.5,
          boundsForModel.depth * scaleZ * 0.5,
        );
        node.userData.radius = actualRadius;
        const obstacle = this.obstacles.find((item) => item.x === node.position.x && item.z === node.position.z);
        if (obstacle) obstacle.r = actualRadius;
      }
    }).catch((error) => {
      console.warn('Chargement des modèles de pierres impossible ; les cailloux de secours restent actifs.', error);
    });
  }

  /** Touffe d'herbe haute : une poignée de brins fins penchés, fusionnés en un maillage. */
  _grassClumpGeometry() {
    const rng = this._rng;
    const parts = [];
    for (let i = 0; i < 9; i++) {
      const h = rng.range(0.7, 1.3);
      const blade = new THREE.CylinderGeometry(0, 0.06, 1.0, 4, 1, true);
      blade.scale(1, h, 1);
      const lean = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rng.range(-0.4, 0.4), 0, rng.range(-0.4, 0.4), 'YXZ'));
      blade.applyMatrix4(lean);
      blade.translate(rng.range(-0.22, 0.22), 0.5 * h, rng.range(-0.22, 0.22));
      parts.push(blade);
    }
    const merged = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    return merged;
  }

  _buildGrass() {
    const rng = this._rng;
    const clump = this._grassClumpGeometry();
    const mats = [this._mat('#5E9A2A'), this._mat('#86B536')];
    const centers = [];
    for (let i = 0; i < 12; i++) centers.push([rng.range(-19, 19), rng.range(-43, -10)]);
    const c = SPAWN_CLEAR;
    for (let i = 0; i < 130; i++) {
      let x;
      let z;
      if (i < 90) {
        const ctr = centers[i % centers.length];
        x = ctr[0] + rng.range(-3.2, 3.2);
        z = ctr[1] + rng.range(-3.2, 3.2);
      } else {
        x = rng.range(-21, 21);
        z = rng.range(-45, -8);
      }
      if (Math.abs(x) > PLOT_X - 0.8 || z < PLOT_BACK + 0.8 || z > FENCE_Z - 1.0) continue;
      if (x >= c.x && x <= c.x + c.w && z >= c.y && z <= c.y + c.h) continue;
      const g = this._mesh(clump, mats[rng.randi(mats.length)]);
      g.position.set(x, 0, z);
      g.rotation.y = rng.range(0, Math.PI * 2);
      g.scale.setScalar(rng.range(0.8, 1.5));
      this._addDecor(g, 'tall_grass', 1, 0.25, false);
    }
  }
}
