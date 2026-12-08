// Navigation entre écrans avec fondu doux (port de scene_manager.gd).
import { C, el, label, icon } from './ui.js';
import { TITLE } from './game_info.js';

const FADE_MS = 220;
const registry = {};
let current = null;
let busy = false;
const screenRoot = () => document.getElementById('screen');
const fade = () => document.getElementById('fade');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

export function register(name, factory) { registry[name] = factory; }
export const has = (name) => name in registry;

// Touche Échap sur ordinateur : action du retour de l'écran courant.
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !busy && current && current.onBack) current.onBack(); });

/** Crée la base d'un écran : fond uni + zone de contenu avec marges de zone sûre. */
export function createScreen(bgColor = C.BG) {
  const root = el('div', 'screen');
  root.appendChild(el('div', 'bg', { background: bgColor }));
  const content = el('div', 'content');
  root.appendChild(content);
  return { root, content };
}

function mount(name, args) {
  if (current && current.destroy) current.destroy();
  screenRoot().innerHTML = '';
  const factory = registry[name];
  if (!factory) throw new Error(`Écran inconnu : ${name}`);
  current = factory(args || {}) || {};
  screenRoot().appendChild(current.root);
  requestAnimationFrame(() => requestAnimationFrame(() => current.root.classList.add('in')));
}

/** Premier écran, sans fondu. */
export function start(name, args) { mount(name, args); fade().style.pointerEvents = 'none'; }

export async function goto(name, fadeColor = C.BG, args) {
  if (busy) return;
  busy = true;
  const f = fade();
  f.style.transition = 'none';
  f.style.background = fadeColor;
  f.style.pointerEvents = 'auto';
  await frame();
  f.style.transition = `opacity ${FADE_MS}ms linear`;
  f.style.opacity = '1';
  await wait(FADE_MS);
  mount(name, args);
  await frame();
  f.style.opacity = '0';
  await wait(FADE_MS);
  f.style.pointerEvents = 'none';
  busy = false;
}

// --- Écran « Lumies » au lancement d'une partie (port de goto_with_splash) -------------
const SPLASH_IN_MS = 400;
const SPLASH_OUT_MS = 700;
const SPLASH_MIN_MS = 1600; // durée minimale du chargement, pour avoir le temps de voir le titre
let splash = null;

function buildSplash() {
  const s = el('div', '', {
    position: 'absolute', inset: '0', background: C.DARK_BG, zIndex: 101, display: 'none', opacity: '0',
    alignItems: 'center', justifyContent: 'center',
  });
  const col = el('div', 'vbox', { gap: '20px', alignItems: 'center' });
  const row = el('div', 'hbox', { gap: '18px' });
  row.appendChild(icon('leaf', 110, C.GREEN_FILL));
  row.appendChild(label(TITLE, 144, '#F3EBDD', 'display'));
  const status = label('Chargement…', 32, '#9A978F', 'body-spaced');
  status.animate([{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], { duration: 1200, iterations: Infinity });
  col.append(row, status);
  s.appendChild(col);
  document.getElementById('stage').appendChild(s);
  return s;
}

/** Fondu vers l'écran « Lumies », préparation de l'écran (son `ready` éventuel), puis fondu vers lui. */
export async function gotoWithSplash(name, args) {
  if (busy) return;
  busy = true;
  splash = splash || buildSplash();
  splash.style.transition = 'none';
  splash.style.opacity = '0';
  splash.style.display = 'flex';
  await frame();
  splash.style.transition = `opacity ${SPLASH_IN_MS}ms ease`;
  splash.style.opacity = '1';
  await wait(SPLASH_IN_MS);
  const startAt = performance.now();
  try {
    mount(name, args);
    if (current.ready) await current.ready;
  } catch (e) {
    console.error(`Écran ${name} indisponible :`, e);
  }
  await frame();
  const remaining = SPLASH_MIN_MS - (performance.now() - startAt);
  if (remaining > 0) await wait(remaining);
  splash.style.transition = `opacity ${SPLASH_OUT_MS}ms ease`;
  splash.style.opacity = '0';
  await wait(SPLASH_OUT_MS);
  splash.style.display = 'none';
  busy = false;
}
