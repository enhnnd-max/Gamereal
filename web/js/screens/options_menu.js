// Volumes général / musique / effets. Appliqués en direct, sauvegardés dans le navigateur.
import { createScreen, goto } from '../scenes.js';
import { C, el, label, makeCard, addSection, dottedLine, makeSlider } from '../ui.js';
import { settings } from '../settings.js';
import { audio } from '../audio.js';
import { cardHeader } from './header.js';

const ROWS = [
  { kind: 'master', label: 'Volume général' },
  { kind: 'music', label: 'Musique' },
  { kind: 'sfx', label: 'Effets sonores' },
];

export function optionsMenu() {
  const { root, content } = createScreen(C.BG);
  const back = () => { settings.save(); goto('main_menu'); };
  const center = el('div', 'center');
  const card = makeCard(1400);
  card.style.gap = '0';
  center.appendChild(card);
  content.appendChild(center);

  const head = cardHeader('OPTIONS', back);
  head.style.position = 'relative';
  card.appendChild(head);
  const section = addSection(card, 'AUDIO');
  section.style.position = 'relative';
  ROWS.forEach((r, i) => {
    if (i > 0) section.appendChild(dottedLine());
    section.appendChild(makeRow(r.kind, r.label));
  });
  return { root, onBack: back };
}

function makeRow(kind, text) {
  const box = el('div', 'vbox', { gap: '6px' });
  const top = el('div', 'hbox');
  const name = label(text, 42, C.TEXT, 'body-bold');
  name.style.flex = '1';
  const value = label('', 40, C.GREEN, 'display');
  top.append(name, value);
  box.appendChild(top);
  const start = Math.round(settings.getVolume(kind) * 100);
  value.textContent = `${start} %`;
  box.appendChild(
    makeSlider(
      start,
      (v) => { settings.setVolume(kind, v / 100); value.textContent = `${v} %`; },
      () => { settings.save(); audio.playPreview(kind); },
    ),
  );
  return box;
}
