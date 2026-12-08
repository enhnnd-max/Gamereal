// Emplacements de partie : un enregistrement JSON par emplacement dans le navigateur.
export const SLOT_COUNT = 3;
const key = (slot) => `lumies.slot.${slot}`;

export const save = {
  creatingSlot: -1, // emplacement en cours de création (-1 = aucun)
  playingSlot: -1, // emplacement de la partie lancée (-1 = aucun)
  pending: {}, // personnage en cours de création
  has(slot) {
    try { return localStorage.getItem(key(slot)) !== null; } catch (_) { return false; }
  },
  /** Renvoie {} si l'emplacement est vide. */
  get(slot) {
    try { return JSON.parse(localStorage.getItem(key(slot)) || '{}'); } catch (_) { return {}; }
  },
  set(slot, data) {
    try { localStorage.setItem(key(slot), JSON.stringify(data)); return true; } catch (_) { return false; }
  },
  delete(slot) {
    try { localStorage.removeItem(key(slot)); } catch (_) { /* ignoré */ }
  },
};
