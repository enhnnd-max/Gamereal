// Palettes et styles d'apparence, valeurs par défaut, validation (port de character_options.gd).
// Une apparence est un objet d'indices : { skin: 1, hair_style: 0, ... }

export const DEFAULTS = {
  gender: 0,
  skin: 1, cheek_style: 0, blush_color: 0,
  hair_style: 0, hair_color: 1,
  eye_style: 0, eye_size: 1, eye_color: 0,
  brow_style: 0, mouth_style: 0, nose_style: 1, beard_style: 0,
  glasses_style: 0, glasses_color: 0,
  top_style: 0, top_color: 0,
};
export const KEYS = Object.keys(DEFAULTS);

export const COLORS = {
  skin: ['#FFDCC2', '#F5C29A', '#E0A074', '#C07F54', '#96603C', '#6B4429'],
  hair_color: ['#3B2A20', '#6B4429', '#B5773A', '#E8C26B', '#D9534F', '#F29CB7', '#7FB7E6', '#EDEDED'],
  eye_color: ['#2B2020', '#6B4429', '#2F6FB0', '#2E8B66', '#7A5BA6', '#D9638A', '#C9962B', '#7C8A94'],
  blush_color: ['#FF8FA3', '#FFA98A', '#E8574F', '#C79BE8', '#8ED1E8'],
  glasses_color: ['#2B2020', '#8B5A3C', '#E8574F', '#F29CB7', '#4F8FD9', '#E8B63A', '#FFFDF8'],
  top_color: ['#FFD966', '#FFC6D6', '#BFE6F7', '#8ED1A9', '#F4A261', '#B8A1E3', '#FFFDF8', '#E76F6F'],
};

export const NAMES = {
  // « gender » est un préréglage de départ : le même modèle sert pour les deux.
  gender: ['Femme', 'Homme'],
  hair_style: ['Court', 'Mi-long', 'Chignon', 'Couettes', 'Bouclé', 'Ras', 'Coiffé', 'Hérissé', 'Sur le côté', 'Queue de cheval', 'Long'],
  eye_style: ['Ronds', 'Brillants', 'Joyeux', 'Paisibles', 'Grands', 'Étoiles', 'Cœurs', 'Cils', 'Sommeil', "Clin d'œil"],
  top_style: ['T-shirt', 'Pull', 'Débardeur'],
  eye_size: ['Petits', 'Moyens', 'Grands'],
  brow_style: ['Fins', 'Épais', 'Arqués', 'Doux', 'Vifs', 'Aucun'],
  mouth_style: ['Sourire', 'Rieur', 'Petit o', 'Neutre', 'Chat', 'Taquin', 'Triste'],
  nose_style: ['Petit', 'Normal', 'Grand', 'Rond'],
  cheek_style: ['Rondes', 'Larges', 'Rousseurs', 'Aucune'],
  glasses_style: ['Aucune', 'Rondes', 'Carrées', 'Soleil', 'Cœurs'],
  beard_style: ['Aucune', 'Moustache', 'Bouc', 'Barbe'],
};

export const PRESETS = [
  { hair_style: 1, brow_style: 0, mouth_style: 0, cheek_style: 0, nose_style: 0, eye_style: 7, eye_size: 1, beard_style: 0, top_style: 0, top_color: 1 },
  { hair_style: 6, brow_style: 1, mouth_style: 0, cheek_style: 3, nose_style: 1, eye_style: 0, eye_size: 1, beard_style: 3, top_style: 0, top_color: 2 },
];

export const defaultAppearance = () => ({ ...DEFAULTS });
export const countFor = (key) => (COLORS[key] || NAMES[key] || []).length;

/** Complète et corrige une apparence (clé manquante ou indice invalide → défaut). */
export function sanitize(app = {}) {
  const out = {};
  for (const key of KEYS) {
    const v = Math.trunc(Number(app?.[key] ?? DEFAULTS[key]));
    out[key] = v >= 0 && v < countFor(key) ? v : DEFAULTS[key];
  }
  return out;
}

/** Applique un préréglage (0 = Femme, 1 = Homme) ; renvoie une copie. */
export function applyPreset(app, preset) {
  const p = Math.max(0, Math.min(PRESETS.length - 1, preset));
  return { ...app, gender: preset, ...PRESETS[p] };
}

/** Apparence aléatoire (lunettes et barbe restent rares). */
export function randomAppearance() {
  const out = {};
  for (const key of KEYS) out[key] = Math.floor(Math.random() * countFor(key));
  if (Math.random() < 0.65) out.glasses_style = 0;
  if (Math.random() < 0.7) out.beard_style = 0;
  return out;
}
