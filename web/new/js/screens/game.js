// Ton terrain au bord de la route : sol, forêt, ciel et ton personnage (port de game_world.gd).
// Joystick à gauche pour marcher (dans la direction où regarde la caméra),
// glisser à droite pour tourner la caméra dans tous les sens.
// Clavier : ZQSD / flèches pour marcher, A et E pour tourner la caméra.
import * as THREE from 'three';
import { createScreen, goto } from '../scenes.js';
import { C, el, label, makeIconButton } from '../ui.js';
import { audio } from '../audio.js';
import { save } from '../save.js';
import { sanitize } from '../character/options.js';
import { CharacterModel, loadCharacterAssets } from '../character/model.js';
import { Land } from '../game/land.js';
import { createEnvironment } from '../game/environment.js';
import { createTouchControls } from '../game/touch_controls.js';

const TAU = Math.PI * 2;
const lerpAngle = (from, to, w) => {
  const d = ((((to - from) % TAU) + TAU * 1.5) % TAU) - Math.PI;
  return from + d * w;
};
const moveToward = (from, to, step) => (Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step);

const CAM_HEIGHT = 0.9; // point visé, à hauteur de poitrine
const CAM_DISTANCE = 4.8; // cadrage rapproché : le personnage doit rester lisible sur mobile
const CAM_FOV = 46;
const START_PITCH = 0.45; // vue trois-quarts
const PITCH_MIN = 0.10; // presque à l'horizontale
const PITCH_MAX = 1.30; // presque vue du dessus
const LOOK_SENS = 0.0045; // radians par pixel glissé (pixels de la scène 1920x1080)
const KEY_LOOK_SPEED = 1.8;
const WALK_SPEED = 3.4;
const DEADZONE = 0.12;
const MOVE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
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

  // --- Commandes : joystick à gauche, caméra à droite, clavier --------------------
  const touchLayer = el('div', '', { position: 'absolute', inset: '0', pointerEvents: 'none' });
  root.insertBefore(touchLayer, content);
  const touch = createTouchControls(canvas, touchLayer);
  const keys = new Set();
  const onKey = (e) => {
    if (e.type === 'keydown') keys.add(e.code); else keys.delete(e.code);
    if (MOVE_KEYS.has(e.code)) e.preventDefault(); // pas de défilement avec les flèches
  };
  const onBlur = () => { keys.clear(); touch.reset(); };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('blur', onBlur);
  let walk = 0;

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

  /** Caméra (glisser à droite ou touches A / E) puis déplacement (joystick + ZQSD / flèches). */
  function updatePlayer(delta) {
    const look = touch.consumeLook();
    yaw -= look.x * LOOK_SENS;
    pitch = THREE.MathUtils.clamp(pitch + look.y * LOOK_SENS, PITCH_MIN, PITCH_MAX);
    if (keys.has('KeyQ')) yaw += KEY_LOOK_SPEED * delta;
    if (keys.has('KeyE')) yaw -= KEY_LOOK_SPEED * delta;

    // Touches physiques : ZQSD sur un clavier AZERTY, WASD sur QWERTY.
    let vx = touch.moveVector.x;
    let vy = touch.moveVector.y;
    if (keys.has('KeyW') || keys.has('ArrowUp')) vy += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) vy -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) vx += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) vx -= 1;
    const len = Math.hypot(vx, vy);
    if (len > 1) { vx /= len; vy /= len; }
    let amount = Math.min(1, len);
    if (amount < DEADZONE || !model) amount = 0;
    if (amount > 0) {
      // « Haut » sur le joystick = tout droit devant la caméra, quelle que soit son orientation.
      const dx = -Math.sin(yaw) * vy + Math.cos(yaw) * vx;
      const dz = -Math.cos(yaw) * vy - Math.sin(yaw) * vx;
      const dl = Math.hypot(dx, dz) || 1;
      const step = WALK_SPEED * amount * delta;
      const next = land.walkable({ x: player.position.x + (dx / dl) * step, z: player.position.z + (dz / dl) * step });
      next.y = THREE.MathUtils.lerp(player.position.y, next.y, 1 - Math.exp(-14 * delta)); // descente en douceur
      player.position.copy(next);
      const target = Math.atan2(dx, dz); // le modèle regarde vers +Z
      model.rotation.y = lerpAngle(model.rotation.y, target, 1 - Math.exp(-12 * delta));
    }
    walk = moveToward(walk, amount, delta * 6);
    if (model) model.walkAmount = walk;
  }

  function updateCamera(delta) {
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
    updatePlayer(delta);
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
      touch.destroy();
      audio.stopAmbience();
      model?.dispose();
      land.dispose();
      env.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // le navigateur limite le nombre de contextes WebGL
    },
  };
}
