// Nouvelle notation : choisir (A1), dégustation (A2), hors cave (A3), confirmation (A4/A5), liste des notations (N1).
import { h, fill, busy } from './dom.js';
import { icon } from './icons.js';
import { topbar, field, chipGroup, guarded, footer, wineRow, wineSub, emptyState, ratingInput, ratingText, section, tabs } from './widgets.js';
import { wineFields, errorList } from './wine-form.js';
import { addTasting, updateTasting, tastingsOfWine } from '../tasting.js';
import { addWine, newWine } from '../wine.js';
import { removeBottles, wineLocations, wineStock } from '../cellar.js';
import { suggestionLists } from '../referentiel.js';
import { buildItems, fold, facetValues, sortItems } from '../query.js';
import { localDay, formatDay, casierLabel } from '../util.js';

const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** A1 : d'où vient ce que vous avez dégusté ? De ma cave (on cherche la fiche) ou hors cave (nouvelle fiche). */
export function tasteScreen(ctx) {
  const items = sortItems(buildItems(ctx.data, ctx.year), { key: 'name', dir: 'asc' });
  const open = (id) => ctx.go('tasting', { wineId: id });
  const q = h('input', { type: 'search', placeholder: 'Nom, appellation ou producteur', 'aria-label': 'Chercher la fiche dans ma cave', autocomplete: 'off' });
  const list = h('div', {});
  const search = h('div', { class: 'stack' },
    h('label', { class: 'searchbox' }, icon('search'), q), list);
  function draw() {
    const words = fold(q.value).split(/\s+/).filter(Boolean);
    // Aucun vin tant que rien n'est tapé : la liste complète ne sert pas à trouver une fiche.
    if (!words.length) { fill(list, h('p', { class: 'muted' }, 'Tapez le nom, l’appellation ou le producteur.')); return; }
    const match = items.filter((i) => words.every((w) => i.text.includes(w)));
    const inCave = match.filter((i) => i.stock > 0);
    const others = match.filter((i) => i.stock <= 0);
    fill(list,
      inCave.length ? section('Dans ma cave', h('div', { class: 'list' }, inCave.slice(0, 40).map((i) => wineRow(i, { onOpen: open })))) : h('p', { class: 'muted' }, 'Aucun produit de votre cave ne correspond.'),
      others.length ? section('Déjà noté hors cave', h('div', { class: 'list' }, others.slice(0, 20).map((i) => wineRow(i, { onOpen: open })))) : null);
  }
  q.addEventListener('input', draw);
  draw();

  const choices = h('div', { class: 'choice-grid' },
    h('button', { class: 'choice', type: 'button', onClick: () => showSearch() }, icon('cave'), h('strong', {}, 'De ma cave'), h('span', { class: 'muted' }, 'Chercher la fiche dans ma cave')),
    h('button', { class: 'choice', type: 'button', onClick: () => ctx.go('tasting-off') }, icon('glass'), h('strong', {}, 'Hors cave'), h('span', { class: 'muted' }, 'Restaurant, repas chez des amis… sans entrée en cave')));
  const slot = h('div', {});
  function showSearch() {
    fill(slot, search);
    choices.classList.add('chosen');
    choices.firstElementChild.classList.add('on');
    choices.firstElementChild.setAttribute('aria-pressed', 'true');
    q.focus();
  }
  return h('main', { class: 'screen' }, topbar('Nouvelle notation', { onBack: ctx.back }),
    h('p', { class: 'lead' }, 'Qu’avez-vous dégusté ?'),
    choices, slot, footer());
}

/** A2 (et modification d'une note) : date, note, commentaire, sortie facultative d'une bouteille. */
export function tastingScreen(ctx, { wineId, tastingId = null }) {
  const w = ctx.data.wines.find((x) => x.id === wineId);
  const existing = tastingId ? ctx.data.tastings.find((t) => t.id === tastingId) : null;
  const stock = wineStock(ctx.data, wineId);
  const locations = wineLocations(ctx.data, wineId);
  const date = h('input', { type: 'date', value: existing?.date ?? localDay(new Date(ctx.now())), required: true });
  const rating = ratingInput(existing?.rating ?? 4);
  const comment = h('textarea', { rows: '4', placeholder: 'Nez, bouche, finale, avec quoi vous l’avez bu…', 'aria-label': 'Commentaire' }, existing?.comment ?? '');
  const errors = h('p', { class: 'error', role: 'alert' });
  const out = h('input', { type: 'checkbox', id: 'out', checked: false });
  const where = locations.length > 1 ? chipGroup({ options: locations.map((l) => ({ value: l.placementId, label: [l.caveName, casierLabel(l.casier, l.rangee), `× ${l.qty}`].filter(Boolean).join(' · ') })), value: locations[0].placementId, label: 'Emplacement de la bouteille' }) : null;
  const outText = h('span', {});
  const showOut = () => { outText.textContent = `Sortir une bouteille de ma cave${out.checked ? ` (il en restera ${stock - 1})` : ''}`; };
  out.addEventListener('change', showOut);
  showOut();
  const submit = h('button', { class: 'btn primary', type: 'submit' }, existing ? 'Enregistrer les changements' : 'Enregistrer la dégustation');
  return h('main', { class: 'screen' }, topbar(existing ? 'Modifier la note' : 'Dégustation', { onBack: ctx.back }),
    h('div', { class: 'wine-head' }, h('h2', { class: 'fiche-name' }, w.name), h('p', { class: 'muted' }, [wineSub(w), w.type].join(' · ')),
      h('p', { class: 'muted' }, stock > 0 ? [`${stock} en stock`, ...(locations.length === 1 ? [locations[0].caveName, casierLabel(locations[0].casier, locations[0].rangee)] : locations.length > 1 ? [`${locations.length} emplacements`] : [])].filter(Boolean).join(' · ') : 'Hors cave')),
    h('form', { class: 'stack', onSubmit: async (e) => {
      e.preventDefault();
      await busy(submit, 'Enregistrement…', () => guarded(errors, async () => {
        if (existing) {
          await ctx.update((d) => updateTasting(d, existing.id, { date: date.value, rating: rating.get(), comment: comment.value }, ctx.now()));
          ctx.back();
          return;
        }
        const removed = out.checked && stock > 0;
        await ctx.update((d) => {
          let next = addTasting(d, { wineId, date: date.value, rating: rating.get(), comment: comment.value }, ctx.now());
          if (removed) next = removeBottles(next, { placementId: where ? where.get() : locations[0].placementId, qty: 1, reason: 'bu', date: date.value }, ctx.now());
          return next;
        });
        ctx.reset('tasted', { wineId, tastingId: ctx.data.tastings.at(-1).id, removed });
      }));
    } },
    field('Date de la dégustation', date),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Note sur 5'), rating.element),
    field('Commentaire', comment),
    !existing && stock > 0 ? h('div', { class: 'stack' }, h('label', { class: 'check' }, out, outText), where ? h('div', { class: 'field' }, where.element) : null) : null,
    errors, submit),
    footer());
}

/** A3 : vin dégusté hors cave, avec autant d'informations qu'une fiche de la cave. */
export function offCellarScreen(ctx) {
  const fields = wineFields({ wine: null, known: suggestionLists(ctx.data).grapes, ...suggestionLists(ctx.data) });
  const date = h('input', { type: 'date', value: localDay(new Date(ctx.now())), required: true });
  const rating = ratingInput(4);
  const comment = h('textarea', { rows: '4', placeholder: 'Nez, bouche, finale, où vous l’avez bu…', 'aria-label': 'Commentaire' });
  const errors = h('ul', { class: 'error', role: 'alert' });
  const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Enregistrer la dégustation');
  return h('main', { class: 'screen' }, topbar('Dégusté hors cave', { onBack: ctx.back }),
    h('p', { class: 'lead' }, 'La note est gardée sans entrée en cave : le stock ne change pas.'),
    h('form', { class: 'stack', onSubmit: async (e) => {
      e.preventDefault();
      errors.replaceChildren();
      await busy(submit, 'Enregistrement…', async () => {
        try {
          const wine = newWine(fields.read());
          await ctx.update((d) => addTasting(addWine(d, wine, ctx.now()), { wineId: wine.id, date: date.value, rating: rating.get(), comment: comment.value }, ctx.now()));
          ctx.reset('tasted', { wineId: wine.id, tastingId: ctx.data.tastings.at(-1).id, removed: false });
        } catch (err) { errors.replaceChildren(...errorList(err)); }
      });
    } },
    section('Le produit', fields.element),
    section('Ma dégustation', field('Date de la dégustation', date),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Note sur 5'), rating.element), field('Commentaire', comment)),
    errors, submit),
    footer());
}

/** A4 / A5 : confirmation. */
export function tastedScreen(ctx, { wineId, tastingId, removed }) {
  const w = ctx.data.wines.find((x) => x.id === wineId);
  const t = ctx.data.tastings.find((x) => x.id === tastingId);
  const stock = wineStock(ctx.data, wineId);
  const locations = wineLocations(ctx.data, wineId);
  const stockLine = removed
    ? `Stock mis à jour : ${plural(stock, 'bouteille')}${locations.length ? ` (${locations.map((l) => `${l.caveName} · ${l.casier}`).join(', ')})` : ''}.`
    : stock > 0 ? `Le stock n’a pas changé : ${plural(stock, 'bouteille')}.` : 'Ce produit n’est pas dans votre cave : seule votre note est gardée.';
  return h('main', { class: 'screen' }, topbar('Dégustation enregistrée'),
    h('div', { class: 'done' }, h('div', { class: 'popup-icon ok' }, icon('check')),
      h('h2', { class: 'fiche-name' }, w.name), h('p', { class: 'muted' }, [wineSub(w), w.type].join(' · ')),
      h('p', { class: 'big-rating' }, ratingText(t.rating)), h('p', { class: 'muted' }, `Dégusté le ${formatDay(t.date)}`),
      h('p', {}, stockLine)),
    h('div', { class: 'actions' },
      h('button', { class: 'btn primary', type: 'button', onClick: () => ctx.reset('fiche', { wineId, tab: 'notes' }) }, 'Voir la fiche'),
      h('button', { class: 'btn link', type: 'button', onClick: () => ctx.tab('home') }, 'Terminer')),
    footer());
}

/** N1 : mes notations, de la plus récente à la plus ancienne. */
export function notationsScreen(ctx) {
  const filter = ctx.view.notations;
  const all = ctx.data.tastings.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const inCave = (t) => wineStock(ctx.data, t.wineId) > 0;
  const shown = all.filter((t) => filter.kind === 'all' || (filter.kind === 'cave' ? inCave(t) : !inCave(t)));
  const rows = shown.map((t) => {
    const w = ctx.data.wines.find((x) => x.id === t.wineId);
    return h('button', { class: 'row', type: 'button', onClick: () => ctx.go('fiche', { wineId: w.id, tab: 'notes' }) },
      h('span', { class: 'row-main' },
        h('span', { class: 'row-sub' }, formatDay(t.date)), h('span', { class: 'row-title' }, w.name), h('span', { class: 'row-sub' }, wineSub(w)),
        t.comment ? h('span', { class: 'excerpt' }, `« ${t.comment} »`) : null),
      h('span', { class: 'row-side' }, h('strong', {}, `★ ${String(t.rating).replace('.', ',')}`), inCave(t) ? null : h('span', { class: 'tag' }, 'Hors cave')));
  });
  return h('main', { class: 'screen with-tabs' },
    topbar('Mes notations', { right: h('button', { class: 'btn small primary', type: 'button', onClick: () => ctx.go('taste') }, 'Noter') }),
    tabs([{ value: 'all', label: 'Toutes' }, { value: 'cave', label: 'Dans ma cave' }, { value: 'off', label: 'Hors cave' }], filter.kind, (k) => { filter.kind = k; ctx.replace('notations'); }),
    h('p', { class: 'muted', role: 'status' }, `${plural(shown.length, 'notation')}`),
    rows.length ? h('div', { class: 'list' }, rows) : emptyState('Aucune notation.', 'Notez un vin ou un spiritueux après l’avoir dégusté.'));
}
