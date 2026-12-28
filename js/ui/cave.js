// Ma cave (C1) : recherche, filtres par clic, tri personnalisé, regroupement (région par défaut).
import { h, fill } from './dom.js';
import { icon } from './icons.js';
import { openSheet, chipGroup, wineRow, emptyState, topbar, tabs } from './widgets.js';
import {
  buildItems, applyFilters, sortItems, groupItems, facetValues, typeLabel, emptyFilters, activeFilterCount, vintageSpan, vintageFilterActive, emptyVintageFilter,
} from '../query.js';
import { STATUS_LABELS } from '../tasting.js';

export const DEFAULT_SORT = { key: 'appellation', dir: 'asc' };
export const CATEGORY_TABS = [{ value: 'tous', label: 'Tous' }, { value: 'vin', label: 'Vins' }, { value: 'spiritueux', label: 'Spiritueux' }];
const UNITS = { tous: ['article', 'articles'], vin: ['vin', 'vins'], spiritueux: ['spiritueux', 'spiritueux'] };
const unit = (category, n) => UNITS[category ?? 'tous'][n > 1 ? 1 : 0];

export const defaultCaveView = () => ({ filters: emptyFilters(), sort: { ...DEFAULT_SORT }, group: 'region' });

const SORT_KEYS = [
  { value: 'appellation', label: 'Appellation' }, { value: 'name', label: 'Nom du vin' }, { value: 'vintage', label: 'Millésime' },
  { value: 'rating', label: 'Ma note' }, { value: 'entry', label: 'Date d’entrée' }, { value: 'stock', label: 'Stock' },
  { value: 'drink', label: 'À boire en premier' },
];
const DIRECTIONS = {
  appellation: ['A → Z', 'Z → A'], name: ['A → Z', 'Z → A'],
  vintage: ['Plus ancien d’abord', 'Plus récent d’abord'], rating: ['Moins bien noté d’abord', 'Mieux noté d’abord'],
  entry: ['Plus ancienne d’abord', 'Plus récente d’abord'], stock: ['Moins de bouteilles d’abord', 'Plus de bouteilles d’abord'],
  drink: ['À boire d’abord', 'À garder d’abord'],
};
const GROUPS = [{ value: 'region', label: 'Région' }, { value: 'type', label: 'Type' }, { value: 'appellation', label: 'Appellation' }, { value: 'none', label: 'Aucun' }];

function sortSummary(view) {
  const key = SORT_KEYS.find((k) => k.value === view.sort.key).label.toLowerCase();
  const dir = DIRECTIONS[view.sort.key][view.sort.dir === 'asc' ? 0 : 1];
  const group = GROUPS.find((g) => g.value === view.group);
  return `Triés par ${key} (${dir.toLowerCase()})${view.group === 'none' ? '' : ` · groupés par ${group.label.toLowerCase()}`}`;
}

/** Filtre « Millésime » libre : deux champs (de… à…), une double glissière sur l'étendue de la cave, et « Sans millésime ». */
function vintageField(draft, items, refresh) {
  const span = vintageSpan(items);
  const year = (text) => (/^\d{4}$/.test(text.trim()) ? Number(text.trim()) : null);
  const box = (id, aria, placeholder) => h('input', { type: 'text', inputmode: 'numeric', maxlength: '4', id, 'aria-label': aria, placeholder, autocomplete: 'off', class: 'year-input' });
  const from = box('v-min', 'Millésime à partir de', span ? String(span.min) : 'AAAA');
  const to = box('v-max', 'Millésime jusqu’à', span ? String(span.max) : 'AAAA');
  const slider = span && span.max > span.min;
  const lo = slider ? h('input', { type: 'range', min: span.min, max: span.max, step: 1, 'aria-label': 'Millésime minimum' }) : null;
  const hi = slider ? h('input', { type: 'range', min: span.min, max: span.max, step: 1, 'aria-label': 'Millésime maximum' }) : null;
  const none = chipGroup({ options: [{ value: 'none', label: 'Sans millésime' }], value: draft.vintage.none ? ['none'] : [], multi: true, label: 'Vins sans millésime',
    onChange: (v) => { draft.vintage.none = v.includes('none'); refresh(); sync(); } });
  const clamp = (y) => Math.max(span.min, Math.min(span.max, y));
  function sync(skip) {
    const v = draft.vintage;
    if (skip !== from) from.value = v.min ?? '';
    if (skip !== to) to.value = v.max ?? '';
    if (slider) { lo.value = clamp(v.min ?? span.min); hi.value = clamp(v.max ?? span.max); }
    reset.hidden = !vintageFilterActive(v);
  }
  const typed = (input, key) => () => {
    const text = input.value.trim();
    if (text === '') draft.vintage[key] = null;
    else if (year(text) != null) draft.vintage[key] = year(text);
    else return; // saisie en cours : on attend 4 chiffres
    refresh(); sync(input);
  };
  from.addEventListener('input', typed(from, 'min'));
  to.addEventListener('input', typed(to, 'max'));
  const slid = (moved) => () => {
    let a = Number(lo.value); let b = Number(hi.value);
    if (a > b) { if (moved === lo) a = b; else b = a; }
    draft.vintage.min = a === span.min ? null : a;
    draft.vintage.max = b === span.max ? null : b;
    refresh(); sync();
  };
  if (slider) { lo.addEventListener('input', slid(lo)); hi.addEventListener('input', slid(hi)); }
  const reset = h('button', { class: 'btn link', type: 'button', hidden: true, onClick: () => { draft.vintage = emptyVintageFilter(); none.set([]); refresh(); sync(); } }, 'Tous les millésimes');
  sync();
  return {
    element: h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Millésime'),
      h('div', { class: 'year-row' }, h('label', { class: 'year-label' }, 'De', from), h('label', { class: 'year-label' }, 'à', to)),
      slider ? h('div', { class: 'range2' }, lo, hi) : null,
      none.element,
      h('p', { class: 'field-hint' }, span ? `Vos vins vont de ${span.min} à ${span.max}. Tapez une année, ou glissez les curseurs.` : 'Tapez une année de début et/ou de fin.'),
      reset),
    reset() { none.set([]); sync(); },
  };
}

function filterSheet(ctx, view, items, done) {
  const draft = JSON.parse(JSON.stringify(view.filters));
  const caveOptions = ctx.data.caves.map((c) => ({ value: c.id, label: c.name }));
  const groups = {};
  const count = h('span', {});
  const refresh = () => { const n = applyFilters(items, draft).length; count.textContent = `Voir ${n} ${unit(draft.category, n)}`; };
  const spirits = draft.category === 'spiritueux';
  const make = (key, options, label, multi = true) => {
    const g = chipGroup({ options, value: draft[key], multi, label, onChange: (v) => { draft[key] = v; refresh(); } });
    groups[key] = g;
    return h('div', { class: 'field' }, h('span', { class: 'field-label' }, label), g.element);
  };
  const opts = (values, fmt = (v) => v) => values.map((v) => ({ value: v, label: fmt(v) }));
  const vintage = vintageField(draft, items, () => refresh());
  const body = (close) => {
    const sections = [
      make('scope', [{ value: 'cave', label: 'Dans ma cave' }, { value: 'hors-cave', label: 'Hors cave' }, { value: 'all', label: 'Tous' }], 'Afficher', false),
      make('types', opts(facetValues(items, 'type'), typeLabel), 'Type'),
      make('regions', opts(facetValues(items, 'region')), 'Région'),
      spirits ? null : make('grapes', opts(facetValues(items, 'grape')), 'Cépage'),
      vintage.element,
      ctx.data.caves.length > 1 ? make('caves', caveOptions, 'Cave') : null,
      make('casiers', opts(facetValues(items, 'casier')), 'Casier'),
      spirits ? null : make('statuses', Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label })), 'Période de dégustation'),
    ];
    refresh();
    return h('div', { class: 'stack' }, sections,
      h('div', { class: 'sticky-actions' },
        h('button', { class: 'btn', type: 'button', onClick: () => {
          Object.assign(draft, { ...emptyFilters(), q: draft.q, category: draft.category });
          for (const [key, g] of Object.entries(groups)) g.set(key === 'scope' ? 'cave' : []);
          vintage.reset();
          refresh();
        } }, 'Réinitialiser'),
        h('button', { class: 'btn primary', type: 'button', onClick: () => close(draft) }, count)));
  };
  openSheet('Filtres', body).then((result) => { if (result) { view.filters = result; done(); } });
}

function sortSheet(view, done) {
  const draft = { sort: { ...view.sort }, group: view.group };
  const keys = chipGroup({ options: SORT_KEYS, value: draft.sort.key, label: 'Trier par', onChange: (v) => { draft.sort.key = v; drawDir(); } });
  const dirBox = h('div', {});
  let dir;
  function drawDir() {
    dir = chipGroup({ options: [{ value: 'asc', label: DIRECTIONS[draft.sort.key][0] }, { value: 'desc', label: DIRECTIONS[draft.sort.key][1] }], value: draft.sort.dir, label: 'Sens', onChange: (v) => { draft.sort.dir = v; } });
    dirBox.replaceChildren(dir.element);
  }
  drawDir();
  const group = chipGroup({ options: GROUPS, value: draft.group, label: 'Regrouper par', onChange: (v) => { draft.group = v; } });
  openSheet('Trier', (close) => h('div', { class: 'stack' },
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Trier par'), keys.element),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Sens'), dirBox),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Regrouper par'), group.element),
    h('p', { class: 'field-hint' }, 'Les vins sans valeur pour ce critère passent toujours en dernier. Le choix est gardé jusqu’au verrouillage de la cave.'),
    h('div', { class: 'sticky-actions' },
      h('button', { class: 'btn', type: 'button', onClick: () => close({ sort: { ...DEFAULT_SORT }, group: 'region' }) }, 'Par défaut'),
      h('button', { class: 'btn primary', type: 'button', onClick: () => close(draft) }, 'Appliquer')))).then((r) => {
    if (r) { view.sort = r.sort; view.group = r.group; done(); }
  });
}

export function caveScreen(ctx) {
  const view = ctx.view.cave;
  const items = buildItems(ctx.data, ctx.year);
  const category = view.filters.category ?? 'tous';
  const scoped = category === 'tous' ? items : items.filter((i) => i.category === category);
  const redraw = () => ctx.replace('cave');

  const q = h('input', { type: 'search', value: view.filters.q, placeholder: 'Chercher', 'aria-label': 'Chercher dans ma cave', autocomplete: 'off' });
  q.addEventListener('input', () => { view.filters.q = q.value; drawList(); });
  const nFilters = activeFilterCount(view.filters);
  const summary = h('p', { class: 'muted', role: 'status' });
  const listBox = h('div', {});

  function drawList() {
    const found = sortItems(applyFilters(items, view.filters), view.sort);
    const groups = groupItems(found, view.group);
    const bottles = found.reduce((n, i) => n + i.stock, 0);
    summary.textContent = `${found.length} ${unit(category, found.length)} · ${bottles} bouteille${bottles > 1 ? 's' : ''}`;
    const open = (id) => ctx.go('fiche', { wineId: id });
    if (!found.length) {
      fill(listBox, ctx.data.wines.length
        ? h('div', {}, emptyState('Aucun vin ne correspond.', 'Essayez d’autres mots ou retirez des filtres.'),
          h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onClick: () => { view.filters = { ...emptyFilters(), category: view.filters.category }; redraw(); } }, 'Réinitialiser la recherche')))
        : h('div', {}, emptyState('Aucun vin pour l’instant.', 'Ajoutez un premier vin à votre cave.'),
          h('div', { class: 'actions' }, h('button', { class: 'btn primary', type: 'button', onClick: () => ctx.go('addwine') }, 'Ajouter un vin'))));
      return;
    }
    fill(listBox, ...groups.map((g) => h('section', { class: 'group' },
      g.label ? h('h2', { class: 'group-head' }, h('span', {}, g.label), h('span', { class: 'group-count' }, `${g.wines} ${unit(category, g.wines)} · ${g.bottles} bt.`)) : null,
      h('div', { class: 'list' }, g.items.map((i) => wineRow(i, {
        onOpen: open,
        detail: view.sort.key === 'entry' && i.lastEntry ? `Entré le ${i.lastEntry}` : undefined,
      }))))));
  }
  drawList();

  return h('main', { class: 'screen with-tabs' },
    topbar('Ma cave'),
    h('div', { class: 'searchrow' },
      h('div', { class: 'searchbox' }, icon('search'), q),
      h('button', { class: `btn filter-btn${nFilters ? ' on' : ''}`, type: 'button', 'aria-label': nFilters ? `Filtres (${nFilters} actifs)` : 'Filtres', onClick: () => filterSheet(ctx, view, scoped, redraw) }, icon('filter'), h('span', { class: 'btn-label' }, 'Filtres'), nFilters ? h('span', { class: 'count-pill' }, String(nFilters)) : null),
      h('button', { class: `icon-btn boxed${view.sort.key !== DEFAULT_SORT.key || view.sort.dir !== 'asc' || view.group !== 'region' ? ' on' : ''}`, type: 'button', 'aria-label': 'Trier', onClick: () => sortSheet(view, redraw) }, icon('sort'))),
    tabs(CATEGORY_TABS, category, (c) => { view.filters = { ...view.filters, category: c, types: [], grapes: [], statuses: [] }; redraw(); }),
    summary,
    h('p', { class: 'field-hint' }, sortSummary(view)),
    listBox);
}
