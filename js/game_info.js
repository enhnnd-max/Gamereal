// Constantes globales du projet (port de game_info.gd).
export const TITLE = 'Lumies';

/** L'annonce du terrain. `image` : vue aérienne du terrain, vide tant qu'elle n'existe pas. */
export const LAND = {
  title: 'Terrain à défricher',
  tagline: 'Bord de route · face à la forêt',
  price: 'Prix cassé',
  facts: [
    ['Surface', '1 760 m²'],
    ['Accès', 'Bord de route, portail en bois'],
    ['Village', 'À quelques minutes à pied'],
    ['État', 'Tout est à défricher'],
  ],
  description:
    "Grand terrain en bordure de route, face à une immense forêt et à deux pas d'un petit village. Arbres, hautes herbes et gros cailloux : tout est à faire. Idéal pour repartir de zéro et bâtir sa maison de ses propres mains.",
  image: '',
};

/** Ce que le personnage a dans son sac en arrivant. */
export const START_TOOLS = ['Hache', 'Faux', 'Pioche', 'Pelle'];

export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // février : 29 (années bissextiles)

export const daysInMonth = (m) => DAYS_IN_MONTH[Math.min(12, Math.max(1, m)) - 1];

export function formatBirthday(day, month) {
  const d = day === 1 ? '1er' : String(day);
  return `${d} ${MONTHS[Math.min(12, Math.max(1, month)) - 1]}`;
}

export const hemisphereLabel = (h) => (h === 'south' ? 'Hémisphère sud' : 'Hémisphère nord');
