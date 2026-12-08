// Personnalisation : aperçu 3D qu'on fait tourner du doigt + choix (port de character_customization.gd).
import { createScreen, goto } from '../scenes.js';
import { C, el, label, makeCard, makeTitlePill, makeBackButton, makeIconButton, addSection, pressable } from '../ui.js';
import { save, SLOT_COUNT } from '../save.js';
import { COLORS, NAMES, sanitize, applyPreset, randomAppearance } from '../character/options.js';
import { createPreview } from '../character/preview.js';
import { createThumbs } from '../character/thumbs.js';

const PREVIEW_BG = '#D9EEF7';
const CATEGORIES = [
  ['Départ', [['gender', 'Préréglage']]],
  ['Peau', [['skin', 'Teint'], ['cheek_style', 'Joues'], ['blush_color', 'Rougeurs']]],
  ['Cheveux', [['hair_style', 'Coiffure'], ['hair_color', 'Couleur']]],
  ['Yeux', [['eye_style', 'Forme'], ['eye_size', 'Taille'], ['eye_color', 'Couleur']]],
  ['Visage', [['brow_style', 'Sourcils'], ['mouth_style', 'Bouche'], ['nose_style', 'Nez'], ['beard_style', 'Barbe']]],
  ['Lunettes', [['glasses_style', 'Monture'], ['glasses_color', 'Couleur']]],
  ['Haut', [['top_style', 'Style'], ['top_color', 'Couleur']]],
];

export function characterCustomization() {
  const { root, content } = createScreen(C.BG);
  let appearance = sanitize(save.pending.appearance);
  let category = 0;
  let tiles = [];
  const thumbs = createThumbs();

  const layout = el('div', 'hbox', { gap: '40px', flex: 1, minHeight: 0, alignItems: 'stretch' });
  content.appendChild(layout);

  // --- Aperçu 3D (à gauche) ---
  const left = el('div', 'vbox', {
    flex: '1', minWidth: '640px', gap: '6px', background: PREVIEW_BG, border: '6px solid rgba(255,255,255,.95)',
    borderRadius: '56px', boxShadow: `0 10px 0 1px ${C.BLUE_LIP}`, padding: '22px 22px 28px', alignItems: 'center',
  });
  const holder = el('div', '', { position: 'relative', flex: 1, width: '100%', minHeight: '480px', cursor: 'grab' });
  const preview = createPreview({ bgColor: PREVIEW_BG, spinSpeed: 0, appearance });
  preview.element.style.position = 'absolute';
  holder.appendChild(preview.element);
  let lastX = null;
  const pointers = new Map();
  let pinchDistance = null;
  const distance = () => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : null;
  };
  holder.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
    holder.setPointerCapture(e.pointerId);
    if (pointers.size > 1) {
      lastX = null;
      pinchDistance = distance();
    } else lastX = e.clientX;
    preview.setDragging(true);
  });
  holder.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
    if (pointers.size > 1) {
      const next = distance();
      if (pinchDistance && next) preview.zoomBy((next - pinchDistance) / 260);
      pinchDistance = next;
      return;
    }
    if (lastX === null) return;
    // Déplacement ramené aux unités de la scène 1920×1080.
    const scale = holder.getBoundingClientRect().width / holder.offsetWidth || 1;
    preview.rotateBy(((e.clientX - lastX) / scale) * 0.012);
    lastX = e.clientX;
  });
  holder.addEventListener('wheel', (e) => { e.preventDefault(); preview.zoomBy(-e.deltaY * 0.001); }, { passive: false });
  const release = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchDistance = null;
    lastX = pointers.size === 1 ? [...pointers.values()][0].clientX : null;
    preview.setDragging(false);
  };
  holder.addEventListener('pointerup', release);
  holder.addEventListener('pointercancel', release);
  const hint = label('Glisse pour tourner · pince ou molette pour zoomer', 28, C.TEXT_SOFT, 'body');
  left.append(holder, label(save.pending.name || '', 60, C.TEXT, 'display'), hint);
  layout.appendChild(left);

  // --- Choix (à droite) ---
  const card = makeCard(1140);
  Object.assign(card.style, { width: '1140px', gap: '26px', minHeight: '0' });
  layout.appendChild(card);

  const head = el('div', 'hbox', { position: 'relative' });
  const backButton = makeBackButton();
  backButton.addEventListener('click', () => back());
  const mid = el('div', '', { flex: 1, display: 'flex', justifyContent: 'center' });
  mid.appendChild(makeTitlePill('APPARENCE'));
  const surprise = makeIconButton('Surprise', '', C.PINK, C.PINK_LIP, 300, 100, 40);
  surprise.addEventListener('click', () => { appearance = randomAppearance(); preview.setAppearance(appearance); renderOptions(); });
  head.append(backButton, mid, surprise);
  card.appendChild(head);

  const tabs = el('div', 'hbox', { gap: '10px', position: 'relative' });
  const tabButtons = CATEGORIES.map(([title], i) => {
    const t = pressable(el('button', 'candy toggle tab', {}, title));
    t.addEventListener('click', () => { category = i; renderOptions(); });
    tabs.appendChild(t);
    return t;
  });
  card.appendChild(tabs);

  const section = addSection(card, '', 0);
  Object.assign(section.style, { flex: '1', minHeight: '0', padding: '20px 24px' });
  const scroll = el('div', 'scroll');
  section.appendChild(scroll);

  const confirm = makeIconButton('Valider', '', C.YELLOW, C.YELLOW_LIP, 420, 110, 44);
  Object.assign(confirm.style, { alignSelf: 'flex-end', flex: 'none' });
  confirm.addEventListener('click', validate);
  card.appendChild(confirm);

  /** (Re)demande les vignettes ; `skipKey` = rangée dont les vignettes ne changent pas. */
  function refreshThumbs(skipKey = '') {
    thumbs.clear();
    for (const t of tiles) if (t.key !== skipKey) thumbs.request(t.key, t.index, appearance, t.img);
  }

  function choose(key, index, row, button) {
    if (key === 'gender') {
      appearance = applyPreset(appearance, index);
      preview.setAppearance(appearance);
      renderOptions();
      return;
    }
    appearance[key] = index;
    [...row.children].forEach((c) => c.classList.toggle('on', c === button));
    preview.setAppearance(appearance);
    refreshThumbs(key); // les autres vignettes tiennent compte du nouveau choix
  }

  function renderOptions() {
    thumbs.clear();
    tiles = [];
    scroll.innerHTML = '';
    scroll.scrollTop = 0;
    tabButtons.forEach((t, i) => t.classList.toggle('on', i === category));
    for (const [key, title] of CATEGORIES[category][1]) {
      const box = el('div', 'vbox', { gap: '12px' });
      box.appendChild(label(title.toUpperCase(), 28, C.GREEN, 'body-spaced'));
      const row = el('div', '', { display: 'flex', flexWrap: 'wrap', gap: '14px', paddingBottom: '8px' });
      const colors = COLORS[key];
      (colors || NAMES[key]).forEach((value, i) => {
        const b = pressable(el('button', colors ? 'swatch' : 'candy toggle tile'));
        if (colors) b.style.background = value;
        else {
          b.title = value;
          b.setAttribute('aria-label', value);
          const img = el('img');
          img.alt = '';
          b.appendChild(img);
          tiles.push({ key, index: i, img });
        }
        b.classList.toggle('on', i === appearance[key]);
        b.addEventListener('click', () => choose(key, i, row, b));
        row.appendChild(b);
      });
      box.appendChild(row);
      scroll.appendChild(box);
    }
    refreshThumbs();
  }

  function validate() {
    if (save.creatingSlot < 0) return;
    const data = { ...save.pending, appearance: sanitize(appearance) };
    if (!save.set(save.creatingSlot, data)) {
      hint.textContent = 'Oups, sauvegarde impossible. Réessaie.';
      return;
    }
    save.playingSlot = save.creatingSlot;
    save.pending = {};
    save.creatingSlot = -1;
    goto('land_listing'); // l'annonce du terrain, puis l'aventure
  }

  function back() {
    save.pending.appearance = { ...appearance };
    goto('character_creation');
  }

  let redirect = 0;
  if (save.creatingSlot < 0 || save.creatingSlot >= SLOT_COUNT || !save.pending.name) {
    redirect = setTimeout(() => goto('play_menu'), 600);
  }
  renderOptions();
  return {
    root,
    onBack: back,
    destroy() { clearTimeout(redirect); preview.destroy(); thumbs.destroy(); },
  };
}
