// Page minimaliste. `creditsList` est le conteneur prévu pour les crédits futurs.
import { createScreen, goto } from '../scenes.js';
import { C, el, label, makeCard, addSection } from '../ui.js';
import { cardHeader } from './header.js';

export function creditsMenu() {
  const { root, content } = createScreen(C.BG);
  const back = () => goto('main_menu');
  const center = el('div', 'center');
  const card = makeCard(1400);
  center.appendChild(card);
  content.appendChild(center);

  const head = cardHeader('CRÉDITS', back);
  head.style.position = 'relative';
  card.appendChild(head);
  const list = addSection(card, '', 380);
  const credit = label('Modèle 3D du personnage : modèle humanoïde stylisé riggé créé pour Gamereal.', 30, C.TEXT, 'body-bold');
  credit.style.whiteSpace = 'normal';
  list.appendChild(credit);
  return { root, onBack: back };
}
