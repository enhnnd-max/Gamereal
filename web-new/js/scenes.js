// Navigation entre écrans avec fondu doux (port de scene_manager.gd).
import { C, el } from './ui.js';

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
