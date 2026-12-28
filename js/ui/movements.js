// Sorties (C4) et transferts (C5) de bouteilles.
import { h } from './dom.js';
import { topbar, field, chipGroup, stepper, guarded, footer, wineSub, emptyState } from './widgets.js';
import { wineLocations, wineStock, removeBottles, transfer, casiersOfCave, casierContents } from '../cellar.js';
import { localDay, casierLabel } from '../util.js';

const REASONS = [{ value: 'bu', label: 'Bu' }, { value: 'offert', label: 'Offert' }, { value: 'vendu', label: 'Vendu' }, { value: 'casse', label: 'Cassé' }];

const locLabel = (l) => [l.caveName, casierLabel(l.casier, l.rangee), `× ${l.qty}`].filter(Boolean).join(' · ');
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

function header(ctx, w) {
  return h('div', { class: 'wine-head' }, h('h2', { class: 'fiche-name' }, w.name),
    h('p', { class: 'muted' }, wineSub(w)),
    h('p', { class: 'muted' }, `${plural(wineStock(ctx.data, w.id), 'bouteille')} en stock`));
}

function locationPicker(locations, onChange) {
  return chipGroup({ options: locations.map((l) => ({ value: l.placementId, label: locLabel(l) })), value: locations[0].placementId, label: 'Emplacement', onChange });
}

export function outScreen(ctx, { wineId }) {
  const w = ctx.data.wines.find((x) => x.id === wineId);
  const locations = wineLocations(ctx.data, wineId);
  if (!w || !locations.length) return h('main', { class: 'screen' }, topbar('Sortir une bouteille', { onBack: ctx.back }), emptyState('Aucune bouteille en stock.'));
  const find = (id) => locations.find((l) => l.placementId === id);
  let current = locations[0];
  const hint = h('p', { class: 'field-hint', role: 'status' });
  const qty = stepper({ value: 1, min: 1, max: current.qty, label: 'la quantité', onChange: () => showHint() });
  const reason = chipGroup({ options: REASONS, value: 'bu', label: 'Motif' });
  const date = h('input', { type: 'date', value: localDay(new Date(ctx.now())), required: true });
  const errors = h('p', { class: 'error', role: 'alert' });
  const picker = locationPicker(locations, (id) => { current = find(id); qty.setMax(current.qty); showHint(); });
  function showHint() {
    const rest = current.qty - qty.get();
    hint.textContent = `Après la sortie : ${plural(rest, 'bouteille')} à cet emplacement, ${plural(wineStock(ctx.data, wineId) - qty.get(), 'bouteille')} en tout.`;
  }
  showHint();
  const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Enregistrer la sortie');
  return h('main', { class: 'screen' }, topbar('Sortir une bouteille', { onBack: ctx.back }),
    header(ctx, w),
    h('form', { class: 'stack', onSubmit: async (e) => {
      e.preventDefault();
      await guarded(errors, async () => {
        await ctx.update((d) => removeBottles(d, { placementId: current.placementId, qty: qty.get(), reason: reason.get(), date: date.value }, ctx.now()));
        ctx.back();
      });
    } },
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Depuis quel emplacement ?'), picker.element),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Quantité'), qty.element),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Motif'), reason.element),
    field('Date de la sortie', date), hint, errors, submit),
    footer());
}

export function transferScreen(ctx, { wineId }) {
  const w = ctx.data.wines.find((x) => x.id === wineId);
  const locations = wineLocations(ctx.data, wineId);
  if (!w || !locations.length) return h('main', { class: 'screen' }, topbar('Transférer', { onBack: ctx.back }), emptyState('Aucune bouteille en stock.'));
  let current = locations[0];
  let toCave = ctx.data.caves.find((c) => c.id === current.caveId)?.id ?? ctx.data.caves[0].id;
  const qty = stepper({ value: 1, min: 1, max: current.qty, label: 'la quantité' });
  const picker = locationPicker(locations, (id) => { current = locations.find((l) => l.placementId === id); qty.setMax(current.qty); });
  const caveChoice = chipGroup({ options: ctx.data.caves.map((c) => ({ value: c.id, label: c.name })), value: toCave, label: 'Cave de destination', onChange: (v) => { toCave = v; drawCasiers(); } });
  const casier = h('input', { type: 'text', id: 't-casier', autocomplete: 'off', list: 't-casiers', required: true });
  const casierList = h('datalist', { id: 't-casiers' });
  const rangee = h('input', { type: 'text', id: 't-rangee', autocomplete: 'off' });
  const contents = h('p', { class: 'field-hint', role: 'status' });
  const date = h('input', { type: 'date', value: localDay(new Date(ctx.now())), required: true });
  const errors = h('p', { class: 'error', role: 'alert' });
  function drawCasiers() {
    casierList.replaceChildren(...casiersOfCave(ctx.data, toCave).map((c) => h('option', { value: c })));
    showContents();
  }
  function showContents() {
    const list = casier.value.trim() ? casierContents(ctx.data, toCave, casier.value) : [];
    contents.textContent = list.length ? `Déjà dans ce casier : ${list.map((x) => `${x.qty} × ${x.wine.name}`).join(', ')}.` : '';
  }
  casier.addEventListener('input', showContents);
  drawCasiers();
  const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Transférer');
  return h('main', { class: 'screen' }, topbar('Transférer', { onBack: ctx.back }),
    header(ctx, w),
    h('form', { class: 'stack', onSubmit: async (e) => {
      e.preventDefault();
      await guarded(errors, async () => {
        await ctx.update((d) => transfer(d, { placementId: current.placementId, qty: qty.get(), toCaveId: toCave, toCasier: casier.value, toRangee: rangee.value, date: date.value }, ctx.now()));
        ctx.back();
      });
    } },
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Depuis'), picker.element),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Combien de bouteilles ?'), qty.element),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Vers quelle cave ?'), caveChoice.element),
    h('div', { class: 'field' }, field('Vers quel casier ?', casier), casierList), contents,
    field('Rangée (facultative)', rangee), field('Date', date),
    h('p', { class: 'field-hint' }, 'Le stock total ne change pas et aucune nouvelle fiche n’est créée.'),
    errors, submit),
    footer());
}
