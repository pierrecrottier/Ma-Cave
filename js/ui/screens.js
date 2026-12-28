// Écrans de l'appli. Chaque fonction renvoie un élément ; app.js les affiche et gère la navigation.
import { h, busy } from './dom.js';
import { WINE_TYPES, canonicalGrape } from '../wine.js';
import { MIN_PASSWORD_LENGTH } from '../vault.js';
import { VERSION } from '../version.js';

function footer() {
  return h('p', { class: 'version' }, `Ma cave · version ${VERSION}`);
}

function field(label, input, hint) {
  return h('label', { class: 'field' },
    h('span', { class: 'field-label' }, label),
    input,
    hint ? h('span', { class: 'field-hint' }, hint) : null);
}

function topbar(title, { onBack, right } = {}) {
  return h('header', { class: 'topbar' },
    onBack ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Retour', onClick: onBack }, '‹') : h('span', { class: 'topbar-spacer' }),
    h('h1', {}, title),
    right || h('span', { class: 'topbar-spacer' }));
}

/** Création du mot de passe (S01). */
export function createScreen({ onCreate, onRestore }) {
  const pw = h('input', { type: 'password', autocomplete: 'new-password', id: 'pw1', 'aria-describedby': 'pw-count' });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', id: 'pw2' });
  const ack = h('input', { type: 'checkbox', id: 'ack' });
  const count = h('span', { class: 'field-hint', id: 'pw-count' });
  const error = h('p', { class: 'error', role: 'alert' });
  const submit = h('button', { class: 'btn primary', type: 'submit', disabled: true }, 'Créer ma cave');

  const length = () => [...pw.value].length;
  function refresh() {
    count.textContent = `${length()} caractère${length() > 1 ? 's' : ''} sur ${MIN_PASSWORD_LENGTH} minimum`;
    const same = pw.value === pw2.value;
    error.textContent = pw2.value && !same ? 'Les deux saisies sont différentes.' : '';
    submit.disabled = !(length() >= MIN_PASSWORD_LENGTH && same && ack.checked);
  }
  for (const el of [pw, pw2, ack]) el.addEventListener('input', refresh);
  refresh();

  const form = h('form', { class: 'stack', onSubmit: async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    await busy(submit, 'Calcul en cours…', async () => {
      try { await onCreate(pw.value); } catch (err) { error.textContent = err.message; }
    });
  } },
  field('Mot de passe', pw, 'Une phrase plus longue est conseillée.'), count,
  field('Confirmer le mot de passe', pw2),
  h('label', { class: 'check' }, ack,
    h('span', {}, 'Je sais qu’il ne peut pas être récupéré. Si je l’oublie, mes données sont perdues.')),
  error, submit);

  return h('main', { class: 'screen narrow' },
    h('h1', { class: 'hero' }, 'Ma cave'),
    h('p', { class: 'lead' }, 'Vos vins restent chiffrés sur cet appareil. Il n’y a ni compte ni serveur : le mot de passe est la seule clé.'),
    form,
    h('button', { class: 'btn link', type: 'button', onClick: onRestore }, 'Restaurer une sauvegarde'),
    footer());
}

/** Déverrouillage. */
export function unlockScreen({ onUnlock, onRestore, notice = '' }) {
  const pw = h('input', { type: 'password', autocomplete: 'current-password', id: 'pw', 'data-autofocus': true });
  const error = h('p', { class: 'error', role: 'alert' }, notice);
  const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Déverrouiller');
  const form = h('form', { class: 'stack', onSubmit: async (e) => {
    e.preventDefault();
    error.textContent = '';
    await busy(submit, 'Vérification…', async () => {
      try { await onUnlock(pw.value); } catch (err) { error.textContent = err.message; pw.select(); }
    });
  } }, field('Mot de passe', pw), error, submit);
  return h('main', { class: 'screen narrow' },
    h('h1', { class: 'hero' }, 'Ma cave'),
    h('p', { class: 'lead' }, 'La cave est verrouillée.'),
    form,
    h('button', { class: 'btn link', type: 'button', onClick: onRestore }, 'Restaurer une sauvegarde'),
    footer());
}

const TYPE_LABEL = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** Liste des vins. */
export function listScreen({ wines, reminder, onAdd, onOpen, onLock, onBackup }) {
  const rows = wines.map((w) => h('li', {},
    h('button', { class: 'row', type: 'button', onClick: () => onOpen(w.id) },
      h('span', { class: 'row-title' }, w.name),
      h('span', { class: 'row-sub' }, [TYPE_LABEL(w.type), w.vintage ?? 'sans millésime', w.region || w.appellation].filter(Boolean).join(' · ')))));
  return h('main', { class: 'screen' },
    topbar('Ma cave', { right: h('button', { class: 'btn small', type: 'button', onClick: onLock }, 'Verrouiller') }),
    reminder ? h('div', { class: 'banner', role: 'status' },
      h('span', {}, 'Des modifications ne sont pas sauvegardées depuis 7 jours ou plus.'),
      h('button', { class: 'btn small primary', type: 'button', onClick: onBackup }, 'Sauvegarder')) : null,
    wines.length
      ? h('ul', { class: 'list' }, rows)
      : h('div', { class: 'empty' }, h('p', {}, 'Aucun vin pour l’instant.'), h('p', { class: 'muted' }, 'Créez une première fiche pour commencer.')),
    h('div', { class: 'actions' },
      h('button', { class: 'btn primary', type: 'button', onClick: onAdd }, 'Ajouter un vin'),
      h('button', { class: 'btn', type: 'button', onClick: onBackup }, 'Sauvegarde et restauration')),
    footer());
}

/** Champ cépages : pastilles indépendantes + liste partagée qui s'enrichit (orthographe unifiée). */
function grapesField({ selected, known }) {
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
    chosenBox.replaceChildren(...state.selected.map((g) =>
      h('button', { class: 'chip on', type: 'button', 'aria-label': `Retirer ${g}`, onClick: () => { state.selected = state.selected.filter((s) => s !== g); render(); } }, `${g} ✕`)));
    suggestBox.replaceChildren(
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

/** Fiche vin : création et modification. */
export function wineFormScreen({ wine, known, onSave, onCancel }) {
  const w = wine || { name: '', type: 'rouge', country: '', region: '', appellation: '', producer: { name: '', address: '' }, vintage: null, grapes: [], drinkFrom: null, drinkTo: null };
  const text = (id, value, extra = {}) => h('input', { type: 'text', id, value: value ?? '', autocomplete: 'off', ...extra });
  const name = text('f-name', w.name, { required: true });
  const country = text('f-country', w.country);
  const region = text('f-region', w.region);
  const appellation = text('f-app', w.appellation);
  const producer = text('f-prod', w.producer.name);
  const address = text('f-addr', w.producer.address);
  const num = (id, v) => h('input', { type: 'number', id, inputmode: 'numeric', step: 1, value: v ?? '' });
  const vintage = num('f-vintage', w.vintage);
  const noVintage = h('input', { type: 'checkbox', id: 'f-novintage', checked: w.vintage === null && !!wine });
  const from = num('f-from', w.drinkFrom);
  const to = num('f-to', w.drinkTo);
  let type = w.type;
  const typeBox = h('div', { class: 'chips', role: 'group', 'aria-label': 'Type de vin' });
  const grapes = grapesField({ selected: w.grapes, known });
  const errors = h('ul', { class: 'error', role: 'alert' });

  const drawTypes = () => typeBox.replaceChildren(...WINE_TYPES.map((t) =>
    h('button', { class: `chip${t === type ? ' on' : ''}`, type: 'button', 'aria-pressed': String(t === type), onClick: () => { type = t; drawTypes(); } }, TYPE_LABEL(t))));
  drawTypes();
  const syncVintage = () => { vintage.disabled = noVintage.checked; if (noVintage.checked) vintage.value = ''; };
  noVintage.addEventListener('change', syncVintage);
  syncVintage();

  const asNumber = (el) => (el.value.trim() === '' ? null : Number(el.value));

  const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Enregistrer');
  const form = h('form', { class: 'stack', onSubmit: async (e) => {
    e.preventDefault();
    errors.replaceChildren();
    const fields = {
      name: name.value, type, country: country.value, region: region.value, appellation: appellation.value,
      producer: { name: producer.value, address: address.value },
      vintage: noVintage.checked ? null : asNumber(vintage), grapes: grapes.commit(),
      drinkFrom: asNumber(from), drinkTo: asNumber(to),
    };
    await busy(submit, 'Enregistrement…', async () => {
      try { await onSave(fields); } catch (err) {
        errors.replaceChildren(...err.message.split('. ').filter(Boolean).map((m) => h('li', {}, m.endsWith('.') ? m : `${m}.`)));
      }
    });
  } },
  field('Nom du vin', name), h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Type'), typeBox),
  field('Appellation', appellation), field('Région', region), field('Pays', country),
  field('Producteur', producer), field('Adresse du producteur', address),
  h('div', { class: 'field' }, field('Millésime', vintage),
    h('label', { class: 'check' }, noVintage, h('span', {}, 'Sans millésime'))),
  grapes.element,
  h('fieldset', { class: 'field' }, h('legend', { class: 'field-label' }, 'Période de dégustation (années)'),
    h('div', { class: 'row-inline' }, field('De', from), field('À', to)),
    h('span', { class: 'field-hint' }, 'Facultative. Les deux années sont incluses.')),
  errors, submit);

  return h('main', { class: 'screen' }, topbar(wine ? 'Modifier la fiche' : 'Nouvelle fiche', { onBack: onCancel }), form, footer());
}
