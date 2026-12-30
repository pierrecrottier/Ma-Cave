// Recherche, filtres, tri et regroupement de la liste des vins (écran « Ma cave »).
import { wineStock, wineLocations, isOffCellar, lotsOfWine } from './cellar.js';
import { drinkStatus, averageRating } from './tasting.js';
import { typesFor, categoryOf } from './wine.js';
import { wineIsWithin, regionLabels, ancestors } from './places.js';

// Tranches de millésimes des statistiques ; un clic sur l'une d'elles ouvre Ma cave avec la plage correspondante.
export const VINTAGE_BUCKETS = [
  { id: 'avant-2018', label: 'Avant 2018', min: null, max: 2017 },
  { id: '2018-2021', label: '2018–2021', min: 2018, max: 2021 },
  { id: '2022-apres', label: '2022 et après', min: 2022, max: null },
  { id: 'sans', label: 'Sans millésime', none: true },
];

/** Filtre « millésime » : une plage libre (bornes incluses, l'une ou l'autre peut manquer) et/ou « sans millésime ». */
export const emptyVintageFilter = () => ({ min: null, max: null, none: false });
export const vintageFilterActive = (v) => !!v && (v.min != null || v.max != null || v.none === true);
export function vintageFilter(bucketId) {
  const b = VINTAGE_BUCKETS.find((x) => x.id === bucketId);
  return { min: b.min ?? null, max: b.max ?? null, none: b.none === true };
}
/** Premier et dernier millésime présents dans la liste (null s'il n'y en a aucun). */
export function vintageSpan(items) {
  const years = items.map((i) => i.wine.vintage).filter((y) => Number.isInteger(y));
  return years.length ? { min: Math.min(...years), max: Math.max(...years) } : null;
}
function vintageMatches(v, filter) {
  if (!vintageFilterActive(filter)) return true;
  if (v == null) return filter.none === true;
  if (filter.min == null && filter.max == null) return false; // « sans millésime » seul
  const lo = filter.min != null && filter.max != null ? Math.min(filter.min, filter.max) : filter.min;
  const hi = filter.min != null && filter.max != null ? Math.max(filter.min, filter.max) : filter.max;
  return (lo == null || v >= lo) && (hi == null || v <= hi);
}

export const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
export const typeLabel = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** Une ligne par vin, avec tout ce qu'il faut pour filtrer, trier et afficher. */
export function buildItems(data, year = new Date().getFullYear()) {
  return data.wines.map((wine) => {
    const locations = wineLocations(data, wine.id);
    const lots = lotsOfWine(data, wine.id);
    const rating = averageRating(data, wine.id);
    const category = categoryOf(wine);
    return {
      wine,
      category,
      stock: wineStock(data, wine.id),
      locations,
      caveIds: [...new Set(locations.map((l) => l.caveId))],
      casiers: [...new Set(locations.map((l) => l.casier))],
      status: drinkStatus(wine, year),
      rating,
      lastEntry: lots.length ? lots.map((l) => l.date).sort().at(-1) : null,
      offCellar: isOffCellar(data, wine.id),
      text: fold([wine.name, wine.appellation, wine.region, wine.country, wine.producer?.name, wine.grapes.join(' '), wine.vintage ?? '', wine.type, category === 'spiritueux' ? 'spiritueux' : ''].join(' ')),
    };
  });
}

/** Vrai si l'appellation du vin est celle choisie, ou une appellation que celle-ci contient (Saint-Émilion contient Saint-Émilion Grand Cru). */
const appellationIs = (appellation, chosen) => Boolean(appellation) && (fold(appellation) === chosen || ancestors(appellation).some((a) => fold(a) === chosen));

const some = (selected, test) => selected.length === 0 || selected.some(test);

export function applyFilters(items, f) {
  const words = fold(f.q).split(/\s+/).filter(Boolean);
  const grapesF = f.grapes.map(fold);
  const appsF = (f.appellations ?? []).map(fold);
  return items.filter((i) => {
    if (f.category && f.category !== 'tous' && i.category !== f.category) return false;
    if (f.scope === 'cave' && i.stock <= 0) return false;
    if (f.scope === 'hors-cave' && !i.offCellar) return false;
    if (!words.every((w) => i.text.includes(w))) return false;
    if (!some(f.types, (t) => i.wine.type === t)) return false;
    if (!some(f.regions, (r) => wineIsWithin(i.wine, r))) return false;
    if (!some(grapesF, (g) => i.wine.grapes.some((x) => fold(x) === g))) return false;
    if (!some(appsF, (a) => appellationIs(i.wine.appellation, a))) return false;
    if (!vintageMatches(i.wine.vintage, f.vintage)) return false;
    if (!some(f.caves, (c) => i.caveIds.includes(c))) return false;
    if (!some(f.casiers, (c) => i.casiers.includes(c))) return false;
    if (!some(f.statuses, (s) => i.status === s)) return false;
    return true;
  });
}

const STATUS_RANK = { 'a-boire': 0, 'apogee-depassee': 1, 'a-conserver': 2 };

// Valeur de tri ; null = manquante (toujours en dernier, quel que soit le sens).
const SORT_VALUES = {
  appellation: (i) => i.wine.appellation || null,
  name: (i) => i.wine.name,
  vintage: (i) => i.wine.vintage,
  rating: (i) => i.rating,
  entry: (i) => i.lastEntry,
  stock: (i) => i.stock,
  drink: (i) => (i.status in STATUS_RANK ? STATUS_RANK[i.status] : null),
};

export function sortItems(items, { key = 'appellation', dir = 'asc' } = {}) {
  const val = SORT_VALUES[key] || SORT_VALUES.appellation;
  const sign = dir === 'desc' ? -1 : 1;
  return items.slice().sort((a, b) => {
    const va = val(a); const vb = val(b);
    if (va == null && vb == null) return collator.compare(a.wine.name, b.wine.name);
    if (va == null) return 1;
    if (vb == null) return -1;
    const c = typeof va === 'number' ? va - vb : collator.compare(String(va), String(vb));
    return c * sign || collator.compare(a.wine.name, b.wine.name);
  });
}

const GROUPERS = {
  region: (i) => i.wine.region || 'Sans région',
  type: (i) => typeLabel(i.wine.type),
  appellation: (i) => i.wine.appellation || 'Sans appellation',
};

export function groupItems(items, by = 'region') {
  if (by === 'none' || !GROUPERS[by]) return [{ key: '', label: '', items, wines: items.length, bottles: items.reduce((n, i) => n + i.stock, 0) }];
  const map = new Map();
  for (const i of items) {
    const label = GROUPERS[by](i);
    if (!map.has(label)) map.set(label, []);
    map.get(label).push(i);
  }
  const empty = new Set(['Sans région', 'Sans appellation']);
  return [...map.entries()]
    .sort(([a], [b]) => (empty.has(a) - empty.has(b)) || collator.compare(a, b))
    .map(([label, list]) => ({ key: label, label, items: list, wines: list.length, bottles: list.reduce((n, i) => n + i.stock, 0) }));
}

// Ce que chaque critère de filtre lit sur un article.
const FACET_PICKS = {
  // Sa région, plus les lieux qui la contiennent (et ceux de l'appellation) : « Languedoc-Roussillon » est proposé pour des Corbières.
  region: (i) => regionLabels(i.wine),
  grape: (i) => i.wine.grapes,
  appellation: (i) => [i.wine.appellation],
  type: (i) => [i.wine.type],
  casier: (i) => i.casiers,
};

export function facetValues(items, key) {
  const set = new Set(items.flatMap(FACET_PICKS[key]).filter(Boolean));
  const list = key === 'region' ? [...new Map([...set].map((v) => [fold(v), v])).values()] : [...set];
  if (key !== 'type') return list.sort((a, b) => collator.compare(a, b));
  const known = [...typesFor('vin'), ...typesFor('spiritueux')];
  return [...known.filter((t) => set.has(t)), ...[...set].filter((t) => !known.includes(t))];
}

/** Les valeurs d'un critère avec le nombre d'articles de la liste qui l'ont : [{ value, count }], dans l'ordre de facetValues. */
export function facetCounts(items, key) {
  const counts = new Map();
  for (const i of items) {
    const seen = new Set();
    for (const v of FACET_PICKS[key](i).filter(Boolean)) {
      const k = fold(v);
      if (seen.has(k)) continue;
      seen.add(k);
      counts.set(k, { value: counts.get(k)?.value ?? v, count: (counts.get(k)?.count ?? 0) + 1 });
    }
  }
  const byKey = new Map([...counts.values()].map((c) => [fold(c.value), c]));
  return facetValues(items, key).map((v) => byKey.get(fold(v)) ?? { value: v, count: 0 });
}

export function queryWines(data, { filters, sort, group = 'region', year } = {}) {
  const items = buildItems(data, year);
  return groupItems(sortItems(applyFilters(items, filters), sort), group);
}

export const emptyFilters = () => ({ q: '', types: [], regions: [], grapes: [], appellations: [], vintage: emptyVintageFilter(), caves: [], casiers: [], statuses: [], scope: 'cave', category: 'tous' });

/** Nombre de critères actifs (hors texte de recherche) : pour le badge du bouton Filtres. */
export function activeFilterCount(f) {
  return ['types', 'regions', 'grapes', 'appellations', 'caves', 'casiers', 'statuses'].filter((k) => f[k]?.length).length
    + (vintageFilterActive(f.vintage) ? 1 : 0) + (f.scope !== 'cave' ? 1 : 0);
}
