// Ton terrain au bord de la route : sol, forêt, ciel et ton personnage (port de game_world.gd).
// Joystick à gauche pour marcher (dans la direction où regarde la caméra),
// glisser à droite pour tourner la caméra dans tous les sens.
// Clavier : ZQSD / flèches pour marcher, A et E pour tourner la caméra,
// F ou Espace pour frapper avec l'outil en main, I ou Tab pour ouvrir le sac.
import * as THREE from 'three';
import { createScreen, goto } from '../scenes.js';
import { C, el, label, icon, makeIconButton, makeRoundButton } from '../ui.js';
import { audio } from '../audio.js';
import { save } from '../save.js';
import { sanitize } from '../character/options.js';
import { CharacterModel, loadCharacterAssets } from '../character/model.js';
import { Land } from '../game/land.js';
import { createEnvironment } from '../game/environment.js';
import { createTouchControls } from '../game/touch_controls.js';
import { createInventory } from '../game/inventory_panel.js';
import { buildTool } from '../game/tool_models.js';
import { info, isEquippable, normalizeItems } from '../game/items.js';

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
const SWING_REACH = 1.4; // distance (bord de la cible) à laquelle un coup d'outil porte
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

  const hint = label('Glisse à gauche pour avancer · à droite, haut ou bas, pour changer de vue', 38, C.TEXT, 'body-bold');
  Object.assign(hint.style, {
    position: 'absolute', left: 0, right: 0, bottom: 'calc(60px + env(safe-area-inset-bottom) / var(--s))', textAlign: 'center',
    WebkitTextStroke: '10px #fff', paintOrder: 'stroke fill', pointerEvents: 'none',
  });
  root.appendChild(hint);
  hint.animate([{ opacity: 1 }, { opacity: 1, offset: 7 / 8.5 }, { opacity: 0 }], { duration: 8500, fill: 'forwards' });

  // Petit message qui apparaît puis s'efface (mauvais outil, etc.).
  const toast = label('', 42, C.TEXT, 'display');
  Object.assign(toast.style, {
    position: 'absolute', left: 0, right: 0, bottom: '280px', textAlign: 'center', opacity: 0,
    WebkitTextStroke: '12px #fff', paintOrder: 'stroke fill', pointerEvents: 'none',
  });
  root.appendChild(toast);
  function showToast(text) {
    toast.textContent = text;
    toast.getAnimations().forEach((a) => a.cancel());
    toast.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 / 2.15 }, { opacity: 1, offset: 1.75 / 2.15 }, { opacity: 0 }], { duration: 2150 });
  }

  // --- Sac et outil en main ----------------------------------------------------
  let items = normalizeItems(data);
  let equipped = isEquippable(data.equipped) ? data.equipped : '';
  /** Écrit des changements dans la sauvegarde de la partie en cours. */
  function saveData(changes) {
    if (save.playingSlot < 0) return;
    const d = save.get(save.playingSlot);
    if (!d.name) return;
    save.set(save.playingSlot, { ...d, ...changes });
  }
  saveData({ items }); // les outils et graines du départ sont dans le sac

  const safeRight = 'env(safe-area-inset-right) / var(--s)';
  // Bouton permanent, comme l'accès à la poche dans Animal Crossing.
  const bagButton = makeRoundButton('bag', C.CREAM_BTN, C.CREAM_LIP, 88);
  Object.assign(bagButton.style, { position: 'absolute', right: `calc(70px + ${safeRight})`, top: 'calc(52px + env(safe-area-inset-top) / var(--s))' });
  root.appendChild(bagButton);

  // Le bouton d'action de l'outil en main (visible seulement quand un outil est équipé).
  const actionButton = makeRoundButton('axe', C.YELLOW, C.YELLOW_LIP, 150);
  Object.assign(actionButton.style, { position: 'absolute', right: `calc(110px + ${safeRight})`, bottom: 'calc(120px + env(safe-area-inset-bottom) / var(--s))' });
  root.appendChild(actionButton);
  actionButton.addEventListener('click', () => trySwing());

  /** Petit rebond d'un bouton (nouvel objet dans le sac, ouverture…). */
  function bounce(node) {
    node.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)', offset: 0.19 }, { transform: 'scale(.97)', offset: 0.45 },
      { transform: 'scale(1.02)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: 430, easing: 'ease-out' });
  }

  function refreshActionButton(animate) {
    if (!equipped) { actionButton.style.display = 'none'; return; }
    actionButton.style.display = 'flex';
    actionButton.replaceChildren(icon(info(equipped).icon, 98, C.TEXT, C.YELLOW));
    if (animate) {
      actionButton.animate([{ transform: 'scale(.4)' }, { transform: 'scale(1)' }],
        { duration: 400, delay: 100, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards' });
    }
  }
  refreshActionButton(false);

  /** Appelé quand on (dé)équipe un objet dans l'inventaire : la main, le bouton d'action, la sauvegarde. */
  function onEquip(id) {
    equipped = id;
    model?.setTool(id);
    refreshActionButton(true);
    saveData({ equipped: id });
    audio.playEquip();
  }

  const inventory = createInventory(items, equipped, onEquip);
  root.appendChild(inventory.element); // ajouté en dernier : l'inventaire se dessine par-dessus tout le reste
  function toggleInventory() {
    inventory.toggle();
    if (inventory.isOpen()) touch.reset();
    bounce(bagButton);
  }
  bagButton.addEventListener('click', toggleInventory);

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

  let leaving = false;

  // --- Commandes : joystick à gauche, caméra à droite, clavier --------------------
  const touchLayer = el('div', '', { position: 'absolute', inset: '0', pointerEvents: 'none' });
  root.insertBefore(touchLayer, content);
  const touch = createTouchControls(canvas, touchLayer);
  const keys = new Set();
  const onKey = (e) => {
    if (e.type === 'keydown') keys.add(e.code); else keys.delete(e.code);
    if (MOVE_KEYS.has(e.code) || e.code === 'Tab') e.preventDefault(); // pas de défilement ni de changement de focus
    if (e.type !== 'keydown' || e.repeat || leaving) return;
    if (e.code === 'KeyI' || e.code === 'Tab') { toggleInventory(); return; }
    if (inventory.isOpen()) return;
    if (e.code === 'KeyF' || e.code === 'Space') trySwing();
  };
  const onBlur = () => { keys.clear(); touch.reset(); };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('blur', onBlur);
  let walk = 0;
  let swingBusy = false;
  let swingTarget = null; // la cible du coup en cours

  /** Le décor de la sorte donnée (tree, rock, tall_grass) le plus proche, à portée de coup. */
  function nearestOfKind(kind, reach) {
    let best = null;
    let bestD = reach;
    if (!kind) return null;
    for (const node of land.decor) {
      if (node.userData.kind !== kind) continue;
      const d = Math.hypot(node.position.x - player.position.x, node.position.z - player.position.z) - node.userData.radius;
      if (d < bestD) { best = node; bestD = d; }
    }
    return best;
  }

  /** Le bouton d'action (ou F / Espace) : on frappe avec l'outil en main. Les effets arrivent à l'étape 8. */
  function trySwing() {
    if (!equipped || !model || swingBusy || leaving || inventory.isOpen()) return;
    swingTarget = nearestOfKind(info(equipped).target, SWING_REACH);
    if (swingTarget) {
      // Le personnage se tourne vers ce qu'il va frapper.
      const dx = swingTarget.position.x - player.position.x;
      const dz = swingTarget.position.z - player.position.z;
      if (dx * dx + dz * dz > 0.001) model.rotation.y = Math.atan2(dx, dz);
    }
    if (!model.playSwing(equipped)) return;
    swingBusy = true;
    model.walkAmount = 0;
  }

  function onSwingHit() {
    const kind = swingTarget?.userData.kind;
    audio.playHit(kind === 'tree' ? 'wood' : kind === 'rock' ? 'stone' : kind === 'tall_grass' ? 'grass' : 'miss');
  }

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
    if (inventory.isOpen()) { look.x = 0; look.y = 0; keys.clear(); }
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
    if (amount < DEADZONE || !model || swingBusy || inventory.isOpen()) amount = 0;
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
      model.toolBuilder = buildTool;
      model.onSwingHit = onSwingHit;
      model.onSwingFinished = () => { swingBusy = false; swingTarget = null; };
      player.add(model);
      model.setTool(equipped, false); // l'outil équipé à la dernière partie est déjà en main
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
    onBack: () => (inventory.isOpen() ? inventory.close() : leave()),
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
