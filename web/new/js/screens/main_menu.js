import { createScreen, goto } from '../scenes.js';
import { C, el, label, icon, makeIconButton } from '../ui.js';

export function mainMenu() {
  const { root, content } = createScreen(C.BG);
  const center = el('div', 'center');
  const box = el('div', 'vbox', { gap: '22px', alignItems: 'center' });
  center.appendChild(box);
  content.appendChild(center);

  // Titre avec feuille
  const row = el('div', 'hbox', { gap: '18px' });
  row.appendChild(icon('leaf', 96, C.GREEN_FILL));
  const title = label('Lumies', 124, C.TEXT, 'display');
  title.style.textShadow = `0 8px 0 ${C.YELLOW}`;
  row.appendChild(title);
  box.appendChild(row);
  box.appendChild(el('div', '', { height: '22px', flex: 'none' }));

  const add = (text, ic, color, lip, target) => {
    const b = makeIconButton(text, ic, color, lip, 600, 120, 46);
    b.addEventListener('click', () => goto(target));
    box.appendChild(b);
  };
  add('JOUER', 'play', C.YELLOW, C.YELLOW_LIP, 'play_menu');
  add('OPTIONS', 'gear', C.BLUE, C.BLUE_LIP, 'options_menu');
  add('CRÉDITS', 'star', C.PINK, C.PINK_LIP, 'credits_menu');
  return { root };
}
