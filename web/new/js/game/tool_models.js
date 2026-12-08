// Les outils en 3D tenus en main, construits en code (port de tool_models.gd).
// L'origine = la poignée dans la main ; le manche part vers -Y, la tête est au bout.
import * as THREE from 'three';

const WOOD = '#A9764B';
const WOOD_DARK = '#7A5233';
const STEEL = '#AEB9C2';
const EDGE = '#E8EEF2';
const rad = THREE.MathUtils.degToRad;

const mats = new Map();
function mat(color) {
  if (!mats.has(color)) mats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 }));
  return mats.get(color);
}

function add(root, geometry, color, pos, rotDeg) {
  const m = new THREE.Mesh(geometry, mat(color));
  m.position.set(...pos);
  if (rotDeg) m.rotation.set(rad(rotDeg[0]), rad(rotDeg[1]), rad(rotDeg[2]), 'YXZ');
  root.add(m);
  return m;
}

const box = (root, size, pos, color, rotDeg) => add(root, new THREE.BoxGeometry(...size), color, pos, rotDeg);
/** Manche : cylindre le long de Y. */
const rod = (root, length, r, pos, color) => add(root, new THREE.CylinderGeometry(r, r, length, 8, 1), color, pos);
/** Pointe de pioche : petit cône (rotDeg tourne l'axe Y vers l'extérieur). */
const cone = (root, pos, rotDeg, color) => add(root, new THREE.CylinderGeometry(0, 0.03, 0.09, 8, 1), color, pos, rotDeg);

/** Barre arrondie entre deux points. */
function bar(root, a, b, r, color) {
  const dir = b.clone().sub(a);
  const length = dir.length();
  const m = add(root, new THREE.CapsuleGeometry(r, length, 2, 8), color, a.clone().add(b).multiplyScalar(0.5).toArray());
  if (length > 0.0001) m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.divideScalar(length));
  return m;
}

const BUILDERS = {
  hammer(root) {
    rod(root, 0.34, 0.015, [0, -0.12, 0], WOOD);
    box(root, [0.07, 0.08, 0.17], [0, -0.3, 0], STEEL);
    box(root, [0.075, 0.05, 0.03], [0, -0.3, 0.1], EDGE);
  },
  /** Petit sac de graines tenu au creux de la main. */
  grass_seed(root) {
    const sack = new THREE.SphereGeometry(1, 12, 7);
    sack.scale(0.085, 0.075, 0.085);
    add(root, sack, '#D8B778', [0, -0.07, 0.04]);
    box(root, [0.1, 0.02, 0.02], [0, -0.005, 0.04], '#4E8530');
  },
  axe(root) {
    rod(root, 0.46, 0.014, [0, -0.15, 0], WOOD);
    box(root, [0.03, 0.05, 0.05], [0, -0.31, -0.01], STEEL);
    box(root, [0.022, 0.12, 0.17], [0, -0.31, 0.07], STEEL);
    box(root, [0.012, 0.13, 0.02], [0, -0.31, 0.16], EDGE);
  },
  pickaxe(root) {
    rod(root, 0.46, 0.014, [0, -0.15, 0], WOOD);
    box(root, [0.032, 0.032, 0.34], [0, -0.35, 0], STEEL);
    cone(root, [0, -0.35, 0.2], [90, 0, 0], STEEL);
    cone(root, [0, -0.35, -0.2], [-90, 0, 0], STEEL);
  },
  shovel(root) {
    rod(root, 0.42, 0.014, [0, -0.12, 0], WOOD);
    box(root, [0.1, 0.022, 0.022], [0, 0.09, 0], WOOD_DARK);
    box(root, [0.13, 0.17, 0.014], [0, -0.40, 0], STEEL);
    box(root, [0.092, 0.092, 0.014], [0, -0.485, 0], STEEL, [0, 0, 45]);
  },
  scythe(root) {
    rod(root, 0.62, 0.014, [0, -0.2, 0], WOOD);
    box(root, [0.07, 0.02, 0.02], [0.035, -0.05, 0], WOOD_DARK);
    box(root, [0.07, 0.02, 0.02], [0.035, -0.22, 0], WOOD_DARK);
    // Lame courbe : une courbe de Bézier découpée en petits segments.
    const p0 = new THREE.Vector3(0, -0.5, 0);
    const p1 = new THREE.Vector3(0, -0.6, 0.22);
    const p2 = new THREE.Vector3(0, -0.4, 0.38);
    let prev = p0;
    for (let i = 1; i <= 6; i++) {
      const t = i / 6;
      const u = 1 - t;
      const p = p0.clone().multiplyScalar(u * u).addScaledVector(p1, 2 * u * t).addScaledVector(p2, t * t);
      bar(root, prev, p, 0.014, STEEL);
      prev = p;
    }
  },
};

/** Construit l'outil `toolId` (groupe vide si l'outil est inconnu). */
export function buildTool(toolId) {
  const root = new THREE.Group();
  BUILDERS[toolId]?.(root);
  return root;
}
