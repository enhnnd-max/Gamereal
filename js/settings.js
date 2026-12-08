// Réglages du joueur (volumes), sauvegardés dans le navigateur.
const KEY = 'lumies.settings';
export const DEFAULTS = { master: 0.8, music: 0.7, sfx: 0.8 };
const listeners = new Set();
let volumes = { ...DEFAULTS };

try {
  const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
  for (const k of Object.keys(DEFAULTS)) {
    if (typeof raw[k] === 'number') volumes[k] = Math.min(1, Math.max(0, raw[k]));
  }
} catch (_) { /* navigation privée : on garde les valeurs par défaut */ }

export const settings = {
  getVolume: (k) => volumes[k] ?? 1,
  setVolume(k, v) {
    volumes[k] = Math.min(1, Math.max(0, v));
    listeners.forEach((f) => f(k, volumes[k]));
  },
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(volumes)); } catch (_) { /* ignoré */ }
  },
  onChange(f) { listeners.add(f); return () => listeners.delete(f); },
};
