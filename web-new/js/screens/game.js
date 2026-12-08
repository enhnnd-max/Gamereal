// Ton terrain au bord de la route : sol, forêt, ciel et ton personnage (port de game_world.gd).
// Étape 5 : le décor et la caméra libre. Le personnage attend au portail ; il marchera à l'étape 6.
// Glisser pour tourner la caméra ; clavier : A et E (touches Q et E physiques) pour tourner.
import * as THREE from 'three';
import { createScreen, goto } from '../scenes.js';
import { C, el, label, makeIconButton } from '../ui.js';
import { audio } from '../audio.js';
import { save } from '../save.js';
import { sanitize } from '../character/options.js';
import { CharacterModel, loadCharacterAssets } from '../character/model.js';
import { Land } from '../game/land.js';
import { createEnvironment } from '../game/environment.js';

const CAM_HEIGHT = 0.9; // point visé, à hauteur de poitrine
const CAM_DISTANCE = 4.8; // cadrage rapproché : le personnage doit rester lisible sur mobile
const CAM_FOV = 46;
const START_PITCH = 0.45; // vue trois-quarts
const PITCH_MIN = 0.10; // presque à l'horizontale
const PITCH_MAX = 1.30; // presque vue du dessus
const LOOK_SENS = 0.0045; // radians par pixel glissé (pixels de la scène 1920x1080)
const KEY_LOOK_SPEED = 1.8;
const MAX_PIXEL_RATIO = 1.5; // assez net sur mobile sans faire chauffer le téléphone

export function gameScreen() {
  const data = save.playingSlot >= 0 ? save.get(save.playingSlot) : {};
  const { root, content } = createScreen('#F3C6C0');

  const canvas = el('canvas', '', { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', touchAction: 'none' });
  root.insertBefore(canvas, content);
  content.style.pointerEvents = 'none';
  content.style.padding = `calc(50px + env(safe-area-inset-top) / var(--s)) calc(70px + env(safe-area-inset-right) / var(--s)) 0 calc(70px + env(safe-area-inset-left) / var(--s))`;

  // --- Interface ---------------------------------------------------------------
  const top = el('div', 'hbox', { position: 'relative', alignItems: 'center' });
  const back = makeIconButton('Menu', 'chevron', C.CREAM_BTN, C.CREAM_LIP, 260, 90, 36);
  back.style.pointerEvents = 'auto';
  top.appendChild(back);
  const who = label(String(data.name || ''), 50, C.TEXT, 'display');
  Object.assign(who.style, {
    position: 'absolute', left: '50%', transform: 'translateX(-50%)', WebkitTextStroke: '12px #fff', paintOrder: 'stroke fill',
  });
  top.appendChild(who);
  content.appendChild(top);

  // --- Monde 3D ----------------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const env = createEnvironment(scene);
  const land = new Land();
  scene.add(land);
  land.restoreDug(data.dug);
  land.restoreLawn(data.lawn);

  const player = new THREE.Group();
  player.position.copy(land.spawnPosition()); // à l'entrée du terrain
  scene.add(player);
  let model = null;

  const camera = new THREE.PerspectiveCamera(CAM_FOV, 16 / 9, 0.1, 1500);
  const pivot = new THREE.Object3D();
  pivot.rotation.order = 'YXZ';
  pivot.position.copy(player.position).y += CAM_HEIGHT;
  pivot.add(camera);
  camera.position.set(0, 0, CAM_DISTANCE);
  scene.add(pivot);
  let yaw = 0; // 0 = caméra derrière le personnage, qui regarde vers le fond du terrain
  let pitch = START_PITCH;

  // --- Commandes : glisser pour tourner la caméra -------------------------------
  let lookId = null;
  let lastX = 0;
  let lastY = 0;
  const scale = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--s')) || 1;
  canvas.addEventListener('pointerdown', (e) => {
    if (lookId !== null) return;
    lookId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    const s = scale();
    yaw -= ((e.clientX - lastX) / s) * LOOK_SENS;
    pitch = THREE.MathUtils.clamp(pitch + ((e.clientY - lastY) / s) * LOOK_SENS, PITCH_MIN, PITCH_MAX);
    lastX = e.clientX;
    lastY = e.clientY;
  });
  const release = (e) => { if (e.pointerId === lookId) lookId = null; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  const keys = new Set();
  const onKey = (e) => { if (e.type === 'keydown') keys.add(e.code); else keys.delete(e.code); };
  const onBlur = () => keys.clear();
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('blur', onBlur);

  // --- Boucle ------------------------------------------------------------------
  const forward = new THREE.Vector3();
  let alive = true;
  let raf = 0;
  let last = performance.now();
  let width = 0;
  let height = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const w = Math.round(rect.width * ratio);
    const h = Math.round(rect.height * ratio);
    if (!w || !h || (w === width && h === height)) return !!(w && h);
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    return true;
  }

  function updateCamera(delta) {
    if (keys.has('KeyQ')) yaw += KEY_LOOK_SPEED * delta;
    if (keys.has('KeyE')) yaw -= KEY_LOOK_SPEED * delta;
    const target = player.position.clone();
    target.y += CAM_HEIGHT;
    pivot.position.lerp(target, 1 - Math.exp(-10 * delta));
    pivot.rotation.set(-pitch, yaw, 0);
    pivot.updateMatrixWorld(true);
    forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    env.update(camera, pivot.position, forward);
  }

  function render(now) {
    if (!alive) return;
    raf = requestAnimationFrame(render);
    const delta = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!resize()) return;
    updateCamera(delta);
    model?.update(delta);
    renderer.render(scene, camera);
  }

  // Prêt quand le personnage est créé et que les shaders sont compilés (l'écran « Lumies » attend ça).
  const ready = loadCharacterAssets()
    .then(() => {
      if (!alive) return;
      model = new CharacterModel(sanitize(data.appearance || {}));
      model.rotation.y = Math.PI; // dos à la caméra au départ
      player.add(model);
    })
    .catch((e) => console.error('Personnage indisponible :', e))
    .then(() => {
      if (!alive) return null;
      resize();
      updateCamera(1);
      return renderer.compileAsync ? renderer.compileAsync(scene, camera) : renderer.compile(scene, camera);
    })
    .catch(() => {})
    .then(() => {
      if (alive) raf = requestAnimationFrame(render);
    });

  audio.startLandAmbience();

  let leaving = false;
  function leave() {
    if (leaving) return;
    leaving = true;
    audio.stopAmbience();
    goto('play_menu');
  }
  back.addEventListener('click', leave);

  return {
    root,
    ready,
    onBack: leave,
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      audio.stopAmbience();
      model?.dispose();
      land.dispose();
      env.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // le navigateur limite le nombre de contextes WebGL
    },
  };
}
