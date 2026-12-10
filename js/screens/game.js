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
import { Land, PLAYER_RADIUS } from '../game/land.js';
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

  // Dépôt du bois dans le pick-up (visible quand on est près de lui avec du bois).
  let woodDelivered = Math.max(0, data.woodDelivered | 0); // total de bois chargé dans le pick-up
  let woodSold = Math.min(woodDelivered, Math.max(0, data.woodSold | 0));
  let coins = Math.max(0, data.coins | 0);
  const WOOD_PRICE = 4;
  const dropButton = makeIconButton('Déposer le bois', 'wood', C.GREEN, C.GREEN_FILL, 520, 110, 40);
  Object.assign(dropButton.style, { position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(250px + env(safe-area-inset-bottom) / var(--s))', display: 'none', zIndex: '5' });
  root.appendChild(dropButton);
  dropButton.addEventListener('click', () => {
    const n = items.wood | 0;
    if (n <= 0) return;
    items.wood = 0;
    woodDelivered += n;
    saveData({ items, woodDelivered });
    refreshCoins();
    inventory.setItems(items);
    bounce(bagButton);
    audio.playPickup();
    showToast(`${n} bûche${n > 1 ? 's' : ''} chargée${n > 1 ? 's' : ''} · dans le pick-up : ${woodDelivered - woodSold}`);
    dropButton.style.display = 'none';
  });
  // Marchand de bois (à l'entrée du village) : il achète le bois qui est dans le pick-up.
  const sellButton = makeIconButton('Vendre le bois', 'wood', C.YELLOW, C.YELLOW_LIP, 480, 110, 40);
  Object.assign(sellButton.style, { position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(250px + env(safe-area-inset-bottom) / var(--s))', display: 'none', zIndex: '5' });
  root.appendChild(sellButton);
  sellButton.addEventListener('click', () => {
    const n = woodDelivered - woodSold;
    if (n <= 0) return;
    woodSold += n;
    coins += n * WOOD_PRICE;
    saveData({ woodSold, coins });
    refreshCoins(true);
    audio.playPickup();
    showToast(`${n} bûche${n > 1 ? 's' : ''} vendue${n > 1 ? 's' : ''} : +${n * WOOD_PRICE} pièces`);
    sellButton.style.display = 'none';
  });
  const coinPill = el('div', 'hbox', {
    position: 'absolute', left: '50%', top: 'calc(220px + env(safe-area-inset-top) / var(--s))', transform: 'translateX(-50%)',
    padding: '6px 24px 10px', borderRadius: '999px', background: C.CREAM_BTN, boxShadow: `0 5px 0 1px ${C.CREAM_LIP}`,
    border: '4px solid rgba(255,255,255,.95)', pointerEvents: 'none', zIndex: 3, whiteSpace: 'nowrap',
  });
  const coinLabel = label('', 28, C.TEXT, 'display');
  coinPill.appendChild(coinLabel);
  root.appendChild(coinPill);
  function refreshCoins(animate = false) {
    coinLabel.textContent = `Pièces ${coins}`;
    if (animate) coinPill.animate([{ transform: 'translateX(-50%) scale(1)' }, { transform: 'translateX(-50%) scale(1.15)', offset: 0.25 }, { transform: 'translateX(-50%) scale(1)' }], { duration: 460, easing: 'cubic-bezier(.34,1.56,.64,1)' });
  }
  refreshCoins();

  // Conduite du pick-up : joystick = accélérer / reculer / tourner (ou ZQSD, flèches).
  const CAR_MAX = 7; // m/s en marche avant
  const CAR_MAX_REV = 3;
  const CAR_X_MIN = -70;
  const CAR_X_MAX = 60;
  const CAR_Z_LIMIT = 4.6; // reste sur la route et ses bas-côtés
  let driving = false;
  let carSpeed = 0;
  let carHeading = 0;
  const driveButton = makeIconButton('Conduire', 'play', C.YELLOW, C.YELLOW_LIP, 420, 110, 40);
  const exitCarButton = makeIconButton('Descendre', 'chevron', C.CREAM_BTN, C.CREAM_LIP, 420, 110, 40);
  for (const b of [driveButton, exitCarButton]) {
    Object.assign(b.style, { position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(120px + env(safe-area-inset-bottom) / var(--s))', display: 'none', zIndex: '5' });
    root.appendChild(b);
  }
  driveButton.addEventListener('click', () => enterCar());
  exitCarButton.addEventListener('click', () => exitCar());

  function enterCar() {
    if (driving || !model || leaving || buildMode) return;
    driving = true;
    carSpeed = 0;
    carHeading = land.carState.h;
    touch.reset(); keys.clear();
    model.visible = false;
    player.position.set(land.carState.x, 0, land.carState.z);
    actionButton.style.display = 'none';
    buildButton.style.display = 'none';
    audio.playEquip();
  }

  function exitCar() {
    if (!driving) return;
    driving = false;
    carSpeed = 0;
    touch.reset(); keys.clear();
    const { x, z, h } = land.carState;
    // On descend du côté droit si c'est praticable, sinon du côté gauche.
    const side = (k) => land.walkable({ x: x - Math.cos(h) * 2.1 * k, z: z + Math.sin(h) * 2.1 * k });
    let spot = side(1);
    if (Math.hypot(spot.x - (x - Math.cos(h) * 2.1), spot.z - (z + Math.sin(h) * 2.1)) > 0.3) spot = side(-1);
    player.position.copy(spot);
    model.visible = true;
    refreshActionButton(false);
    buildButton.style.display = 'flex';
    saveData({ car: { ...land.carState }, woodDelivered, woodSold, coins });
  }

  function updateDriving(delta) {
    if (!driving) return;
    let vx = touch.moveVector.x;
    let vy = touch.moveVector.y;
    if (keys.has('KeyW') || keys.has('ArrowUp')) vy += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) vy -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) vx += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) vx -= 1;
    if (inventory.isOpen()) { vx = 0; vy = 0; }
    const throttle = Math.abs(vy) < DEADZONE ? 0 : THREE.MathUtils.clamp(vy, -1, 1);
    const steer = Math.abs(vx) < DEADZONE ? 0 : THREE.MathUtils.clamp(vx, -1, 1);
    const target = throttle * (throttle > 0 ? CAR_MAX : CAR_MAX_REV);
    carSpeed = moveToward(carSpeed, target, (throttle === 0 ? 5 : 8) * delta);
    carHeading -= steer * 1.8 * THREE.MathUtils.clamp(carSpeed / 4, -1, 1) * delta; // droite = sens horaire
    let x = land.carState.x + Math.sin(carHeading) * carSpeed * delta;
    let z = land.carState.z + Math.cos(carHeading) * carSpeed * delta;
    const cx = THREE.MathUtils.clamp(x, CAR_X_MIN, CAR_X_MAX);
    const cz = THREE.MathUtils.clamp(z, -CAR_Z_LIMIT, CAR_Z_LIMIT);
    if (cx !== x || cz !== z) carSpeed *= 0.5; // bord de la route : on ralentit
    x = cx; z = cz;
    land.placeCar(x, z, carHeading);
    player.position.set(x, 0, z);
  }

  function refreshDropButton() {
    const idle = !buildMode && !leaving && !inventory.isOpen();
    const nearCar = land.nearCar(player.position.x, player.position.z);
    const states = {
      drop: idle && !driving && (items.wood | 0) > 0 && nearCar,
      drive: idle && !driving && !!model && nearCar,
      exit: !leaving && driving,
      sell: idle && woodDelivered - woodSold > 0 && land.nearStall(player.position.x, player.position.z),
    };
    for (const [button, key] of [[dropButton, 'drop'], [driveButton, 'drive'], [exitCarButton, 'exit'], [sellButton, 'sell']]) {
      const want = states[key] ? 'flex' : 'none';
      if (button.style.display !== want) button.style.display = want;
    }
    sellButton.style.bottom = `calc(${states.drop ? 380 : 250}px + env(safe-area-inset-bottom) / var(--s))`;
    // Le bouton « Déposer » passe au-dessus de « Conduire » quand les deux sont là.
    dropButton.style.bottom = `calc(${states.drive ? 250 : 120}px + env(safe-area-inset-bottom) / var(--s))`;
  }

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
  land.restoreCar(data.car);
  const effects = createHitEffects(scene, root);

  // Indicateur de remise en état, conservé visible sans masquer le monde.
  const progressPill = el('div', 'hbox', {
    position: 'absolute', left: '50%', top: 'calc(145px + env(safe-area-inset-top) / var(--s))',
    transform: 'translateX(-50%)', alignItems: 'center', gap: '12px', padding: '8px 28px 12px',
    borderRadius: '999px', background: C.CREAM_BTN, boxShadow: `0 5px 0 1px ${C.CREAM_LIP}`,
    border: '4px solid rgba(255,255,255,.95)', pointerEvents: 'none', zIndex: 3, whiteSpace: 'nowrap',
  });
  progressPill.append(icon('leaf', 36, C.GREEN_FILL));
  const progressLabel = label('', 30, C.TEXT, 'display');
  progressPill.append(progressLabel);
  root.appendChild(progressPill);
  const MISSION_KINDS = [['tree', 'Arbres'], ['rock', 'Cailloux'], ['tall_grass', 'Herbes']];
  let clearedBefore = null;
  /** Mission 1 : dégager le terrain (arbres, cailloux, herbes), puis refaire le gazon. */
  function refreshProgress(animate = false) {
    const parts = MISSION_KINDS.map(([kind, name]) => {
      const total = land._decorCounts[kind] || 0;
      const left = land.decor.filter((d) => d.userData.kind === kind).length;
      return { name, total, done: total - left };
    });
    const cleared = parts.every((p) => p.done >= p.total);
    if (!cleared) {
      progressLabel.textContent = 'Dégager : ' + parts.map((p) => `${p.name} ${p.done}/${p.total}`).join(' · ');
    } else {
      const percent = Math.floor(land.lawnRatio() * 100);
      progressLabel.textContent = percent === 0 && land.lawn.size ? 'Terrain dégagé ! Gazon < 1 %' : `Terrain dégagé ! Gazon ${percent} %`;
    }
    if (clearedBefore === false && cleared) showToast('Terrain dégagé ! Retourne la terre à la pelle et sème du gazon');
    clearedBefore = cleared;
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

  const buildGrid = new THREE.GridHelper(120, 120, 0x7ea896, 0xc7d8cb);
  buildGrid.position.y = 0.035;
  buildGrid.material.transparent = true;
  buildGrid.material.opacity = 0.62;
  buildGrid.visible = false;
  scene.add(buildGrid);

  let selectedWall = null;
  let gizmoMeshes = [];
  let dragState = null;
  let cameraDrag = null;
  const buildTouches = new Map();
  let pinchState = null;

  const buildFab = makeRoundButton('plus', C.YELLOW, C.YELLOW_LIP, 104);
  Object.assign(buildFab.style, { position: 'absolute', left: 'calc(62px + env(safe-area-inset-left) / var(--s))', bottom: 'calc(52px + env(safe-area-inset-bottom) / var(--s))', zIndex: '12', display: 'none' });
  buildFab.setAttribute('aria-label', 'Ajouter un élément');
  root.appendChild(buildFab);

  const buildPanel = el('div', 'build-panel');
  buildPanel.style.display = 'none';
  const buildHeading = el('div', 'build-heading');
  buildHeading.append(label('Construire', 36, C.TEXT, 'display'));
  const closeBuildPanel = el('button', 'build-close');
  closeBuildPanel.type = 'button';
  closeBuildPanel.setAttribute('aria-label', 'Fermer le menu construire');
  closeBuildPanel.textContent = '×';
  buildHeading.appendChild(closeBuildPanel);
  const buildHelp = el('div', 'build-help');
  buildHelp.textContent = 'Choisis un élément à placer';
  const buildItems = el('div', 'build-items');
  const wallChoice = el('button', 'build-item');
  wallChoice.type = 'button';
  wallChoice.innerHTML = '<span class="build-item-icon">▰</span><span class="build-item-copy"><strong>Mur</strong><small>Place un mur, puis règle-le avec ses poignées</small></span><span class="build-item-add">+</span>';
  buildItems.appendChild(wallChoice);
  const houseChoice = el('button', 'build-item');
  houseChoice.type = 'button';
  houseChoice.innerHTML = '<span class="build-item-icon">⌂</span><span class="build-item-copy"><strong>Maison préfabriquée</strong><small>Quatre murs avec une porte, 6 × 5 m, à retoucher ensuite</small></span><span class="build-item-add">+</span>';
  buildItems.appendChild(houseChoice);
  buildPanel.append(buildHeading, buildHelp, buildItems);
  root.appendChild(buildPanel);

  const buildTip = label('＋ ajoute un mur · glisse sur le terrain pour te déplacer', 27, C.TEXT, 'body-bold');
  Object.assign(buildTip.style, { position: 'absolute', left: '50%', bottom: 'calc(48px + env(safe-area-inset-bottom) / var(--s))', transform: 'translateX(-50%)', zIndex: '7', padding: '12px 26px', borderRadius: '999px', background: 'rgba(253,248,238,.92)', boxShadow: '0 4px 0 rgba(230,211,166,.9)', pointerEvents: 'none', whiteSpace: 'nowrap', display: 'none' });
  root.appendChild(buildTip);

  const selectionPill = el('div', 'build-selection');
  Object.assign(selectionPill.style, { position: 'absolute', left: '50%', top: 'calc(120px + env(safe-area-inset-top) / var(--s))', transform: 'translateX(-50%)', display: 'none', zIndex: '7' });
  root.appendChild(selectionPill);

  function updateBuildCamera() {
    const rect = canvas.getBoundingClientRect();
    const aspect = rect.width / Math.max(1, rect.height);
    buildCamera.left = -buildZoom * aspect / 2;
    buildCamera.right = buildZoom * aspect / 2;
    buildCamera.top = buildZoom / 2;
    buildCamera.bottom = -buildZoom / 2;
    buildCamera.near = 0.1;
    buildCamera.far = 1500;
    // Légère inclinaison de 20° : on garde la lecture de dessus tout en voyant la hauteur des murs.
    buildCamera.position.set(buildCenter.x, buildZoom * 1.4, buildCenter.z + buildZoom * 0.5);
    buildCamera.lookAt(buildCenter.x, 0, buildCenter.z);
    buildCamera.updateProjectionMatrix();
    buildCamera.updateMatrixWorld(true);
  }

  function buildWorldPoint(event, snap = true) {
    const rect = canvas.getBoundingClientRect();
    buildPointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    buildRaycaster.setFromCamera(buildPointer, buildCamera);
    const point = new THREE.Vector3();
    if (!buildRaycaster.ray.intersectPlane(buildGround, point)) return null;
    if (snap) { point.x = Math.round(point.x * 2) / 2; point.z = Math.round(point.z * 2) / 2; }
    return point;
  }

  function wallLength(wall) { return Math.hypot(wall.userData.wall.b.x - wall.userData.wall.a.x, wall.userData.wall.b.z - wall.userData.wall.a.z); }

  function clearWallDetails(wall) {
    const group = wall.userData.detailGroup;
    if (!group) return;
    for (const face of group.children) face.geometry.dispose();
    for (const material of group.userData.materials || []) material.dispose();
    if (wall.material.map === wall.userData.wallTexture) {
      wall.material.map = null;
      wall.material.needsUpdate = true;
    }
    for (const texture of group.userData.textures || []) texture.dispose();
    delete wall.userData.wallTexture;
    wall.remove(group);
    delete wall.userData.detailGroup;
    delete wall.userData.detailBase;
    delete wall.userData.faceMaterial;
  }

  function disposeWall(wall) {
    clearWallDetails(wall);
    wall.geometry.dispose();
    wall.material.dispose();
  }

  function createConcreteTexture(length, height) {
    const size = 512;
    const canvasTexture = document.createElement('canvas');
    canvasTexture.width = size;
    canvasTexture.height = size;
    const ctx = canvasTexture.getContext('2d');
    ctx.fillStyle = '#b9bab7';
    ctx.fillRect(0, 0, size, size);
    let seed = 872341;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Low-contrast cloudy cement tones, like carefully finished architectural concrete.
    for (let i = 0; i < 170; i++) {
      const x = random() * size;
      const y = random() * size;
      const radius = 14 + random() * 66;
      const light = random() > 0.52;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, light ? 'rgba(250,250,247,.12)' : 'rgba(82,86,87,.09)');
      gradient.addColorStop(1, light ? 'rgba(250,250,247,0)' : 'rgba(82,86,87,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    // Whisper-soft vertical pour marks; irregular enough to avoid a tiled or striped look.
    for (let i = 0; i < 18; i++) {
      const x = random() * size;
      ctx.strokeStyle = i % 3 ? 'rgba(76,80,81,.035)' : 'rgba(255,255,255,.055)';
      ctx.lineWidth = 0.6 + random() * 2.1;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x - 8 + random() * 16, size * 0.32, x - 7 + random() * 14, size * 0.68, x - 5 + random() * 10, size);
      ctx.stroke();
    }
    // Fine, non-repeating mineral grain and a restrained scattering of tiny stone flecks.
    for (let i = 0; i < 19000; i++) {
      const x = (i * 173 + 19) % size;
      const y = (i * 311 + 47) % size;
      const alpha = i % 5 === 0 ? 0.10 : 0.035;
      ctx.fillStyle = i % 3 ? `rgba(73,77,78,${alpha})` : `rgba(255,255,255,${alpha})`;
      ctx.fillRect(x, y, 1, 1);
    }
    for (let i = 0; i < 1800; i++) {
      const x = random() * size;
      const y = random() * size;
      const radius = 0.45 + random() * 1.35;
      ctx.fillStyle = random() > 0.52 ? 'rgba(79,82,82,.16)' : 'rgba(247,247,244,.23)';
      ctx.beginPath();
      ctx.ellipse(x, y, radius, radius * (0.5 + random() * 0.7), random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 100; i++) {
      const x = random() * size;
      const y = random() * size;
      const radius = 0.7 + random() * 1.8;
      ctx.fillStyle = 'rgba(64,68,69,.14)';
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.3, radius * 0.7, random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    const texture = new THREE.CanvasTexture(canvasTexture);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(Math.max(0.7, length / 3), Math.max(0.7, height / 2.8));
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  function createWallDetails(wall, length, height) {
    clearWallDetails(wall);
    const group = new THREE.Group();
    const texture = createConcreteTexture(length, height);
    wall.material.color.set(0xffffff);
    wall.material.map = texture;
    wall.material.roughness = 0.96;
    wall.material.needsUpdate = true;
    wall.userData.wallTexture = texture;
    const faceMaterial = new THREE.MeshStandardMaterial({
      map: texture,
      color: 0xffffff,
      roughness: 0.96,
      side: THREE.DoubleSide,
    });
    const faceGeometry = new THREE.PlaneGeometry(length, height);
    const front = new THREE.Mesh(faceGeometry, faceMaterial);
    front.position.z = 0.113;
    front.receiveShadow = true;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(length, height), faceMaterial);
    back.position.z = -0.113;
    back.rotation.y = Math.PI;
    back.receiveShadow = true;
    group.add(front, back);
    wall.add(group);
    wall.userData.detailGroup = group;
    wall.userData.detailBase = { length, height };
    wall.userData.faceMaterial = faceMaterial;
    group.userData.materials = [faceMaterial];
    group.userData.textures = [texture];
  }

  function updateWallMesh(wall, rebuildDetails = false) {
    const data = wall.userData.wall;
    const dx = data.b.x - data.a.x;
    const dz = data.b.z - data.a.z;
    const length = Math.max(0.5, Math.hypot(dx, dz));
    const height = THREE.MathUtils.clamp(data.height, 1, 6);
    data.height = height;
    wall.geometry.dispose();
    wall.geometry = new THREE.BoxGeometry(length, height, 0.22);
    wall.position.set((data.a.x + data.b.x) / 2, height / 2 + 0.08, (data.a.z + data.b.z) / 2);
    wall.rotation.y = -Math.atan2(dz, dx);
    if (rebuildDetails || !wall.userData.detailGroup) createWallDetails(wall, length, height);
    else {
      const base = wall.userData.detailBase;
      wall.userData.detailGroup.scale.set(length / base.length, height / base.height, 1);
    }
  }
  function persistWalls() { saveData({ walls: buildWalls.map((wall) => wall.userData.wall), car: { ...land.carState }, woodDelivered, woodSold, coins }); }

  function addGizmoHandle(action, color, position, radius = 0.48) {
    const material = new THREE.MeshBasicMaterial({ color, depthTest: false });
    const handle = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 16), material);
    handle.position.copy(position);
    handle.renderOrder = 20;
    handle.userData.action = action;
    scene.add(handle);
    gizmoMeshes.push(handle);
    return handle;
  }
  function clearGizmo() {
    for (const mesh of gizmoMeshes) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    gizmoMeshes = [];
  }
  function refreshSelection() {
    clearGizmo();
    for (const wall of buildWalls) {
      const glow = wall === selectedWall ? 0x35210a : 0x000000;
      wall.material.emissive.set(glow);
      wall.userData.faceMaterial?.emissive.set(glow);
    }
    if (!selectedWall || !buildMode) { selectionPill.style.display = 'none'; buildTip.textContent = '＋ ajoute un mur · glisse sur le terrain pour te déplacer'; return; }
    const data = selectedWall.userData.wall;
    const length = wallLength(selectedWall);
    selectionPill.innerHTML = `<span>Mur</span><i>${length.toFixed(1)} m</i><b>×</b><i>${data.height.toFixed(1)} m</i>`;
    const deleteButton = el('button', 'build-delete', {}, '×');
    deleteButton.type = 'button';
    deleteButton.setAttribute('aria-label', 'Supprimer ce mur');
    deleteButton.addEventListener('click', deleteSelectedWall);
    selectionPill.appendChild(deleteButton);
    selectionPill.style.display = 'flex';
    buildTip.textContent = 'Jaune : déplacer · orange : tourner · bleu : longueur · violet : hauteur';
    const center = selectedWall.position;
    const theta = selectedWall.rotation.y;
    const axis = new THREE.Vector3(Math.cos(theta), 0, -Math.sin(theta));
    const endA = center.clone().addScaledVector(axis, -length / 2); endA.y = 0.3;
    const endB = center.clone().addScaledVector(axis, length / 2); endB.y = 0.3;
    addGizmoHandle('length-a', 0x53a8e0, endA, 0.55);
    addGizmoHandle('length-b', 0x53a8e0, endB, 0.55);
    addGizmoHandle('move', 0xf4c84c, new THREE.Vector3(center.x, 0.48, center.z), 0.62);
    const heightKnob = new THREE.Vector3(center.x, data.height + 0.35, center.z);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, Math.max(0.2, data.height - 0.25), 8), new THREE.MeshBasicMaterial({ color: 0xa879dc, depthTest: false }));
    stem.position.set(center.x, data.height / 2 + 0.2, center.z); stem.renderOrder = 19; scene.add(stem); gizmoMeshes.push(stem);
    addGizmoHandle('height', 0xa879dc, heightKnob, 0.55);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.075, 10, 56), new THREE.MeshBasicMaterial({ color: 0xe68b54, depthTest: false }));
    ring.rotation.x = Math.PI / 2; ring.position.set(center.x, 0.17, center.z); ring.renderOrder = 18; ring.userData.action = 'rotate'; scene.add(ring); gizmoMeshes.push(ring);
    const rotateKnob = addGizmoHandle('rotate', 0xe68b54, new THREE.Vector3(center.x + 1.8, 0.22, center.z), 0.48);
    rotateKnob.userData.action = 'rotate';
  }

  function deleteSelectedWall() {
    if (!selectedWall) return;
    scene.remove(selectedWall);
    disposeWall(selectedWall);
    buildWalls.splice(buildWalls.indexOf(selectedWall), 1);
    selectedWall = null;
    refreshSelection();
    persistWalls();
    rebuildRoofs();
  }

  function addWallAt(center) {
    const offsetX = buildWalls.length ? (Math.random() - 0.5) * 3 : 0;
    const offsetZ = buildWalls.length ? (Math.random() - 0.5) * 3 : 0;
    const cx = Math.round((center.x + offsetX) * 2) / 2;
    const cz = Math.round((center.z + offsetZ) * 2) / 2;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(3, 2.8, 0.22), new THREE.MeshStandardMaterial({ color: 0xf7efdd, roughness: 0.96 }));
    wall.userData.wall = { a: { x: cx - 1.5, z: cz }, b: { x: cx + 1.5, z: cz }, height: 2.8 };
    wall.castShadow = true; wall.receiveShadow = true;
    scene.add(wall); buildWalls.push(wall); updateWallMesh(wall);
    selectedWall = wall; refreshSelection(); persistWalls();
    buildPanel.style.display = 'none';
    buildTip.style.display = 'block';
  }

  // Toit et sol des maisons : calculés à partir des murs qui portent le même identifiant « house ».
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb5543b, roughness: 0.95 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xc9a66b, roughness: 0.95 });
  const roofGroup = new THREE.Group();
  const floorGroup = new THREE.Group();
  scene.add(roofGroup, floorGroup);
  function rebuildRoofs() {
    for (const group of [roofGroup, floorGroup]) {
      for (const child of [...group.children]) { group.remove(child); child.geometry.dispose(); }
    }
    const houses = new Map();
    for (const wall of buildWalls) {
      const w = wall.userData.wall;
      if (!w.house) continue;
      const h = houses.get(w.house) || { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, top: 0, count: 0 };
      h.x0 = Math.min(h.x0, w.a.x, w.b.x); h.x1 = Math.max(h.x1, w.a.x, w.b.x);
      h.z0 = Math.min(h.z0, w.a.z, w.b.z); h.z1 = Math.max(h.z1, w.a.z, w.b.z);
      h.top = Math.max(h.top, w.height); h.count++;
      houses.set(w.house, h);
    }
    for (const h of houses.values()) {
      if (h.count < 3) continue; // il faut au moins trois murs pour faire une maison
      const w = h.x1 - h.x0; const d = h.z1 - h.z0;
      if (w < 1 || d < 1) continue;
      const cx = (h.x0 + h.x1) / 2; const cz = (h.z0 + h.z1) / 2;
      const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), floorMat);
      floor.position.set(cx, 0.02, cz);
      floor.receiveShadow = true;
      floorGroup.add(floor);
      const geometry = new THREE.ConeGeometry(1, 1, 4);
      geometry.rotateY(Math.PI / 4); // la base carrée suit les axes du monde
      const roof = new THREE.Mesh(geometry, roofMat);
      const roofH = Math.max(1.2, Math.min(w, d) * 0.4);
      roof.scale.set((w + 0.9) / Math.SQRT2, roofH, (d + 0.9) / Math.SQRT2);
      roof.position.set(cx, h.top + 0.08 + roofH / 2, cz);
      roof.castShadow = true; roof.receiveShadow = true;
      roofGroup.add(roof);
    }
    roofGroup.visible = !buildMode;
  }

  /** Pose une maison préfabriquée : quatre murs (6 × 5 m) dont la façade, côté caméra, a une porte. */
  function addPrefabAt(center) {
    const cx = Math.round(center.x * 2) / 2;
    const cz = Math.round(center.z * 2) / 2;
    const x0 = cx - 3; const x1 = cx + 3; const z0 = cz - 2.5; const z1 = cz + 2.5;
    const door = 0.8; // demi-largeur de la porte
    const segments = [
      [[x0, z0], [x1, z0]], // fond
      [[x0, z0], [x0, z1]], // côté gauche
      [[x1, z0], [x1, z1]], // côté droit
      [[x0, z1], [cx - door, z1]], // façade, à gauche de la porte
      [[cx + door, z1], [x1, z1]], // façade, à droite de la porte
    ];
    const house = `h${Date.now().toString(36)}`;
    let last = null;
    for (const [a, b] of segments) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.22), new THREE.MeshStandardMaterial({ color: 0xf7efdd, roughness: 0.96 }));
      wall.userData.wall = { a: { x: a[0], z: a[1] }, b: { x: b[0], z: b[1] }, height: 2.8, house };
      wall.castShadow = true; wall.receiveShadow = true;
      scene.add(wall); buildWalls.push(wall); updateWallMesh(wall);
      last = wall;
    }
    selectedWall = last; refreshSelection(); persistWalls(); rebuildRoofs();
    buildPanel.style.display = 'none';
    buildTip.style.display = 'block';
  }

  function setBuildMode(enabled) {
    if (buildMode === enabled || leaving) return;
    buildMode = enabled;
    if (enabled) {
      if (inventory.isOpen()) inventory.close();
      touch.reset(); keys.clear(); camera = buildCamera;
      buildGrid.visible = true; buildFab.style.display = 'flex'; buildTip.style.display = 'block';
      touchLayer.style.display = 'none';
      bagButton.style.display = 'none'; actionButton.style.display = 'none'; progressPill.style.display = 'none'; coinPill.style.display = 'none'; hint.style.display = 'none'; buildButton.style.display = 'none';
      roofGroup.visible = false;
      updateBuildCamera(); refreshSelection();
    } else {
      rebuildRoofs();
      camera = playCamera; buildGrid.visible = false; buildFab.style.display = 'none'; touchLayer.style.display = ''; touch.reset(); buildTouches.clear(); pinchState = null; buildTip.style.display = 'none'; buildPanel.style.display = 'none'; selectionPill.style.display = 'none';
      bagButton.style.display = 'flex'; actionButton.style.display = equipped ? 'flex' : 'none'; progressPill.style.display = 'flex'; coinPill.style.display = 'flex'; hint.style.display = ''; buildButton.style.display = 'flex';
      dragState = null; cameraDrag = null; clearGizmo();
    }
  }

  for (const wall of Array.isArray(data.walls) ? data.walls : []) {
    if (wall && wall.a && wall.b && Number.isFinite(wall.height)) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.22), new THREE.MeshStandardMaterial({ color: 0xf7efdd, roughness: 0.96 }));
      mesh.userData.wall = { a: { x: wall.a.x, z: wall.a.z }, b: { x: wall.b.x, z: wall.b.z }, height: THREE.MathUtils.clamp(wall.height, 1, 6), ...(typeof wall.house === 'string' ? { house: wall.house } : {}) };
      mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh); buildWalls.push(mesh); updateWallMesh(mesh);
    }
  }
  rebuildRoofs();
  buildButton.addEventListener('click', () => setBuildMode(true));
  buildFab.addEventListener('click', () => {
    const open = buildPanel.style.display !== 'flex';
    buildPanel.style.display = open ? 'flex' : 'none';
    buildTip.style.display = open ? 'none' : 'block';
  });
  closeBuildPanel.addEventListener('click', () => { buildPanel.style.display = 'none'; buildTip.style.display = 'block'; });
  wallChoice.addEventListener('click', () => addWallAt(buildCenter));
  houseChoice.addEventListener('click', () => addPrefabAt(buildCenter));

  function selectedHandleAt(event) {
    buildRaycaster.setFromCamera(buildPointer.set(((event.clientX - canvas.getBoundingClientRect().left) / canvas.getBoundingClientRect().width) * 2 - 1, -((event.clientY - canvas.getBoundingClientRect().top) / canvas.getBoundingClientRect().height) * 2 + 1), buildCamera);
    const hits = buildRaycaster.intersectObjects(gizmoMeshes, false);
    return hits.length ? hits[0].object : null;
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (!buildMode || buildPanel.style.display === 'flex') return;
    if (event.pointerType === 'touch') {
      buildTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (buildTouches.size >= 2) {
        if (dragState) persistWalls();
        dragState = null; cameraDrag = null;
        const points = [...buildTouches.values()];
        const dx = points[0].x - points[1].x; const dy = points[0].y - points[1].y;
        pinchState = { distance: Math.max(1, Math.hypot(dx, dy)), zoom: buildZoom, midX: (points[0].x + points[1].x) / 2, midY: (points[0].y + points[1].y) / 2 };
        try { canvas.setPointerCapture(event.pointerId); } catch (_) {}
        event.preventDefault(); return;
      }
    }
    const point = buildWorldPoint(event, false);
    if (!point) return;
    const handle = selectedHandleAt(event);
    if (handle && selectedWall) {
      const data = selectedWall.userData.wall;
      dragState = { pointerId: event.pointerId, action: handle.userData.action, point, x: event.clientX, y: event.clientY, original: JSON.parse(JSON.stringify(data)), angle: selectedWall.rotation.y };
      canvas.setPointerCapture(event.pointerId); event.preventDefault(); return;
    }
    const rect = canvas.getBoundingClientRect();
    const u = (event.clientX - rect.left) / rect.width * 2 - 1;
    const v = -((event.clientY - rect.top) / rect.height * 2 - 1);
    buildRaycaster.setFromCamera(buildPointer.set(u, v), buildCamera);
    const hits = buildRaycaster.intersectObjects(buildWalls, false);
    if (hits.length) {
      selectedWall = hits[0].object; refreshSelection(); dragState = null;
    } else {
      selectedWall = null; refreshSelection();
      cameraDrag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    }
    canvas.setPointerCapture(event.pointerId); event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!buildMode) return;
    const rect = canvas.getBoundingClientRect();
    if (buildTouches.has(event.pointerId)) buildTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinchState && buildTouches.size >= 2) {
      const points = [...buildTouches.values()];
      const dx = points[0].x - points[1].x; const dy = points[0].y - points[1].y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const midX = (points[0].x + points[1].x) / 2; const midY = (points[0].y + points[1].y) / 2;
      buildZoom = THREE.MathUtils.clamp(pinchState.zoom * pinchState.distance / distance, 10, 70);
      buildCenter.x += (midX - pinchState.midX) / rect.height * buildZoom;
      buildCenter.z += (midY - pinchState.midY) / rect.height * buildZoom;
      pinchState.distance = distance; pinchState.zoom = buildZoom; pinchState.midX = midX; pinchState.midY = midY;
      updateBuildCamera(); return;
    }
    if (cameraDrag && cameraDrag.pointerId === event.pointerId) {
      const dx = event.clientX - cameraDrag.x; const dy = event.clientY - cameraDrag.y;
      buildCenter.x += dx / rect.height * buildZoom;
      buildCenter.z += dy / rect.height * buildZoom;
      cameraDrag.x = event.clientX; cameraDrag.y = event.clientY; updateBuildCamera(); return;
    }
    if (!dragState || dragState.pointerId !== event.pointerId || !selectedWall) return;
    const state = dragState; const data = selectedWall.userData.wall;
    const point = buildWorldPoint(event, false); if (!point) return;
    const cx = (state.original.a.x + state.original.b.x) / 2; const cz = (state.original.a.z + state.original.b.z) / 2;
    const theta = state.angle;
    const ux = Math.cos(theta); const uz = -Math.sin(theta);
    if (state.action === 'move') {
      const dx = point.x - state.point.x; const dz = point.z - state.point.z;
      data.a.x = state.original.a.x + dx; data.a.z = state.original.a.z + dz; data.b.x = state.original.b.x + dx; data.b.z = state.original.b.z + dz;
    } else if (state.action === 'rotate') {
      const angle = (event.clientX - state.x) / rect.width * Math.PI * 2;
      const c = Math.cos(angle); const si = Math.sin(angle);
      for (const [name, p] of [['a', state.original.a], ['b', state.original.b]]) { const x = p.x - cx; const z = p.z - cz; data[name].x = cx + x * c - z * si; data[name].z = cz + x * si + z * c; }
    } else if (state.action === 'length-a' || state.action === 'length-b') {
      const projection = Math.max(0.5, Math.abs((point.x - cx) * ux + (point.z - cz) * uz));
      data.a.x = cx - ux * projection; data.a.z = cz - uz * projection; data.b.x = cx + ux * projection; data.b.z = cz + uz * projection;
    } else if (state.action === 'height') {
      data.height = THREE.MathUtils.clamp(state.original.height - (event.clientY - state.y) / rect.height * buildZoom, 1, 6);
    }
    updateWallMesh(selectedWall); refreshSelection();
  });
  const finishBuildPointer = (event) => {
    buildTouches.delete(event.pointerId);
    if (buildTouches.size < 2) pinchState = null;
    if (cameraDrag && cameraDrag.pointerId === event.pointerId) cameraDrag = null;
    if (dragState && dragState.pointerId === event.pointerId) {
      if (selectedWall) { updateWallMesh(selectedWall, true); refreshSelection(); }
      dragState = null; persistWalls(); rebuildRoofs();
    }
  };
  canvas.addEventListener('pointerup', finishBuildPointer);
  canvas.addEventListener('pointercancel', finishBuildPointer);
  canvas.addEventListener('wheel', (event) => {
    if (!buildMode) return;
    buildZoom = THREE.MathUtils.clamp(buildZoom * (event.deltaY > 0 ? 1.12 : 0.89), 10, 70); updateBuildCamera(); event.preventDefault();
  }, { passive: false });
  closeBuildPanel.addEventListener('keydown', (event) => { if (event.key === 'Escape') buildPanel.style.display = 'none'; });

  // --- Commandes : joystick à gauche, caméra à droite, clavier --------------------
  const touchLayer = el('div', '', { position: 'absolute', inset: '0', pointerEvents: 'none' });
  root.insertBefore(touchLayer, content);
  const touch = createTouchControls(canvas, touchLayer);
  const keys = new Set();
  const onKey = (e) => {
    if (e.type === 'keydown') keys.add(e.code); else keys.delete(e.code);
    if (MOVE_KEYS.has(e.code) || e.code === 'Tab') e.preventDefault(); // pas de défilement ni de changement de focus
    if (e.type !== 'keydown' || e.repeat || leaving) return;
    if (buildMode) { if (e.code === 'Escape') { buildPanel.style.display = 'none'; selectedWall = null; refreshSelection(); } if (e.code === 'Delete' && selectedWall) deleteSelectedWall(); return; }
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
    if (!equipped || !model || swingBusy || leaving || inventory.isOpen() || driving) return;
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
        refreshProgress(true);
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

  /** Repousse le personnage hors des segments-murs, tout en lui permettant de glisser le long. */
  function keepOutsideWalls(position, previous) {
    const safeDistance = PLAYER_RADIUS + 0.11;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const wall of buildWalls) {
        const { a, b } = wall.userData.wall;
        const sx = b.x - a.x;
        const sz = b.z - a.z;
        const lengthSq = sx * sx + sz * sz;
        if (lengthSq < 1e-8) continue;
        const t = THREE.MathUtils.clamp(((position.x - a.x) * sx + (position.z - a.z) * sz) / lengthSq, 0, 1);
        const closestX = a.x + sx * t;
        const closestZ = a.z + sz * t;
        let dx = position.x - closestX;
        let dz = position.z - closestZ;
        let distance = Math.hypot(dx, dz);
        if (distance >= safeDistance) continue;
        if (distance < 1e-5) {
          const prevT = THREE.MathUtils.clamp(((previous.x - a.x) * sx + (previous.z - a.z) * sz) / lengthSq, 0, 1);
          dx = previous.x - (a.x + sx * prevT);
          dz = previous.z - (a.z + sz * prevT);
          distance = Math.hypot(dx, dz);
          if (distance < 1e-5) { dx = -sz; dz = sx; distance = Math.hypot(dx, dz); }
        }
        const scale = safeDistance / distance;
        position.x = closestX + dx * scale;
        position.z = closestZ + dz * scale;
        moved = true;
      }
      if (!moved) break;
    }
    return position;
  }

  /** Caméra (glisser à droite ou touches A / E) puis déplacement (joystick + ZQSD / flèches). */
  function updatePlayer(delta) {
    const look = touch.consumeLook();
    if (inventory.isOpen() || buildMode) { look.x = 0; look.y = 0; keys.clear(); }
    if (driving) look.x = 0; // la caméra suit le cap de la voiture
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
    if (amount < DEADZONE || !model || swingBusy || inventory.isOpen() || buildMode || driving) amount = 0;
    let blockedByWall = false;
    if (amount > 0) {
      // « Haut » sur le joystick = tout droit devant la caméra, quelle que soit son orientation.
      const dx = -Math.sin(yaw) * vy + Math.cos(yaw) * vx;
      const dz = -Math.cos(yaw) * vy - Math.sin(yaw) * vx;
      const dl = Math.hypot(dx, dz) || 1;
      const step = WALK_SPEED * amount * delta;
      const previous = { x: player.position.x, z: player.position.z };
      const next = land.walkable({ x: previous.x + (dx / dl) * step, z: previous.z + (dz / dl) * step });
      keepOutsideWalls(next, previous);
      blockedByWall = Math.hypot(next.x - previous.x, next.z - previous.z) < step * 0.15;
      next.y = THREE.MathUtils.lerp(player.position.y, next.y, 1 - Math.exp(-14 * delta)); // descente en douceur
      player.position.copy(next);
      const target = Math.atan2(dx, dz); // le modèle regarde vers +Z
      model.rotation.y = lerpAngle(model.rotation.y, target, 1 - Math.exp(-12 * delta));
    }
    walk += (amount - walk) * (1 - Math.exp(-(amount > walk ? 9 : 7) * delta)); // départ et arrêt en douceur
    if (blockedByWall) walk = 0;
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
    if (driving) yaw = lerpAngle(yaw, carHeading + Math.PI, 1 - Math.exp(-3 * delta));
    const target = player.position.clone();
    target.y += CAM_HEIGHT;
    pivot.position.lerp(target, 1 - Math.exp(-9 * delta));
    pivot.rotation.set(-pitch, yaw, 0);
    // Un peu plus loin quand on regarde de haut, pour garder le terrain lisible.
    let wanted = CAM_DISTANCE + 1.6 * Math.max(0, pitch - 0.5) + (driving ? 2.2 : 0);
    camDir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    for (const o of driving ? [] : land.obstacles) {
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
    updateDriving(delta);
    updatePlayer(delta);
    refreshDropButton();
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
      model.setBackpack(true);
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
    saveData({ items, woodDelivered, equipped, dug: land.getDug(), lawn: land.getLawn(), removedDecor: land.getRemovedDecor(), walls: buildWalls.map((wall) => wall.userData.wall), car: { ...land.carState }, woodDelivered, woodSold, coins });
    audio.stopAmbience();
    goto('play_menu');
  }
  back.addEventListener('click', leave);

  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      touch.reset();
      saveData({ items, woodDelivered, equipped, dug: land.getDug(), lawn: land.getLawn(), removedDecor: land.getRemovedDecor(), walls: buildWalls.map((wall) => wall.userData.wall), car: { ...land.carState }, woodDelivered, woodSold, coins });
    } else if (alive && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(render);
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    root,
    ready,
    onBack: () => (buildMode ? setBuildMode(false) : driving ? exitCar() : inventory.isOpen() ? inventory.close() : leave()),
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
      clearGizmo();
      for (const group of [roofGroup, floorGroup]) for (const child of group.children) child.geometry.dispose();
      roofMat.dispose(); floorMat.dispose();
      for (const wall of buildWalls) { scene.remove(wall); disposeWall(wall); }
      effects.dispose();
      model?.dispose();
      land.dispose();
      env.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // le navigateur limite le nombre de contextes WebGL
    },
  };
}
