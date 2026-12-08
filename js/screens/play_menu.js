// Trois emplacements. Vide : « + » (ouvre la création de personnage).
// Rempli : personnage, nom, anniversaire ; un appui lance la partie, « Supprimer » l'efface.
import { createScreen, goto, gotoWithSplash } from '../scenes.js';
import { C, el, label, icon, makeBackButton, makeIconButton, makeCard, openModal, dashedBorder, pressable } from '../ui.js';
import { save, SLOT_COUNT } from '../save.js';
import { formatBirthday } from '../game_info.js';
import { createPreview } from '../character/preview.js';

export function playMenu() {
  const { root, content } = createScreen(C.BG);
  let modal = null;
  let previews = [];
  const dropPreviews = () => { previews.forEach((v) => v.destroy()); previews = []; };
  const back = () => {
    if (modal) { modal.close(); modal = null; return; }
    goto('main_menu');
  };

  const center = el('div', 'center');
  const box = el('div', 'vbox', { gap: '44px', alignItems: 'center' });
  center.appendChild(box);
  content.appendChild(center);

  const row = el('div', 'hbox', { gap: '40px' });
  box.appendChild(row);
  const backBtn = makeBackButton();
  backBtn.addEventListener('click', back);
  box.appendChild(backBtn);

  function refresh() {
    dropPreviews();
    row.innerHTML = '';
    for (let i = 0; i < SLOT_COUNT; i++) {
      const data = save.get(i);
      row.appendChild(save.has(i) && data.name !== undefined ? filledSlot(i, data) : emptySlot(i));
    }
  }

  function emptySlot(i) {
    const b = pressable(el('div', '', {
      position: 'relative', width: '500px', height: '520px', background: '#F7F0E3', borderRadius: '48px',
      display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none',
    }));
    b.appendChild(dashedBorder(48));
    const circle = el('div', '', { width: '124px', height: '124px', borderRadius: '62px', background: '#F0E1C4' });
    circle.appendChild(icon('plus', 124, '#8A7048'));
    b.appendChild(circle);
    b.addEventListener('click', () => { save.creatingSlot = i; goto('character_creation'); });
    return b;
  }

  function filledSlot(i, data) {
    const b = pressable(el('div', 'vbox', {
      position: 'relative', width: '500px', height: '520px', background: C.CARD, border: '6px solid rgba(255,255,255,.95)',
      borderRadius: '48px', boxShadow: `0 10px 0 1px ${C.CREAM_LIP}`, padding: '22px', gap: '4px', alignItems: 'center', flex: 'none',
    }));
    const preview = el('div', '', { flex: 1, minHeight: '240px', width: '100%' });
    const view = createPreview({ bgColor: C.CARD, antialias: false, shadows: false, startYaw: 0.3, camDistance: 2.7, appearance: data.appearance });
    previews.push(view);
    preview.appendChild(view.element);
    b.appendChild(preview);
    const name = label(String(data.name), 54, C.TEXT, 'display');
    Object.assign(name.style, { whiteSpace: 'normal', width: '420px', textAlign: 'center', wordBreak: 'break-all' });
    b.appendChild(name);
    b.appendChild(label(formatBirthday(+data.birth_day || 1, +data.birth_month || 1), 36, C.GREEN, 'body-bold'));
    const del = makeIconButton('Supprimer', '', C.CREAM_BTN, C.CREAM_LIP, 260, 64, 30);
    del.style.marginTop = '4px';
    del.style.marginBottom = '8px';
    del.addEventListener('click', (e) => { e.stopPropagation(); askDelete(i, String(data.name)); });
    b.appendChild(del);
    b.addEventListener('click', () => { save.playingSlot = i; gotoWithSplash('game'); });
    return b;
  }

  function askDelete(i, playerName) {
    if (modal) return;
    modal = openModal(content, 900);
    modal.overlay.addEventListener('click', (e) => { if (e.target === modal.overlay) { modal.close(); modal = null; } });
    const col = el('div', 'vbox', { gap: '26px', position: 'relative' });
    modal.card.appendChild(col);
    const t = label('Supprimer ce personnage ?', 52, C.TEXT, 'display');
    t.style.textAlign = 'center';
    const who = label(playerName, 42, C.GREEN, 'body-bold');
    who.style.textAlign = 'center';
    col.append(t, who);
    const buttons = el('div', 'hbox', { justifyContent: 'center', gap: '30px' });
    const cancel = makeIconButton('Annuler', '', C.CREAM_BTN, C.CREAM_LIP, 340, 110, 42);
    cancel.addEventListener('click', () => { modal.close(); modal = null; });
    const confirm = makeIconButton('Supprimer', '', C.PINK, C.PINK_LIP, 340, 110, 42);
    confirm.addEventListener('click', () => { save.delete(i); modal.close(); modal = null; refresh(); });
    buttons.append(cancel, confirm);
    col.appendChild(buttons);
  }

  refresh();
  return { root, onBack: back, destroy: dropPreviews };
}
