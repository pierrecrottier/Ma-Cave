// Explorer : envies (D1), statistiques et carte (D2), profil de goût (D3), du plat au vin (D5). Le référentiel (D4) est dans referentiel-screen.js.
import { h } from './dom.js';
import { topbar, field, chipGroup, guarded, footer, section, confirmDialog, tabs, bar, pill, wineRow, emptyState } from './widgets.js';
import { icon } from './icons.js';
import { addWish, deleteWish } from '../wishes.js';
import { totals, stockBy, stockByCave, regionTiles, mapTiles, winesAt, MAP_NONE, tasteProfile, scopeCategory, heatLevel } from '../stats.js';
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

/** Carte par niveaux. path : l'endroit affiché ([] = monde) ; chaque zoom est un écran de plus, donc « Retour » dézoome. */
function mapView(ctx, wines, path) {
  const level = path.length;
  const zoom = (name) => ctx.go('stats', { path: [...path, name] });
  const labelAt = (i) => path[i] || MAP_NONE[i];
  const here = winesAt(wines, path);
  const tiles = level < 3 ? mapTiles(wines, path) : [];
  const grid = level === 1 && path[0] === 'France' ? regionTiles(wines) : [];
  const onGrid = new Set(grid.map((t) => t.name));
  const rest = tiles.filter((t) => !onGrid.has(t.name));
  const hottest = Math.max(0, ...tiles.map((t) => t.bottles));
  const tile = (t, extra = '') => h('button', {
    class: `region${extra}${t.bottles ? ` has heat-${heatLevel(t.bottles, hottest)}` : ''}`, type: 'button', disabled: !t.bottles,
    'aria-label': `${t.label} : ${plural(t.bottles, 'bouteille')}`, onClick: () => zoom(t.name),
  }, h('span', { class: 'region-name' }, t.label), h('strong', {}, String(t.bottles)));
  const tileGrid = (list) => h('div', { class: 'map-tiles' }, list.map((t) => tile(t)));

  const crumbs = level ? h('nav', { class: 'crumbs', 'aria-label': 'Niveaux de la carte' }, ['Monde', ...path.map((_, i) => labelAt(i))].map((label, i) => (i === level
    ? h('span', { class: 'crumb', 'aria-current': 'location' }, label)
    : [h('button', { class: 'crumb', type: 'button', onClick: () => ctx.up(level - i) }, label), icon('chevron')]))) : null;
  // Le compte de l'endroit affiché a sa propre carte ; le découpage géographique vient dessous, sous son titre.
  const count = h('div', { class: 'card totals' }, h('strong', { class: 'big' }, String(here.reduce((n, i) => n + i.stock, 0))),
    h('span', {}, `${here.reduce((n, i) => n + i.stock, 0) > 1 ? 'bouteilles' : 'bouteille'} · ${plural(here.length, 'vin')}`));

  const wineList = (items) => h('div', { class: 'list' }, items.map((i) => wineRow(i, { onOpen: (id) => ctx.go('fiche', { wineId: id }) })));
  const listsAppellations = level === 2 && tiles.some((t) => t.name);
  const title = level === 0 ? 'Par pays' : level === 1 ? 'Par région' : listsAppellations ? 'Par appellation' : 'Les vins';
  let body;
  if (!here.length && !grid.length) body = emptyState(level ? 'Aucune bouteille ici.' : 'Aucune bouteille en cave.');
  else if (level === 0) body = tileGrid(tiles);
  else if (level === 1) {
    body = [grid.length ? h('div', { class: 'map' }, grid.map((t) => tile(t, ` col-${t.col} row-${t.row}`))) : null, rest.length ? tileGrid(rest) : null];
  } else if (listsAppellations) body = tileGrid(tiles);
  // Dernier niveau, ou région dont aucun vin n'a d'appellation : la liste des vins.
  else body = wineList(here);

  const [, region, appellation] = path;
  const openCave = () => {
    ctx.view.cave.filters = { ...emptyFilters(), category: 'vin', regions: region ? [region] : [], appellations: appellation ? [appellation] : [] };
    ctx.tab('cave');
  };
  // Ma cave ne sait pas filtrer « sans région » ni « sans appellation » : pas de bouton pour ces cases.
  const canFilter = here.length > 0 && (level === 2 ? region : level === 3 && appellation);
  return h('div', { class: 'stack map-view' }, crumbs, count,
    section(title, h('div', { class: 'stack' }, body, canFilter ? h('button', { class: 'btn', type: 'button', onClick: openCave }, 'Voir dans Ma cave') : null)),
    // Sous la carte d'un pays ou d'une région : tous ses vins, rangés comme les cases (par région, puis par appellation).
    (level === 1 && here.length) || listsAppellations ? section(level === 1 ? 'Les vins par région' : 'Les vins par appellation', tiles.map((t) => h('section', { class: 'group' },
      h('h3', { class: 'group-head' }, h('span', {}, t.label), h('span', { class: 'group-count' }, `${plural(t.wines, 'vin')} · ${t.bottles} bt.`)),
      wineList(t.items)))) : null);
}

export function statsScreen(ctx, { path = [] } = {}) {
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
    body = mapView(ctx, wines, path);
  }
  return h('main', { class: 'screen' }, topbar('Stats et carte', { onBack: ctx.back }),
    tabs(CATEGORY_TABS, category, (c) => { v.category = c; redraw(); }),
    tabs([{ value: 'repartition', label: 'Répartition' }, { value: 'carte', label: 'Carte' }], v.tab, (tab) => { v.tab = tab; if (path.length) ctx.up(path.length); else redraw(); }),
    v.tab === 'carte' && category !== 'spiritueux' ? null : h('div', { class: 'card totals' }, h('strong', { class: 'big' }, String(t.bottles)), h('span', {}, `${t.bottles > 1 ? 'bouteilles' : 'bouteille'} · ${category === 'spiritueux' ? `${t.wines} spiritueux` : category === 'tous' ? plural(t.wines, 'article') : plural(t.wines, 'vin')} · ${plural(t.caves, 'cave')}`)),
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
