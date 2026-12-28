// Ajouter un vin à la cave : recherche de doublon (B1), fiche, entrée (B3/C6), rangement (B4), confirmation (B5).
import { h, fill } from './dom.js';
import { icon } from './icons.js';
import { topbar, field, chipGroup, stepper, guarded, footer, wineRow, emptyState, section, parseDecimal, confirmDialog } from './widgets.js';
import { wineFormScreen } from './wine-form.js';
import { addEntry, casiersOfCave, casierContents, wineStock, deleteWine, wineDeletionImpact, lastCurrency } from '../cellar.js';
import { addWine, updateWine, newWine, categoryOf, vintageText } from '../wine.js';
import { deleteWish } from '../wishes.js';
import { suggestionLists } from '../referentiel.js';
import { buildItems, fold, facetValues } from '../query.js';
import { localDay, formatDay, formatMoney, CURRENCIES } from '../util.js';

function steps(active) {
  return h('ol', { class: 'steps', 'aria-label': 'Étapes' }, ['Fiche', 'Entrée', 'Rangement'].map((label, i) =>
    h('li', { class: i + 1 === active ? 'on' : '', 'aria-current': i + 1 === active ? 'step' : false }, `${i + 1} · ${label}`)));
}

/** B1 : chercher le vin avant de créer une fiche, pour éviter les doublons. */
export function addWineScreen(ctx, { name = '', fromWish = null } = {}) {
  const items = buildItems(ctx.data, ctx.year);
  const q = h('input', { type: 'search', value: name, placeholder: 'Nom, appellation ou producteur', 'aria-label': 'Nom, appellation ou producteur', autocomplete: 'off', 'data-autofocus': true });
  const results = h('div', {});
  const create = h('button', { class: 'btn primary', type: 'button', onClick: () => ctx.go('newwine', { name: q.value.trim(), fromWish }) }, 'Créer une nouvelle fiche');
  function draw() {
    const words = fold(q.value).split(/\s+/).filter(Boolean);
    const found = words.length ? items.filter((i) => words.every((w) => i.text.includes(w))) : [];
    fill(results, 
      !words.length ? h('p', { class: 'muted' }, 'Si le vin existe déjà, il apparaît ici. Il suffit alors d’y ajouter une entrée : la fiche reste unique, avec ses notes.')
        : found.length ? h('div', {}, h('p', { class: 'muted' }, 'Déjà en cave ? Touchez le vin pour y ajouter une entrée.'),
          h('div', { class: 'list' }, found.slice(0, 20).map((i) => wineRow(i, { onOpen: (id) => ctx.go('entry', { wineId: id }) }))))
          : h('div', { class: 'callout' }, h('strong', {}, `Aucun vin trouvé pour « ${q.value.trim()} »`), h('p', { class: 'muted' }, 'Pas de doublon : vous pouvez créer la fiche.')));
  }
  q.addEventListener('input', draw);
  draw();
  return h('main', { class: 'screen' }, topbar('Ajouter un vin', { onBack: ctx.back }), steps(1),
    h('label', { class: 'searchbox' }, icon('search'), q), results,
    h('div', { class: 'actions' }, create), footer());
}

export function newWineScreen(ctx, { name = '', fromWish = null }) {
  return wineFormScreen({
    wine: name ? { name } : null,
    known: suggestionLists(ctx.data).grapes, ...suggestionLists(ctx.data),
    title: 'Nouvelle fiche', saveLabel: 'Continuer : l’entrée',
    onCancel: ctx.back,
    onSave: async (fields) => {
      const wine = newWine(fields);
      await ctx.update((d) => {
        const withWine = addWine(d, wine, ctx.now());
        return fromWish ? deleteWish(withWine, fromWish, ctx.now()) : withWine;
      });
      ctx.replace('entry', { wineId: wine.id });
    },
  });
}

const count = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

export function editWineScreen(ctx, { wineId }) {
  const wine = ctx.data.wines.find((w) => w.id === wineId);
  const errors = h('p', { class: 'error', role: 'alert' });
  const remove = async () => {
    const i = wineDeletionImpact(ctx.data, wineId);
    const lost = [i.bottles ? `${count(i.bottles, 'bouteille')} en stock` : null, i.tastings ? count(i.tastings, 'note') : null,
      i.entries || i.movements ? 'l’historique des entrées et des sorties' : null].filter(Boolean);
    const message = `« ${wine.name} » sera effacé${lost.length ? ` avec : ${lost.join(', ')}` : ''}. Cette action est définitive : seule une sauvegarde permet de le retrouver.`;
    if (!(await confirmDialog({ title: 'Supprimer cette fiche ?', message, confirm: 'Supprimer la fiche', danger: true }))) return;
    await guarded(errors, async () => { await ctx.update((d) => deleteWine(d, wineId, ctx.now())); ctx.tab('cave'); });
  };
  return wineFormScreen({
    wine, known: suggestionLists(ctx.data).grapes, ...suggestionLists(ctx.data),
    onCancel: ctx.back,
    onSave: async (fields) => { await ctx.update((d) => updateWine(d, wineId, fields, ctx.now())); ctx.back(); },
    extra: h('section', { class: 'danger-zone stack' }, errors,
      h('button', { class: 'btn danger', type: 'button', onClick: remove }, 'Supprimer cette fiche')),
  });
}

const SIZES = [{ value: '20', label: '20 cl' }, { value: '37.5', label: '37,5 cl' }, { value: '50', label: '50 cl' }, { value: '70', label: '70 cl' }, { value: '75', label: '75 cl' }, { value: '100', label: '100 cl' }, { value: '150', label: '150 cl' }, { value: 'autre', label: 'Autre' }];

/** B3 / C6 : quantité, contenance, origine. */
export function entryScreen(ctx, { wineId, draft: given }) {
  const kept = ctx.session.entryDraft && ctx.session.entryDraft.wineId === wineId ? ctx.session.entryDraft.draft : {};
  const draft = given ?? kept;
  const w = ctx.data.wines.find((x) => x.id === wineId);
  const errors = h('p', { class: 'error', role: 'alert' });
  const qty = stepper({ value: draft.qty ?? 1, min: 1, max: 999, label: 'la quantité' });
  const preset = SIZES.some((s) => s.value === String(draft.size)) ? String(draft.size) : (draft.size ? 'autre' : categoryOf(w) === 'spiritueux' ? '70' : '75');
  const customBox = h('div', { class: 'field' });
  const custom = h('input', { type: 'text', inputmode: 'decimal', id: 'e-size', value: draft.size && preset === 'autre' ? String(draft.size).replace('.', ',') : '', autocomplete: 'off' });
  const size = chipGroup({ options: SIZES, value: preset, label: 'Contenance', onChange: () => drawSize() });
  function drawSize() {
    fill(customBox, ...(size.get() === 'autre' ? [field('Contenance en cl', custom, 'Saisie libre, par exemple 50 ou 62,5.')] : []));
  }
  drawSize();
  const date = h('input', { type: 'date', value: draft.date ?? localDay(new Date(ctx.now())), required: true });
  const origin = chipGroup({ options: [{ value: 'achat', label: 'Achat' }, { value: 'offert', label: 'Offert' }], value: draft.origin ?? 'achat', label: 'Origine', onChange: () => drawOrigin() });
  const price = h('input', { type: 'text', inputmode: 'decimal', value: draft.price != null ? String(draft.price).replace('.', ',') : '', autocomplete: 'off' });
  const currency = h('select', { id: 'e-currency', 'aria-label': 'Devise du prix', class: 'currency-select' },
    CURRENCIES.map((c) => h('option', { value: c.code }, c.label)));
  currency.value = draft.currency ?? lastCurrency(ctx.data);
  const priceRow = h('div', { class: 'price-row' }, price, currency);
  const place = h('input', { type: 'text', value: draft.place ?? '', autocomplete: 'off' });
  const boughtOn = h('input', { type: 'date', value: draft.boughtOn ?? '' });
  const offeredBy = h('input', { type: 'text', value: draft.offeredBy ?? '', autocomplete: 'off' });
  const originBox = h('div', { class: 'stack' });
  function drawOrigin() {
    fill(originBox, ...(origin.get() === 'achat'
      ? [field('Prix unitaire', priceRow, 'Choisissez la devise : elle est retenue pour la prochaine fois.'), field('Lieu d’achat', place), field('Date d’achat', boughtOn)]
      : [field('Offert par', offeredBy), field('Prix unitaire (facultatif)', priceRow, 'Ces informations ne sont jamais exportées pour l’IA.')]));
  }
  drawOrigin();

  const next = h('button', { class: 'btn primary', type: 'submit' }, 'Continuer');
  return h('main', { class: 'screen' }, topbar('Nouvelle entrée', { onBack: ctx.back }), steps(2),
    h('div', { class: 'wine-head' }, h('h2', { class: 'fiche-name' }, w.name), h('p', { class: 'muted' }, [w.appellation, vintageText(w), w.type].filter(Boolean).join(' · '))),
    h('form', { class: 'stack', onSubmit: (e) => {
      e.preventDefault();
      errors.textContent = '';
      const sizeCl = size.get() === 'autre' ? parseDecimal(custom.value) : Number(size.get());
      const priceNum = parseDecimal(price.value);
      if (!(sizeCl > 0)) { errors.textContent = 'Indiquez une contenance en cl (par exemple 75).'; return; }
      if (priceNum !== null && !(priceNum >= 0)) { errors.textContent = 'Le prix doit être un nombre, par exemple 18,50.'; return; }
      const next = {
        qty: qty.get(), size: sizeCl, date: date.value, origin: origin.get(), price: priceNum, currency: currency.value,
        place: origin.get() === 'achat' ? place.value : '', boughtOn: origin.get() === 'achat' ? boughtOn.value : '',
        offeredBy: origin.get() === 'offert' ? offeredBy.value : '',
      };
      ctx.session.entryDraft = { wineId, draft: next };
      ctx.go('placement', { wineId, draft: next });
    } },
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Quantité'), qty.element, h('span', { class: 'field-hint' }, 'bouteilles')),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Centilisation'), size.element), customBox,
    field('Date d’entrée', date),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Origine'), origin.element), originBox,
    errors, next),
    footer());
}

/** B4 : rangement, avec répartition possible sur plusieurs casiers. */
export function placementScreen(ctx, { wineId, draft }) {
  const w = ctx.data.wines.find((x) => x.id === wineId);
  const total = draft.qty;
  const MAX_LINES = 6;
  const lastCave = ctx.session.lastCaveId && ctx.data.caves.some((c) => c.id === ctx.session.lastCaveId) ? ctx.session.lastCaveId : ctx.data.caves[0].id;
  let lines = [{ caveId: lastCave, casier: '', rangee: '', qty: total }];
  const box = h('div', { class: 'stack' });
  const status = h('p', { class: 'placed', role: 'status' });
  const errors = h('p', { class: 'error', role: 'alert' });
  const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Enregistrer l’entrée');
  const addLine = h('button', { class: 'btn', type: 'button', onClick: () => {
    const left = total - lines.reduce((n, l) => n + l.qty, 0);
    if (left > 0) {
      lines.push({ caveId: lines.at(-1).caveId, casier: '', rangee: '', qty: left });
    } else {
      const biggest = lines.reduce((a, b) => (b.qty > a.qty ? b : a));
      biggest.qty -= 1;
      lines.push({ caveId: biggest.caveId, casier: '', rangee: '', qty: 1 });
    }
    draw();
  } }, 'Répartir sur plusieurs casiers');

  function refreshStatus() {
    const placed = lines.reduce((n, l) => n + l.qty, 0);
    const left = total - placed;
    status.textContent = left === 0 ? `${placed} sur ${total} placées` : `${placed} sur ${total} placées : ${left > 0 ? (left === 1 ? 'placez la dernière bouteille' : `placez encore ${left}`) : `retirez ${-left}`}`;
    status.className = `placed${left === 0 ? ' ok' : ''}`;
    submit.disabled = left !== 0 || lines.some((l) => !l.casier.trim() || l.qty < 1);
    addLine.disabled = lines.length >= Math.min(MAX_LINES, total) || (left <= 0 && lines.every((l) => l.qty < 2));
  }

  function draw() {
    fill(box, ...lines.map((line, i) => {
      const listId = `p-casiers-${i}`;
      const casier = h('input', { type: 'text', id: `p-casier-${i}`, value: line.casier, autocomplete: 'off', list: listId, required: true, placeholder: 'Ex. B2' });
      const datalist = h('datalist', { id: listId });
      const contents = h('p', { class: 'field-hint', role: 'status' });
      const showContents = () => {
        datalist.replaceChildren(...casiersOfCave(ctx.data, line.caveId).map((c) => h('option', { value: c })));
        const list = line.casier.trim() ? casierContents(ctx.data, line.caveId, line.casier) : [];
        contents.textContent = list.length ? `Déjà dans ce casier : ${list.map((x) => `${x.qty} × ${x.wine.name}`).join(', ')}.` : (line.casier.trim() ? 'Casier vide ou nouveau.' : '');
      };
      casier.addEventListener('input', () => { line.casier = casier.value; showContents(); refreshStatus(); });
      const rangee = h('input', { type: 'text', id: `p-rangee-${i}`, value: line.rangee, autocomplete: 'off', placeholder: 'Facultative' });
      rangee.addEventListener('input', () => { line.rangee = rangee.value; });
      const lineQty = stepper({ value: line.qty, min: 1, max: total, label: `la quantité du casier ${i + 1}`, onChange: (n) => { line.qty = n; refreshStatus(); } });
      const caves = ctx.data.caves.length > 1
        ? chipGroup({ options: ctx.data.caves.map((c) => ({ value: c.id, label: c.name })), value: line.caveId, label: 'Cave', onChange: (v) => { line.caveId = v; showContents(); } }).element : null;
      showContents();
      return h('fieldset', { class: 'card stack' }, h('legend', { class: 'field-label' }, lines.length > 1 ? `Casier ${i + 1}` : 'Où ranger les bouteilles ?'),
        caves, field('Casier', casier), datalist, contents, field('Rangée', rangee),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Bouteilles'), lineQty.element),
        lines.length > 1 ? h('button', { class: 'btn small', type: 'button', onClick: () => { lines[0 === i ? 1 : 0].qty += line.qty; lines = lines.filter((_, j) => j !== i); draw(); } }, 'Retirer ce casier') : null);
    }));
    refreshStatus();
  }
  draw();

  return h('main', { class: 'screen' }, topbar('Rangement', { onBack: ctx.back }), steps(3),
    h('div', { class: 'wine-head' }, h('h2', { class: 'fiche-name' }, w.name), h('p', { class: 'muted' }, `${total} bouteille${total > 1 ? 's' : ''} de ${String(draft.size).replace('.', ',')} cl à ranger`)),
    h('form', { class: 'stack', onSubmit: async (e) => {
      e.preventDefault();
      await guarded(errors, async () => {
        await ctx.update((d) => addEntry(d, { wineId, ...draft, placements: lines.map((l) => ({ caveId: l.caveId, casier: l.casier, rangee: l.rangee, qty: l.qty })) }, ctx.now()));
        ctx.session.lastCaveId = lines[0].caveId;
        ctx.session.entryDraft = null;
        ctx.reset('added', { wineId, lotId: ctx.data.lots.at(-1).id });
      });
    } }, box, status, addLine, errors, submit),
    footer());
}

/** B5 : confirmation. */
export function addedScreen(ctx, { wineId, lotId }) {
  const w = ctx.data.wines.find((x) => x.id === wineId);
  const lot = ctx.data.lots.find((l) => l.id === lotId);
  const places = ctx.data.placements.filter((p) => p.lotId === lotId);
  const caveName = (id) => ctx.data.caves.find((c) => c.id === id)?.name ?? '';
  return h('main', { class: 'screen' },
    topbar('Vin ajouté à la cave'),
    h('div', { class: 'done' }, h('div', { class: 'popup-icon ok' }, icon('check')),
      h('h2', { class: 'fiche-name' }, w.name),
      h('p', { class: 'muted' }, [w.appellation, vintageText(w), w.type, w.producer.name].filter(Boolean).join(' · '))),
    section('Entrée', h('p', {}, `+ ${lot.qty} bouteille${lot.qty > 1 ? 's' : ''} · ${String(lot.size).replace('.', ',')} cl`)),
    section('Rangement', h('ul', { class: 'plain' }, places.map((p) => h('li', {}, `${caveName(p.caveId)} · ${p.casier}${p.rangee ? ` · rangée ${p.rangee}` : ''} · ${p.qty}`)))),
    section(lot.origin === 'offert' ? 'Offert' : 'Achat',
      h('p', {}, lot.origin === 'offert'
        ? [lot.offeredBy ? `Offert par ${lot.offeredBy}` : 'Offert', lot.price != null ? `${formatMoney(lot.price, lot.currency)} l’unité` : null].filter(Boolean).join(' · ')
        : [lot.price != null ? `${formatMoney(lot.price, lot.currency)} l’unité` : 'Prix non renseigné', formatDay(lot.boughtOn || lot.date)].join(' · '))),
    section('Stock total', h('p', {}, `${wineStock(ctx.data, wineId)} bouteille${wineStock(ctx.data, wineId) > 1 ? 's' : ''}`)),
    h('div', { class: 'actions' },
      h('button', { class: 'btn primary', type: 'button', onClick: () => ctx.reset('addwine') }, 'Ajouter un autre vin'),
      h('button', { class: 'btn', type: 'button', onClick: () => ctx.reset('fiche', { wineId }) }, 'Voir la fiche'),
      h('button', { class: 'btn link', type: 'button', onClick: () => ctx.tab('home') }, 'Terminer')),
    footer());
}
