// Catalogue des objets du sac (port de item_db.gd) : nom, description, icône et, pour les outils,
// ce sur quoi ils servent (`target` = sorte de décor : tree, rock, tall_grass, ground).

/** Les outils du départ, dans l'ordre d'affichage. */
export const TOOL_IDS = ['axe', 'scythe', 'pickaxe', 'shovel', 'hammer'];
/** Tout ce qu'on peut tenir en main : les outils et les graines de gazon. */
export const EQUIPPABLE = [...TOOL_IDS, 'grass_seed'];
export const START_SEEDS = 120;

export const ITEMS = {
  axe: { name: 'Hache', the: 'la hache', desc: "Pour s'attaquer aux arbres de ton terrain.", icon: 'axe', target: 'tree' },
  scythe: { name: 'Faux', the: 'la faux', desc: 'Pour faucher les hautes herbes.', icon: 'scythe', target: 'tall_grass' },
  pickaxe: { name: 'Pioche', the: 'la pioche', desc: 'Pour briser les gros cailloux.', icon: 'pickaxe', target: 'rock' },
  shovel: { name: 'Pelle', the: 'la pelle', desc: 'Pour creuser la terre.', icon: 'shovel', target: 'ground' },
  hammer: {
    name: 'Marteau', the: 'le marteau', icon: 'hammer',
    desc: "Pour construire ta maison mur par mur. Frappe devant toi pour poser un mur (2 bois), frappe un mur pour le retirer.",
  },
  grass_seed: {
    name: 'Graines de gazon', the: 'les graines de gazon', icon: 'seeds',
    desc: "À semer sur la terre labourée pour refaire une belle pelouse. Une poignée couvre jusqu'à 9 cases.",
  },
  wood: { name: 'Bois', the: 'le bois', desc: 'Une bûche coupée sur ton terrain.', icon: 'wood' },
  stone: { name: 'Pierre', the: 'la pierre', desc: 'Un morceau de caillou brisé.', icon: 'stone' },
  fiber: { name: 'Herbe', the: "l'herbe", desc: 'Une poignée de hautes herbes fauchées.', icon: 'fiber' },
  shell: { name: 'Coquillage', the: 'le coquillage', desc: 'Un joli coquillage ramassé en chemin.', icon: 'shell' },
};

/** Ce que donne un élément détruit : [id de l'objet, quantité]. */
export function dropFor(kind, big) {
  if (kind === 'tree') return ['wood', 2];
  if (kind === 'rock') return ['stone', big ? 3 : 2];
  if (kind === 'tall_grass') return ['fiber', 1];
  return ['', 0];
}

export const info = (id) => ITEMS[id] || { name: 'Objet', the: "l'objet", desc: 'Un objet ramassé sur ton terrain.', icon: 'object' };
export const isToolId = (id) => TOOL_IDS.includes(id);
export const isEquippable = (id) => EQUIPPABLE.includes(id);

/** L'outil qui sert sur une sorte de décor (« tree », « rock »…), ou "" s'il n'y en a pas. */
export const toolForTarget = (kind) => TOOL_IDS.find((t) => ITEMS[t].target === kind) || '';

/** Les objets présents dans le sac (quantité > 0) : les outils d'abord, puis le reste par ordre alphabétique. */
export function sortedIds(items) {
  const tools = TOOL_IDS.filter((t) => (items[t] | 0) > 0);
  const others = Object.keys(items).filter((id) => (items[id] | 0) > 0 && !isToolId(id)).sort();
  return [...tools, ...others];
}

/** Remet en ordre le sac d'une partie (comme save_manager.gd) : outils toujours présents, graines du départ. */
export function normalizeItems(data) {
  const items = { ...(data.items || { shell: Math.max(0, data.shells | 0) }) };
  for (const id of Object.keys(items)) items[id] = Math.max(0, items[id] | 0);
  for (const t of TOOL_IDS) items[t] = Math.max(1, items[t] | 0);
  if (!('grass_seed' in items)) items.grass_seed = START_SEEDS; // de quoi refaire un bout de terrain au départ
  return items;
}
