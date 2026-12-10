// Emplacements de partie : un enregistrement JSON par emplacement dans le navigateur.
export const SLOT_COUNT = 3;
const SCHEMA_VERSION = 2;
const key = (slot) => `lumies.slot.${slot}`;

const object = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const count = (value) => Math.max(0, Math.min(1_000_000, Number.isFinite(Number(value)) ? Math.floor(Number(value)) : 0));

function cells(value) {
  if (!Array.isArray(value)) return [];
  const unique = new Set();
  for (const cell of value.slice(0, 5000)) {
    if (!Array.isArray(cell) || cell.length < 2) continue;
    const x = Number(cell[0]);
    const z = Number(cell[1]);
    if (!Number.isInteger(x) || !Number.isInteger(z) || x < -22 || x >= 22 || z < -46 || z >= -6) continue;
    unique.add(`${x},${z}`);
  }
  return [...unique].map((cell) => cell.split(',').map(Number));
}

/** Murs [x1, z1, x2, z2, hauteur] : coins entiers sur le terrain, droits ou à 45°. */
function walls(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 1000).map((w) => (Array.isArray(w) ? w.slice(0, 5).map(Number) : [])).filter((w) => {
    if (w.length < 5 || !w.every(Number.isFinite) || !w.slice(0, 4).every(Number.isInteger)) return false;
    const [x1, z1, x2, z2, h] = w;
    const dx = Math.abs(x2 - x1);
    const dz = Math.abs(z2 - z1);
    return [x1, x2].every((x) => x >= -22 && x <= 22) && [z1, z2].every((z) => z >= -46 && z <= -6)
      && (dx || dz) && (!dx || !dz || dx === dz) && h >= 1 && h <= 5;
  });
}

/** Accepte les anciens emplacements et garantit une forme stable aux écrans du jeu. */
function normalize(data) {
  const source = object(data);
  const items = {};
  for (const [id, amount] of Object.entries(object(source.items))) {
    if (/^[a-z][a-z0-9_]{0,31}$/.test(id)) items[id] = count(amount);
  }
  if (!('shell' in items)) items.shell = count(source.shells);
  const appearance = object(source.appearance);
  const removedDecor = Array.isArray(source.removedDecor)
    ? [...new Set(source.removedDecor.filter((id) => /^(tree|rock|tall_grass):\d+$/.test(String(id))).slice(0, 1000).map(String))]
    : [];
  return {
    ...source,
    name: typeof source.name === 'string' ? source.name.slice(0, 32) : '',
    birth_month: count(source.birth_month) || 1,
    birth_day: count(source.birth_day) || 1,
    hemisphere: source.hemisphere === 'south' ? 'south' : 'north',
    appearance: { ...appearance },
    shells: items.shell,
    items,
    equipped: typeof source.equipped === 'string' ? source.equipped.slice(0, 32) : '',
    dug: cells(source.dug),
    lawn: cells(source.lawn),
    removedDecor,
    walls: walls(source.walls),
  };
}

export const save = {
  creatingSlot: -1, // emplacement en cours de création (-1 = aucun)
  playingSlot: -1, // emplacement de la partie lancée (-1 = aucun)
  pending: {}, // personnage en cours de création
  has(slot) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= SLOT_COUNT) return false;
    try { return localStorage.getItem(key(slot)) !== null; } catch (_) { return false; }
  },
  /** Renvoie {} si l'emplacement est vide ou illisible. */
  get(slot) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= SLOT_COUNT) return {};
    try {
      const raw = localStorage.getItem(key(slot));
      return raw === null ? {} : normalize(JSON.parse(raw));
    } catch (_) { return {}; }
  },
  /** Écriture synchrone : chaque action est enregistrée avant de rendre la main au joueur. */
  set(slot, data) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= SLOT_COUNT) return false;
    try {
      const clean = normalize(data);
      clean.schemaVersion = SCHEMA_VERSION;
      clean.savedAt = new Date().toISOString();
      localStorage.setItem(key(slot), JSON.stringify(clean));
      return true;
    } catch (_) { return false; }
  },
  delete(slot) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= SLOT_COUNT) return;
    try { localStorage.removeItem(key(slot)); } catch (_) { /* stockage désactivé */ }
  },
};
