// Écran provisoire pour les menus pas encore refaits (étapes suivantes).
import { createScreen, goto } from '../scenes.js';
import { C, el, label, makeBackButton, makeTitlePill } from '../ui.js';

export const soonScreen = (title, backTo = 'main_menu') => () => {
  const { root, content } = createScreen(C.BG);
  const back = makeBackButton();
  back.style.alignSelf = 'flex-start';
  back.addEventListener('click', () => goto(backTo));
  content.appendChild(back);
  const center = el('div', 'center');
  const box = el('div', 'vbox', { gap: '30px', alignItems: 'center' });
  box.appendChild(makeTitlePill(title));
  box.appendChild(label('Bientôt disponible', 40, C.TEXT_SOFT, 'body-bold'));
  center.appendChild(box);
  content.appendChild(center);
  return { root, onBack: () => goto(backTo) };
};
