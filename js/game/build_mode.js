// Mode construction (façon Sims) : vue de haut, grille de 1 m, murs à tracer et à redimensionner.
// Doigt / souris : glisser pour tracer un mur, toucher un mur pour le sélectionner,
// tirer ses poignées pour changer sa longueur. Deux doigts : déplacer, zoomer, tourner.
// Ordinateur : clic droit pour tourner, molette pour zoomer, ZQSD pour déplacer, A / E pour tourner.
import * as THREE from 'three';
import { C, el, label, makeIconButton } from '../ui.js';
import { BUILD, HEIGHT_MIN, HEIGHT_MAX, HEIGHT_STEP, inBuildZone, wallSteps, wallLength } from './walls.js';

const DIST_MIN = 7;
const DIST_MAX = 45;
const PITCH_MIN = 0.6;
const PITCH_MAX = 1.5; // presque à la verticale
const DRAG_PX = 8; // en dessous, c'est un simple toucher
const GRAB_PX = 28; // distance pour attraper un coin ou une poignée

const meters = (v) => `${(Math.round(v * 10) / 10).toString().replace('.', ',')} m`;
const { clamp } = THREE.MathUtils;

export function createBuildMode({ root, canvas, scene, land, walls, camera, keys, toast, onChange, onExit }) {
  let active = false;
  let tool = 'wall'; // 'wall' ou 'move'
  let height = 2.5;
  let selected = null;
  const target = new THREE.Vector3();
  let distance = 20;
  let yaw = 0;
  let pitch = 1.0;

  // --- Grille, repère et poignées ----------------------------------------------
  const points = [];
  for (let x = BUILD.x0; x <= BUILD.x1; x++) points.push(x, 0, BUILD.z0, x, 0, BUILD.z1);
  for (let z = BUILD.z0; z <= BUILD.z1; z++) points.push(BUILD.x0, 0, z, BUILD.x1, 0, z);
  const gridGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const gridMat = new THREE.LineBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.4, fog: false });
  const grid = new THREE.LineSegments(gridGeo, gridMat);
  grid.position.y = 0.03;

  const dotGeo = new THREE.SphereGeometry(0.22, 16, 10);
  const dotMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', depthTest: false, transparent: true, fog: false });
  const handleMat = new THREE.MeshBasicMaterial({ color: '#2E9C78', depthTest: false, transparent: true, fog: false });
  const dot = (material) => {
    const m = new THREE.Mesh(dotGeo, material);
    m.renderOrder = 10;
    m.visible = false;
    return m;
  };
  const cursor = dot(dotMat);
  const handles = [dot(handleMat), dot(handleMat)];
  const helpers = new THREE.Group();
  helpers.add(grid, cursor, ...handles);
  helpers.visible = false;
  scene.add(helpers);

  let preview = null;

  // --- Interface -----------------------------------------------------------------
  const ui = el('div', '', { position: 'absolute', inset: '0', pointerEvents: 'none', display: 'none' });
  root.appendChild(ui);

  function button(text, onClick, width = 90) {
    const b = makeIconButton(text, '', C.CREAM_BTN, C.CREAM_LIP, width, 90, 36);
    b.style.pointerEvents = 'auto';
    b.addEventListener('click', onClick);
    return b;
  }

  const exitButton = button('Terminer', () => onExit(), 260);
  Object.assign(exitButton.style, { position: 'absolute', left: 'calc(70px + env(safe-area-inset-left) / var(--s))', top: 'calc(50px + env(safe-area-inset-top) / var(--s))' });
  ui.appendChild(exitButton);

  const help = label('', 32, C.TEXT, 'body-bold');
  Object.assign(help.style, { position: 'absolute', left: 0, right: 0, top: 'calc(165px + env(safe-area-inset-top) / var(--s))', textAlign: 'center', WebkitTextStroke: '9px #fff', paintOrder: 'stroke fill' });
  ui.appendChild(help);

  const side = el('div', 'vbox', { position: 'absolute', right: 'calc(60px + env(safe-area-inset-right) / var(--s))', top: '260px', gap: '24px' });
  side.append(
    button('+', () => zoom(0.8)),
    button('−', () => zoom(1.25)),
    button('↺', () => { yaw += Math.PI / 4; }),
    button('↻', () => { yaw -= Math.PI / 4; }),
  );
  ui.appendChild(side);

  const bar = el('div', 'hbox', { position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(45px + env(safe-area-inset-bottom) / var(--s))', gap: '20px', alignItems: 'center' });
  ui.appendChild(bar);
  const wallButton = button('Mur', () => setTool('wall'), 170);
  const moveButton = button('Déplacer', () => setTool('move'), 230);

  /** Bloc « titre − valeur + ». */
  function stepper(title, onStep) {
    const box = el('div', 'hbox', { gap: '12px', alignItems: 'center', padding: '8px 14px', borderRadius: '999px', background: C.CARD, pointerEvents: 'auto' });
    const value = label('', 34, C.TEXT, 'display');
    value.style.minWidth = '270px';
    value.style.textAlign = 'center';
    box.append(button('−', () => onStep(-1)), value, button('+', () => onStep(1)));
    return { box, set: (v) => { value.textContent = `${title} ${v}`; } };
  }
  const heightStepper = stepper('Hauteur', changeHeight);
  const lengthStepper = stepper('Long.', changeLength);
  const deleteButton = button('Supprimer', removeSelected, 240);
  deleteButton.style.setProperty('--c', C.PINK);
  deleteButton.style.setProperty('--lip', C.PINK_LIP);
  bar.append(wallButton, moveButton, heightStepper.box, lengthStepper.box, deleteButton);

  const measure = el('div', 'label f-display', { position: 'absolute', transform: 'translate(-50%,-100%)', fontSize: '34px', padding: '4px 22px', borderRadius: '999px', background: C.CARD, display: 'none' });
  ui.appendChild(measure);

  function refreshUi() {
    for (const [b, name] of [[wallButton, 'wall'], [moveButton, 'move']]) {
      b.style.setProperty('--c', tool === name ? C.YELLOW : C.CREAM_BTN);
      b.style.setProperty('--lip', tool === name ? C.YELLOW_LIP : C.CREAM_LIP);
    }
    heightStepper.set(meters(selected ? selected.h : height));
    lengthStepper.box.style.display = deleteButton.style.display = selected ? '' : 'none';
    wallButton.style.display = moveButton.style.display = selected ? 'none' : '';
    if (selected) lengthStepper.set(meters(wallLength(selected)));
    help.textContent = selected ? 'Tire un rond vert pour allonger ou raccourcir · touche le sol pour désélectionner'
      : tool === 'move' ? 'Glisse pour déplacer la vue · deux doigts pour zoomer et tourner'
        : 'Glisse sur la grille pour tracer un mur · touche un mur pour le modifier';
    handles.forEach((h, i) => {
      h.visible = !!selected;
      if (selected) h.position.set(i ? selected.x2 : selected.x1, selected.h + 0.2, i ? selected.z2 : selected.z1);
    });
  }

  function setTool(name) { tool = name; cursor.visible = false; refreshUi(); }

  function select(wall) {
    if (selected && walls.list.includes(selected)) walls.refresh(selected);
    selected = wall;
    if (selected) walls.refresh(selected, true);
    refreshUi();
  }

  // --- Modifications ---------------------------------------------------------------
  /** Raison du refus d'un mur, ou '' si on peut le poser. */
  function problem(w, ignore = null) {
    if (!inBuildZone(w.x1, w.z1) || !inBuildZone(w.x2, w.z2)) return 'Reste sur ton terrain';
    if (land.blockedByObstacle({ x: w.x1, y: w.z1 }, { x: w.x2, y: w.z2 }, 0.1)) return 'Un arbre ou un rocher gêne : récolte-le d’abord';
    if (walls.overlaps(w, ignore)) return 'Il y a déjà un mur ici';
    return '';
  }

  function changed() {
    walls.refresh(selected, true);
    refreshUi();
    onChange();
  }

  function changeHeight(dir) {
    if (!selected) { height = clamp(height + dir * HEIGHT_STEP, HEIGHT_MIN, HEIGHT_MAX); refreshUi(); return; }
    selected.h = height = clamp(selected.h + dir * HEIGHT_STEP, HEIGHT_MIN, HEIGHT_MAX);
    changed();
  }

  function changeLength(dir) {
    if (!selected) return;
    const { n, sx, sz } = wallSteps(selected);
    if (n + dir < 1) return;
    const next = { ...selected, x2: selected.x1 + sx * (n + dir), z2: selected.z1 + sz * (n + dir) };
    const why = problem(next, selected);
    if (why) { toast(why); return; }
    Object.assign(selected, { x2: next.x2, z2: next.z2 });
    changed();
  }

  function removeSelected() {
    if (!selected) return;
    walls.delete(selected);
    selected = null;
    refreshUi();
    onChange();
  }

  // --- Pointage ------------------------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const projected = new THREE.Vector3();

  function aim(p) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((p.x - r.left) / r.width) * 2 - 1, 1 - ((p.y - r.top) / r.height) * 2);
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(ndc, camera);
  }
  function groundAt(p) {
    aim(p);
    return raycaster.ray.intersectPlane(floor, new THREE.Vector3());
  }
  /** Distance à l'écran (pixels) entre le pointeur et un point du monde. */
  function screenDistance(p, x, y, z) {
    const r = canvas.getBoundingClientRect();
    projected.set(x, y, z).project(camera);
    return Math.hypot(r.left + (projected.x + 1) / 2 * r.width - p.x, r.top + (1 - projected.y) / 2 * r.height - p.y);
  }

  /** Coin de grille visé : un coin de mur existant (même en haut) a la priorité. */
  function cornerAt(p) {
    camera.updateMatrixWorld(true);
    for (const w of walls.list) {
      for (const [x, z] of [[w.x1, w.z1], [w.x2, w.z2]]) {
        if (screenDistance(p, x, 0, z) < GRAB_PX || screenDistance(p, x, w.h, z) < GRAB_PX) return { x, z };
      }
    }
    const g = groundAt(p);
    return g && { x: Math.round(g.x), z: Math.round(g.z) };
  }

  /** Fin du mur : droit ou à 45° depuis `start`, d'un nombre entier de cases. */
  function snapEnd(start, g) {
    const dx = g.x - start.x;
    const dz = g.z - start.z;
    const angle = Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) * (Math.PI / 4);
    const sx = Math.round(Math.cos(angle));
    const sz = Math.round(Math.sin(angle));
    let n = Math.max(0, Math.round((dx * sx + dz * sz) / (sx * sx + sz * sz)));
    while (n > 0 && !inBuildZone(start.x + sx * n, start.z + sz * n)) n--;
    return { x: start.x + sx * n, z: start.z + sz * n };
  }

  function clearPreview() {
    preview?.mesh.removeFromParent();
    preview = null;
    measure.style.display = 'none';
  }

  function showPreview(wall) {
    clearPreview();
    const why = problem(wall, drag.resizing);
    preview = { wall, why, mesh: walls.createMesh(wall, walls.previewMaterial(!why)) };
    helpers.add(preview.mesh);
    measure.textContent = `${meters(wallLength(wall))} × ${meters(wall.h)}`;
    projected.set((wall.x1 + wall.x2) / 2, wall.h + 0.5, (wall.z1 + wall.z2) / 2).project(camera);
    measure.style.left = `${(projected.x + 1) * 50}%`;
    measure.style.top = `${(1 - projected.y) * 50}%`;
    measure.style.display = 'block';
  }

  // --- Doigts et souris ----------------------------------------------------------
  const pointers = new Map(); // id -> {x, y}
  let drag = null; // geste à un doigt en cours

  function pan(from, to) {
    const a = groundAt(from);
    const b = groundAt(to);
    if (!a || !b) return;
    target.x = clamp(target.x + a.x - b.x, BUILD.x0, BUILD.x1);
    target.z = clamp(target.z + a.z - b.z, BUILD.z0, BUILD.z1);
    placeCamera();
  }
  function zoom(factor) { distance = clamp(distance * factor, DIST_MIN, DIST_MAX); }

  function cancelDrag() {
    if (drag?.resizing) drag.resizing.mesh.visible = true;
    drag = null;
    clearPreview();
  }

  function onDown(e) {
    if (!active) return;
    const p = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, p);
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignoré */ }
    if (pointers.size > 1) { cancelDrag(); return; }
    camera.updateMatrixWorld(true);
    let mode = tool;
    if (e.button === 2) mode = 'rotate';
    else if (e.button === 1) mode = 'move';
    drag = { mode, start: p, moved: false };
    if (e.button !== 0) return;
    const grabbed = selected ? handles.findIndex((h) => screenDistance(p, h.position.x, h.position.y, h.position.z) < GRAB_PX) : -1;
    if (grabbed >= 0) {
      // On garde l'autre bout fixe.
      const fixed = grabbed ? { x: selected.x1, z: selected.z1 } : { x: selected.x2, z: selected.z2 };
      Object.assign(drag, { mode: 'resize', resizing: selected, fixed, grabbed });
    } else if (mode === 'wall') drag.corner = cornerAt(p);
  }

  function onMove(e) {
    if (!active) return;
    const p = { x: e.clientX, y: e.clientY };
    const old = pointers.get(e.pointerId);
    if (!old) { // simple survol à la souris
      const c = tool === 'wall' && !selected ? cornerAt(p) : null;
      cursor.visible = !!c && inBuildZone(c.x, c.z);
      if (cursor.visible) cursor.position.set(c.x, 0.1, c.z);
      return;
    }
    pointers.set(e.pointerId, p);

    if (pointers.size > 1) { // deux doigts : déplacer, pincer, tourner
      const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)[1];
      const mid = (a) => ({ x: (a.x + other.x) / 2, y: (a.y + other.y) / 2 });
      const before = Math.hypot(old.x - other.x, old.y - other.y);
      const after = Math.hypot(p.x - other.x, p.y - other.y);
      if (before > 10 && after > 10) zoom(before / after);
      const turn = Math.atan2(p.y - other.y, p.x - other.x) - Math.atan2(old.y - other.y, old.x - other.x);
      yaw += Math.atan2(Math.sin(turn), Math.cos(turn));
      pan(mid(old), mid(p));
      return;
    }
    if (!drag) return;
    if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < DRAG_PX) return;
    drag.moved = true;

    if (drag.mode === 'move') pan(old, p);
    else if (drag.mode === 'rotate') {
      yaw -= (p.x - old.x) * 0.006;
      pitch = clamp(pitch + (p.y - old.y) * 0.004, PITCH_MIN, PITCH_MAX);
    } else {
      const g = groundAt(p);
      const start = drag.mode === 'resize' ? drag.fixed : drag.corner;
      if (!g || !start) return;
      const end = snapEnd(start, g);
      cursor.visible = true;
      cursor.position.set(end.x, 0.1, end.z);
      if (end.x === start.x && end.z === start.z) { clearPreview(); return; }
      const h = drag.resizing ? drag.resizing.h : height;
      // La poignée tirée reste du même côté du mur (x1 ou x2).
      const [a, b] = drag.resizing && drag.grabbed === 0 ? [end, start] : [start, end];
      if (drag.resizing) {
        drag.resizing.mesh.visible = false;
        handles[drag.grabbed].position.set(end.x, h + 0.2, end.z);
      }
      showPreview({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, h });
    }
  }

  function onUp(e) {
    if (!active || !pointers.delete(e.pointerId) || !drag) return;
    const done = drag;
    const result = preview;
    cancelDrag();
    cursor.visible = false;
    if (e.type === 'pointercancel') { refreshUi(); return; }
    if (!done.moved) {
      if (e.button === 0 && done.mode !== 'resize') {
        aim(done.start);
        select(walls.pick(raycaster));
      }
      return;
    }
    if (done.mode !== 'wall' && done.mode !== 'resize') return;
    if (!result) { refreshUi(); return; }
    if (result.why) { toast(result.why); refreshUi(); return; }
    if (done.resizing) {
      const { x1, z1, x2, z2 } = result.wall;
      Object.assign(done.resizing, { x1, z1, x2, z2 });
      changed();
    } else {
      select(null);
      walls.add3D(result.wall);
      onChange();
    }
  }

  const onWheel = (e) => { if (!active) return; e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); };
  const onMenu = (e) => e.preventDefault();
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onMenu);

  function placeCamera() {
    camera.position.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
      Math.sin(pitch) * distance,
      target.z + Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    camera.rotation.set(-pitch, yaw, 0, 'YXZ');
    camera.updateMatrixWorld(true);
  }

  /** Cache le feuillage de tes arbres pour voir le sol (les troncs restent). */
  function showCanopies(visible) {
    for (const node of land.decor) if (node.userData.kind === 'tree' && node.children[1]) node.children[1].visible = visible;
  }

  return {
    camera,
    target,
    get active() { return active; },
    enter(position, cameraYaw) {
      active = true;
      tool = 'wall';
      target.set(clamp(position.x, BUILD.x0, BUILD.x1), 0, clamp(position.z - 4, BUILD.z0, BUILD.z1));
      yaw = Math.round(cameraYaw / (Math.PI / 2)) * (Math.PI / 2);
      pitch = 1.0;
      distance = 20;
      helpers.visible = true;
      ui.style.display = 'block';
      showCanopies(false);
      refreshUi();
      placeCamera();
    },
    exit() {
      cancelDrag();
      pointers.clear();
      select(null);
      active = false;
      helpers.visible = false;
      cursor.visible = false;
      ui.style.display = 'none';
      showCanopies(true);
    },
    /** Retour / Échap : désélectionne d'abord. Renvoie false s'il n'y avait rien à désélectionner. */
    back() {
      if (!selected) return false;
      select(null);
      return true;
    },
    key(code) {
      if (code === 'Delete' || code === 'Backspace') removeSelected();
    },
    update(delta) {
      let vx = 0;
      let vy = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) vy += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) vy -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) vx += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) vx -= 1;
      const step = distance * 0.7 * delta;
      target.x = clamp(target.x + (-Math.sin(yaw) * vy + Math.cos(yaw) * vx) * step, BUILD.x0, BUILD.x1);
      target.z = clamp(target.z + (-Math.cos(yaw) * vy - Math.sin(yaw) * vx) * step, BUILD.z0, BUILD.z1);
      if (keys.has('KeyQ')) yaw += 1.8 * delta;
      if (keys.has('KeyE')) yaw -= 1.8 * delta;
      placeCamera();
    },
    dispose() {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onMenu);
      gridGeo.dispose();
      gridMat.dispose();
      dotGeo.dispose();
      dotMat.dispose();
      handleMat.dispose();
    },
  };
}
