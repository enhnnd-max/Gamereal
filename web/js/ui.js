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
  const b = el('button', 'candy pill', { width: w + 'px', height: h + 'px', borderRadius: h / 2 + 'px' });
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
