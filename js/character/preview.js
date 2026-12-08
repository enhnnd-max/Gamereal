// Petit studio 3D : socle, lumière chaude, caméra fixe, personnage (port de character_preview.gd).
import * as THREE from 'three';
import { CharacterModel, loadCharacterAssets } from './model.js';

/** Lumières du studio. L'intensité vaut « énergie Godot × π ». */
export function studioLights(scene, ambient, sunEnergy, pitch, yaw) {
  scene.add(new THREE.AmbientLight('#FFF4E0', ambient * Math.PI));
  const sun = new THREE.DirectionalLight('#FFF1D6', sunEnergy * Math.PI);
  const rad = THREE.MathUtils.degToRad;
  sun.position.set(0, 0, 4).applyEuler(new THREE.Euler(rad(pitch), rad(yaw), 0, 'YXZ'));
  scene.add(sun);
  return sun;
}

/**
 * Renvoie { element, setAppearance, rotateBy, zoomBy, setDragging, destroy }.
 * `element` remplit son parent ; le rendu démarre dès que le modèle est chargé.
 */
export function createPreview(options = {}) {
  const {
    bgColor = '#D9EEF7', antialias = true, shadows = true, spinSpeed = 0, startYaw = 0, camDistance = 3.1,
  } = options;
  let appearance = options.appearance || {};
  const element = document.createElement('div');
  element.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden';
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
  element.appendChild(canvas);

  let renderer = null;
  let model = null;
  let pivot = null;
  let alive = true;
  let dragging = false;
  let raf = 0;
  let yaw = startYaw;
  let zoom = 1;
  let applyZoom = null;

  loadCharacterAssets().then(() => {
    if (!alive) return;
    renderer = new THREE.WebGLRenderer({ canvas, antialias });
    renderer.shadowMap.enabled = shadows;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(bgColor);
    const sun = studioLights(scene, 0.85, 1.0, -50, 35);
    if (shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -1.2, right: 1.2, top: 1.6, bottom: -1.2 });
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.01;
    }
    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
    camera.position.set(0, 0.62, camDistance);
    applyZoom = () => { camera.position.z = camDistance / zoom; };
    pivot = new THREE.Group();
    scene.add(pivot);
    // Socle : couleur du fond assombrie de 7 % (en sRGB).
    const discColor = new THREE.Color(bgColor).convertLinearToSRGB().multiplyScalar(0.93).convertSRGBToLinear();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.04, 48),
      new THREE.MeshStandardMaterial({ color: discColor, roughness: 1 }),
    );
    disc.position.y = -0.02;
    disc.receiveShadow = true;
    pivot.add(disc);
    model = new CharacterModel(appearance);
    pivot.add(model);

    let last = performance.now();
    let width = 0;
    let height = 0;
    const tick = (now) => {
      if (!alive) return;
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      // La scène est mise à l'échelle en CSS : on rend à la taille réellement affichée.
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(rect.width * ratio);
      const h = Math.round(rect.height * ratio);
      if (!w || !h) return;
      if (w !== width || h !== height) {
        width = w;
        height = h;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      if (!dragging) yaw += spinSpeed * dt;
      pivot.rotation.y = yaw;
      model.update(dt);
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);
  }).catch((e) => { console.error('Aperçu du personnage indisponible :', e); });

  return {
    element,
    get model() { return model; },
    setAppearance(app, animate = true) {
      appearance = app;
      if (!model) return;
      model.apply(app);
      if (animate) model.bounce();
    },
    setDragging(v) { dragging = v; },
    rotateBy(angle) { yaw += angle; },
    zoomBy(amount) {
      zoom = THREE.MathUtils.clamp(zoom + amount, 0.75, 1.8);
      applyZoom?.();
    },
    destroy() {
      if (!alive) return;
      alive = false;
      cancelAnimationFrame(raf);
      model?.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss(); // le navigateur limite le nombre de contextes WebGL
      element.remove();
    },
  };
}
