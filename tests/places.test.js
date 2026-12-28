import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARENT_REF, APPELLATIONS_REF, REGIONS_REF } from '../js/data/referentiel.js';
import { parentOf, ancestors, wineIsWithin, regionFor } from '../js/places.js';
import { applyFilters, buildItems, emptyFilters, facetValues } from '../js/query.js';
import { regionTiles, winesInRegion, unmappedBottles } from '../js/stats.js';
import { fixture } from './fixture.js';
import { fold } from '../js/util.js';

const withWine = (d, name, patch) => ({ ...d, wines: d.wines.map((w) => (w.name === name ? { ...w, ...patch } : w)) });

test('hiérarchie : chaque lieu et chaque parent existent au référentiel, sans boucle ni lieu parent de lui-même', () => {
  const known = new Set([...Object.keys(APPELLATIONS_REF), ...REGIONS_REF].map(fold));
  assert.equal(new Set(Object.keys(PARENT_REF).map(fold)).size, Object.keys(PARENT_REF).length, 'clé en double');
  for (const [child, parent] of Object.entries(PARENT_REF)) {
    assert.ok(known.has(fold(child)), `lieu inconnu : ${child}`);
    assert.ok(known.has(fold(parent)), `parent inconnu : ${parent} (de ${child})`);
    assert.notEqual(fold(child), fold(parent), child);
    assert.ok(ancestors(child).length < 5, `boucle ou chaîne trop longue : ${child}`);
  }
});

test('parents et ancêtres : accents et casse ignorés', () => {
  assert.equal(parentOf('corbieres'), 'Languedoc');
  assert.deepEqual(ancestors('Pauillac'), ['Médoc', 'Bordeaux']);
  assert.deepEqual(ancestors('Languedoc'), []);
  assert.deepEqual(ancestors('Lieu inventé'), []);
});

test('un vin est dans son lieu et dans tous les lieux qui le contiennent (région ou appellation)', () => {
  assert.ok(wineIsWithin({ region: 'Languedoc', appellation: 'Corbières' }, 'Languedoc'));
  assert.ok(wineIsWithin({ region: '', appellation: 'Corbières' }, 'Languedoc'), 'région vide : l’appellation suffit');
  assert.ok(wineIsWithin({ region: 'Médoc', appellation: 'Pauillac' }, 'Bordeaux'));
  assert.ok(wineIsWithin({ region: 'Languedoc', appellation: '' }, 'languedoc'));
  assert.ok(!wineIsWithin({ region: 'Languedoc', appellation: 'Corbières' }, 'Roussillon'));
  assert.ok(!wineIsWithin({ region: 'Bordeaux', appellation: '' }, 'Médoc'), 'le parent ne contient pas l’enfant à l’envers');
});

test('région proposée depuis l’appellation : le parent le plus proche qui est une région', () => {
  assert.equal(regionFor('Corbières'), 'Languedoc');
  assert.equal(regionFor('Pauillac'), 'Médoc');
  assert.equal(regionFor('Pommard'), 'Bourgogne');
  assert.equal(regionFor('Languedoc'), '', 'déjà une région : rien à remplir');
  assert.equal(regionFor('Appellation inventée'), '');
});

test('filtre Région : choisir un lieu montre aussi les vins des lieux qu’il contient', () => {
  const { d } = fixture();
  const d2 = withWine(d, 'Pommard Fictif', { region: '', appellation: 'Corbières' });
  const items = buildItems(d2);
  const names = (regions) => applyFilters(items, { ...emptyFilters(), scope: 'tous', regions }).map((i) => i.wine.name);
  assert.ok(names(['Languedoc']).includes('Pommard Fictif'));
  assert.ok(names(['Corbières']).includes('Pommard Fictif'));
  assert.ok(names(['Bordeaux']).includes('Pauillac Fictif'), 'Médoc est dans Bordeaux');
  assert.ok(!names(['Médoc']).includes('Sauternes Fictif'), 'Bordeaux n’est pas dans Médoc');
  assert.ok(!names(['Roussillon']).includes('Pommard Fictif'));
});

test('liste du filtre Région : propose aussi les lieux qui contiennent ceux de la cave', () => {
  const { d } = fixture();
  const d2 = withWine(d, 'Pommard Fictif', { region: '', appellation: 'Corbières' });
  const list = facetValues(buildItems(d2), 'region');
  assert.ok(list.includes('Languedoc'), 'parent de l’appellation');
  assert.ok(list.includes('Bordeaux') && list.includes('Médoc'));
  assert.equal(new Set(list.map(fold)).size, list.length);
});

test('carte : une région compte les bouteilles des lieux qu’elle contient', () => {
  const { d } = fixture();
  const bordeaux = (data) => regionTiles(data).find((t) => t.region === 'Bordeaux');
  const medoc = (data) => regionTiles(data).find((t) => t.region === 'Médoc');
  assert.ok(bordeaux(d).bottles >= medoc(d).bottles && medoc(d).bottles > 0, 'le Médoc est compté dans Bordeaux');
  const d2 = withWine(d, 'Pommard Fictif', { region: '', appellation: 'Corbières' });
  assert.equal(regionTiles(d2).find((t) => t.region === 'Languedoc').bottles, 4);
  assert.ok(winesInRegion(d2, 'Languedoc').some((i) => i.wine.name === 'Pommard Fictif'));
  assert.equal(unmappedBottles(d2), 0, 'rattaché à une région connue : pas « hors carte »');
});

test('répartition par région : même règle que le filtre, chaque chiffre annoncé est ce que le lien « Voir dans Ma cave » ouvre', async () => {
  const { stockBy } = await import('../js/stats.js');
  const { d } = fixture();
  const d2 = withWine(d, 'Pommard Fictif', { region: '', appellation: 'Corbières' });
  const rows = stockBy(d2, 'region');
  const label = (l) => rows.find((r) => r.label === l)?.count;
  assert.equal(label('Bordeaux'), 5, 'Bordeaux contient le Médoc (3) et Sauternes (2)');
  assert.equal(label('Médoc'), 3);
  assert.equal(label('Languedoc'), 4, 'appellation seule : comptée dans sa région');
  const items = buildItems(d2);
  for (const r of rows.filter((x) => x.label !== 'Sans région')) {
    const shown = applyFilters(items, { ...emptyFilters(), regions: [r.label] }).reduce((n, i) => n + i.stock, 0);
    assert.equal(shown, r.count, `« ${r.label} » : ${r.count} annoncées, ${shown} dans la liste ouverte`);
  }
  const unknown = stockBy(withWine(d, 'Pommard Fictif', { region: '', appellation: 'Appellation inventée' }), 'region');
  assert.equal(unknown.find((r) => r.label === 'Sans région').count, 4);
});

test('profil de goût par région : même règle que le filtre', async () => {
  const { tasteProfile } = await import('../js/stats.js');
  const { d } = fixture();
  const items = buildItems(d);
  for (const r of tasteProfile(d, 'region').rows) {
    const rated = applyFilters(items, { ...emptyFilters(), scope: 'tous', regions: [r.label] }).filter((i) => i.rating != null).length;
    assert.equal(rated, r.count, `« ${r.label} »`);
  }
});
