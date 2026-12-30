// Explorer : envies (D1), statistiques et carte (D2), profil de goût (D3), du plat au vin (D5). Le référentiel (D4) est dans referentiel-screen.js.
import { h } from './dom.js';
import { topbar, field, chipGroup, guarded, footer, section, confirmDialog, tabs, bar, pill, wineRow, emptyState } from './widgets.js';
import { addWish, deleteWish } from '../wishes.js';
import { totals, stockBy, stockByCave, regionTiles, foreignTiles, winesInRegion, unmappedBottles, tasteProfile, scopeCategory, heatLevel } from '../stats.js';
import { CATEGORY_TABS } from './cave.js';
import { suggestForDish } from '../plat.js';
import { DISHES } from '../data/referentiel.js';
import { emptyFilters, VINTAGE_BUCKETS, vintageFilter } from '../query.js';
import { formatRating } from '../util.js';

const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;
const dishLabel = (id) => DISHES.find((d) => d.id === id)?.label ?? id;

// ---------- D1 : envies ----------

export function wishesScreen(ctx) {
  const errors = h('p', { class: 'error', role: 'alert' });
  const name = h('input', { type: 'text', autocomplete: 'off', placeholder: 'Ex. un Chablis premier cru', id: 'w-name' });
  const comment = h('input', { type: 'text', autocomplete: 'off', placeholder: 'Pourquoi, où, pour quelle occasion', id: 'w-comment' });
  const redraw = () => ctx.replace('wishes');
  const rows = ctx.data.wishes.map((w) => h('li', { class: 'card stack' },
    h('div', {}, h('strong', {}, w.name), w.comment ? h('p', { class: 'muted' }, w.comment) : null),
    h('div', { class: 'inline-actions' },
      h('button', { class: 'btn small primary', type: 'button', onClick: () => ctx.go('addwine', { name: w.name, fromWish: w.id }) }, 'Je l’ai acheté : créer la fiche'),
      h('button', { class: 'btn small danger', type: 'button', 'aria-label': `Supprimer l’envie ${w.name}`, onClick: async () => {
        if (!(await confirmDialog({ title: 'Supprimer cette envie ?', message: w.name, confirm: 'Supprimer', danger: true }))) return;
        await guarded(errors, async () => { await ctx.update((d) => deleteWish(d, w.id, ctx.now())); redraw(); });
      } }, 'Supprimer'))));
  return h('main', { class: 'screen' }, topbar('Mes envies', { onBack: ctx.back }),
    section('Nouvelle envie',
      h('form', { class: 'stack', onSubmit: async (e) => {
        e.preventDefault();
        await guarded(errors, async () => { await ctx.update((d) => addWish(d, { name: name.value, comment: comment.value }, ctx.now())); redraw(); });
      } }, field('Nom', name), field('Commentaire', comment), h('button', { class: 'btn primary', type: 'submit' }, 'Ajouter'))),
    errors,
    rows.length ? h('ul', { class: 'plain cards' }, rows) : emptyState('Aucune envie pour l’instant.'),
    footer());
}

// ---------- D2 : statistiques et carte ----------

export function statsScreen(ctx) {
  const v = ctx.view.stats;
  const category = v.category ?? 'tous';
  const scoped = scopeCategory(ctx.data, category);
  const wines = scopeCategory(ctx.data, 'vin');
  const t = totals(scoped);
  const redraw = () => ctx.replace('stats');
  let body;
  if (v.tab === 'repartition') {
    const rows = v.by === 'cave' ? stockByCave(scoped) : stockBy(scoped, v.by);
    const max = Math.max(1, ...rows.map((r) => r.count));
    body = h('div', { class: 'stack' },
      chipGroup({ options: [{ value: 'type', label: 'Par type' }, { value: 'region', label: 'Par région' }, { value: 'cave', label: 'Par cave' }], value: v.by, label: 'Répartition', onChange: (b) => { v.by = b; redraw(); } }).element,
      rows.length ? h('ul', { class: 'plain bars' }, rows.map((r) => h('li', { class: 'bar-row' }, h('span', {}, r.label), bar((r.count / max) * 100), h('strong', {}, String(r.count))))) : emptyState('Aucune bouteille en cave.'),
      v.by === 'region' ? h('p', { class: 'field-hint' }, 'Un vin compte aussi dans les régions qui contiennent la sienne : le total des lignes peut dépasser le nombre de bouteilles.') : null,
      h('p', { class: 'field-hint' }, 'Répartition du stock uniquement. Aucune valeur d’achat n’est calculée ni affichée.'));
  } else if (category === 'spiritueux') {
    body = emptyState('La carte ne concerne que les vins.', 'Choisissez « Vins » ou « Tous » pour la voir. La répartition par région des spiritueux est dans l’onglet Répartition.');
  } else {
    const tiles = regionTiles(wines);
    // Le référentiel compte plus de 50 régions étrangères : seules celles qui ont des bouteilles ont une case.
    const abroad = foreignTiles(wines).filter((t) => t.bottles > 0);
    const other = unmappedBottles(wines);
    const selected = v.region ? winesInRegion(wines, v.region) : [];
    const hottest = Math.max(0, ...tiles.map((t) => t.bottles), ...abroad.map((t) => t.bottles));
    const tileButton = (tile, position = '') => h('button', {
      class: `region${position}${tile.bottles ? ` has heat-${heatLevel(tile.bottles, hottest)}` : ''}${v.region === tile.region ? ' on' : ''}`, type: 'button', 'aria-pressed': String(v.region === tile.region),
      'aria-label': `${tile.region} : ${plural(tile.bottles, 'bouteille')}`, onClick: () => { v.region = v.region === tile.region ? null : tile.region; redraw(); },
    }, h('span', { class: 'region-name' }, tile.region), h('strong', {}, String(tile.bottles)));
    body = h('div', { class: 'stack' },
      h('div', { class: 'map' }, tiles.map((tile) => tileButton(tile, ` col-${tile.col} row-${tile.row}`))),
      section('Hors de France', abroad.length ? h('div', { class: 'map-foreign' }, abroad.map((tile) => tileButton(tile))) : h('p', { class: 'muted' }, 'Aucune bouteille d’une région étrangère.')),
      other ? h('p', { class: 'muted' }, `${plural(other, 'bouteille')} hors de ces régions (autres régions ou pays).`) : null,
      v.region ? section(v.region, selected.length
        ? [h('div', { class: 'list' }, selected.map((i) => wineRow(i, { onOpen: (id) => ctx.go('fiche', { wineId: id }) }))),
          h('button', { class: 'btn', type: 'button', onClick: () => { ctx.view.cave.filters = { ...emptyFilters(), regions: [v.region] }; ctx.tab('cave'); } }, 'Voir dans Ma cave')]
        : h('p', { class: 'muted' }, 'Aucune bouteille dans cette région.')) : null);
  }
  return h('main', { class: 'screen' }, topbar('Stats et carte', { onBack: ctx.back }),
    tabs(CATEGORY_TABS, category, (c) => { v.category = c; v.region = null; redraw(); }),
    tabs([{ value: 'repartition', label: 'Répartition' }, { value: 'carte', label: 'Carte' }], v.tab, (tab) => { v.tab = tab; redraw(); }),
    h('div', { class: 'card totals' }, h('strong', { class: 'big' }, String(t.bottles)), h('span', {}, `${t.bottles > 1 ? 'bouteilles' : 'bouteille'} · ${category === 'spiritueux' ? `${t.wines} spiritueux` : category === 'tous' ? plural(t.wines, 'article') : plural(t.wines, 'vin')} · ${plural(t.caves, 'cave')}`)),
    body, footer());
}

// ---------- D3 : profil de goût ----------

const PROFILE_BY = [
  { value: 'grape', label: 'Cépage' }, { value: 'region', label: 'Région' }, { value: 'appellation', label: 'Appellation' },
  { value: 'type', label: 'Type' }, { value: 'vintage', label: 'Millésime' }, { value: 'producer', label: 'Producteur' },
];
const NEVER_TITLE = { grape: 'Cépages jamais notés', region: 'Régions jamais notées', appellation: 'Appellations jamais notées', type: 'Types jamais notés', vintage: 'Millésimes jamais notés', producer: 'Producteurs jamais notés' };

function filtersForGroup(by, label) {
  const f = emptyFilters();
  if (by === 'grape') f.grapes = [label];
  else if (by === 'region') f.regions = [label];
  else if (by === 'appellation') f.appellations = [label];
  else if (by === 'type') f.types = [label.toLowerCase()];
  else if (by === 'vintage') f.vintage = vintageFilter(VINTAGE_BUCKETS.find((b) => b.label === label).id);
  else f.q = label;
  return f;
}

export function profileScreen(ctx) {
  const v = ctx.view.profile;
  const category = v.category ?? 'tous';
  const kinds = category === 'spiritueux' ? PROFILE_BY.filter((o) => o.value !== 'grape') : PROFILE_BY;
  if (!kinds.some((o) => o.value === v.by)) v.by = 'type';
  const p = tasteProfile(scopeCategory(ctx.data, category), v.by);
  const rows = p.rows.slice().sort((a, b) => (v.sort === 'count' ? b.count - a.count || b.avg - a.avg : b.avg - a.avg || b.count - a.count));
  const toCave = (label) => { ctx.view.cave.filters = { ...filtersForGroup(v.by, label), category }; ctx.tab('cave'); };
  return h('main', { class: 'screen' }, topbar('Mes goûts', { onBack: ctx.back }),
    h('p', { class: 'lead' }, 'Moyenne de vos notes, y compris les vins dégustés hors cave.'),
    tabs(CATEGORY_TABS, category, (c) => { v.category = c; ctx.replace('profile'); }),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Regrouper par'),
      chipGroup({ options: kinds, value: v.by, label: 'Regrouper par', onChange: (b) => { v.by = b; ctx.replace('profile'); } }).element),
    tabs([{ value: 'avg', label: 'Meilleure moyenne' }, { value: 'count', label: 'Plus de vins' }], v.sort, (s) => { v.sort = s; ctx.replace('profile'); }),
    rows.length
      ? h('ul', { class: 'plain bars' }, rows.map((r) => h('li', {}, h('button', { class: 'bar-row link-row', type: 'button', onClick: () => toCave(r.label) },
        h('span', {}, r.label), bar((r.avg / 5) * 100), h('strong', {}, formatRating(Math.round(r.avg * 10) / 10)), h('span', { class: 'muted' }, plural(r.count, 'vin'))))))
      : emptyState('Aucune note pour l’instant.', 'Notez un vin pour construire votre profil.'),
    section(NEVER_TITLE[v.by], p.never.length
      ? h('div', { class: 'chips' }, p.never.map((g) => (v.by === 'grape'
        ? h('button', { class: 'chip', type: 'button', onClick: () => { ctx.view.ref = { kind: 'grapes', name: g, sub: null, edit: false, q: '' }; ctx.go('referentiel'); } }, g)
        : h('span', { class: 'chip static' }, g))))
      : h('p', { class: 'muted' }, v.by === 'vintage' ? 'Tous les groupes ont au moins un vin noté.' : 'Tout ce que vous avez en cave a déjà été noté.')),
    footer());
}

// ---------- D5 : du plat au vin ----------

export function dishScreen(ctx) {
  const v = ctx.view.dish;
  const found = v.dish ? suggestForDish(ctx.data, v.dish, ctx.year) : [];
  return h('main', { class: 'screen' }, topbar('Du plat au vin', { onBack: ctx.back }),
    h('p', { class: 'lead' }, 'Qu’est-ce qu’on mange ?'),
    chipGroup({ options: DISHES.map((d) => ({ value: d.id, label: d.label })), value: v.dish, label: 'Plat', onChange: (d) => { v.dish = d; ctx.replace('dish'); } }).element,
    v.dish ? h('p', { class: 'muted', role: 'status' }, `${plural(found.length, 'vin')} en stock`) : null,
    found.length ? h('ul', { class: 'plain cards' }, found.map((s) => h('li', {}, h('button', { class: 'row', type: 'button', onClick: () => ctx.go('fiche', { wineId: s.item.wine.id }) },
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, s.item.wine.name), h('span', { class: 'row-sub' }, [s.item.wine.appellation, s.item.wine.vintage].filter(Boolean).join(' · ')),
        h('span', { class: 'row-sub' }, s.why), pill(s.item.status)),
      h('strong', {}, `× ${s.item.stock}`))))) : (v.dish ? emptyState('Aucun vin en stock ne convient.', 'Les accords viennent du référentiel : vous pouvez les corriger.') : null),
    h('p', { class: 'field-hint' }, 'Accords tirés du référentiel (corrigeable). Seuls les vins en stock sont proposés, ceux à boire en premier.'),
    footer());
}
