// Arrivée à l'aéroport : prénom, anniversaire, hémisphère (port de character_creation.gd).
// Trois pages ; la validation de la dernière mène à l'apparence.
import { createScreen, goto } from '../scenes.js';
import { C, el, label, makeCard, makeTitlePill, makeBackButton, makeIconButton, makeRoundButton, addSection, pressable } from '../ui.js';
import { save, SLOT_COUNT } from '../save.js';
import { MONTHS, daysInMonth } from '../game_info.js';
import { defaultAppearance } from '../character/options.js';

const QUESTIONS = [
  "Bonjour ! Comment t'appelles-tu ?",
  "Quelle est ta date d'anniversaire ?",
  'Dans quel hémisphère se trouve ton île ?',
];
const NAME_MAX = 12;
const ROW1 = [...'AZERTYUIOP'];
const ROW2 = [...'QSDFGHJKLM'];
const ROW3 = [...'WXCVBN'];
const ACCENTS = [...'ÉÈÊËÏÔÇ'];

export function characterCreation() {
  const { root, content } = createScreen(C.BG);
  const pending = save.pending;
  const returning = Object.keys(pending).length > 0; // retour depuis l'écran d'apparence
  let page = returning ? QUESTIONS.length - 1 : 0;
  let name = pending.name || '';
  let month = pending.birth_month || 1;
  let day = pending.birth_day || 1;
  let hemisphere = pending.hemisphere || '';
  let shift = true;
  let nextButton = null;
  let input = null;
  let keys = [];
  let shiftButton = null;

  const center = el('div', 'center');
  const card = makeCard(1400);
  card.style.gap = '30px';
  center.appendChild(card);
  content.appendChild(center);

  const head = el('div', 'hbox', { position: 'relative' });
  const backButton = makeBackButton();
  backButton.addEventListener('click', () => back());
  const mid = el('div', '', { flex: 1, display: 'flex', justifyContent: 'center' });
  mid.appendChild(makeTitlePill('AÉROPORT'));
  head.append(backButton, mid, el('div', '', { width: '300px', flex: 'none' }));
  card.appendChild(head);

  const section = addSection(card, '', 400);
  const question = label('', 50, C.TEXT, 'display');
  question.style.textAlign = 'center';
  const body = el('div', 'vbox', { flex: 1, gap: '18px' });
  section.append(question, body);
  const footer = el('div', 'hbox', { position: 'relative' });
  card.appendChild(footer);

  const isValid = () => (page === 0 ? name.trim() !== '' : page === 2 ? hemisphere !== '' : true);
  const refreshNext = () => {
    if (!nextButton) return;
    const ok = isValid();
    nextButton.disabled = !ok;
    nextButton.style.opacity = ok ? '1' : '0.5';
  };

  function render() {
    body.innerHTML = '';
    footer.innerHTML = '';
    input = null;
    keys = [];
    shiftButton = null;
    question.textContent = QUESTIONS[page];
    [namePage, birthdayPage, hemispherePage][page]();
    const dots = el('div', 'hbox', { gap: '16px', flex: 1 });
    QUESTIONS.forEach((_, i) => {
      dots.appendChild(el('div', '', { width: '22px', height: '22px', borderRadius: '11px', background: i === page ? C.GREEN_FILL : C.BEIGE }));
    });
    nextButton = makeIconButton('Suivant', '', C.YELLOW, C.YELLOW_LIP, 420, 110, 44);
    nextButton.addEventListener('click', next);
    footer.append(dots, nextButton);
    refreshNext();
  }

  // --- Page 1 : prénom, avec clavier AZERTY intégré --------------------------

  const autoShift = () => name === '' || /[ \-']$/.test(name);
  function updateKeys() {
    for (const { button, ch } of keys) button.textContent = shift ? ch : ch.toLowerCase();
    if (shiftButton) {
      shiftButton.style.setProperty('--c', shift ? C.YELLOW : C.CREAM_BTN);
      shiftButton.style.setProperty('--lip', shift ? C.YELLOW_LIP : C.CREAM_LIP);
    }
  }
  function syncName() {
    shift = autoShift();
    if (input && input.value !== name) input.value = name;
    refreshNext();
    updateKeys();
  }
  function typeChar(ch) {
    if (name.length >= NAME_MAX) return;
    const separator = ch === ' ' || ch === '-';
    if (separator && (name === '' || /[ -]$/.test(name))) return;
    name += separator ? ch : shift ? ch.toUpperCase() : ch.toLowerCase();
    syncName();
  }

  function key(text, ratio, color, lip, size, onPress) {
    const b = pressable(el('button', 'candy key', { flex: `${ratio} 1 0`, fontSize: size + 'px' }, text));
    b.style.setProperty('--c', color);
    b.style.setProperty('--lip', lip);
    b.addEventListener('click', onPress);
    return b;
  }
  function letterKey(ch) {
    const b = key(ch, 1, C.CREAM_BTN, C.CREAM_LIP, 42, () => typeChar(ch));
    keys.push({ button: b, ch });
    return b;
  }

  function namePage() {
    input = el('input', 'name-field');
    Object.assign(input, { type: 'text', maxLength: NAME_MAX, placeholder: 'Ton nom', value: name, inputMode: 'none', autocomplete: 'off', spellcheck: false });
    input.addEventListener('input', () => { name = input.value; syncName(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') next(); });
    body.appendChild(input);

    const keyboard = el('div', 'vbox', { gap: '14px' });
    const row = () => keyboard.appendChild(el('div', 'hbox', { gap: '10px' }));
    row().append(...ROW1.map(letterKey));
    row().append(...ROW2.map(letterKey));
    shiftButton = key('Maj', 1.6, C.CREAM_BTN, C.CREAM_LIP, 32, () => { shift = !shift; updateKeys(); });
    const erase = key('Eff.', 1.6, C.BLUE, C.BLUE_LIP, 32, () => { name = name.slice(0, -1); syncName(); });
    row().append(shiftButton, ...ROW3.map(letterKey), erase);
    row().append(
      ...ACCENTS.map(letterKey),
      key('-', 1, C.CREAM_BTN, C.CREAM_LIP, 44, () => typeChar('-')),
      key('Espace', 2, C.CREAM_BTN, C.CREAM_LIP, 32, () => typeChar(' ')),
    );
    body.appendChild(keyboard);
    shift = autoShift();
    updateKeys();
  }

  // --- Page 2 : anniversaire --------------------------------------------------

  function birthdayPage() {
    const row = el('div', 'hbox', { gap: '90px', justifyContent: 'center', flex: 1 });
    body.appendChild(row);
    let dayLabel;
    let monthLabel;
    const update = () => {
      dayLabel.textContent = String(day);
      const m = MONTHS[month - 1];
      monthLabel.textContent = m[0].toUpperCase() + m.slice(1);
    };
    const stepper = (caption, width, onStep) => {
      const col = el('div', 'vbox', { gap: '14px', alignItems: 'center' });
      col.appendChild(label(caption, 28, C.TEXT_SOFT, 'body-spaced'));
      const line = el('div', 'hbox', { gap: '24px' });
      const value = label('', 60, C.TEXT, 'display');
      Object.assign(value.style, { width: width + 'px', textAlign: 'center' });
      const left = makeRoundButton('chevron', C.CREAM_BTN, C.CREAM_LIP);
      const right = makeRoundButton('chevron_r', C.CREAM_BTN, C.CREAM_LIP);
      left.addEventListener('click', () => { onStep(-1); update(); });
      right.addEventListener('click', () => { onStep(1); update(); });
      line.append(left, value, right);
      col.appendChild(line);
      row.appendChild(col);
      return value;
    };
    const wrap = (v, n) => ((v % n) + n) % n;
    dayLabel = stepper('JOUR', 150, (d) => { day = wrap(day - 1 + d, daysInMonth(month)) + 1; });
    monthLabel = stepper('MOIS', 420, (d) => {
      month = wrap(month - 1 + d, 12) + 1;
      day = Math.min(day, daysInMonth(month));
    });
    update();
  }

  // --- Page 3 : hémisphère ------------------------------------------------------

  function hemispherePage() {
    const row = el('div', 'hbox', { gap: '50px', justifyContent: 'center', flex: 1 });
    body.appendChild(row);
    const choices = [['north', 'Nord', 'Hiver en décembre'], ['south', 'Sud', 'Été en décembre']].map(([value, title, sub]) => {
      const b = pressable(el('button', 'candy toggle', { width: '520px', height: '230px', borderRadius: '56px', flexDirection: 'column', gap: '8px' }));
      b.append(label(title, 66, C.TEXT, 'display'), label(sub, 34, C.TEXT, 'body-bold'));
      b.classList.toggle('on', hemisphere === value);
      b.addEventListener('click', () => {
        hemisphere = value;
        choices.forEach((c) => c.classList.toggle('on', c === b));
        refreshNext();
      });
      row.appendChild(b);
      return b;
    });
  }

  // --- Navigation ---------------------------------------------------------------

  function next() {
    if (!isValid()) return;
    input?.blur();
    if (page < QUESTIONS.length - 1) { page++; render(); return; }
    save.pending = {
      name: name.trim(), birth_month: month, birth_day: day, hemisphere,
      appearance: save.pending.appearance || defaultAppearance(),
    };
    goto('character_customization');
  }

  function back() {
    if (page > 0) { page--; render(); return; }
    save.creatingSlot = -1;
    save.pending = {};
    goto('play_menu');
  }

  let redirect = 0;
  if (save.creatingSlot < 0 || save.creatingSlot >= SLOT_COUNT) redirect = setTimeout(() => goto('play_menu'), 600);
  render();
  return { root, onBack: back, destroy: () => clearTimeout(redirect) };
}
