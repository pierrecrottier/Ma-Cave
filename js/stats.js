// Statistiques de stock (jamais de valeur d'achat), carte par région et profil de goût.
import { buildItems, VINTAGE_BUCKETS, typeLabel } from './query.js';
import { caveStock } from './cellar.js';
import { refNames } from './referentiel.js';
import { REGIONS_REF } from './data/referentiel.js';
import { collatorFr, fold } from './util.js';
import { categoryOf } from './wine.js';
import { wineIsWithin, placesOf, regionLabels } from './places.js';

/** Les mêmes données, limitées à une catégorie (« tous » = rien n'est retiré) : toutes les statistiques s'en servent. */
export function scopeCategory(data, category) {
  if (!category || category === 'tous') return data;
  const wines = data.wines.filter((w) => categoryOf(w) === category);
  const wineIds = new Set(wines.map((w) => w.id));
  const lots = data.lots.filter((l) => wineIds.has(l.wineId));
  const lotIds = new Set(lots.map((l) => l.id));
  const placements = data.placements.filter((p) => lotIds.has(p.lotId));
  const placementIds = new Set(placements.map((p) => p.id));
  return {
    ...data, wines, lots, placements,
    movements: data.movements.filter((m) => placementIds.has(m.placementId)),
    tastings: data.tastings.filter((t) => wineIds.has(t.wineId)),
  };
}

export function totals(data) {
  const items = buildItems(data).filter((i) => i.stock > 0);
  return { bottles: items.reduce((n, i) => n + i.stock, 0), wines: items.length, caves: data.caves.length };
}

export function stockBy(data, by) {
  // Par région : un vin compte dans sa région et dans celles qui la contiennent (même règle que le filtre et la carte).
  const labels = { type: (w) => [typeLabel(w.type)], region: (w) => { const r = regionLabels(w); return r.length ? r : ['Sans région']; } }[by];
  const map = new Map();
  for (const i of buildItems(data)) if (i.stock > 0) for (const l of labels(i.wine)) map.set(l, (map.get(l) ?? 0) + i.stock);
  return [...map.entries()].map(([l, count]) => ({ label: l, count })).sort((a, b) => b.count - a.count || collatorFr.compare(a.label, b.label));
}

export function stockByCave(data) {
  return data.caves.map((c) => ({ id: c.id, label: c.name, count: caveStock(data, c.id) }));
}

// Carte stylisée : une case par région viticole sur une grille (colonne, rangée), sans fond de carte.
export const MAP_REGIONS = [
  { region: 'Champagne', col: 2, row: 0 }, { region: 'Alsace', col: 3, row: 0 },
  { region: 'Loire', col: 1, row: 1 }, { region: 'Bourgogne', col: 2, row: 1 }, { region: 'Jura', col: 3, row: 1 },
  { region: 'Beaujolais', col: 2, row: 2 }, { region: 'Savoie', col: 4, row: 2 },
  { region: 'Médoc', col: 0, row: 3 }, { region: 'Bordeaux', col: 1, row: 3 }, { region: 'Vallée du Rhône', col: 3, row: 3 },
  { region: 'Sud-Ouest', col: 1, row: 4 }, { region: 'Languedoc', col: 2, row: 4 }, { region: 'Provence', col: 3, row: 4 },
  { region: 'Roussillon', col: 2, row: 5 }, { region: 'Corse', col: 4, row: 5 },
];

/** Niveau de couleur d'une case de la carte : 0 = vide, 1 à 5 = de plus en plus foncé, au prorata de la case la plus fournie. */
export function heatLevel(bottles, max) {
  if (!(bottles > 0) || !(max > 0)) return 0;
  return Math.max(1, Math.min(5, Math.ceil((bottles / max) * 5)));
}

export function regionTiles(data) {
  const items = buildItems(data).filter((i) => i.stock > 0);
  return MAP_REGIONS.map((t) => {
    const here = items.filter((i) => wineIsWithin(i.wine, t.region));
    return { ...t, bottles: here.reduce((n, i) => n + i.stock, 0), wines: here.length };
  });
}

export function winesInRegion(data, region) {
  return buildItems(data).filter((i) => i.stock > 0 && wineIsWithin(i.wine, region));
}

/** Régions et pays du référentiel qui ne sont pas sur la grille de France : une case chacun, sous la carte. */
export function foreignTiles(data) {
  const onGrid = new Set(MAP_REGIONS.map((t) => fold(t.region)));
  const items = buildItems(data).filter((i) => i.stock > 0);
  return REGIONS_REF.filter((r) => !onGrid.has(fold(r))).map((region) => {
    const here = items.filter((i) => wineIsWithin(i.wine, region));
    return { region, bottles: here.reduce((n, i) => n + i.stock, 0), wines: here.length };
  });
}

/** Bouteilles dont la région n'est ni sur la grille ni dans le référentiel (région libre, ou sans région). */
export function unmappedBottles(data) {
  const known = new Set([...MAP_REGIONS.map((t) => t.region), ...REGIONS_REF].map(fold));
  return buildItems(data).filter((i) => i.stock > 0 && ![...placesOf(i.wine)].some((p) => known.has(p))).reduce((n, i) => n + i.stock, 0);
}

const bucketLabel = (id) => VINTAGE_BUCKETS.find((b) => b.id === id).label;
const bucketOf = (v) => (v == null ? 'sans' : v < 2018 ? 'avant-2018' : v <= 2021 ? '2018-2021' : '2022-apres');

const KEYS = {
  grape: (w) => w.grapes,
  region: (w) => regionLabels(w),
  appellation: (w) => (w.appellation ? [w.appellation] : []),
  type: (w) => [typeLabel(w.type)],
  vintage: (w) => [bucketLabel(bucketOf(w.vintage))],
  producer: (w) => (w.producer?.name ? [w.producer.name] : []),
};

/** Moyenne (des moyennes par vin) et nombre de vins notés par groupe ; groupes jamais notés. Les vins dégustés hors cave comptent. */
export function tasteProfile(data, by) {
  const keys = KEYS[by];
  const items = buildItems(data);
  const groups = new Map();
  for (const i of items) {
    for (const k of keys(i.wine)) {
      if (!groups.has(k)) groups.set(k, []);
      if (i.rating != null) groups.get(k).push(i.rating);
    }
  }
  const rows = [...groups.entries()].filter(([, r]) => r.length)
    .map(([label, r]) => ({ label, avg: r.reduce((n, x) => n + x, 0) / r.length, count: r.length }))
    .sort((a, b) => b.avg - a.avg || b.count - a.count || collatorFr.compare(a.label, b.label));
  let never = [];
  if (by === 'grape') {
    const rated = new Set(rows.map((r) => fold(r.label)));
    never = refNames(data, 'grapes').filter((g) => !rated.has(fold(g)));
  } else if (by !== 'vintage') {
    never = [...groups.entries()].filter(([, r]) => r.length === 0).map(([l]) => l).sort(collatorFr.compare);
  }
  return { rows, never };
}
