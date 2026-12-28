// Fiche du vin (C2) : informations, où sont les bouteilles, historique des entrées, dégustations, actions.
import { h } from './dom.js';
import { icon } from './icons.js';
import { topbar, section, pill, tabs, confirmDialog, guarded, ratingText, footer, emptyState } from './widgets.js';
import { wineStock, wineLocations, lotsOfWine, movementsOfWine, cancelMovement } from '../cellar.js';
import { drinkStatus, tastingsOfWine, averageRating, deleteTasting } from '../tasting.js';
import { typeLabel } from '../query.js';
import { categoryOf, vintageText } from '../wine.js';
import { formatDay, formatRating, casierLabel } from '../util.js';

const REASON = { bu: 'Bu', offert: 'Offert', vendu: 'Vendu', casse: 'Cassé', transfert: 'Transfert' };
const money = (n) => `${n.toFixed(2).replace('.', ',')} €`;

function entryLine(l) {
  const head = `${l.qty} × ${String(l.size).replace('.', ',')} cl · ${l.origin === 'offert' ? 'Offert' : 'Achat'}`;
  const bits = [];
  if (l.origin === 'achat') {
    if (l.price != null) bits.push(`${money(l.price)} l’unité`);
    if (l.place) bits.push(l.place);
    if (l.boughtOn) bits.push(`acheté le ${formatDay(l.boughtOn)}`);
  } else {
    if (l.offeredBy) bits.push(`Offert par ${l.offeredBy}`);
    bits.push(l.price != null ? `${money(l.price)} l’unité` : 'prix non renseigné');
  }
  return h('li', { class: 'entry' }, h('strong', {}, head), h('span', { class: 'muted' }, formatDay(l.date)), h('span', { class: 'row-sub' }, bits.join(' · ')));
}

/** Bloc blanc avec son titre à l'intérieur et, à droite, un texte court (stock, nombre d'entrées). */
function cardSection(title, aside, ...children) {
  return h('section', { class: 'card-block' },
    h('div', { class: 'card-head' }, h('h2', { class: 'block-title' }, title), aside ? h('span', { class: 'muted' }, aside) : null),
    ...children);
}

function infoRow(label, value) {
  return value ? h('div', { class: 'info' }, h('dt', {}, label), h('dd', {}, value)) : null;
}

export function ficheScreen(ctx, { wineId, tab = 'fiche' }) {
  const w = ctx.data.wines.find((x) => x.id === wineId);
  if (!w) return h('main', { class: 'screen' }, topbar('Fiche du vin', { onBack: ctx.back }), emptyState('Ce vin n’existe plus.'));
  const stock = wineStock(ctx.data, wineId);
  const spirit = categoryOf(w) === 'spiritueux';
  const status = spirit ? 'inconnu' : drinkStatus(w, ctx.year);
  const rating = averageRating(ctx.data, wineId);
  const errors = h('p', { class: 'error', role: 'alert' });
  const refresh = () => ctx.replace('fiche', { wineId, tab });

  const openPhoto = () => ctx.go('photo', { wineId });
  const photo = w.photo
    ? h('button', { class: 'fiche-thumb', type: 'button', 'aria-label': spirit ? 'Photo du spiritueux : modifier' : 'Photo du vin : modifier', onClick: openPhoto }, h('img', { src: w.photo, alt: `Photo de ${w.name}` }), h('span', { class: 'thumb-badge' }, icon('camera')))
    : h('button', { class: 'fiche-thumb empty', type: 'button', 'aria-label': 'Ajouter une photo', onClick: openPhoto }, icon('cave', 'thumb-bottle'), h('span', { class: 'thumb-badge' }, icon('camera')));

  const years = w.drinkFrom || w.drinkTo ? `${w.drinkFrom ?? '…'}–${w.drinkTo ?? '…'}` : '';
  const statusPill = pill(status);
  if (statusPill && years) statusPill.textContent += ` · ${years}`;
  const head = h('div', { class: 'fiche-head' }, photo,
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
      cardSection('Informations', null, h('dl', { class: 'infos' },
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
        h('ul', { class: 'plain' }, lots.map(entryLine)),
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
    topbar('Fiche du vin', { onBack: ctx.back, right: h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Modifier la fiche', onClick: () => ctx.go('editwine', { wineId }) }, icon('edit')) }),
    head, actions, errors,
    tabs([{ value: 'fiche', label: 'Fiche' }, { value: 'notes', label: 'Mes notes' }], tab, (t) => ctx.replace('fiche', { wineId, tab: t })),
    body, footer(),
    tab === 'fiche' ? h('div', { class: 'fiche-bar' }, h('button', { class: 'btn primary wide', type: 'button', onClick: () => ctx.go('tasting', { wineId }) }, icon('glass'), spirit ? 'J’ai dégusté ce spiritueux' : 'J’ai dégusté ce vin')) : null);
}

function data_size(data, lotId) {
  return data.lots.find((l) => l.id === lotId)?.size ?? 75;
}
