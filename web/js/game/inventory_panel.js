// Inventaire du jeu (port de inventory_panel.gd), habillé comme les menus : carte crème à pois,
// pastille de titre jaune, sections blanches et boutons « bonbon ». On touche un objet pour voir
// son détail ; pour un outil, le bouton ÉQUIPER / DÉSÉQUIPER est juste à côté. Un seul objet en main :
// en équiper un autre range celui qu'on avait.
import { C, el, label, icon, makeCard, cardAdd, addSection, makeIconButton, makeTitlePill } from '../ui.js';
import { audio } from '../audio.js';
import { info, isToolId, isEquippable, sortedIds } from './items.js';

const COLUMNS = 6;
const ROWS = 4;
const SLOT_SIZE = 120;
const EMPTY_FILL = '#F3EAD6';
const BACK_OUT = 'cubic-bezier(.34,1.56,.64,1)';

/** Petit rebond : part de `from` et revient à 1 en dépassant un peu. */
function pop(node, from, duration, delay = 0) {
  node.animate([{ transform: `scale(${from})` }, { transform: 'scale(1)' }], { duration: duration * 1000, delay: delay * 1000, easing: BACK_OUT, fill: 'backwards' });
}

/** Petit balancement joyeux de la vignette. */
function wiggle(node) {
  node.animate([
    { transform: 'scale(.8) rotate(0rad)' },
    { transform: 'scale(1.04) rotate(.14rad)', offset: 0.2 },
    { transform: 'scale(1) rotate(-.12rad)', offset: 0.5 },
    { transform: 'scale(1) rotate(.06rad)', offset: 0.77 },
    { transform: 'scale(1) rotate(0rad)' },
  ], { duration: 350, easing: 'ease-out' });
}

/**
 * Renvoie { element, isOpen(), open(), close(), toggle(), setItems(items) }.
 * onEquip(id) est appelé quand l'objet en main change ("" = mains vides).
 */
export function createInventory(initialItems, initialEquipped, onEquip, onClose) {
  let items = { ...initialItems };
  let equipped = initialEquipped;
  let selected = '';
  let opened = false;
  let slots = {};
  let tile = null;

  const element = el('div', '', { position: 'absolute', inset: '0', zIndex: 40, display: 'none' });
  const backdrop = el('div', '', { position: 'absolute', inset: '0', background: 'rgba(90,63,43,.38)' });
  backdrop.addEventListener('pointerdown', () => close());
  const center = el('div', '', {
    position: 'absolute', inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none',
  });
  element.append(backdrop, center);

  const card = makeCard(1500);
  card.style.pointerEvents = 'auto';
  center.appendChild(card);
  const col = cardAdd(card, el('div', 'vbox', { gap: '26px' }));

  const head = el('div', 'hbox');
  const back = makeIconButton('Fermer', 'chevron', C.CREAM_BTN, C.CREAM_LIP, 300, 96, 38);
  back.addEventListener('click', () => close());
  const mid = el('div', '', { flex: 1, display: 'flex', justifyContent: 'center' });
  mid.appendChild(makeTitlePill('INVENTAIRE'));
  head.append(back, mid, el('div', '', { width: '300px', flex: 'none' }));
  col.appendChild(head);

  const body = el('div', 'hbox', { gap: '28px', alignItems: 'stretch' });
  col.appendChild(body);
  const bag = addSection(body, 'SAC');
  const grid = el('div', '', { display: 'grid', gridTemplateColumns: `repeat(${COLUMNS}, ${SLOT_SIZE}px)`, gap: '14px' });
  bag.appendChild(grid);
  const infoPanel = addSection(body, 'DÉTAILS');
  Object.assign(infoPanel.style, { flex: '1', minWidth: '500px' });
  const detail = el('div', 'vbox', { flex: 1, gap: '16px', width: '500px' });
  infoPanel.appendChild(detail);

  // --- Sac -------------------------------------------------------------------

  function ensureSelection() {
    const ids = sortedIds(items);
    if (selected && ids.includes(selected)) return;
    if (equipped && ids.includes(equipped)) selected = equipped;
    else selected = ids[0] || '';
  }

  function styleSlot(b, id) {
    const on = id === equipped;
    b.style.setProperty('--c', on ? C.YELLOW : C.BLUE);
    b.style.setProperty('--lip', on ? C.YELLOW_LIP : C.BLUE_LIP);
    b.style.border = id === selected ? `6px solid ${C.GREEN}` : '4px solid rgba(255,255,255,.95)';
    b._badge.style.display = on ? 'block' : 'none';
  }

  function makeSlot(id, count) {
    const b = el('button', 'candy', { width: SLOT_SIZE + 'px', height: SLOT_SIZE + 'px', borderRadius: '40px', boxShadow: '0 6px 0 1px var(--lip)' });
    b.appendChild(icon(info(id).icon, SLOT_SIZE - 44, C.TEXT));
    if (!isToolId(id) && count > 1) {
      const n = label(String(count), 26, C.TEXT, 'display');
      Object.assign(n.style, { position: 'absolute', right: '10px', bottom: '4px', WebkitTextStroke: '7px #fff', paintOrder: 'stroke fill' });
      b.appendChild(n);
    }
    // Pastille verte « équipé » sur l'angle de la case.
    const badge = el('div', '', {
      position: 'absolute', right: '-12px', top: '-12px', width: '46px', height: '46px', borderRadius: '50%',
      background: C.GREEN_FILL, border: '4px solid #fff', display: 'none', padding: '2px',
    });
    badge.appendChild(icon('check', 34, '#fff'));
    b.appendChild(badge);
    b._badge = badge;
    styleSlot(b, id);
    b.addEventListener('click', () => {
      audio.playClick();
      if (id === selected) return;
      selected = id;
      restyle();
      rebuildDetail(true);
    });
    return b;
  }

  function refreshGrid(animate) {
    grid.innerHTML = '';
    slots = {};
    const ids = sortedIds(items).slice(0, COLUMNS * ROWS);
    ids.forEach((id, i) => {
      const s = makeSlot(id, items[id] | 0);
      grid.appendChild(s);
      slots[id] = s;
      if (animate) pop(s, 0.55, 0.36, 0.05 + i * 0.03);
    });
    for (let i = ids.length; i < COLUMNS * ROWS; i++) {
      grid.appendChild(el('div', '', { width: SLOT_SIZE + 'px', height: SLOT_SIZE + 'px', borderRadius: '40px', background: EMPTY_FILL }));
    }
  }

  function restyle() {
    for (const [id, b] of Object.entries(slots)) styleSlot(b, id);
  }

  // --- Détail de l'objet -----------------------------------------------------

  function chip(text) {
    const c = el('div', '', {
      alignSelf: 'flex-start', background: C.GREEN_FILL, borderRadius: '24px', boxShadow: `0 4px 0 0 ${C.GREEN}`, padding: '2px 20px 4px',
    });
    c.appendChild(label(text, 26, '#fff', 'body-spaced'));
    return c;
  }

  function rebuildDetail(animate) {
    detail.innerHTML = '';
    tile = null;
    if (!selected) {
      const empty = label("Ton sac est vide pour l'instant.\nRamasse des objets sur ton terrain !", 30, C.TEXT_SOFT, 'body-bold');
      empty.style.whiteSpace = 'pre-wrap';
      detail.appendChild(empty);
      return;
    }
    const it = info(selected);
    const tool = isToolId(selected);
    const canEquip = isEquippable(selected);
    const on = selected === equipped;

    const top = el('div', 'hbox', { gap: '22px' });
    tile = el('div', '', {
      width: '150px', height: '150px', flex: 'none', borderRadius: '46px', background: on ? C.YELLOW : C.BLUE,
      border: '4px solid rgba(255,255,255,.95)', boxShadow: `0 6px 0 1px ${on ? C.YELLOW_LIP : C.BLUE_LIP}`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    });
    tile.appendChild(icon(it.icon, 102, C.TEXT));
    const names = el('div', 'vbox', { gap: '6px', justifyContent: 'center' });
    names.appendChild(label(it.name, 46, C.TEXT, 'display'));
    names.appendChild(label(tool ? 'OUTIL' : canEquip ? 'SEMIS' : 'OBJET', 26, C.GREEN, 'body-spaced'));
    if (on) names.appendChild(chip('ÉQUIPÉE'));
    top.append(tile, names);
    detail.appendChild(top);

    const desc = label(it.desc, 30, C.TEXT, 'body');
    desc.style.whiteSpace = 'normal';
    detail.appendChild(desc);
    if (!tool) detail.appendChild(label(`Quantité : ${items[selected] | 0}`, 32, C.GREEN, 'body-bold'));
    detail.appendChild(el('div', '', { flex: 1 }));

    let action;
    if (canEquip && on) action = makeIconButton('DÉSÉQUIPER', '', C.CREAM_BTN, C.CREAM_LIP, 0, 104, 38);
    else if (canEquip) action = makeIconButton('ÉQUIPER', 'check', C.YELLOW, C.YELLOW_LIP, 0, 104, 38);
    else {
      action = makeIconButton('UTILISER', '', C.CREAM_BTN, C.CREAM_LIP, 0, 104, 38);
      action.disabled = true;
      Object.assign(action.style, { opacity: 0.55, pointerEvents: 'none' });
    }
    action.style.flex = 'none';
    if (canEquip) action.addEventListener('click', toggleEquip);
    detail.appendChild(action);

    if (animate) {
      detail.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
      pop(tile, 0.7, 0.36);
    }
  }

  /** Équipe l'objet affiché, ou le déséquipe s'il l'est déjà. */
  function toggleEquip() {
    if (!isEquippable(selected)) return;
    const equipping = selected !== equipped;
    equipped = equipping ? selected : '';
    restyle();
    rebuildDetail(false);
    if (tile) wiggle(tile);
    if (equipping && slots[selected]) {
      pop(slots[selected], 1.2, 0.36);
      pop(slots[selected]._badge, 0.2, 0.42);
      sparkles(slots[selected]);
    }
    onEquip(equipped);
  }

  /** Gerbe d'étoiles qui s'envolent autour de la case équipée. */
  function sparkles(source) {
    const r = source.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const s = box.width / element.offsetWidth || 1;
    const cx = (r.left + r.width / 2 - box.left) / s;
    const cy = (r.top + r.height / 2 - box.top) / s;
    const colors = [C.YELLOW_LIP, C.PINK_LIP, C.BLUE_LIP, C.GREEN_FILL];
    for (let i = 0; i < 8; i++) {
      const star = icon('star', 30, colors[i % colors.length]);
      Object.assign(star.style, { position: 'absolute', left: cx - 15 + 'px', top: cy - 15 + 'px', pointerEvents: 'none' });
      element.appendChild(star);
      const angle = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.4;
      const d = 80 + Math.random() * 45;
      const spin = (Math.random() - 0.5) * 3;
      const end = `translate(${Math.cos(angle) * d}px, ${Math.sin(angle) * d}px) rotate(${spin}rad) scale(1)`;
      star.animate([
        { transform: 'translate(0,0) rotate(0) scale(.4)', opacity: 1 },
        { transform: `translate(${Math.cos(angle) * d * 0.7}px, ${Math.sin(angle) * d * 0.7}px) rotate(${spin * 0.5}rad) scale(1)`, opacity: 1, offset: 0.6 },
        { transform: end, opacity: 0 },
      ], { duration: 550, easing: 'cubic-bezier(.215,.61,.355,1)' }).onfinish = () => star.remove();
    }
  }

  // --- Ouverture -------------------------------------------------------------

  function open() {
    if (opened) return;
    opened = true;
    ensureSelection();
    refreshGrid(true);
    rebuildDetail(true);
    element.style.display = 'block';
    element.getAnimations({ subtree: true }).filter((a) => a.effect?.target === backdrop || a.effect?.target === card).forEach((a) => a.cancel());
    backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    card.animate([{ opacity: 0, transform: 'scale(.88)' }, { opacity: 1, transform: 'scale(1)', offset: 0.5 }, { opacity: 1, transform: 'scale(1)' }],
      { duration: 360, easing: BACK_OUT });
  }

  function close() {
    if (!opened) return;
    opened = false;
    backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
    const a = card.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.94)' }], { duration: 160, easing: 'ease-in', fill: 'forwards' });
    a.onfinish = () => {
      if (opened) return;
      element.style.display = 'none';
      element.getAnimations({ subtree: true }).forEach((x) => x.cancel());
    };
    onClose?.();
  }

  return {
    element,
    isOpen: () => opened,
    open,
    close,
    toggle: () => (opened ? close() : open()),
    setItems(next) {
      items = { ...next };
      if (opened) {
        ensureSelection();
        refreshGrid(false);
        rebuildDetail(false);
      }
    },
  };
}
