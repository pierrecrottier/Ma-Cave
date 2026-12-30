// Fiche du vin (C2) : informations, où sont les bouteilles, historique des entrées, dégustations, actions.
import { h, fill, busy } from './dom.js';
import { icon } from './icons.js';
import { topbar, section, pill, tabs, confirmDialog, guarded, ratingText, footer, emptyState, openSheet, field, parseDecimal, sizeInput, chipGroup, stepper } from './widgets.js';
import { wineFields, errorList } from './wine-form.js';
import { placeFields } from './entry.js';
import { suggestionLists } from '../referentiel.js';
import { wineStock, wineLocations, lotsOfWine, movementsOfWine, cancelMovement, updateLot, entryPlacements, deleteWine, wineDeletionImpact, lastCurrency } from '../cellar.js';
import { drinkStatus, tastingsOfWine, averageRating, deleteTasting } from '../tasting.js';
import { typeLabel } from '../query.js';
import { categoryOf, vintageText, updateWine } from '../wine.js';
import { formatDay, formatRating, casierLabel, formatMoney, CURRENCIES } from '../util.js';

const REASON = { bu: 'Bu', offert: 'Offert', vendu: 'Vendu', casse: 'Cassé', transfert: 'Transfert' };

function entryLine(l, onEdit) {
  const head = `${l.qty} × ${String(l.size).replace('.', ',')} cl · ${l.origin === 'offert' ? 'Offert' : 'Achat'}`;
  const bits = [];
  if (l.origin === 'achat') {
    if (l.price != null) bits.push(`${formatMoney(l.price, l.currency)} l’unité`);
    if (l.place) bits.push(l.place);
    if (l.boughtOn) bits.push(`acheté le ${formatDay(l.boughtOn)}`);
  } else {
    if (l.offeredBy) bits.push(`Offert par ${l.offeredBy}`);
    bits.push(l.price != null ? `${formatMoney(l.price, l.currency)} l’unité` : 'prix non renseigné');
  }
  return h('li', { class: 'entry' }, h('strong', {}, head), h('span', { class: 'muted' }, formatDay(l.date)), h('span', { class: 'row-sub' }, bits.join(' · ')),
    h('span', { class: 'inline-actions' }, h('button', { class: 'btn small', type: 'button', 'aria-label': `Modifier l’entrée du ${formatDay(l.date)}`, onClick: () => onEdit(l) }, icon('edit'), 'Modifier')));
}

/** Bloc blanc avec son titre à l'intérieur et, à droite, un texte court (stock, nombre d'entrées). */
function cardSection(title, aside, ...children) {
  return h('section', { class: 'card-block' },
    h('div', { class: 'card-head' }, h('h2', { class: 'block-title' }, title), aside ? (typeof aside === 'string' ? h('span', { class: 'muted' }, aside) : aside) : null),
    ...children);
}

function infoRow(label, value) {
  return value ? h('div', { class: 'info' }, h('dt', {}, label), h('dd', {}, value)) : null;
}

const count = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Formulaire de la fiche, à la place des informations : mêmes champs que la création, enregistrés sans changer d'écran. */
function editBlock(ctx, w, done) {
  const lists = suggestionLists(ctx.data);
  const fields = wineFields({ wine: w, known: lists.grapes, ...lists });
  const errs = h('ul', { class: 'error', role: 'alert' });
  const delErr = h('p', { class: 'error', role: 'alert' });
  const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Enregistrer');
  const remove = async () => {
    const i = wineDeletionImpact(ctx.data, w.id);
    const lost = [i.bottles ? `${count(i.bottles, 'bouteille')} en stock` : null, i.tastings ? count(i.tastings, 'note') : null,
      i.entries || i.movements ? 'l’historique des entrées et des sorties' : null].filter(Boolean);
    const message = `« ${w.name} » sera effacé${lost.length ? ` avec : ${lost.join(', ')}` : ''}. Cette action est définitive : seule une sauvegarde permet de le retrouver.`;
    if (!(await confirmDialog({ title: 'Supprimer cette fiche ?', message, confirm: 'Supprimer la fiche', danger: true }))) return;
    await guarded(delErr, async () => { await ctx.update((d) => deleteWine(d, w.id, ctx.now())); ctx.tab('cave'); });
  };
  return h('form', { class: 'card-block stack', onSubmit: async (e) => {
    e.preventDefault();
    errs.replaceChildren();
    await busy(submit, 'Enregistrement…', async () => {
      try { await ctx.update((d) => updateWine(d, w.id, fields.read(), ctx.now())); done(); } catch (err) { errs.replaceChildren(...errorList(err)); }
    });
  } },
  h('h2', { class: 'block-title' }, 'Modifier la fiche'), fields.element, errs,
  h('div', { class: 'actions row' }, h('button', { class: 'btn', type: 'button', onClick: done }, 'Annuler'), submit),
  h('section', { class: 'danger-zone stack' }, delErr, h('button', { class: 'btn danger', type: 'button', onClick: remove }, 'Supprimer cette fiche')));
}

/** Rangements d'une entrée, modifiables : quantité, cave, casier, rangée. get() renvoie les lignes. */
function entryPlaces(ctx, lot) {
  let lines = entryPlacements(ctx.data, lot.id);
  const box = h('div', { class: 'stack' });
  const total = h('p', { class: 'placed ok', role: 'status' });
  const showTotal = () => { total.textContent = lines.length > 1 ? `${count(lines.reduce((n, l) => n + l.qty, 0), 'bouteille')} en tout pour cette entrée` : ''; };
  const add = h('button', { class: 'btn', type: 'button', onClick: () => { lines.push({ caveId: lines.at(-1).caveId, casier: '', rangee: '', qty: 1, gone: 0 }); draw(); } }, 'Ajouter un casier');
  function draw() {
    fill(box, ...lines.map((line, i) => h('fieldset', { class: 'card stack' }, h('legend', { class: 'field-label' }, lines.length > 1 ? `Casier ${i + 1}` : 'Quantité et rangement'),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Bouteilles entrées'),
        stepper({ value: line.qty, min: 1, max: 999, label: lines.length > 1 ? `la quantité du casier ${i + 1}` : 'la quantité', onChange: (n) => { line.qty = n; showTotal(); } }).element,
        line.gone ? h('span', { class: 'field-hint' }, `Au moins ${line.gone} : ${line.gone > 1 ? `${line.gone} bouteilles sont déjà sorties ou transférées` : 'une bouteille est déjà sortie ou transférée'}.`) : null),
      placeFields(ctx, line, i),
      lines.length > 1 && !line.gone ? h('button', { class: 'btn small', type: 'button', onClick: () => { lines = lines.filter((l) => l !== line); draw(); } }, 'Retirer ce casier') : null)), total, add);
    showTotal();
  }
  draw();
  return { element: box, get: () => lines.map(({ id, caveId, casier, rangee, qty }) => ({ id, caveId, casier, rangee, qty })) };
}

/** Corriger une entrée : tous ses champs, comme à la saisie. */
function editLot(ctx, lot, done) {
  const errs = h('p', { class: 'error', role: 'alert' });
  const size = sizeInput(lot.size ?? 75);
  const placementIds = new Set(ctx.data.placements.filter((p) => p.lotId === lot.id).map((p) => p.id));
  const moved = ctx.data.movements.some((m) => !m.cancelled && placementIds.has(m.placementId));
  const places = entryPlaces(ctx, lot);
  const date = h('input', { type: 'date', value: lot.date, required: true });
  const origin = chipGroup({ options: [{ value: 'achat', label: 'Achat' }, { value: 'offert', label: 'Offert' }], value: lot.origin, label: 'Origine', onChange: () => drawOrigin() });
  const price = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: lot.price != null ? String(lot.price).replace('.', ',') : '' });
  const currency = h('select', { 'aria-label': 'Devise du prix', class: 'currency-select' }, CURRENCIES.map((c) => h('option', { value: c.code }, c.label)));
  currency.value = lot.currency ?? lastCurrency(ctx.data);
  const priceRow = h('div', { class: 'price-row' }, price, currency);
  const place = h('input', { type: 'text', autocomplete: 'off', value: lot.place ?? '' });
  const boughtOn = h('input', { type: 'date', value: lot.boughtOn ?? '' });
  const offeredBy = h('input', { type: 'text', autocomplete: 'off', value: lot.offeredBy ?? '' });
  const originBox = h('div', { class: 'stack' });
  function drawOrigin() {
    fill(originBox, ...(origin.get() === 'achat'
      ? [field('Prix unitaire', priceRow), field('Lieu d’achat', place), field('Date d’achat', boughtOn)]
      : [field('Offert par', offeredBy), field('Prix unitaire (facultatif)', priceRow)]));
  }
  drawOrigin();
  return openSheet('Modifier l’entrée', (close) => h('form', { class: 'stack', onSubmit: async (e) => {
    e.preventDefault();
    const sizeCl = size.get();
    if (!(sizeCl > 0)) { errs.textContent = 'Indiquez une contenance en cl (par exemple 75).'; return; }
    const amount = parseDecimal(price.value);
    if (price.value.trim() !== '' && amount === null) { errs.textContent = 'Le prix doit être un nombre, par exemple 18,50.'; return; }
    await guarded(errs, async () => {
      await ctx.update((d) => updateLot(d, lot.id, { size: sizeCl, placements: places.get(), date: date.value, origin: origin.get(), price: amount, currency: currency.value, place: place.value, boughtOn: boughtOn.value, offeredBy: offeredBy.value }, ctx.now()));
      close(true);
    });
  } },
  h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Contenance'), size.element,
    moved ? h('span', { class: 'field-hint' }, 'La contenance change pour toute l’entrée, y compris les bouteilles déjà sorties ou transférées.') : null),
  size.customBox,
  places.element,
  field('Date d’entrée', date),
  h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Origine'), origin.element), originBox,
  errs,
  h('div', { class: 'actions row' }, h('button', { class: 'btn', type: 'button', onClick: () => close(false) }, 'Annuler'), h('button', { class: 'btn primary', type: 'submit' }, 'Enregistrer')))).then((saved) => { if (saved) done(); });
}

export function ficheScreen(ctx, { wineId, tab = 'fiche', edit = false }) {
  const w = ctx.data.wines.find((x) => x.id === wineId);
  if (!w) return h('main', { class: 'screen' }, topbar('Fiche du vin', { onBack: ctx.back }), emptyState('Ce vin n’existe plus.'));
  const stock = wineStock(ctx.data, wineId);
  const spirit = categoryOf(w) === 'spiritueux';
  const status = spirit ? 'inconnu' : drinkStatus(w, ctx.year);
  const rating = averageRating(ctx.data, wineId);
  const errors = h('p', { class: 'error', role: 'alert' });
  const refresh = () => ctx.replace('fiche', { wineId, tab });
  const editing = edit && tab === 'fiche';
  const startEdit = () => ctx.replace('fiche', { wineId, tab: 'fiche', edit: true });

  const openPhoto = () => ctx.go('photo', { wineId });
  const photo = w.photo
    ? h('button', { class: 'fiche-thumb', type: 'button', 'aria-label': spirit ? 'Photo du spiritueux : modifier' : 'Photo du vin : modifier', onClick: openPhoto }, h('img', { src: w.photo, alt: `Photo de ${w.name}` }), h('span', { class: 'thumb-badge' }, icon('camera')))
    : h('button', { class: 'fiche-thumb empty', type: 'button', 'aria-label': 'Ajouter une photo', onClick: openPhoto }, icon('cave', 'thumb-bottle'), h('span', { class: 'thumb-badge' }, icon('camera')));

  const years = w.drinkFrom || w.drinkTo ? `${w.drinkFrom ?? '…'}–${w.drinkTo ?? '…'}` : '';
  const statusPill = pill(status);
  if (statusPill && years) statusPill.textContent += ` · ${years}`;
  const head = editing ? null : h('div', { class: 'fiche-head' }, photo,
    h('div', {},
      h('h2', { class: 'fiche-name' }, w.name),
      h('p', { class: 'muted' }, [w.appellation, vintageText(w)].filter(Boolean).join(' · ')),
      h('div', { class: 'pills' }, h('span', { class: 'pill type' }, typeLabel(w.type)), statusPill)));

  const actions = h('div', { class: 'actions-block' },
    h('div', { class: 'action-row' },
      h('button', { class: 'btn compact', type: 'button', onClick: () => ctx.go('entry', { wineId }) }, icon('plus'), 'Entrée'),
      h('button', { class: 'btn compact', type: 'button', disabled: stock < 1, onClick: () => ctx.go('transfer', { wineId }) }, icon('transfer'), 'Transférer'),
      h('button', { class: 'btn compact', type: 'button', disabled: stock < 1, onClick: () => ctx.go('out', { wineId }) }, icon('out'), 'Sortir')),
    h('button', { class: 'btn compact wide', type: 'button', onClick: () => ctx.go('export') }, icon('sparkle'), 'Exporter pour l’IA'));

  let body;
  if (tab === 'fiche') {
    const locations = wineLocations(ctx.data, wineId);
    const lots = lotsOfWine(ctx.data, wineId).slice().sort((a, b) => b.date.localeCompare(a.date));
    const moves = movementsOfWine(ctx.data, wineId);
    body = h('div', {},
      editing ? editBlock(ctx, w, refresh) : cardSection('Informations', h('button', { class: 'btn small', type: 'button', onClick: startEdit }, icon('edit'), 'Modifier'), h('dl', { class: 'infos' },
        infoRow('Appellation', w.appellation),
        infoRow('Millésime', spirit ? (w.vintage != null ? String(w.vintage) : '') : vintageText(w)),
        infoRow('Pays · région', [w.country, w.region].filter(Boolean).join(' · ')),
        spirit ? null : infoRow('Cépages', w.grapes.join(', ')),
        infoRow(spirit ? 'Distillerie · marque' : 'Producteur', [w.producer.name, w.producer.address].filter(Boolean).join(' — ')),
        spirit ? infoRow('Âge', w.age != null ? `${w.age} an${w.age > 1 ? 's' : ''}` : '') : null,
        spirit ? null : infoRow('À boire', w.drinkFrom || w.drinkTo ? `${w.drinkFrom ?? '…'} à ${w.drinkTo ?? '…'} (inclus)` : ''))),
      cardSection('Où sont mes bouteilles ?', locations.length ? `${stock} en stock` : '',
        locations.length
          ? h('ul', { class: 'plain' }, locations.map((l) => h('li', { class: 'loc' },
            icon('pin', 'loc-pin'),
            h('div', { class: 'loc-text' }, h('strong', {}, l.caveName), h('span', { class: 'row-sub' }, [casierLabel(l.casier, l.rangee), `${String(data_size(ctx.data, l.lotId)).replace('.', ',')} cl`].filter(Boolean).join(' · '))),
            h('strong', {}, `× ${l.qty}`))))
          : h('p', { class: 'muted' }, lots.length ? 'Plus aucune bouteille en cave.' : 'Ce vin n’est pas dans votre cave : seules vos notes sont gardées.')),
      lots.length ? cardSection('Historique des entrées', `${lots.length} entrée${lots.length > 1 ? 's' : ''} en tout`,
        h('ul', { class: 'plain' }, lots.map((l) => entryLine(l, (lot) => editLot(ctx, lot, refresh)))),
        h('p', { class: 'field-hint' }, 'Ces informations restent dans l’appli. Elles ne figurent jamais dans l’export pour l’IA.')) : null,
      moves.length ? cardSection('Sorties et transferts', null, h('ul', { class: 'plain' }, moves.map((m) => h('li', { class: `entry${m.cancelled ? ' cancelled' : ''}` },
        h('strong', {}, `${REASON[m.reason]} · ${m.qty} bouteille${m.qty > 1 ? 's' : ''}${m.cancelled ? ' (annulé)' : ''}`),
        h('span', { class: 'muted' }, formatDay(m.date)),
        m.cancelled ? null : h('button', { class: 'btn small', type: 'button', onClick: async () => {
          if (!(await confirmDialog({ title: 'Annuler ce mouvement ?', message: 'Les bouteilles retrouvent leur emplacement.', confirm: 'Annuler le mouvement' }))) return;
          await guarded(errors, async () => { await ctx.update((d) => cancelMovement(d, m.id, ctx.now())); refresh(); });
        } }, 'Annuler'))))) : null);
  } else {
    const ts = tastingsOfWine(ctx.data, wineId);
    body = section('Mes dégustations',
      rating != null ? h('p', { class: 'big-rating' }, `${formatRating(rating)} / 5`, h('span', { class: 'muted' }, ` · ${ts.length} note${ts.length > 1 ? 's' : ''}`)) : h('p', { class: 'muted' }, 'Pas encore de note.'),
      h('ul', { class: 'plain' }, ts.map((t) => h('li', { class: 'entry' },
        h('span', { class: 'muted' }, formatDay(t.date)),
        h('strong', {}, ratingText(t.rating)),
        t.comment ? h('span', {}, `« ${t.comment} »`) : null,
        h('span', { class: 'inline-actions' },
          h('button', { class: 'btn small', type: 'button', onClick: () => ctx.go('tasting', { wineId, tastingId: t.id }) }, 'Modifier'),
          h('button', { class: 'btn small danger', type: 'button', onClick: async () => {
            if (!(await confirmDialog({ title: 'Supprimer cette note ?', message: 'Cette dégustation sera effacée.', confirm: 'Supprimer', danger: true }))) return;
            await guarded(errors, async () => { await ctx.update((d) => deleteTasting(d, t.id, ctx.now())); refresh(); });
          } }, 'Supprimer'))))),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', type: 'button', onClick: () => ctx.go('tasting', { wineId }) }, icon('star'), spirit ? 'Noter ce spiritueux' : 'Noter ce vin')));
  }

  return h('main', { class: 'screen' },
    topbar('Fiche du vin', { onBack: ctx.back, right: h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Modifier la fiche', onClick: startEdit }, icon('edit')) }),
    head, actions, errors,
    tabs([{ value: 'fiche', label: 'Fiche' }, { value: 'notes', label: 'Mes notes' }], tab, (t) => ctx.replace('fiche', { wineId, tab: t })),
    body, footer(),
    tab === 'fiche' && !editing ? h('div', { class: 'fiche-bar' }, h('button', { class: 'btn primary wide', type: 'button', onClick: () => ctx.go('tasting', { wineId }) }, icon('glass'), spirit ? 'J’ai dégusté ce spiritueux' : 'J’ai dégusté ce vin')) : null);
}

function data_size(data, lotId) {
  return data.lots.find((l) => l.id === lotId)?.size ?? 75;
}
