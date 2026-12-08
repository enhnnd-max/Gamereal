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

const ACCENT = '#E9EFF3'; // métal des outils (la tête) ; le manche prend la couleur de l'icône
const X = (v) => (50 + v * 100).toFixed(2);
/** Point du dessin (repère « manche vertical ») incliné de `a` autour du centre. */
const rot = (a) => ([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const fillPoly = (pts, color) => `<polygon points="${P(pts)}" fill="${color}"/>`;
const closed = (pts, color, w) => `<polygon points="${P(pts)}" fill="none" stroke="${color}" stroke-width="${w * 100}" stroke-linejoin="round"/>`;
const seg = (a, b, color, w, op = 1, cap = 'round') =>
  `<line x1="${X(a[0])}" y1="${X(a[1])}" x2="${X(b[0])}" y2="${X(b[1])}" stroke="${color}" stroke-opacity="${op}" stroke-width="${w * 100}" stroke-linecap="${cap}"/>`;
const dot = (p, r, color) => `<circle cx="${X(p[0])}" cy="${X(p[1])}" r="${r * 100}" fill="${color}"/>`;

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
  // --- Objets et outils (port de icon_rect.gd) ---
  bag: (color) =>
    `<rect x="20" y="32" width="60" height="48" rx="10" fill="${color}"/>` +
    `<path d="M32 33 A18 18 0 0 1 68 33" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round"/>` +
    `<circle cx="50" cy="54" r="4.5" fill="#fff" fill-opacity=".55"/>`,
  shell: (color) => {
    const pts = [];
    for (let i = 0; i < 24; i++) { const a = (Math.PI * i) / 23; pts.push([Math.cos(a) * 0.38, -Math.sin(a) * 0.28]); }
    let lines = '';
    for (let i = 0; i < 4; i++) { const x = -0.22 + i * 0.145; lines += seg([x, -0.18], [x * 0.72, 0.2], '#fff', 0.035, 0.48); }
    return fillPoly(pts, color) + lines;
  },
  object: (color) => {
    const pk = [[-0.34, -0.2], [0, -0.4], [0.34, -0.2], [0.34, 0.28], [0, 0.42], [-0.34, 0.28]];
    return fillPoly(pk, color) + polyline([pk[0], pk[1], pk[2]], 'rgba(255,255,255,.58)', 0.045) + seg([0, -0.39], [0, 0.4], '#fff', 0.045, 0.58);
  },
  hammer: (color, _h, accent = ACCENT) => {
    const r = rot(0.5);
    const head = [[-0.3, -0.46], [0.3, -0.46], [0.3, -0.2], [-0.3, -0.2]].map(r);
    return seg(r([0, 0.44]), r([0, -0.2]), color, 0.1) + fillPoly(head, accent) + closed(head, color, 0.045) +
      seg(r([-0.22, -0.4]), r([0.1, -0.4]), '#fff', 0.035, 0.9);
  },
  seeds: (color) => {
    const sack = [[-0.3, 0.38], [-0.36, 0.1], [-0.18, -0.1], [0.18, -0.1], [0.36, 0.1], [0.3, 0.38]];
    return fillPoly(sack, '#E3C68E') + closed(sack, color, 0.045) + seg([-0.16, -0.1], [0.16, -0.1], color, 0.06) +
      seg([0, -0.12], [0, -0.34], '#4E8530', 0.05) + dot([-0.1, -0.34], 0.07, '#6FA83B') + dot([0.1, -0.3], 0.07, '#86BC40') + dot([0, 0.22], 0.05, '#86BC40');
  },
  wood: () => {
    const r = rot(-0.5);
    const a = r([-0.34, 0]);
    const b = r([0.3, 0]);
    return seg(a, b, '#A9764B', 0.3, 1, 'butt') + dot(a, 0.15, '#A9764B') + dot(b, 0.15, '#E9C79A') +
      `<circle cx="${X(b[0])}" cy="${X(b[1])}" r="8" fill="none" stroke="#A9764B" stroke-width="3"/>`;
  },
  stone: (color) => {
    const rock = [[-0.38, 0.22], [-0.3, -0.12], [-0.06, -0.3], [0.24, -0.2], [0.4, 0.06], [0.3, 0.28]];
    return fillPoly(rock, '#A7A39B') + closed(rock, color, 0.045) + seg([-0.08, -0.22], [0.06, 0], '#fff', 0.04, 0.7);
  },
  fiber: () => {
    let out = '';
    for (let i = 0; i < 5; i++) { const x = -0.24 + i * 0.12; out += seg([x * 0.5, 0.34], [x * 1.5, -0.36 + Math.abs(i - 2) * 0.06], '#6FA83B', 0.08); }
    return out;
  },
  axe: (color, _h, accent = ACCENT) => {
    const r = rot(0.45);
    const head = [[0.04, -0.42], [0.24, -0.46], [0.36, -0.4], [0.31, -0.24], [0.36, -0.08], [0.24, -0.02], [0.04, -0.07]].map(r);
    return seg(r([0, 0.42]), r([0, -0.36]), color, 0.1) + fillPoly(head, accent) + closed(head, color, 0.045) +
      seg(r([0.33, -0.36]), r([0.33, -0.12]), '#fff', 0.035, 0.9);
  },
  pickaxe: (color, _h, accent = ACCENT) => {
    const r = rot(0.45);
    const arc = [];
    for (let i = 0; i < 15; i++) { const a = -2.65 + (2.16 * i) / 14; arc.push(r([Math.cos(a) * 0.44, Math.sin(a) * 0.44 + 0.12])); }
    const ends = [arc[0], arc[arc.length - 1]];
    return seg(r([0, 0.44]), r([0, -0.32]), color, 0.1) + polyline(arc, color, 0.17) + polyline(arc, accent, 0.09) +
      ends.map((p) => dot(p, 0.085, color) + dot(p, 0.045, accent)).join('');
  },
  shovel: (color, _h, accent = ACCENT) => {
    const r = rot(0.35);
    const blade = [[-0.17, 0.04], [0.17, 0.04], [0.19, 0.24], [0, 0.47], [-0.19, 0.24]].map(r);
    return seg(r([0, -0.3]), r([0, 0.08]), color, 0.1) + seg(r([-0.13, -0.34]), r([0.13, -0.34]), color, 0.09) +
      fillPoly(blade, accent) + closed(blade, color, 0.045) + seg(r([-0.09, 0.11]), r([-0.09, 0.26]), '#fff', 0.035, 0.9);
  },
  scythe: (color, _h, accent = ACCENT) => {
    const r = rot(0.2);
    const blade = [];
    for (let i = 0; i < 15; i++) {
      const t = i / 14; const u = 1 - t;
      blade.push(r([0.14 * u * u - 0.34 * 2 * u * t - 0.42 * t * t, -0.32 * u * u - 0.58 * 2 * u * t - 0.04 * t * t]));
    }
    const tip = blade[blade.length - 1];
    return seg(r([0.14, 0.44]), r([0.14, -0.32]), color, 0.1) +
      [-0.02, 0.2].map((y) => seg(r([0.14, y]), r([0.27, y + 0.03]), color, 0.07)).join('') +
      polyline(blade, color, 0.15) + polyline(blade, accent, 0.085) + dot(tip, 0.075, color) + dot(tip, 0.04, accent);
  },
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
