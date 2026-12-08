// L'annonce du terrain, affichée une fois le personnage créé. « Commencer l'aventure » lance la partie.
import { createScreen, goto } from '../scenes.js';
import { C, el, label, makeCard, makeTitlePill, addSection, makeIconButton, dashedBorder } from '../ui.js';
import { LAND, START_TOOLS } from '../game_info.js';

export function landListing() {
  const { root, content } = createScreen(C.BG);
  const center = el('div', 'center');
  const card = makeCard(1700);
  card.style.gap = '22px';
  center.appendChild(card);
  content.appendChild(center);

  const head = el('div', '', { display: 'flex', justifyContent: 'center', position: 'relative' });
  head.appendChild(makeTitlePill('ANNONCE'));
  card.appendChild(head);

  const section = addSection(card, '', 0);
  const row = el('div', 'hbox', { gap: '44px', alignItems: 'center' });
  section.appendChild(row);
  row.appendChild(imageSlot(LAND.image));

  const info = el('div', 'vbox', { gap: '8px', flex: 1 });
  row.appendChild(info);
  info.appendChild(label(LAND.title, 52, C.TEXT, 'display'));
  info.appendChild(label(LAND.tagline, 32, C.GREEN, 'body-bold'));
  for (const [k, v] of LAND.facts) info.appendChild(fact(k, v));
  info.appendChild(fact('Prix', LAND.price));
  const desc = label(LAND.description, 28, C.TEXT, 'body');
  Object.assign(desc.style, { whiteSpace: 'normal', maxWidth: '900px' });
  info.appendChild(desc);
  const tools = label('Dans ton sac : ' + START_TOOLS.join(', ').toLowerCase() + '.', 28, C.TEXT_SOFT, 'body-bold');
  Object.assign(tools.style, { whiteSpace: 'normal', maxWidth: '900px' });
  info.appendChild(tools);

  const go = makeIconButton("Commencer l'aventure", 'play', C.YELLOW, C.YELLOW_LIP, 640, 120, 46);
  go.style.alignSelf = 'center';
  go.style.position = 'relative';
  let starting = false;
  go.addEventListener('click', () => { if (!starting) { starting = true; goto('game'); } });
  card.appendChild(go);
  return { root, onBack() {} }; // pas de retour : le personnage est déjà créé
}

/** Emplacement de la photo : cadre vide en pointillés tant qu'il n'y a pas d'image. */
function imageSlot(src) {
  const slot = el('div', '', { position: 'relative', width: '520px', height: '400px', flex: 'none', background: '#F7F0E3', borderRadius: '36px', overflow: 'hidden' });
  if (src) {
    slot.appendChild(el('img', '', { width: '100%', height: '100%', objectFit: 'cover' })).src = src;
    return slot;
  }
  slot.style.overflow = 'visible';
  slot.appendChild(dashedBorder(36));
  const hint = label('Vue aérienne\ndu terrain\n(bientôt)', 34, C.TEXT_SOFT, 'body-bold');
  Object.assign(hint.style, { whiteSpace: 'pre', textAlign: 'center', position: 'absolute', inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center' });
  slot.appendChild(hint);
  return slot;
}

function fact(k, v) {
  const line = el('div', 'hbox', { gap: '16px', alignItems: 'flex-start' });
  const key = label(k, 30, C.TEXT_SOFT, 'body-bold');
  key.style.width = '170px';
  key.style.flex = 'none';
  const val = label(v, 30, C.TEXT, 'body-bold');
  Object.assign(val.style, { whiteSpace: 'normal', flex: '1' });
  line.append(key, val);
  return line;
}
