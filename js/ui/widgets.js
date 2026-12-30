// Éléments d'interface partagés par tous les écrans.
import { h, fill } from './dom.js';
import { icon } from './icons.js';
import { STATUS_LABELS } from '../tasting.js';
import { typeLabel } from '../query.js';
import { categoryOf, vintageText } from '../wine.js';
import { formatRating } from '../util.js';
import { VERSION } from '../version.js';

export const footer = () => h('p', { class: 'version' }, `Ma cave · version ${VERSION}`);

export function field(label, input, hint) {
  return h('label', { class: 'field' },
    h('span', { class: 'field-label' }, label),
    input,
    hint ? h('span', { class: 'field-hint' }, hint) : null);
}

export function topbar(title, { onBack, right } = {}) {
  return h('header', { class: 'topbar' },
    onBack
      ? h('button', { class: 'icon-btn has-label', type: 'button', 'aria-label': 'Retour', onClick: onBack }, icon('back'), h('span', { class: 'back-label' }, 'Retour'))
      : h('span', { class: 'topbar-spacer' }),
    h('h1', {}, title),
    right || h('span', { class: 'topbar-spacer' }));
}

export const section = (title, ...children) => h('section', { class: 'block' }, title ? h('h2', { class: 'block-title' }, title) : null, ...children);

export function pill(status) {
  if (!status || status === 'inconnu') return null;
  return h('span', { class: `pill ${status}` }, STATUS_LABELS[status]);
}

/** Groupe de pastilles à choix unique (single) ou multiple. Renvoie { element, get(), set(v) }. */
export function chipGroup({ options, value, multi = false, onChange = () => {}, label }) {
  let current = multi ? new Set(value ?? []) : value;
  const box = h('div', { class: 'chips', role: 'group', 'aria-label': label });
  const draw = () => box.replaceChildren(...options.map((o) => {
    const on = multi ? current.has(o.value) : current === o.value;
    return h('button', {
      class: `chip${on ? ' on' : ''}`, type: 'button', 'aria-pressed': String(on),
      onClick: () => {
        if (multi) { if (current.has(o.value)) current.delete(o.value); else current.add(o.value); } else current = o.value;
        draw();
        onChange(multi ? [...current] : current);
      },
    }, o.label);
  }));
  draw();
  return { element: box, get: () => (multi ? [...current] : current), set(v) { current = multi ? new Set(v) : v; draw(); } };
}

const SIZES = [{ value: '20', label: '20 cl' }, { value: '37.5', label: '37,5 cl' }, { value: '50', label: '50 cl' }, { value: '70', label: '70 cl' }, { value: '75', label: '75 cl' }, { value: '100', label: '100 cl' }, { value: '150', label: '150 cl' }, { value: 'autre', label: 'Autre' }];

/** Contenance en cl : pastilles courantes, ou « Autre » en saisie libre (dans `customBox`, à placer juste après). get() renvoie un nombre, null si vide, NaN si illisible. */
export function sizeInput(initial) {
  const preset = SIZES.some((s) => s.value === String(initial)) ? String(initial) : 'autre';
  const custom = h('input', { type: 'text', inputmode: 'decimal', id: 'e-size', value: preset === 'autre' ? String(initial).replace('.', ',') : '', autocomplete: 'off' });
  const customBox = h('div', { class: 'field' });
  const chips = chipGroup({ options: SIZES, value: preset, label: 'Contenance', onChange: () => draw() });
  function draw() {
    fill(customBox, ...(chips.get() === 'autre' ? [field('Contenance en cl', custom, 'Saisie libre, par exemple 50 ou 62,5.')] : []));
  }
  draw();
  return { element: chips.element, customBox, get: () => (chips.get() === 'autre' ? parseDecimal(custom.value) : Number(chips.get())) };
}

/** Choix de fichier : bouton + nom du fichier affiché en entier dessous (le champ natif le coupe). `input` garde l'id et reste lisible par les lecteurs d'écran. */
export function filePicker({ id, accept, label = 'Choisir un fichier' }) {
  const none = 'Aucun fichier choisi';
  const input = h('input', { type: 'file', id, accept, class: 'sr-only' });
  const name = h('span', { class: 'file-name', role: 'status' }, none);
  const button = h('button', { class: 'btn compact', type: 'button', onClick: () => input.click() }, label);
  input.addEventListener('change', () => { name.textContent = input.files[0] ? input.files[0].name : none; });
  return { input, element: h('div', { class: 'file-picker' }, input, button, name) };
}

/** Quantité avec boutons − et +, et saisie au clavier du nombre. */
export function stepper({ value, min = 1, max = 999, label, onChange = () => {} }) {
  let n = value;
  const out = h('input', { class: 'stepper-value', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'off', 'aria-label': `Saisir ${label}` });
  const minus = h('button', { class: 'icon-btn round', type: 'button', 'aria-label': `Diminuer ${label}`, onClick: () => set(n - 1) }, '−');
  const plus = h('button', { class: 'icon-btn round', type: 'button', 'aria-label': `Augmenter ${label}`, onClick: () => set(n + 1) }, '+');
  const buttons = () => { minus.disabled = n <= min; plus.disabled = n >= max; };
  function set(v, notify = true) {
    n = Math.max(min, Math.min(max, v));
    out.value = String(n);
    buttons();
    if (notify) onChange(n);
  }
  // En tapant, le nombre est pris en compte dès qu'il est valide ; un champ vidé attend la suite de la saisie.
  out.addEventListener('input', () => {
    const digits = out.value.replace(/\D/g, '');
    if (digits === '') return;
    const typed = Number(digits);
    if (typed < min) { n = min; buttons(); return; } // « 0 » en cours de frappe : le minimum, sans réécrire le champ
    set(typed);
  });
  out.addEventListener('change', () => set(n, false));
  out.addEventListener('blur', () => set(n, false));
  set(value, false);
  return { element: h('div', { class: 'stepper' }, minus, out, plus), get: () => n, setMax(m) { max = m; set(n); } };
}

// ---------- fenêtres (balayage depuis le bas, sans style en ligne) ----------

/** Feuille modale (<dialog>). `build(close)` renvoie le contenu. Renvoie une promesse résolue à la fermeture. */
export function openSheet(title, build, { className = '' } = {}) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: `sheet ${className}`, 'aria-label': title });
    let result;
    const close = (value) => { result = value; dialog.close(); };
    dialog.append(
      h('div', { class: 'sheet-head' }, h('h2', {}, title),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Fermer', onClick: () => close(undefined) }, icon('x'))),
      h('div', { class: 'sheet-body' }, build(close)));
    dialog.addEventListener('close', () => { dialog.remove(); resolve(result); });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) close(undefined); });
    document.body.append(dialog);
    dialog.showModal();
  });
}

export function confirmDialog({ title, message, confirm = 'Confirmer', danger = false }) {
  return openSheet(title, (close) => h('div', { class: 'stack' },
    h('p', {}, message),
    h('div', { class: 'actions row' },
      h('button', { class: 'btn', type: 'button', onClick: () => close(false) }, 'Annuler'),
      h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, type: 'button', onClick: () => close(true) }, confirm))),
  { className: 'compact' }).then((v) => v === true);
}

export function promptDialog({ title, label, value = '', confirm = 'Enregistrer' }) {
  return openSheet(title, (close) => {
    const input = h('input', { type: 'text', value, autocomplete: 'off', 'data-autofocus': true });
    return h('form', { class: 'stack', onSubmit: (e) => { e.preventDefault(); close(input.value.trim()); } },
      field(label, input),
      h('div', { class: 'actions row' },
        h('button', { class: 'btn', type: 'button', onClick: () => close(null) }, 'Annuler'),
        h('button', { class: 'btn primary', type: 'submit' }, confirm)));
  }, { className: 'compact' }).then((v) => (v === undefined ? null : v));
}

// ---------- lignes de vin ----------

export function wineSub(w) {
  return [w.appellation || w.region, vintageText(w)].filter(Boolean).join(' · ');
}

/** Ligne de la liste des vins. `item` vient de buildItems. */
export function wineRow(item, { onOpen, detail } = {}) {
  const w = item.wine;
  const where = item.locations.map((l) => `${l.caveName} · ${l.casier}`);
  return h('button', { class: `row wine ${categoryOf(w) === 'spiritueux' ? 'spirit' : w.type.startsWith('rouge') ? 'red' : w.type.startsWith('rosé') ? 'rose' : w.type.includes('moelleux') ? 'sweet' : 'white'}`, type: 'button', onClick: () => onOpen(w.id) },
    w.photo ? h('img', { class: 'thumb', src: w.photo, alt: '' }) : null,
    h('span', { class: 'row-main' },
      h('span', { class: 'row-title' }, w.name),
      h('span', { class: 'row-sub' }, wineSub(w)),
      h('span', { class: 'row-sub' }, [typeLabel(w.type), ...(detail ? [detail] : where.slice(0, 1))].join(' · ')),
      item.status !== 'inconnu' ? pill(item.status) : null),
    h('span', { class: 'row-side' },
      item.stock > 0 ? h('strong', {}, `× ${item.stock}`) : h('span', { class: 'tag' }, 'Hors cave'),
      item.rating != null ? h('span', { class: 'row-sub' }, `★ ${formatRating(item.rating)}`) : null));
}

export function emptyState(title, text) {
  return h('div', { class: 'empty' }, h('p', { class: 'empty-title' }, title), text ? h('p', { class: 'muted' }, text) : null);
}

export const ratingWord = (r) => (r >= 4.5 ? 'exceptionnel' : r >= 4 ? 'très bon' : r >= 3.5 ? 'bon' : r >= 3 ? 'correct' : 'moyen');
export const ratingText = (r) => `${formatRating(r)} sur 5 · ${ratingWord(r)}`;

/** Barre de proportion (classe pct-N, pas de style en ligne). */
export function bar(percent) {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  return h('span', { class: 'bar', 'aria-hidden': 'true' }, h('span', { class: `bar-fill pct-${p}` }));
}

/** Onglets (segmented control). Renvoie un élément ; onChange(valeur). */
export function tabs(options, value, onChange) {
  return h('div', { class: 'tabs', role: 'tablist' }, options.map((o) =>
    h('button', { class: `tab${o.value === value ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(o.value === value), onClick: () => onChange(o.value) }, o.label)));
}

/** Exécute une action en affichant son erreur dans `errBox` (texte simple, rôle alerte). */
export async function guarded(errBox, fn) {
  if (errBox.dataset.busy) return undefined; // un deuxième appui pendant l'enregistrement est ignoré
  errBox.dataset.busy = '1';
  errBox.textContent = '';
  try { return await fn(); } catch (e) { errBox.textContent = e && e.message ? e.message : 'Une erreur est survenue.'; return undefined; } finally { delete errBox.dataset.busy; }
}

/** Note sur 5 par demi-points (curseur accessible). Renvoie { element, get() }. */
export function ratingInput(initial = 4) {
  // Pas de 0,1 : on peut régler 3,9. Les boutons − et + affinent d'un dixième à la fois.
  const input = h('input', { type: 'range', min: '0.5', max: '5', step: '0.1', value: String(initial), 'aria-label': 'Note sur 5' });
  const text = h('output', { class: 'rating-text', 'aria-live': 'polite' });
  const minus = h('button', { class: 'icon-btn round', type: 'button', 'aria-label': 'Baisser la note d’un dixième', onClick: () => nudge(-0.1) }, '−');
  const plus = h('button', { class: 'icon-btn round', type: 'button', 'aria-label': 'Monter la note d’un dixième', onClick: () => nudge(0.1) }, '+');
  const value = () => Math.round(Number(input.value) * 10) / 10;
  const show = () => { text.textContent = ratingText(value()); minus.disabled = value() <= 0.5; plus.disabled = value() >= 5; };
  const nudge = (delta) => { input.value = String(Math.min(5, Math.max(0.5, Math.round((value() + delta) * 10) / 10))); show(); };
  input.addEventListener('input', show);
  show();
  return { element: h('div', { class: 'rating' }, text, h('div', { class: 'rating-row' }, minus, input, plus)), get: value };
}

/** Lit un nombre saisi avec une virgule ou un point ; null si vide, NaN si illisible. */
export function parseDecimal(text) {
  const t = String(text).trim().replace(',', '.');
  return t === '' ? null : Number(t);
}
