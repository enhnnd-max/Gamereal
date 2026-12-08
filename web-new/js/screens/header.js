// En-tête commun : Retour | pastille de titre | espace (comme dans options et crédits).
import { el, makeBackButton, makeTitlePill } from '../ui.js';

export function cardHeader(title, onBack) {
  const head = el('div', 'card-head');
  const back = makeBackButton();
  back.addEventListener('click', onBack);
  head.appendChild(back);
  const mid = el('div', '', { flex: 1, display: 'flex', justifyContent: 'center' });
  mid.appendChild(makeTitlePill(title));
  head.appendChild(mid);
  head.appendChild(el('div', '', { width: '300px', flex: 'none' }));
  return head;
}
