// Palette, icônes vectorielles et composants « bonbon » (port de ui_factory.gd et icon_rect.gd).
import { audio } from './audio.js';

export const C = {
  BG: '#F1E8D6', CARD: '#FDF8EE', DOT: '#F0E6CF', SECTION: '#FFFEFA', TEXT: '#5A3F2B', TEXT_SOFT: '#8A7355',
  GREEN: '#2E9C78', GREEN_FILL: '#3DB08C', YELLOW: '#FFD966', YELLOW_LIP: '#E8B63A',
  BLUE: '#BFE6F7', BLUE_LIP: '#8CC7E3', PINK: '#FFC6D6', PINK_LIP: '#E08AA5',
  CREAM_BTN: '#FFFDF8', CREAM_LIP: '#E6D3A6', BEIGE: '#EADFC4', DASH: '#CDAF84', DARK_BG: '#34332F',
};

export function el(tag, cls, css, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (css) Object.assign(e.style, css);
  if (text != null) e.textContent = text;
  return e;
}

export function label(text, size = 40, color = C.TEXT, kind = 'body-bold') {
  return el('div', `label f-${kind}`, { fontSize: size + 'px', color }, text);
}

// ---- Icônes (repère 100x100, comme `s` = 100 et centre (50,50) dans icon_rect.gd) ----
const P = (pts) => pts.map((p) => `${(50 + p[0] * 100).toFixed(2)},${(50 + p[1] * 100).toFixed(2)}`).join(' ');
const polyline = (pts, color, w) =>
  `<polyline points="${P(pts)}" fill="none" stroke="${color}" stroke-width="${w * 100}" stroke-linecap="round" stroke-linejoin="round"/>`;

const ICONS = {
  play: (color) => {
    const pts = P([[-0.26, -0.36], [0.4, 0], [-0.26, 0.36]]);
    return `<polygon points="${pts}" fill="${color}" stroke="${color}" stroke-width="10" stroke-linejoin="round"/>`;
  },
  star: (color) => {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.46 : 0.2;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return `<polygon points="${P(pts)}" fill="${color}" stroke="${color}" stroke-width="8" stroke-linejoin="round"/>`;
  },
  gear: (color, hole) => {
    const pts = [];
    for (let i = 0; i < 32; i++) {
      const a = (Math.PI * 2 * i) / 32;
      const r = Math.floor(i / 2) % 2 === 0 ? 0.5 : 0.38;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return `<polygon points="${P(pts)}" fill="${color}"/><circle cx="50" cy="50" r="16" fill="${hole}"/>`;
  },
  chevron: (color) => polyline([[0.12, -0.3], [-0.16, 0], [0.12, 0.3]], color, 0.13),
  chevron_r: (color) => polyline([[-0.12, -0.3], [0.16, 0], [-0.12, 0.3]], color, 0.13),
  leaf: (color) =>
    `<g transform="rotate(-34.38 50 50)"><ellipse cx="50" cy="50" rx="50" ry="26" fill="${color}"/>` +
    `<line x1="10" y1="50" x2="88" y2="50" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round"/></g>`,
  plus: (color) => `<g stroke="${color}" stroke-width="14" stroke-linecap="round"><line x1="22" y1="50" x2="78" y2="50"/><line x1="50" y1="22" x2="50" y2="78"/></g>`,
  check: (color) => polyline([[-0.24, 0.02], [-0.06, 0.2], [0.26, -0.2]], color, 0.15),
};

/** Renvoie un élément SVG carré de `size` px. */
export function icon(kind, size, color = C.TEXT, hole = '#fff') {
  const d = document.createElement('div');
  d.style.cssText = `width:${size}px;height:${size}px;flex:none;display:block`;
  const draw = ICONS[kind] || (() => '');
  d.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" style="overflow:visible;display:block">${draw(color, hole)}</svg>`;
  return d;
}

function candyBase(btn, color, lip) {
  btn.style.setProperty('--c', color);
  btn.style.setProperty('--lip', lip);
  btn.addEventListener('click', () => audio.playClick());
}

export function makeIconButton(text, iconKind, color, lip, w, h, fontSize = 44) {
  const b = el('button', 'candy pill', { minWidth: w + 'px', height: h + 'px', borderRadius: h / 2 + 'px', padding: '0 30px', whiteSpace: 'nowrap' });
  candyBase(b, color, lip);
  if (iconKind) b.appendChild(icon(iconKind, fontSize * 0.95, C.TEXT, color));
  b.appendChild(label(text, fontSize, C.TEXT, 'display-spaced'));
  return b;
}

export function makeRoundButton(iconKind, color, lip, d = 96) {
  const b = el('button', 'candy', { width: d + 'px', height: d + 'px', borderRadius: '50%' });
  candyBase(b, color, lip);
  b.appendChild(icon(iconKind, d - 52, C.TEXT, color));
  return b;
}

export const makeBackButton = () => makeIconButton('Retour', 'chevron', C.CREAM_BTN, C.CREAM_LIP, 300, 96, 38);

/** Pastille de titre jaune (ex. OPTIONS). */
export function makeTitlePill(text) {
  const p = el('div', 'pill', {
    background: C.YELLOW, boxShadow: `0 8px 0 1px ${C.YELLOW_LIP}`, borderRadius: '48px', padding: '10px 64px 14px',
  });
  p.appendChild(label(text, 54, C.TEXT, 'display-spaced'));
  return p;
}

// ---- Cartes, sections, séparateurs, cadre en tirets, curseur (étape 2) ----

/** Fond à petits points décalés (style carnet), comme dot_pattern.gd. */
function dotPattern(color = C.DOT) {
  const d = el('div', '', { position: 'absolute', left: '44px', top: '34px', right: '44px', bottom: '44px', pointerEvents: 'none' });
  // Premier point à 34 px du bord de la zone ; points décalés d'une demi-case une ligne sur deux.
  const inner = el('div', '', { position: 'absolute', left: '10px', top: '10px', right: '17px', bottom: '17px', overflow: 'hidden' });
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48'><circle cx='12' cy='12' r='5' fill='${color}'/><circle cx='36' cy='36' r='5' fill='${color}'/></svg>`;
  inner.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  inner.style.backgroundSize = '48px 48px';
  d.appendChild(inner);
  return d;
}

/** Grande carte crème à pois. Ajoute ensuite le contenu comme enfant. */
export function makeCard(minWidth = 1400) {
  const card = el('div', 'vbox', {
    position: 'relative', minWidth: minWidth + 'px', background: C.CARD, border: '6px solid rgba(255,255,255,.95)',
    borderRadius: '64px', boxShadow: `0 10px 0 1px ${C.CREAM_LIP}`, padding: '34px 44px 44px', flex: 'none',
  });
  card.appendChild(dotPattern());
  return card;
}

/** Ajoute au contenu d'une carte (au-dessus des points). */
export function cardAdd(card, child) {
  child.style.position = child.style.position || 'relative';
  card.appendChild(child);
  return child;
}

/** Carte blanche de section avec titre vert ; renvoie le conteneur interne. */
export function addSection(parent, title, minHeight = 0) {
  const panel = el('div', 'vbox', {
    position: 'relative', background: C.SECTION, borderRadius: '44px', boxShadow: `0 6px 0 1px ${C.BEIGE}`,
    padding: '30px 44px 34px', minHeight: minHeight ? minHeight + 'px' : '', gap: '16px',
  });
  parent.appendChild(panel);
  if (title) panel.appendChild(label(title, 32, C.GREEN, 'body-spaced'));
  return panel;
}

/** Séparateur en pointillés. */
export function dottedLine(color = '#E2D5B8') {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='13' height='6'><circle cx='3' cy='3' r='2.5' fill='${color}'/></svg>`;
  return el('div', '', {
    height: '6px', flex: 'none', backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`, backgroundRepeat: 'repeat-x',
  });
}

/** Contour arrondi en tirets (à placer dans un parent `position:relative`). */
export function dashedBorder(radius = 44, color = C.DASH, dash = 28, gap = 20, w = 5) {
  const d = el('div', '', { position: 'absolute', inset: '0', pointerEvents: 'none' });
  const h = w / 2;
  d.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" style="display:block;overflow:visible">` +
    `<rect x="${h}" y="${h}" width="calc(100% - ${w}px)" height="calc(100% - ${w}px)" rx="${radius}" ry="${radius}" fill="none" ` +
    `stroke="${color}" stroke-width="${w}" stroke-dasharray="${dash} ${gap}" stroke-linecap="butt"/></svg>`;
  return d;
}

/** Bouton « carte » qui rétrécit au toucher (pour les emplacements, etc.). */
export function pressable(node) {
  node.classList.add('press');
  node.addEventListener('click', () => audio.playClick());
  return node;
}

/** Fenêtre de confirmation : fond sombre + carte. Renvoie {overlay, card, close}. */
export function openModal(parent, minWidth = 900) {
  const overlay = el('div', '', {
    position: 'absolute', inset: '0', background: 'rgba(90,63,43,.35)', display: 'flex', alignItems: 'center',
    justifyContent: 'center', zIndex: 50,
  });
  const card = makeCard(minWidth);
  overlay.appendChild(card);
  parent.appendChild(overlay);
  return { overlay, card, close: () => overlay.remove() };
}

/**
 * Curseur 0..100 (port de l'HSlider du thème Godot) : piste beige, remplissage vert, pastille jaune.
 * onInput(value) en direct ; onRelease() au relâchement.
 */
export function makeSlider(value, onInput, onRelease) {
  const KNOB = 64;
  const wrap = el('div', '', { position: 'relative', height: '76px', width: '100%', cursor: 'pointer', touchAction: 'none' });
  const track = el('div', '', { position: 'absolute', left: 0, right: 0, top: '26px', height: '24px', borderRadius: '12px', background: C.BEIGE });
  const fill = el('div', '', { position: 'absolute', left: 0, top: '26px', height: '24px', borderRadius: '12px', background: C.GREEN_FILL });
  const knob = el('div', '', {
    position: 'absolute', top: '6px', width: KNOB + 'px', height: KNOB + 'px', borderRadius: '50%', background: C.YELLOW,
    border: '7px solid #fff', boxShadow: '0 1px 2px rgba(90,63,43,.18)',
  });
  wrap.append(track, fill, knob);
  let v = value;
  const render = () => {
    const w = wrap.clientWidth;
    const x = (w - KNOB) * (v / 100);
    knob.style.left = x + 'px';
    fill.style.width = x + KNOB / 2 + 'px';
  };
  const setFrom = (clientX) => {
    const r = wrap.getBoundingClientRect();
    const scale = r.width / wrap.offsetWidth || 1;
    const px = (clientX - r.left) / scale - KNOB / 2;
    const nv = Math.round(Math.min(1, Math.max(0, px / (wrap.offsetWidth - KNOB))) * 100);
    if (nv !== v) { v = nv; render(); onInput(v); }
  };
  let drag = false;
  wrap.addEventListener('pointerdown', (e) => { drag = true; wrap.setPointerCapture(e.pointerId); setFrom(e.clientX); });
  wrap.addEventListener('pointermove', (e) => { if (drag) setFrom(e.clientX); });
  const end = () => { if (drag) { drag = false; onRelease && onRelease(); } };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);
  requestAnimationFrame(render);
  new ResizeObserver(render).observe(wrap);
  return wrap;
}
