// Vignettes des options (port de option_thumbs.gd) : rendues une par image dans un studio caché.
import * as THREE from 'three';
import { CharacterModel, loadCharacterAssets } from './model.js';
import { studioLights } from './preview.js';
import { applyPreset, defaultAppearance } from './options.js';

const SIZE = 192;
// Cadrage par clé : [hauteur de la caméra, distance]
const FRAMES = {
  gender: [0.62, 1.65], hair_style: [1.12, 1.55], eye_style: [1.07, 0.85], eye_size: [1.07, 0.85],
  brow_style: [1.09, 0.9], mouth_style: [1.0, 0.7], nose_style: [1.03, 0.65], beard_style: [1.0, 0.75],
  cheek_style: [1.03, 1.0], glasses_style: [1.07, 1.0], top_style: [0.72, 2.4],
};

/** Renvoie { request(key, index, appearance, img), clear(), destroy() } ; `img` est une balise <img>. */
export function createThumbs() {
  let renderer = null;
  let scene;
  let camera;
  let model;
  let queue = [];
  let busy = false;
  let alive = true;

  function setup() {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(SIZE, SIZE, false);
    renderer.setClearColor(0x000000, 0);
    scene = new THREE.Scene();
    studioLights(scene, 0.9, 0.9, -35, 25);
    camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
    model = new CharacterModel(defaultAppearance());
    scene.add(model);
  }

  function step() {
    if (!alive) return;
    const job = queue.shift();
    if (!job) { busy = false; return; }
    const app = job.key === 'gender' ? applyPreset(job.app, job.index) : { ...job.app, [job.key]: job.index };
    model.apply(app);
    const [y, z] = FRAMES[job.key] || [1.0, 1.5];
    camera.position.set(0, y, z);
    renderer.render(scene, camera);
    job.target.src = renderer.domElement.toDataURL();
    job.target.animate?.([{ opacity: 0 }, { opacity: 1 }], 150);
    requestAnimationFrame(step);
  }

  return {
    request(key, index, app, target) {
      queue.push({ key, index, app: { ...app }, target });
      if (busy) return;
      busy = true;
      loadCharacterAssets().then(() => {
        if (!alive) return;
        if (!renderer) setup();
        requestAnimationFrame(step);
      }).catch((e) => { busy = false; console.error('Vignettes indisponibles :', e); });
    },
    clear() { queue = []; },
    destroy() {
      alive = false;
      queue = [];
      model?.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
    },
  };
}
