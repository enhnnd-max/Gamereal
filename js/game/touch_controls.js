// Commandes tactiles (port de touch_controls.gd) : un doigt sur la moitié gauche de l'écran = joystick
// flottant (avancer / reculer / côtés), un doigt sur la moitié droite = tourner la caméra.
// La souris joue le même rôle sur ordinateur. Les distances sont en pixels de la scène 1920x1080.
import { el } from '../ui.js';

const STICK_RADIUS = 140;
const KNOB_RADIUS = 58;

const scale = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--s')) || 1;

/**
 * `surface` reçoit les doigts ; `layer` accueille le dessin du joystick.
 * Renvoie { moveVector: {x, y}, consumeLook(), reset(), destroy() }.
 * moveVector : x droite positif, y avant positif, longueur entre 0 et 1.
 */
export function createTouchControls(surface, layer) {
  const stick = el('div', '', {
    position: 'absolute', width: STICK_RADIUS * 2 + 'px', height: STICK_RADIUS * 2 + 'px', borderRadius: '50%',
    background: 'rgba(255,255,255,.22)', border: '5px solid rgba(255,255,255,.65)', boxSizing: 'border-box',
    transform: 'translate(-50%,-50%)', pointerEvents: 'none', display: 'none',
  });
  const knob = el('div', '', {
    position: 'absolute', width: KNOB_RADIUS * 2 + 'px', height: KNOB_RADIUS * 2 + 'px', borderRadius: '50%',
    background: 'rgba(255,255,255,.8)', transform: 'translate(-50%,-50%)', pointerEvents: 'none', display: 'none',
  });
  layer.append(stick, knob);

  const api = { moveVector: { x: 0, y: 0 }, enabled: true };
  let moveId = null;
  let lookId = null;
  let origin = { x: 0, y: 0 };
  let lookLast = { x: 0, y: 0 };
  let look = { x: 0, y: 0 };

  const toStage = (e) => {
    const r = layer.getBoundingClientRect();
    const s = scale();
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s, w: r.width / s };
  };

  function draw(dx, dy) {
    const show = moveId !== null;
    stick.style.display = knob.style.display = show ? 'block' : 'none';
    if (!show) return;
    stick.style.left = origin.x + 'px';
    stick.style.top = origin.y + 'px';
    knob.style.left = origin.x + dx + 'px';
    knob.style.top = origin.y + dy + 'px';
  }

  function onDown(e) {
    if (!api.enabled) return;
    const p = toStage(e);
    if (p.x < p.w * 0.5) {
      if (moveId !== null) return;
      moveId = e.pointerId;
      origin = p;
      api.moveVector = { x: 0, y: 0 };
      draw(0, 0);
    } else {
      if (lookId !== null) return;
      lookId = e.pointerId;
      lookLast = p;
    }
    try { surface.setPointerCapture(e.pointerId); } catch (_) { /* ignoré */ }
  }

  function onMove(e) {
    if (e.pointerId === moveId) {
      const p = toStage(e);
      let dx = p.x - origin.x;
      let dy = p.y - origin.y;
      const len = Math.hypot(dx, dy);
      if (len > STICK_RADIUS) { dx *= STICK_RADIUS / len; dy *= STICK_RADIUS / len; }
      api.moveVector = { x: dx / STICK_RADIUS, y: -dy / STICK_RADIUS };
      draw(dx, dy);
    } else if (e.pointerId === lookId) {
      const p = toStage(e);
      look.x += p.x - lookLast.x;
      look.y += p.y - lookLast.y;
      lookLast = p;
    }
  }

  function onUp(e) {
    if (e.pointerId === moveId) {
      moveId = null;
      api.moveVector = { x: 0, y: 0 };
      draw(0, 0);
    } else if (e.pointerId === lookId) {
      lookId = null;
    }
  }

  surface.addEventListener('pointerdown', onDown);
  surface.addEventListener('pointermove', onMove);
  surface.addEventListener('pointerup', onUp);
  surface.addEventListener('pointercancel', onUp);
  surface.addEventListener('lostpointercapture', onUp);

  /** Mouvement de caméra accumulé depuis le dernier appel (en pixels de la scène). */
  api.consumeLook = () => {
    const d = look;
    look = { x: 0, y: 0 };
    return d;
  };
  /** Relâche tout (fenêtre quittée, menu ouvert…). */
  api.reset = () => {
    moveId = null;
    lookId = null;
    look = { x: 0, y: 0 };
    api.moveVector = { x: 0, y: 0 };
    draw(0, 0);
  };
  api.destroy = () => {
    surface.removeEventListener('pointerdown', onDown);
    surface.removeEventListener('pointermove', onMove);
    surface.removeEventListener('pointerup', onUp);
    surface.removeEventListener('pointercancel', onUp);
    surface.removeEventListener('lostpointercapture', onUp);
    stick.remove();
    knob.remove();
  };
  return api;
}
