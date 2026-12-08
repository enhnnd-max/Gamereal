// Formes de base du personnage, avec les mêmes dimensions que les maillages Godot.
import * as THREE from 'three';

const cache = new Map();
const cached = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};
const UP = new THREE.Vector3(0, 1, 0);
const rad = THREE.MathUtils.degToRad;

export const sphere = (r) => cached(`s${r}`, () => new THREE.SphereGeometry(r, 32, 16));
/** `h` = hauteur totale, comme CapsuleMesh. */
export const capsule = (r, h, cap = 8, radial = 24) =>
  cached(`c${r},${h},${radial}`, () => new THREE.CapsuleGeometry(r, h - 2 * r, cap, radial));
export const disc = (r, h, segs = 32) => cached(`d${r},${h},${segs}`, () => new THREE.CylinderGeometry(r, r, h, segs));
export const cone = (r, h) => cached(`k${r},${h}`, () => new THREE.ConeGeometry(r, h, 12));
export const box = (x, y, z) => cached(`b${x},${y},${z}`, () => new THREE.BoxGeometry(x, y, z));
export const torus = (inner, outer) =>
  cached(`t${inner},${outer}`, () => new THREE.TorusGeometry((inner + outer) / 2, (outer - inner) / 2, 8, 32));

export function add(parent, geometry, material, pos = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...pos);
  m.scale.set(...scale);
  m.rotation.order = 'YXZ'; // ordre des angles de Godot
  parent.add(m);
  return m;
}

/** Barre arrondie entre deux points (monture, cils, sourcils). */
export function addBar(parent, a, b, r, material) {
  const va = new THREE.Vector3(...a);
  const dir = new THREE.Vector3(...b).sub(va);
  const len = dir.length();
  const m = add(parent, capsule(r, len + 2 * r, 2, 8), material, va.clone().addScaledVector(dir, 0.5).toArray());
  if (len > 0.0001) m.quaternion.setFromUnitVectors(UP, dir.divideScalar(len));
  return m;
}

/** Triangles plats dans le plan XY, normale +Z. */
function flat(points) {
  const g = new THREE.BufferGeometry();
  const pos = [];
  const nor = [];
  for (const [x, y] of points) { pos.push(x, y, 0); nor.push(0, 0, 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
const polar = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];

/** Ruban en arc de cercle (yeux joyeux, bouche). Degrés, 0° = droite. */
export const arc = (radius, width, a0, a1, segs = 12) =>
  cached(`a${radius},${width},${a0},${a1},${segs}`, () => {
    const pts = [];
    const inner = radius - width / 2;
    const outer = radius + width / 2;
    for (let i = 0; i < segs; i++) {
      const aa = rad(a0 + ((a1 - a0) * i) / segs);
      const ab = rad(a0 + ((a1 - a0) * (i + 1)) / segs);
      const p0 = polar(inner, aa); const p1 = polar(outer, aa);
      const p2 = polar(outer, ab); const p3 = polar(inner, ab);
      pts.push(p0, p1, p2, p0, p2, p3);
    }
    return flat(pts);
  });

/** Secteur plein (demi-disque). */
export const sector = (radius, a0, a1, segs = 16) =>
  cached(`q${radius},${a0},${a1}`, () => {
    const pts = [];
    for (let i = 0; i < segs; i++) {
      pts.push([0, 0], polar(radius, rad(a0 + ((a1 - a0) * i) / segs)), polar(radius, rad(a0 + ((a1 - a0) * (i + 1)) / segs)));
    }
    return flat(pts);
  });

/** Étoile à 5 branches, pointe vers le haut. */
export const star = (out, inn) =>
  cached(`e${out},${inn}`, () => {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      pts.push([0, 0], polar(i % 2 ? inn : out, rad(90 + i * 36)), polar(i % 2 ? out : inn, rad(90 + (i + 1) * 36)));
    }
    return flat(pts);
  });

/** Cœur plein ; `size` ≈ demi-largeur. */
export const heart = (size, segs = 28) =>
  cached(`h${size}`, () => {
    const k = size / 16;
    const point = (t) => [
      16 * Math.sin(t) ** 3 * k,
      (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k,
    ];
    const pts = [];
    for (let i = 0; i < segs; i++) {
      pts.push([0, 2 * k], point((Math.PI * 2 * (i + 1)) / segs), point((Math.PI * 2 * i) / segs));
    }
    return flat(pts);
  });

/** Calotte des cheveux : demi-sphère fermée par un disque (SphereMesh hémisphère). */
export const dome = (r) => cached(`m${r}`, () => new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2));
export const domeBase = (r) => cached(`mb${r}`, () => new THREE.CircleGeometry(r, 32).rotateX(Math.PI / 2));
