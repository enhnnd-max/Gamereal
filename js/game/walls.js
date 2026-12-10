// Les murs construits sur le terrain. Un mur va d'un coin de la grille à un autre
// (droit ou à 45°) : { x1, z1, x2, z2, h }. Cases de 1 m, hauteur en mètres.
import * as THREE from 'three';
import { PLAYER_RADIUS, PLOT_X, PLOT_BACK, FENCE_Z, segDist } from './land.js';

export const WALL_THICKNESS = 0.2;
export const HEIGHT_MIN = 1;
export const HEIGHT_MAX = 5;
export const HEIGHT_STEP = 0.5;
// Zone constructible : à 1 m des clôtures.
export const BUILD = { x0: -PLOT_X + 1, x1: PLOT_X - 1, z0: PLOT_BACK + 1, z1: FENCE_Z - 1 };

export const inBuildZone = (x, z) => x >= BUILD.x0 && x <= BUILD.x1 && z >= BUILD.z0 && z <= BUILD.z1;

/** Nombre de cases couvertes et direction d'un mur. */
export function wallSteps(w) {
  const dx = w.x2 - w.x1;
  const dz = w.z2 - w.z1;
  return { n: Math.max(Math.abs(dx), Math.abs(dz)), sx: Math.sign(dx), sz: Math.sign(dz) };
}

export const wallLength = (w) => Math.hypot(w.x2 - w.x1, w.z2 - w.z1);

/** Les morceaux d'une case d'un mur, pour interdire deux murs superposés. */
function unitKeys(w) {
  const { n, sx, sz } = wallSteps(w);
  const keys = [];
  for (let i = 0; i < n; i++) {
    const a = `${w.x1 + sx * i},${w.z1 + sz * i}`;
    const b = `${w.x1 + sx * (i + 1)},${w.z1 + sz * (i + 1)}`;
    keys.push(a < b ? `${a}|${b}` : `${b}|${a}`);
  }
  return keys;
}

export class Walls extends THREE.Group {
  constructor(saved = []) {
    super();
    this.list = [];
    this._geometry = new THREE.BoxGeometry(1, 1, 1);
    const mat = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
    this._mats = {
      wall: mat('#F4E3C1'), selected: mat('#FFD966'), cap: mat('#8A6A4F'), base: mat('#B08B66'),
      ok: mat('#3DB08C', { transparent: true, opacity: 0.7, depthWrite: false }),
      bad: mat('#E0605A', { transparent: true, opacity: 0.7, depthWrite: false }),
    };
    for (const c of saved) {
      const [x1, z1, x2, z2, h] = c;
      this.add3D({ x1, z1, x2, z2, h });
    }
  }

  /** Construit le dessin d'un mur : le pan, la plinthe et la lisse du dessus. */
  createMesh(w, material = this._mats.wall) {
    const group = new THREE.Group();
    const length = wallLength(w) + WALL_THICKNESS; // les angles se rejoignent
    const part = (m, y, height, thickness) => {
      const mesh = new THREE.Mesh(this._geometry, m);
      mesh.scale.set(length + (thickness - WALL_THICKNESS), height, thickness);
      mesh.position.y = y;
      mesh.castShadow = mesh.receiveShadow = !material.transparent;
      group.add(mesh);
    };
    part(material, w.h / 2, w.h, WALL_THICKNESS);
    const trim = !material.transparent;
    if (trim) {
      part(this._mats.base, 0.08, 0.16, WALL_THICKNESS + 0.04);
      part(this._mats.cap, w.h + 0.03, 0.08, WALL_THICKNESS + 0.05);
    }
    group.position.set((w.x1 + w.x2) / 2, 0, (w.z1 + w.z2) / 2);
    group.rotation.y = -Math.atan2(w.z2 - w.z1, w.x2 - w.x1);
    return group;
  }

  previewMaterial(ok) { return ok ? this._mats.ok : this._mats.bad; }

  add3D(w) {
    w.mesh = this.createMesh(w);
    w.mesh.userData.wall = w;
    this.list.push(w);
    this.add(w.mesh);
    return w;
  }

  /** Reconstruit un mur après un changement de taille. */
  refresh(w, selected = false) {
    w.mesh.removeFromParent();
    w.mesh = this.createMesh(w, selected ? this._mats.selected : this._mats.wall);
    w.mesh.userData.wall = w;
    this.add(w.mesh);
  }

  delete(w) {
    const i = this.list.indexOf(w);
    if (i < 0) return;
    this.list.splice(i, 1);
    w.mesh.removeFromParent();
  }

  /** `w` recouvre-t-il un autre mur ? (`ignore` : le mur qu'on est en train de modifier) */
  overlaps(w, ignore = null) {
    const keys = new Set(unitKeys(w));
    return this.list.some((other) => other !== ignore && unitKeys(other).some((k) => keys.has(k)));
  }

  /** Mur touché par un rayon (clic), ou null. */
  pick(raycaster) {
    const hit = raycaster.intersectObjects(this.children, true)[0];
    let node = hit?.object;
    while (node && !node.userData.wall) node = node.parent;
    return node?.userData.wall || null;
  }

  /** Repousse le personnage hors des murs. */
  pushOut(x, z) {
    const min = PLAYER_RADIUS + WALL_THICKNESS / 2;
    for (let pass = 0; pass < 2; pass++) {
      for (const w of this.list) {
        if (segDist({ x, y: z }, { x: w.x1, y: w.z1 }, { x: w.x2, y: w.z2 }) >= min) continue;
        const abx = w.x2 - w.x1;
        const abz = w.z2 - w.z1;
        const t = THREE.MathUtils.clamp(((x - w.x1) * abx + (z - w.z1) * abz) / (abx * abx + abz * abz), 0, 1);
        const cx = w.x1 + abx * t;
        const cz = w.z1 + abz * t;
        let nx = x - cx;
        let nz = z - cz;
        let d = Math.hypot(nx, nz);
        if (d < 0.0001) { nx = -abz; nz = abx; d = Math.hypot(nx, nz); }
        x = cx + (nx / d) * min;
        z = cz + (nz / d) * min;
      }
    }
    return { x, z };
  }

  /** Distance de caméra à ne pas dépasser pour qu'un mur ne cache pas le personnage. */
  cameraLimit(pivot, dir, wanted, minDistance) {
    for (const w of this.list) {
      const ex = w.x2 - w.x1;
      const ez = w.z2 - w.z1;
      const den = dir.x * ez - dir.z * ex;
      if (Math.abs(den) < 0.0001) continue;
      const ox = w.x1 - pivot.x;
      const oz = w.z1 - pivot.z;
      const s = (ox * ez - oz * ex) / den; // le long de la visée
      const t = (ox * dir.z - oz * dir.x) / den; // le long du mur
      if (s <= 0 || s >= wanted || t < 0 || t > 1 || pivot.y + dir.y * s > w.h + 0.2) continue;
      wanted = Math.max(minDistance, s - 0.3);
    }
    return wanted;
  }

  serialize() { return this.list.map((w) => [w.x1, w.z1, w.x2, w.z2, w.h]); }

  dispose() {
    this._geometry.dispose();
    Object.values(this._mats).forEach((m) => m.dispose());
  }
}
