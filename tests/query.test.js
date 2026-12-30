import { test } from 'node:test';
import assert from 'node:assert/strict';
import { configureReferentiel } from '../js/ref-config.js';
import { emptyData } from '../js/model.js';
import { newWine, addWine } from '../js/wine.js';
import { addCave, addEntry, removeBottles } from '../js/cellar.js';
import { addTasting } from '../js/tasting.js';
import { buildItems, applyFilters, sortItems, groupItems, queryWines, facetValues, facetCounts, VINTAGE_BUCKETS, vintageFilter, vintageSpan, activeFilterCount, emptyFilters } from '../js/query.js';

// Cave fictive : 6 vins en cave, 1 vin dégusté hors cave, 1 vin entièrement bu.
function fixture() {
  let d = emptyData();
  d = addCave(d, { name: 'Maison de campagne' }, 1);
  const [c1, c2] = d.caves.map((c) => c.id);
  const mk = (f) => newWine({ drinkFrom: null, drinkTo: null, ...f });
  const wines = {
    pom: mk({ name: 'Pommard Fictif', type: 'rouge', region: 'Bourgogne', appellation: 'Pommard', vintage: 2019, grapes: ['Pinot noir'], drinkFrom: 2024, drinkTo: 2030, producer: { name: 'Domaine A', address: 'Rue 1' } }),
    gev: mk({ name: 'Gevrey Fictif', type: 'rouge', region: 'Bourgogne', appellation: 'Gevrey-Chambertin', vintage: 2015, grapes: ['Pinot noir'], drinkFrom: 2030, drinkTo: 2040 }),
    pau: mk({ name: 'Pauillac Fictif', type: 'rouge', region: 'Médoc', appellation: 'Pauillac', vintage: 2010, grapes: ['Cabernet sauvignon', 'Merlot'], drinkFrom: 2015, drinkTo: 2025 }),
    sau: mk({ name: 'Sauternes Fictif', type: 'blanc moelleux', region: 'Bordeaux', appellation: 'Sauternes', vintage: 2022, grapes: ['Sémillon'], drinkFrom: 2024, drinkTo: 2040 }),
    rie: mk({ name: 'Riesling Fictif', type: 'blanc sec', region: 'Alsace', appellation: 'Alsace Grand Cru', vintage: null, grapes: ['Riesling'] }),
    pic: mk({ name: 'Pic Fictif', type: 'rouge', region: '', appellation: '', vintage: 2021, grapes: ['Syrah'] }),
    hors: mk({ name: 'Vin de passage', type: 'rosé', region: 'Provence', vintage: 2023, grapes: ['Grenache'] }),
    bu: mk({ name: 'Bouteille vide', type: 'rouge', region: 'Alsace', vintage: 2012 }),
  };
  for (const w of Object.values(wines)) d = addWine(d, w, 1);
  const put = (w, caveId, casier, qty, date = '2026-01-01') => {
    d = addEntry(d, { wineId: w.id, size: 75, qty, origin: 'achat', date, placements: [{ caveId, casier, qty }] }, 2);
  };
  put(wines.pom, c1, 'B2', 4, '2026-03-01'); put(wines.gev, c1, 'B3', 2, '2026-02-01'); put(wines.pau, c2, 'C1', 3, '2026-05-01');
  put(wines.sau, c2, 'C2', 2); put(wines.rie, c1, 'A1', 6); put(wines.pic, c1, 'A2', 1); put(wines.bu, c1, 'A3', 1);
  d = removeBottles(d, { placementId: d.placements.at(-1).id, qty: 1, reason: 'bu', date: '2026-06-01' }, 3);
  d = addTasting(d, { wineId: wines.pom.id, date: '2026-06-01', rating: 4.5 }, 3);
  d = addTasting(d, { wineId: wines.pau.id, date: '2026-06-02', rating: 3 }, 3);
  d = addTasting(d, { wineId: wines.hors.id, date: '2026-06-03', rating: 4 }, 3);
  return { d, wines, c1, c2 };
}
const names = (items) => items.map((i) => i.wine.name);
const F = (o = {}) => ({ q: '', types: [], regions: [], grapes: [], vintage: { min: null, max: null, none: false }, caves: [], casiers: [], statuses: [], scope: 'cave', ...o });

test('buildItems : stock, statut, emplacements, note, date d\'entrée', () => {
  const { d, wines } = fixture();
  const items = buildItems(d, 2026);
  const pom = items.find((i) => i.wine.id === wines.pom.id);
  assert.equal(pom.stock, 4);
  assert.equal(pom.status, 'a-boire');
  assert.equal(pom.rating, 4.5);
  assert.equal(pom.lastEntry, '2026-03-01');
  assert.deepEqual(pom.locations.map((l) => l.casier), ['B2']);
  assert.equal(items.find((i) => i.wine.id === wines.hors.id).offCellar, true);
});

test('portée : « cave » = stock > 0 ; « hors-cave » = stock 0 (jamais entré OU dernière bouteille sortie) ; « all »', () => {
  const { d } = fixture();
  const items = buildItems(d, 2026);
  assert.equal(applyFilters(items, F()).length, 6);
  assert.ok(applyFilters(items, F()).every((i) => i.stock > 0 && !i.offCellar));
  const off = applyFilters(items, F({ scope: 'hors-cave' }));
  assert.deepEqual(names(off).sort(), ['Bouteille vide', 'Vin de passage'], 'le vin entièrement bu est aussi « hors cave »');
  assert.ok(off.every((i) => i.stock === 0 && i.offCellar));
  assert.equal(applyFilters(items, F({ scope: 'all' })).length, 8);
});

test('un produit à stock 0 n\'est jamais dans la liste de Ma cave, et y revient dès qu\'il a une bouteille', () => {
  const { d, wines, c1 } = fixture();
  const empty = wines.vide ?? d.wines.find((w) => w.name === 'Bouteille vide');
  assert.ok(!names(applyFilters(buildItems(d, 2026), F())).includes('Bouteille vide'));
  const d2 = addEntry(d, { wineId: empty.id, size: 75, qty: 1, origin: 'achat', date: '2026-12-01', placements: [{ caveId: c1, casier: 'Z9', qty: 1 }] }, 9);
  assert.ok(names(applyFilters(buildItems(d2, 2026), F())).includes('Bouteille vide'));
});

test('recherche texte : sans accents ni casse, sur nom, appellation, région, producteur, cépage, millésime', () => {
  const { d } = fixture();
  const items = buildItems(d, 2026);
  assert.deepEqual(names(applyFilters(items, F({ q: 'medoc' }))), ['Pauillac Fictif']);
  assert.deepEqual(names(applyFilters(items, F({ q: 'SEMILLON' }))), ['Sauternes Fictif']);
  assert.deepEqual(names(applyFilters(items, F({ q: 'domaine a' }))), ['Pommard Fictif']);
  assert.deepEqual(names(applyFilters(items, F({ q: '2015' }))), ['Gevrey Fictif']);
  assert.deepEqual(names(applyFilters(items, F({ q: 'pinot bourgogne' }))).sort(), ['Gevrey Fictif', 'Pommard Fictif']);
  assert.equal(applyFilters(items, F({ q: 'zzz' })).length, 0);
});

test('filtres : type, région, cépage, millésime, cave, casier, statut (choix multiples, groupes cumulés)', () => {
  const { d, c1, c2 } = fixture();
  const items = buildItems(d, 2026);
  assert.equal(applyFilters(items, F({ types: ['rouge'] })).length, 4);
  assert.deepEqual(names(applyFilters(items, F({ regions: ['Bordeaux', 'Médoc'] }))).sort(), ['Pauillac Fictif', 'Sauternes Fictif']);
  assert.deepEqual(names(applyFilters(items, F({ grapes: ['Merlot'] }))), ['Pauillac Fictif']);
  assert.deepEqual(names(applyFilters(items, F({ vintage: vintageFilter('sans') }))), ['Riesling Fictif']);
  assert.deepEqual(names(applyFilters(items, F({ vintage: vintageFilter('avant-2018') }))).sort(), ['Gevrey Fictif', 'Pauillac Fictif']);
  assert.deepEqual(names(applyFilters(items, F({ vintage: vintageFilter('2022-apres') }))), ['Sauternes Fictif']);
  assert.deepEqual(names(applyFilters(items, F({ caves: [c2] }))).sort(), ['Pauillac Fictif', 'Sauternes Fictif']);
  assert.deepEqual(names(applyFilters(items, F({ casiers: ['B3'] }))), ['Gevrey Fictif']);
  assert.deepEqual(names(applyFilters(items, F({ statuses: ['apogee-depassee'] }))), ['Pauillac Fictif']);
  assert.deepEqual(names(applyFilters(items, F({ types: ['rouge'], regions: ['Bourgogne'], statuses: ['a-boire'] }))), ['Pommard Fictif']);
  assert.equal(VINTAGE_BUCKETS.length, 4);
  assert.ok(c1);
});

test('tri : nom, millésime (vides en dernier), note, stock, date d\'entrée, à boire en premier', () => {
  const { d } = fixture();
  const items = applyFilters(buildItems(d, 2026), F());
  assert.deepEqual(names(sortItems(items, { key: 'name', dir: 'asc' })).slice(0, 2), ['Gevrey Fictif', 'Pauillac Fictif']);
  assert.deepEqual(names(sortItems(items, { key: 'vintage', dir: 'asc' })).slice(0, 2), ['Pauillac Fictif', 'Gevrey Fictif']);
  assert.equal(names(sortItems(items, { key: 'vintage', dir: 'asc' })).at(-1), 'Riesling Fictif', 'sans millésime en dernier');
  assert.equal(names(sortItems(items, { key: 'vintage', dir: 'desc' })).at(-1), 'Riesling Fictif', 'même en ordre inverse');
  assert.deepEqual(names(sortItems(items, { key: 'rating', dir: 'desc' })).slice(0, 2), ['Pommard Fictif', 'Pauillac Fictif']);
  assert.equal(sortItems(items, { key: 'stock', dir: 'desc' })[0].wine.name, 'Riesling Fictif');
  assert.equal(sortItems(items, { key: 'entry', dir: 'desc' })[0].wine.name, 'Pauillac Fictif');
  const drink = names(sortItems(items, { key: 'drink', dir: 'asc' }));
  assert.deepEqual(drink.slice(0, 2).sort(), ['Pommard Fictif', 'Sauternes Fictif']);
  assert.equal(drink[2], 'Pauillac Fictif', 'apogée dépassée avant à conserver');
  assert.equal(sortItems(items, { key: 'appellation', dir: 'asc' }).at(-1).wine.name, 'Pic Fictif', 'sans appellation en dernier');
});

test('regroupement : région (alphabétique, « Sans région » en dernier), type, appellation, aucun', () => {
  const { d } = fixture();
  const items = sortItems(applyFilters(buildItems(d, 2026), F()), { key: 'appellation', dir: 'asc' });
  const byRegion = groupItems(items, 'region');
  assert.deepEqual(byRegion.map((g) => g.label), ['Alsace', 'Bordeaux', 'Bourgogne', 'Médoc', 'Sans région']);
  const bourg = byRegion.find((g) => g.label === 'Bourgogne');
  assert.equal(bourg.wines, 2);
  assert.equal(bourg.bottles, 6);
  assert.deepEqual(names(bourg.items), ['Gevrey Fictif', 'Pommard Fictif']);
  assert.deepEqual(groupItems(items, 'type').map((g) => g.label), ['Blanc moelleux', 'Blanc sec', 'Rouge']);
  assert.equal(groupItems(items, 'none').length, 1);
  assert.equal(groupItems(items, 'none')[0].label, '');
  assert.ok(groupItems(items, 'appellation').length >= 5);
});

test('facetValues : valeurs distinctes triées', () => {
  const { d } = fixture();
  const items = buildItems(d, 2026);
  assert.deepEqual(facetValues(items, 'region'), ['Alsace', 'Bordeaux', 'Bourgogne', 'Médoc', 'Provence']);
  assert.ok(facetValues(items, 'grape').includes('Pinot noir'));
  assert.deepEqual(facetValues(items, 'casier').slice(0, 3), ['A1', 'A2', 'B2']);
});

test('queryWines enchaîne filtre, tri et regroupement', () => {
  const { d } = fixture();
  const groups = queryWines(d, { filters: F({ types: ['rouge'] }), sort: { key: 'name', dir: 'asc' }, group: 'region', year: 2026 });
  assert.deepEqual(groups.map((g) => g.label), ['Bourgogne', 'Médoc', 'Sans région']);
});

test('millésime libre : de… à…, bornes incluses, une borne seule, « sans millésime » ajouté à la sélection', () => {
  const { d } = fixture();
  const items = buildItems(d, 2026);
  const vint = (n) => items.find((i) => i.wine.name === n).wine.vintage;
  const inRange = (min, max, none = false) => items
    .filter((i) => i.stock > 0) // la portée par défaut est « dans ma cave »
    .filter((i) => (i.wine.vintage == null ? none : (min == null || i.wine.vintage >= min) && (max == null || i.wine.vintage <= max)))
    .map((i) => i.wine.name).sort();
  const run = (v) => names(applyFilters(items, F({ vintage: v }))).sort();
  const years = items.filter((i) => i.stock > 0).map((i) => i.wine.vintage).filter((y) => y != null).sort();
  const [lo, hi] = [years[0], years.at(-1)];
  // plage libre quelconque, bornes incluses
  assert.deepEqual(run({ min: lo, max: lo, none: false }), inRange(lo, lo));
  assert.ok(run({ min: lo, max: lo, none: false }).length >= 1);
  assert.deepEqual(run({ min: lo + 1, max: hi - 1, none: false }), inRange(lo + 1, hi - 1));
  // une seule borne
  assert.deepEqual(run({ min: hi, max: null, none: false }), inRange(hi, null));
  assert.deepEqual(run({ min: null, max: lo, none: false }), inRange(null, lo));
  // bornes inversées : on les remet dans l'ordre plutôt que de tout masquer
  assert.deepEqual(run({ min: hi, max: lo, none: false }), inRange(lo, hi));
  // sans millésime : seul, ou ajouté à une plage (union)
  assert.deepEqual(run({ min: null, max: null, none: true }), ['Riesling Fictif']);
  assert.deepEqual(run({ min: hi, max: hi, none: true }), inRange(hi, hi, true));
  // une plage sans « sans millésime » exclut les vins non millésimés
  assert.ok(!run({ min: lo, max: hi, none: false }).includes('Riesling Fictif'));
  assert.equal(vint('Riesling Fictif'), null);
});

test('millésime libre : filtre vide = aucun filtre, compteur de critères, étendue de la cave, raccourcis des statistiques', () => {
  const { d } = fixture();
  const items = buildItems(d, 2026);
  assert.equal(applyFilters(items, F()).length, applyFilters(items, F({ vintage: { min: null, max: null, none: false } })).length);
  assert.equal(activeFilterCount(emptyFilters()), 0);
  assert.equal(activeFilterCount({ ...emptyFilters(), vintage: { min: 2000, max: null, none: false } }), 1);
  assert.equal(activeFilterCount({ ...emptyFilters(), vintage: { min: 2000, max: 2010, none: true } }), 1, 'le millésime compte pour un seul critère');
  const span = vintageSpan(items);
  const all = items.map((i) => i.wine.vintage).filter((y) => y != null);
  assert.equal(span.min, Math.min(...all));
  assert.equal(span.max, Math.max(...all));
  assert.deepEqual(vintageSpan([]), null);
  assert.deepEqual(vintageFilter('2018-2021'), { min: 2018, max: 2021, none: false });
  assert.deepEqual(vintageFilter('avant-2018'), { min: null, max: 2017, none: false });
  assert.deepEqual(vintageFilter('2022-apres'), { min: 2022, max: null, none: false });
  assert.deepEqual(vintageFilter('sans'), { min: null, max: null, none: true });
});

test('filtre par appellation : une ou plusieurs, contenues comprises ; compté dans les critères actifs', () => {
  const { d, wines } = fixture();
  const items = buildItems(d, 2026);
  const names = (f) => applyFilters(items, { ...emptyFilters(), ...f }).map((i) => i.wine.name).sort();
  assert.deepEqual(names({ appellations: ['Pommard'] }), ['Pommard Fictif']);
  assert.deepEqual(names({ appellations: ['pommard', 'Pauillac'] }), ['Pauillac Fictif', 'Pommard Fictif'], 'accents et casse ignorés');
  assert.deepEqual(names({ appellations: ['Chablis'] }), [], 'aucun vin de cette appellation');
  assert.deepEqual(names({ appellations: [] }).length, 6, 'aucun choix : pas de filtre');
  // Choisir une appellation inclut celles qu'elle contient (ici, un lieu rangé par l’utilisateur sous Saint-Émilion).
  configureReferentiel({ referentiel: { parents: { 'Saint-Émilion Grand Cru': 'Saint-Émilion' } } });
  const se = { ...d, wines: d.wines.map((w) => (w.id === wines.sau.id ? { ...w, appellation: 'Saint-Émilion Grand Cru' } : w)) };
  const fromSe = applyFilters(buildItems(se, 2026), { ...emptyFilters(), appellations: ['Saint-Émilion'] }).map((i) => i.wine.name);
  configureReferentiel(null);
  assert.deepEqual(fromSe, ['Sauternes Fictif']);
  assert.equal(activeFilterCount({ ...emptyFilters(), appellations: ['Pommard'] }), 1);
  assert.deepEqual(facetValues(items, 'appellation'), ['Alsace Grand Cru', 'Gevrey-Chambertin', 'Pauillac', 'Pommard', 'Sauternes']);
});

test('facetCounts : chaque valeur avec le nombre d’articles, régions contenantes comprises', () => {
  const { d } = fixture();
  const items = buildItems(d, 2026);
  assert.deepEqual(facetCounts(items, 'grape').find((c) => c.value === 'Pinot noir'), { value: 'Pinot noir', count: 2 });
  assert.deepEqual(facetCounts(items, 'appellation').map((c) => c.value), facetValues(items, 'appellation'));
  const bordeaux = facetCounts(items, 'region').find((c) => c.value === 'Bordeaux');
  assert.equal(bordeaux.count, 2, 'Sauternes + Pauillac (Médoc est dans Bordeaux)');
  assert.deepEqual(facetCounts(items, 'type').map((c) => c.value), facetValues(items, 'type'));
});
