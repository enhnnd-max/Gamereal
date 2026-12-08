// Écran de chargement : la barre suit le chargement réel (polices et sons), sans jamais le dépasser.
import { createScreen, goto, has } from '../scenes.js';
import { C, el, label, icon } from '../ui.js';
import { audio } from '../audio.js';
import { loadCharacterAssets } from '../character/model.js';

const FILL_SPEED = 1.5;
const LIGHT = '#F3EBDD';
const SOFT = '#9A978F';

export function loadingScreen() {
  const { root, content } = createScreen(C.DARK_BG);
  const col = el('div', 'vbox', { flex: 1, gap: '26px' });
  content.appendChild(col);

  const center = el('div', 'center');
  const row = el('div', 'hbox', { gap: '18px' });
  row.appendChild(icon('leaf', 84, C.GREEN_FILL));
  row.appendChild(label('Lumies', 108, LIGHT, 'display'));
  center.appendChild(row);
  col.appendChild(center);

  const bar = el('div', '', { height: '12px', borderRadius: '6px', background: '#4A4842', overflow: 'hidden', flex: 'none' });
  const fill = el('div', '', { height: '100%', width: '0%', background: C.YELLOW, borderRadius: '6px' });
  bar.appendChild(fill);
  col.appendChild(bar);

  const bottom = el('div', 'hbox', { justifyContent: 'flex-end', flex: 'none' });
  const right = el('div', 'vbox', { alignItems: 'flex-end' });
  const status = label('Chargement…', 28, SOFT, 'body-spaced');
  const percent = label('0 %', 60, LIGHT, 'display');
  right.append(status, percent);
  bottom.appendChild(right);
  col.appendChild(bottom);

  // Tâches de chargement réelles.
  const tasks = [
    () => document.fonts.load('700 40px Fredoka'),
    () => document.fonts.load('600 40px Nunito'),
    () => document.fonts.load('700 40px Nunito'),
    () => audio.preload('pocket', 'assets/audio/pocket.mp3'),
    () => audio.preload('wind', 'assets/audio/wind.mp3'),
    () => loadCharacterAssets(),
  ];
  let done = 0;
  let failed = false;
  tasks.forEach((t) => Promise.resolve().then(t).catch(() => {}).then(() => { done++; }));

  let shown = 0;
  let last = performance.now();
  let alive = true;
  let finished = false;
  const tick = (now) => {
    if (!alive) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const real = done / tasks.length;
    shown = Math.min(real, shown + dt * FILL_SPEED);
    fill.style.width = shown * 100 + '%';
    percent.textContent = Math.round(shown * 100) + ' %';
    if (!finished && done === tasks.length && shown >= 0.999) {
      finished = true;
      const dbg = new URLSearchParams(location.search).get('screen'); // pour tester un écran directement
      setTimeout(() => goto(dbg && has(dbg) ? dbg : 'main_menu', C.DARK_BG), 250);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  return { root, destroy() { alive = false; } };
}
