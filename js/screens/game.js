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
import { createHitEffects } from '../game/hit_effects.js';
import { createTouchControls } from '../game/touch_controls.js';
import { createInventory } from '../game/inventory_panel.js';
import { buildTool } from '../game/tool_models.js';
import { dropFor, info, isEquippable, normalizeItems, toolForTarget } from '../game/items.js';

const TAU = Math.PI * 2;
const lerpAngle = (from, to, w) => {
  const d = ((((to - from) % TAU) + TAU * 1.5) % TAU) - Math.PI;
  return from + d * w;
};
const moveToward = (from, to, step) => (Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step);

const MODEL_SCALE = 1.4; // le personnage fait 1,2 m : on l'agrandit (≈ 1,7 m) pour qu'il soit en proportion des arbres
const CAM_HEIGHT = 1.3; // point visé : haut du buste, le personnage se retrouve dans le tiers bas de l'écran
const CAM_DISTANCE = 4.3; // distance de base ; elle grandit un peu quand on regarde de haut
const CAM_MIN_DISTANCE = 1.6; // la caméra ne passe jamais plus près (arbres entre elle et le joueur)
const CAM_FOV = 42;
const START_PITCH = 0.30; // vue trois-quarts basse : on voit le personnage ET devant lui
const PITCH_MIN = 0.05; // presque à l'horizontale
const PITCH_MAX = 1.25; // presque vue du dessus
const LOOK_SENS = 0.0045; // radians par pixel glissé (pixels de la scène 1920x1080)
const KEY_LOOK_SPEED = 1.8;
const WALK_SPEED = 1.5; // marche seulement pour l'instant (garder la même valeur que FULL_SPEED dans character/model.js)
const DEADZONE = 0.12;
const MOVE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
const SWING_REACH = 1.7; // distance (bord de la cible) à laquelle un coup d'outil porte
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
  let equipped = isEquippable(data.equipped) && (items[data.equipped] | 0) > 0 ? data.equipped : '';
  let saveFailed = false;
  /** Écrit des changements dans la sauvegarde de la partie en cours. */
  function saveData(changes) {
    if (save.playingSlot < 0) return;
    const d = save.get(save.playingSlot);
    if (!d.name) return;
    const ok = save.set(save.playingSlot, { ...d, ...changes });
    if (!ok && !saveFailed) { saveFailed = true; showToast('Sauvegarde indisponible sur cet appareil'); }
    if (ok) saveFailed = false;
  }
  saveData({ items }); // les outils et graines du départ sont dans le sac

  const safeRight = 'env(safe-area-inset-right) / var(--s)';
  // Bouton permanent, comme l'accès à la poche dans Animal Crossing.
  const bagButton = makeRoundButton('bag', C.CREAM_BTN, C.CREAM_LIP, 88);
  Object.assign(bagButton.style, { position: 'absolute', right: `calc(70px + ${safeRight})`, top: 'calc(52px + env(safe-area-inset-top) / var(--s))' });
  root.appendChild(bagButton);

  const buildButton = makeRoundButton('house', C.GREEN, C.GREEN_FILL, 88);
  Object.assign(buildButton.style, { position: 'absolute', right: `calc(190px + ${safeRight})`, top: 'calc(52px + env(safe-area-inset-top) / var(--s))' });
  buildButton.title = 'Mode construction';
  root.appendChild(buildButton);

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
  const lowPower = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  renderer.shadowMap.enabled = !lowPower;
  const scene = new THREE.Scene();
  const env = createEnvironment(scene);
  const land = new Land();
  scene.add(land);
  land.restoreDug(data.dug);
  land.restoreLawn(data.lawn);
  land.restoreRemoved(data.removedDecor);
  const effects = createHitEffects(scene, root);

  // Indicateur de remise en état, conservé visible sans masquer le monde.
  const progressPill = el('div', 'hbox', {
    position: 'absolute', left: '50%', top: 'calc(145px + env(safe-area-inset-top) / var(--s))',
    transform: 'translateX(-50%)', alignItems: 'center', gap: '12px', padding: '8px 28px 12px',
    borderRadius: '999px', background: C.CREAM_BTN, boxShadow: `0 5px 0 1px ${C.CREAM_LIP}`,
    border: '4px solid rgba(255,255,255,.95)', pointerEvents: 'none', zIndex: 3,
  });
  progressPill.append(icon('leaf', 36, C.GREEN_FILL));
  const progressLabel = label('', 30, C.TEXT, 'display');
  progressPill.append(progressLabel);
  root.appendChild(progressPill);
  function refreshProgress(animate = false) {
    const percent = Math.floor(land.lawnRatio() * 100);
    progressLabel.textContent = percent === 0 && land.lawn.size ? 'Gazon < 1 %' : `Gazon ${percent} %`;
    if (animate) progressPill.animate([
      { transform: 'translateX(-50%) scale(1)' },
      { transform: 'translateX(-50%) scale(1.12)', offset: 0.22 },
      { transform: 'translateX(-50%) scale(1)' },
    ], { duration: 460, easing: 'cubic-bezier(.34,1.56,.64,1)' });
  }
  refreshProgress(false);

  const player = new THREE.Group();
  player.position.copy(land.spawnPosition()); // à l'entrée du terrain
  scene.add(player);
  let model = null;

  let camera = new THREE.PerspectiveCamera(CAM_FOV, 16 / 9, 0.1, 1500);
  const playCamera = camera;
  const buildCamera = new THREE.OrthographicCamera(-12, 12, 6.75, -6.75, 0.1, 1500);
  buildCamera.up.set(0, 0, -1);
  const pivot = new THREE.Object3D();
  pivot.rotation.order = 'YXZ';
  pivot.position.copy(player.position).y += CAM_HEIGHT;
  pivot.add(camera);
  camera.position.set(0, 0, CAM_DISTANCE);
  scene.add(pivot);
  let yaw = 0; // 0 = caméra derrière le personnage, qui regarde vers le fond du terrain
  let pitch = START_PITCH;

  let leaving = false;
  let buildMode = false;
  let buildZoom = 24;
  const buildCenter = new THREE.Vector3(player.position.x, 0, player.position.z);
  const buildWalls = [];
  const buildRaycaster = new THREE.Raycaster();
  const buildGround = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const buildPointer = new THREE.Vector2();
  let wallStart = null;
  let wallPreview = null;
  let wallHeight = 2.8;
  let buildPointerId = null;

  const buildGrid = new THREE.GridHelper(120, 120, 0x7ea896, 0xc7d8cb);
  buildGrid.position.y = 0.035;
  buildGrid.material.transparent = true;
  buildGrid.material.opacity = 0.62;
  buildGrid.visible = false;
  scene.add(buildGrid);

  const buildPanel = el('div', 'build-panel', { display: 'none' });
  const buildHeading = el('div', 'build-heading');
  buildHeading.append(label('Construire', 36, C.TEXT, 'display'));
  const closeBuild = el('button', 'build-close');
  closeBuild.type = 'button';
  closeBuild.setAttribute('aria-label', 'Quitter le mode construction');
  closeBuild.textContent = '×';
  buildHeading.appendChild(closeBuild);
  const buildHelp = el('div', 'build-help');
  buildHelp.textContent = 'Fais glisser sur la grille pour tracer un mur';
  const heightRow = el('label', 'build-height-row');
  const heightText = el('span', 'build-height-label');
  heightText.textContent = 'Hauteur';
  const heightInput = el('input', 'build-height-input');
  heightInput.type = 'range';
  heightInput.min = '1';
  heightInput.max = '6';
  heightInput.step = '0.2';
  heightInput.value = String(wallHeight);
  heightInput.setAttribute('aria-label', 'Hauteur des murs');
  const heightValue = el('span', 'build-height-value');
  heightValue.textContent = `${wallHeight.toFixed(1)} m`;
  heightRow.append(heightText, heightInput, heightValue);
  const buildControls = el('div', 'build-controls');
  const panControls = el('div', 'build-pan');
  const panButtons = [['↑', 0, -1], ['←', -1, 0], ['↓', 0, 1], ['→', 1, 0]];
  for (const [text, x, z] of panButtons) {
    const button = el('button', 'build-control-button', {}, text);
    button.setAttribute('aria-label', `Déplacer la vue ${text}`);
    button.addEventListener('click', () => { buildCenter.x += x * buildZoom * 0.22; buildCenter.z += z * buildZoom * 0.22; updateBuildCamera(); });
    panControls.appendChild(button);
  }
  const zoomControls = el('div', 'build-zoom');
  for (const [text, factor] of [['−', 1.2], ['+', 0.83]]) {
    const button = el('button', 'build-control-button', {}, text);
    button.setAttribute('aria-label', text === '+' ? 'Zoom avant' : 'Zoom arrière');
    button.addEventListener('click', () => { buildZoom = THREE.MathUtils.clamp(buildZoom * factor, 10, 70); updateBuildCamera(); });
    zoomControls.appendChild(button);
  }
  buildControls.append(panControls, zoomControls);
  buildPanel.append(buildHeading, buildHelp, heightRow, buildControls);
  root.appendChild(buildPanel);

  function updateBuildCamera() {
    const rect = canvas.getBoundingClientRect();
    const aspect = rect.width / Math.max(1, rect.height);
    buildCamera.left = -buildZoom * aspect / 2;
    buildCamera.right = buildZoom * aspect / 2;
    buildCamera.top = buildZoom / 2;
    buildCamera.bottom = -buildZoom / 2;
    buildCamera.near = 0.1;
    buildCamera.far = 1500;
    buildCamera.position.set(buildCenter.x, buildZoom * 1.7, buildCenter.z);
    buildCamera.lookAt(buildCenter.x, 0, buildCenter.z);
    buildCamera.updateProjectionMatrix();
    buildCamera.updateMatrixWorld(true);
  }

  function buildWorldPoint(event) {
    const rect = canvas.getBoundingClientRect();
    buildPointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    buildRaycaster.setFromCamera(buildPointer, buildCamera);
    const point = new THREE.Vector3();
    if (!buildRaycaster.ray.intersectPlane(buildGround, point)) return null;
    return new THREE.Vector3(Math.round(point.x), 0.08, Math.round(point.z));
  }

  function addWall(a, b, height, saved = true) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.75) return null;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(length, height, 0.22), new THREE.MeshStandardMaterial({ color: 0xd5a77c, roughness: 0.82 }));
    mesh.position.set((a.x + b.x) / 2, height / 2 + 0.08, (a.z + b.z) / 2);
    mesh.rotation.y = -Math.atan2(dz, dx);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.wall = { a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, height };
    scene.add(mesh);
    buildWalls.push(mesh);
    if (saved) saveData({ walls: buildWalls.map((wall) => wall.userData.wall) });
    return mesh;
  }

  function setBuildMode(enabled) {
    if (buildMode === enabled || leaving) return;
    buildMode = enabled;
    if (enabled) {
      if (inventory.isOpen()) inventory.close();
      touch.reset();
      keys.clear();
      camera = buildCamera;
      buildGrid.visible = true;
      buildPanel.style.display = 'flex';
      bagButton.style.display = 'none';
      actionButton.style.display = 'none';
      progressPill.style.display = 'none';
      hint.style.display = 'none';
      buildButton.style.display = 'none';
      updateBuildCamera();
    } else {
      camera = playCamera;
      buildGrid.visible = false;
      buildPanel.style.display = 'none';
      bagButton.style.display = 'flex';
      actionButton.style.display = equipped ? 'flex' : 'none';
      progressPill.style.display = 'flex';
      hint.style.display = '';
      buildButton.style.display = 'flex';
      wallStart = null;
      buildPointerId = null;
      if (wallPreview) { scene.remove(wallPreview); wallPreview.geometry.dispose(); wallPreview.material.dispose(); wallPreview = null; }
    }
  }

  for (const wall of Array.isArray(data.walls) ? data.walls : []) {
    if (wall && wall.a && wall.b && Number.isFinite(wall.height)) addWall({ x: wall.a.x, z: wall.a.z }, { x: wall.b.x, z: wall.b.z }, THREE.MathUtils.clamp(wall.height, 1, 6), false);
  }
  buildButton.addEventListener('click', () => setBuildMode(true));
  closeBuild.addEventListener('click', () => setBuildMode(false));
  heightInput.addEventListener('input', () => { wallHeight = Number(heightInput.value); heightValue.textContent = `${wallHeight.toFixed(1)} m`; });

  canvas.addEventListener('pointerdown', (event) => {
    if (!buildMode || buildPointerId !== null) return;
    const point = buildWorldPoint(event);
    if (!point) return;
    buildPointerId = event.pointerId;
    wallStart = point;
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!buildMode || buildPointerId !== event.pointerId || !wallStart) return;
    const end = buildWorldPoint(event);
    if (!end) return;
    if (wallPreview) { scene.remove(wallPreview); wallPreview.geometry.dispose(); wallPreview.material.dispose(); }
    const dx = end.x - wallStart.x;
    const dz = end.z - wallStart.z;
    const length = Math.max(0.2, Math.hypot(dx, dz));
    wallPreview = new THREE.Mesh(new THREE.BoxGeometry(length, wallHeight, 0.22), new THREE.MeshStandardMaterial({ color: 0x66b99a, transparent: true, opacity: 0.62 }));
    wallPreview.position.set((wallStart.x + end.x) / 2, wallHeight / 2 + 0.08, (wallStart.z + end.z) / 2);
    wallPreview.rotation.y = -Math.atan2(dz, dx);
    scene.add(wallPreview);
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!buildMode || buildPointerId !== event.pointerId) return;
    const end = buildWorldPoint(event);
    if (end && wallStart) addWall(wallStart, end, wallHeight);
    buildPointerId = null;
    wallStart = null;
    if (wallPreview) { scene.remove(wallPreview); wallPreview.geometry.dispose(); wallPreview.material.dispose(); wallPreview = null; }
  });
  canvas.addEventListener('pointercancel', () => {
    buildPointerId = null;
    wallStart = null;
    if (wallPreview) { scene.remove(wallPreview); wallPreview.geometry.dispose(); wallPreview.material.dispose(); wallPreview = null; }
  });
  canvas.addEventListener('wheel', (event) => {
    if (!buildMode) return;
    buildZoom = THREE.MathUtils.clamp(buildZoom * (event.deltaY > 0 ? 1.12 : 0.89), 10, 70);
    updateBuildCamera();
    event.preventDefault();
  }, { passive: false });
  closeBuild.addEventListener('keydown', (event) => { if (event.key === 'Escape') setBuildMode(false); });

  // --- Commandes : joystick à gauche, caméra à droite, clavier --------------------
  const touchLayer = el('div', '', { position: 'absolute', inset: '0', pointerEvents: 'none' });
  root.insertBefore(touchLayer, content);
  const touch = createTouchControls(canvas, touchLayer);
  const keys = new Set();
  const onKey = (e) => {
    if (e.type === 'keydown') keys.add(e.code); else keys.delete(e.code);
    if (MOVE_KEYS.has(e.code) || e.code === 'Tab') e.preventDefault(); // pas de défilement ni de changement de focus
    if (e.type !== 'keydown' || e.repeat || leaving) return;
    if (buildMode) { if (e.code === 'Escape') setBuildMode(false); return; }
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
  let swingWrong = null; // un décor qui n'est pas la bonne cible (mauvais outil)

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

  function nearestOther(ownKind) {
    let best = null;
    let bestD = 1.3;
    for (const node of land.decor) {
      const kind = node.userData.kind;
      if (kind === ownKind) continue;
      const d = Math.hypot(node.position.x - player.position.x, node.position.z - player.position.z) - node.userData.radius;
      if (d < bestD) { best = node; bestD = d; }
    }
    return best;
  }

  /** Le bouton d'action (ou F / Espace) : prépare le coup avec l'objet tenu. */
  function trySwing() {
    if (!equipped || !model || swingBusy || leaving || inventory.isOpen()) return;
    if (equipped === 'grass_seed' && (items.grass_seed | 0) <= 0) {
      showToast('Tu n’as plus de graines');
      return;
    }
    const targetKind = info(equipped).target;
    swingTarget = targetKind ? nearestOfKind(targetKind, SWING_REACH) : null;
    swingWrong = swingTarget || equipped === 'shovel' || equipped === 'grass_seed' ? null : nearestOther(targetKind);
    const face = swingTarget || swingWrong;
    if (face) {
      // Le personnage se tourne vers ce qu'il va frapper.
      const dx = face.position.x - player.position.x;
      const dz = face.position.z - player.position.z;
      if (dx * dx + dz * dz > 0.001) model.rotation.y = Math.atan2(dx, dz);
    }
    if (!model.playSwing(equipped)) return;
    swingBusy = true;
    model.walkAmount = 0;
  }

  function onSwingHit() {
    const forward = new THREE.Vector3(Math.sin(model.rotation.y), 0, Math.cos(model.rotation.y));
    if (equipped === 'grass_seed') {
      const result = land.sowArea(player.position.clone().addScaledVector(forward, 1.5), (items.grass_seed | 0) > 0 ? 9 : 0);
      if (result.status === 'ok') {
        effects.sow(new THREE.Vector3(result.pos.x, result.pos.y, result.pos.z), player.position);
        items.grass_seed = Math.max(0, (items.grass_seed | 0) - 1);
        saveData({ items, dug: land.getDug(), lawn: land.getLawn() });
        inventory.setItems(items);
        refreshProgress(true);
        showToast('Le gazon va pousser…');
        audio.playHit('grass');
      } else {
        effects.miss(new THREE.Vector3(result.pos.x, result.pos.y, result.pos.z));
        showToast(result.status === 'lawn' ? 'Le gazon a déjà poussé ici' : 'Laboure d’abord la terre avec la pelle');
        audio.playHit('miss');
      }
      return;
    }

    if (swingTarget && land.decor.includes(swingTarget)) {
      const target = swingTarget;
      const kind = target.userData.kind;
      target.userData.hp = Math.max(0, (target.userData.hp | 0) - 1);
      audio.playHit(kind === 'tree' ? 'wood' : kind === 'rock' ? 'stone' : 'grass');
      if (target.userData.hp === 0) {
        const [itemId, amount] = dropFor(kind, target.userData.radius > 0.75);
        const at = target.position.clone();
        land.removeDecor(target);
        effects.hitTarget(target, player.position, { kind, lethal: true });
        items[itemId] = (items[itemId] | 0) + amount;
        if (kind === 'tall_grass') items.grass_seed = (items.grass_seed | 0) + 3;
        saveData({ items, removedDecor: land.getRemovedDecor() });
        inventory.setItems(items);
        bounce(bagButton);
        effects.reward(at, amount, info(itemId).name);
        if (kind === 'tall_grass') effects.reward(at.clone().add(new THREE.Vector3(0, 0.35, 0)), 3, info('grass_seed').name);
        audio.playPickup();
      } else {
        effects.hitTarget(target, player.position, { kind });
      }
      return;
    }

    if (equipped === 'shovel') {
      const result = land.digArea(player.position.clone().addScaledVector(forward, 1.5));
      const pos = new THREE.Vector3(result.pos.x, result.pos.y, result.pos.z);
      if (result.status === 'ok') {
        effects.dig(pos);
        saveData({ dug: land.getDug(), lawn: land.getLawn() });
        audio.playHit('dig');
      } else {
        effects.miss(pos);
        const messages = {
          already: 'Cette terre est déjà retournée', lawn: 'Le gazon pousse ici, c’est tout propre !',
          grass: 'Fauche d’abord les hautes herbes', blocked: 'Il y a quelque chose sur le passage',
          outside: 'Creuse plutôt sur ton terrain',
        };
        showToast(messages[result.status] || messages.outside);
        audio.playHit('miss');
      }
      return;
    }

    if (swingWrong && land.decor.includes(swingWrong)) {
      const kind = swingWrong.userData.kind;
      effects.miss(swingWrong.position, true);
      const needed = toolForTarget(kind);
      if (needed) showToast(`Il te faut ${info(needed).the} pour ça`);
      audio.playHit('wrong');
      return;
    }
    effects.miss(player.position.clone().addScaledVector(forward, 1.1));
    audio.playHit('miss');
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
    const ratio = Math.min(window.devicePixelRatio || 1, lowPower ? 1.15 : MAX_PIXEL_RATIO);
    const w = Math.round(rect.width * ratio);
    const h = Math.round(rect.height * ratio);
    if (!w || !h || (w === width && h === height)) return !!(w && h);
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    if (camera.isPerspectiveCamera) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
    else updateBuildCamera();
    return true;
  }

  /** Caméra (glisser à droite ou touches A / E) puis déplacement (joystick + ZQSD / flèches). */
  function updatePlayer(delta) {
    const look = touch.consumeLook();
    if (inventory.isOpen() || buildMode) { look.x = 0; look.y = 0; keys.clear(); }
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
    if (amount < DEADZONE || !model || swingBusy || inventory.isOpen() || buildMode) amount = 0;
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
    walk += (amount - walk) * (1 - Math.exp(-(amount > walk ? 9 : 7) * delta)); // départ et arrêt en douceur
    if (Math.abs(walk) < 0.003) walk = 0;
    if (model) model.walkAmount = walk;
  }

  let camDist = CAM_DISTANCE;
  const camDir = new THREE.Vector3();
  /** Caméra à la troisième personne : suit le joueur en douceur et se rapproche si un arbre ou un caillou la gêne. */
  function updateCamera(delta) {
    if (buildMode) {
      updateBuildCamera();
      env.update(camera, buildCenter, new THREE.Vector3(0, 0, -1));
      return;
    }
    const target = player.position.clone();
    target.y += CAM_HEIGHT;
    pivot.position.lerp(target, 1 - Math.exp(-9 * delta));
    pivot.rotation.set(-pitch, yaw, 0);
    // Un peu plus loin quand on regarde de haut, pour garder le terrain lisible.
    let wanted = CAM_DISTANCE + 1.6 * Math.max(0, pitch - 0.5);
    camDir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    for (const o of land.obstacles) {
      // Distance du centre de l'obstacle au segment [pivot → caméra] (sur le sol).
      const ox = o.x - pivot.position.x;
      const oz = o.z - pivot.position.z;
      const dx = camDir.x;
      const dz = camDir.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.001) continue;
      const along = (ox * dx + oz * dz) / len;
      if (along <= 0.3 || along > wanted * len + 0.5) continue;
      const side = Math.abs(ox * dz - oz * dx) / len;
      if (side < o.r + 0.35) wanted = Math.min(wanted, Math.max(CAM_MIN_DISTANCE, (along - o.r) / Math.max(len, 0.3)));
    }
    camDist += (wanted - camDist) * (1 - Math.exp(-(wanted < camDist ? 14 : 3) * delta));
    camera.position.set(0, 0, camDist);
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
    land.update(delta);
    effects.update(delta, camera);
    renderer.render(scene, camera);
  }

  // Prêt quand le personnage est créé et que les shaders sont compilés (l'écran « Lumies » attend ça).
  const ready = loadCharacterAssets()
    .then(() => {
      if (!alive) return;
      model = new CharacterModel(sanitize(data.appearance || {}));
      model.rotation.y = Math.PI; // dos à la caméra au départ
      model.scale.setScalar(MODEL_SCALE);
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
    saveData({ items, equipped, dug: land.getDug(), lawn: land.getLawn(), removedDecor: land.getRemovedDecor(), walls: buildWalls.map((wall) => wall.userData.wall) });
    audio.stopAmbience();
    goto('play_menu');
  }
  back.addEventListener('click', leave);

  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      touch.reset();
      saveData({ items, equipped, dug: land.getDug(), lawn: land.getLawn(), removedDecor: land.getRemovedDecor(), walls: buildWalls.map((wall) => wall.userData.wall) });
    } else if (alive && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(render);
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    root,
    ready,
    onBack: () => (buildMode ? setBuildMode(false) : inventory.isOpen() ? inventory.close() : leave()),
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      touch.destroy();
      audio.stopAmbience();
      buildGrid.geometry.dispose();
      buildGrid.material.dispose();
      for (const wall of buildWalls) { scene.remove(wall); wall.geometry.dispose(); wall.material.dispose(); }
      if (wallPreview) { wallPreview.geometry.dispose(); wallPreview.material.dispose(); }
      effects.dispose();
      model?.dispose();
      land.dispose();
      env.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // le navigateur limite le nombre de contextes WebGL
    },
  };
}
