// Fiche vin : champs réutilisables (création, modification, vin dégusté hors cave).
import { h, fill, busy } from './dom.js';
import { field, topbar, footer, chipGroup } from './widgets.js';
import { WINE_TYPES, SPIRIT_KINDS, canonicalGrape, parseVintage, categoryOf } from '../wine.js';
import { typeLabel } from '../query.js';
import { regionFor } from '../places.js';

/** Champ cépages : pastilles indépendantes + liste partagée qui s'enrichit (orthographe unifiée). */
export function grapesField({ selected, known }) {
  const state = { selected: selected.slice(), known: known.slice(), message: '' };
  const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  // Les éléments de saisie sont créés une seule fois : on ne réinsère jamais le champ, pour ne pas perdre le focus.
  const input = h('input', { type: 'text', id: 'grape-input', autocomplete: 'off', placeholder: 'Chercher ou créer un cépage' });
  const chosenBox = h('div', { class: 'chips' });
  const suggestBox = h('div', { class: 'chips' });
  const message = h('span', { class: 'field-hint ok', role: 'status' });

  function add(raw) {
    const clean = raw.trim();
    if (!clean) return;
    const existed = state.known.some((k) => fold(k) === fold(clean));
    const name = canonicalGrape(clean, state.known);
    if (!existed) state.known = [...state.known, name].sort((a, b) => a.localeCompare(b, 'fr'));
    if (state.selected.some((s) => fold(s) === fold(name))) { state.message = ''; }
    else {
      state.selected = [...state.selected, name];
      state.message = name !== clean && existed ? `Orthographe unifiée : « ${clean} » devient « ${name} »` : '';
    }
    input.value = '';
    render();
  }
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(input.value); } });
  input.addEventListener('input', render);

  function render() {
    const q = fold(input.value);
    const chosen = new Set(state.selected.map(fold));
    const suggestions = state.known.filter((g) => !chosen.has(fold(g)) && (!q || fold(g).includes(q))).slice(0, 8);
    const exact = state.known.some((g) => fold(g) === q);
    fill(chosenBox, ...state.selected.map((g) =>
      h('button', { class: 'chip on', type: 'button', 'aria-label': `Retirer ${g}`, onClick: () => { state.selected = state.selected.filter((s) => s !== g); render(); } }, `${g} ✕`)));
    fill(suggestBox, 
      ...suggestions.map((g) => h('button', { class: 'chip', type: 'button', onClick: () => add(g) }, g)),
      q && !exact ? h('button', { class: 'chip create', type: 'button', onClick: () => add(input.value) }, `Créer « ${input.value.trim()} »`) : null);
    message.textContent = state.message;
  }

  const root = h('div', { class: 'field' },
    h('span', { class: 'field-label' }, 'Cépages'),
    chosenBox,
    h('div', { class: 'row-inline' }, input, h('button', { class: 'btn small', type: 'button', onClick: () => add(input.value) }, 'Ajouter')),
    suggestBox, message,
    h('span', { class: 'field-hint' }, 'La liste s’enrichit à chaque nouveau cépage, pour garder la même orthographe.'));
  render();
  return {
    element: root,
    /** Valide le cépage tapé mais pas encore ajouté, puis renvoie la liste. */
    commit() { if (input.value.trim()) add(input.value); return state.selected.slice(); },
  };
}


const EMPTY = { name: '', category: 'vin', type: 'rouge', country: 'France', region: '', appellation: '', producer: { name: '', address: '' }, vintage: null, grapes: [], drinkFrom: null, drinkTo: null, age: null };

/** Tous les champs d'une fiche. read() renvoie les valeurs saisies ; lève rien : la validation est faite par wine.js. */
export function wineFields({ wine, known, regions = [], appellations = [], countries = [], spiritRegions = regions, spiritCountries = countries }) {
  const w = { ...EMPTY, ...(wine || {}), producer: { ...EMPTY.producer, ...(wine?.producer || {}) } };
  const text = (id, value, extra = {}) => h('input', { type: 'text', id, value: value ?? '', autocomplete: 'off', ...extra });
  const name = text('f-name', w.name, { required: true });
  const country = text('f-country', w.country, { list: 'f-countries' });
  const region = text('f-region', w.region, { list: 'f-regions' });
  const appellation = text('f-app', w.appellation, { list: 'f-apps' });
  const producer = text('f-prod', w.producer.name);
  const address = text('f-addr', w.producer.address);
  const num = (id, v) => h('input', { type: 'number', id, inputmode: 'numeric', step: 1, value: v ?? '' });
  const vintage = h('input', { type: 'text', id: 'f-vintage', value: w.vintage ?? '', autocomplete: 'off', maxlength: '16', placeholder: '2019' });
  const noVintage = h('input', { type: 'checkbox', id: 'f-novintage', checked: w.vintage === null && !!wine?.id });
  const from = num('f-from', w.drinkFrom);
  const to = num('f-to', w.drinkTo);
  const category = chipGroup({ options: [{ value: 'vin', label: 'Vin' }, { value: 'spiritueux', label: 'Spiritueux' }], value: categoryOf(w), label: 'Catégorie', onChange: () => syncCategory() });
  const types = chipGroup({ options: WINE_TYPES.map((t) => ({ value: t, label: typeLabel(t) })), value: WINE_TYPES.includes(w.type) ? w.type : 'rouge', label: 'Type de vin' });
  const kinds = chipGroup({ options: SPIRIT_KINDS.map((t) => ({ value: t, label: typeLabel(t) })), value: SPIRIT_KINDS.includes(w.type) ? w.type : null, label: 'Genre de spiritueux' });
  const age = num('f-age', w.age);
  const grapes = grapesField({ selected: w.grapes, known });
  const syncVintage = () => { vintage.disabled = noVintage.checked; if (noVintage.checked) vintage.value = ''; };
  noVintage.addEventListener('change', syncVintage);
  vintage.addEventListener('input', () => { if (vintage.value.trim() !== '' && parseVintage(vintage.value) === null) { noVintage.checked = true; syncVintage(); } });
  syncVintage();
  const asNumber = (el) => (el.value.trim() === '' ? null : Number(el.value));

  const nameLabel = h('span', { class: 'field-label' }, 'Nom du vin');
  const prodLabel = h('span', { class: 'field-label' }, 'Producteur');
  const typeBlock = h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Type'), types.element);
  const kindBlock = h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Genre'), kinds.element);
  const spiritBlock = h('div', { class: 'row-inline' }, field('Âge (années)', age));
  const vintageBlock = h('div', { class: 'field' }, field('Millésime', vintage), h('label', { class: 'check' }, noVintage, h('span', {}, 'Sans millésime')));
  const drinkBlock = h('fieldset', { class: 'field' }, h('legend', { class: 'field-label' }, 'Période de dégustation (années)'),
    h('div', { class: 'row-inline drink-period' }, field('De', from), field('À', to)),
    h('span', { class: 'field-hint' }, 'Facultative. Les deux années sont incluses.'));
  const isSpirit = () => category.get() === 'spiritueux';
  const regionList = h('datalist', { id: 'f-regions' });
  const countryList = h('datalist', { id: 'f-countries' });
  function syncCategory() {
    const sp = isSpirit();
    fill(regionList, (sp ? spiritRegions : regions).map((r) => h('option', { value: r })));
    fill(countryList, (sp ? spiritCountries : countries).map((c) => h('option', { value: c })));
    nameLabel.textContent = sp ? 'Nom du produit' : 'Nom du vin';
    prodLabel.textContent = sp ? 'Distillerie · marque' : 'Producteur';
    typeBlock.hidden = sp; kindBlock.hidden = !sp; spiritBlock.hidden = !sp;
    grapes.element.hidden = sp; drinkBlock.hidden = sp;
    noVintage.parentElement.hidden = sp;
    if (sp) { noVintage.checked = false; syncVintage(); }
  }

  // Choisir une appellation connue remplit la région (Corbières → Languedoc), sans écraser une région déjà saisie.
  appellation.addEventListener('change', () => {
    if (region.value.trim()) return;
    const r = regionFor(appellation.value.trim());
    if (r) region.value = r;
  });

  const element = h('div', { class: 'stack' },
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Catégorie'), category.element),
    h('label', { class: 'field' }, nameLabel, name),
    typeBlock, kindBlock,
    h('div', { class: 'field' }, field('Appellation', appellation),
      h('datalist', { id: 'f-apps' }, appellations.map((a) => h('option', { value: a })))),
    h('div', { class: 'field' }, field('Région', region),
      regionList),
    h('div', { class: 'field' }, field('Pays', country),
      countryList),
    h('label', { class: 'field' }, prodLabel, producer), field('Adresse du producteur', address),
    vintageBlock, spiritBlock,
    grapes.element,
    drinkBlock);
  syncCategory();

  return {
    element,
    read: () => ({
      name: name.value, category: category.get(), type: isSpirit() ? kinds.get() : types.get(), age: isSpirit() ? asNumber(age) : null, country: country.value, region: region.value, appellation: appellation.value,
      producer: { name: producer.value, address: address.value },
      vintage: noVintage.checked ? null : parseVintage(vintage.value), grapes: isSpirit() ? [] : grapes.commit(),
      drinkFrom: isSpirit() ? null : asNumber(from), drinkTo: isSpirit() ? null : asNumber(to),
    }),
  };
}

export const errorList = (err) => err.message.split(/(?<=\.)\s+/).filter(Boolean).map((m) => h('li', {}, m));

/** Écran fiche vin (création ou modification). */
export function wineFormScreen({ wine, known, regions, appellations, countries, spiritRegions, spiritCountries, title, onSave, onCancel, saveLabel = 'Enregistrer', extra = null }) {
  const fields = wineFields({ wine, known, regions, appellations, countries, spiritRegions, spiritCountries });
  const errors = h('ul', { class: 'error', role: 'alert' });
  const submit = h('button', { class: 'btn primary', type: 'submit' }, saveLabel);
  const form = h('form', { class: 'stack', onSubmit: async (e) => {
    e.preventDefault();
    errors.replaceChildren();
    await busy(submit, 'Enregistrement…', async () => {
      try { await onSave(fields.read()); } catch (err) { errors.replaceChildren(...errorList(err)); }
    });
  } }, fields.element, errors, submit);
  return h('main', { class: 'screen' }, topbar(title || (wine?.id ? 'Modifier la fiche' : 'Nouvelle fiche'), { onBack: onCancel }), form, extra, footer());
}
