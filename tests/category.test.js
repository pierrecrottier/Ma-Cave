import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newWine, addWine, validateWine, CATEGORIES, SPIRIT_KINDS, WINE_TYPES, categoryOf, typesFor, vintageText } from '../js/wine.js';
import { buildItems, applyFilters, emptyFilters, facetValues, activeFilterCount } from '../js/query.js';
import { totals, stockBy, stockByCave, scopeCategory, regionTiles } from '../js/stats.js';
import { suggestForDish } from '../js/plat.js';
import { exportForAI } from '../js/ai-export.js';
import { addEntry } from '../js/cellar.js';
import { validateData } from '../js/model.js';
import { fixture } from './fixture.js';

function withGin() {
  const f = fixture();
  const gin = newWine({ name: 'Gin Fictif', category: 'spiritueux', type: 'gin', country: 'Écosse', region: 'Highlands', producer: { name: 'Distillerie Test', address: '' }, age: null, grapes: ['Pinot noir'], drinkFrom: 2020, drinkTo: 2030 });
  let d = addWine(f.d, gin, 5);
  d = addEntry(d, { wineId: gin.id, size: 70, qty: 2, origin: 'achat', date: '2026-02-01', placements: [{ caveId: f.c1, casier: 'D1', qty: 2 }] }, 6);
  return { ...f, d, gin };
}

test('catégories : vin par défaut, genres de spiritueux, un vin ancien sans catégorie reste un vin', () => {
  assert.deepEqual(CATEGORIES, ['vin', 'spiritueux']);
  assert.ok(['gin', 'whisky', 'rhum', 'calvados'].every((k) => SPIRIT_KINDS.includes(k)));
  assert.equal(SPIRIT_KINDS.at(-1), 'autre spiritueux', '« autre » reste en dernier');
  const w = newWine({ name: 'A' });
  assert.equal(w.category, 'vin');
  assert.equal('abv' in w, false, 'plus de degré d’alcool');
  assert.equal(categoryOf({ name: 'Ancien vin', type: 'rouge' }), 'vin');
  assert.deepEqual(typesFor('vin'), WINE_TYPES);
  assert.deepEqual(typesFor('spiritueux'), SPIRIT_KINDS);
  assert.equal(vintageText({ category: 'vin', vintage: null }), 'NM');
  assert.equal(vintageText({ category: 'spiritueux', vintage: null }), '');
  assert.equal(vintageText({ category: 'spiritueux', vintage: 2012 }), '2012');
});

test('spiritueux : cépages et période à boire vidés, genre et âge validés ; le degré n’existe plus', () => {
  const g = newWine({ name: 'Gin', category: 'spiritueux', type: 'gin', abv: '43,5', age: 12, grapes: ['Merlot'], drinkFrom: 2020, drinkTo: 2030 });
  assert.deepEqual(g.grapes, []);
  assert.equal(g.drinkFrom, null);
  assert.equal(g.drinkTo, null);
  assert.equal('abv' in g, false, 'un degré fourni est écarté');
  assert.deepEqual(validateWine(g), []);
  assert.ok(validateWine(newWine({ name: 'X', category: 'spiritueux', type: 'rouge' })).some((e) => /genre/i.test(e)));
  assert.ok(validateWine(newWine({ name: 'X', type: 'gin' })).some((e) => /type de vin/i.test(e)));
  assert.ok(validateWine(newWine({ name: 'X', category: 'spiritueux', type: 'gin', age: 1.5 })).some((e) => /âge/i.test(e)));
  assert.equal(newWine({ name: 'V', age: 3 }).age, null, 'l’âge ne concerne que les spiritueux');
});

test('liste et filtres : sélecteur Tous / Vins / Spiritueux, compteur de filtres inchangé', () => {
  const { d, gin } = withGin();
  const items = buildItems(d, 2026);
  assert.equal(items.find((i) => i.wine.id === gin.id).category, 'spiritueux');
  const f = emptyFilters();
  assert.equal(f.category, 'tous');
  assert.equal(applyFilters(items, f).length, 5, 'la cave : 4 vins en stock + le gin');
  assert.deepEqual(applyFilters(items, { ...f, category: 'spiritueux' }).map((i) => i.wine.name), ['Gin Fictif']);
  assert.equal(applyFilters(items, { ...f, category: 'vin' }).length, 4);
  assert.equal(activeFilterCount({ ...f, category: 'spiritueux' }), 0);
  assert.equal(applyFilters(items, { ...f, q: 'spiritueux' }).length, 1, 'le mot « spiritueux » trouve les spiritueux');
  assert.equal(applyFilters(items, { ...f, q: 'highlands' }).length, 1);
  assert.deepEqual(facetValues(items.filter((i) => i.category === 'spiritueux'), 'type'), ['gin']);
  assert.ok(!facetValues(items.filter((i) => i.category === 'vin'), 'type').includes('gin'));
  assert.equal(items.find((i) => i.wine.id === gin.id).status, 'inconnu');
});

test('stats : chaque catégorie a ses propres totaux, la carte ne compte que les vins', () => {
  const { d } = withGin();
  assert.equal(totals(d).bottles, 17);
  assert.equal(totals(scopeCategory(d, 'spiritueux')).bottles, 2);
  assert.equal(totals(scopeCategory(d, 'vin')).bottles, 15);
  assert.equal(totals(scopeCategory(d, 'tous')).bottles, 17);
  assert.deepEqual(stockBy(scopeCategory(d, 'spiritueux'), 'type'), [{ label: 'Gin', count: 2 }]);
  assert.ok(!stockBy(scopeCategory(d, 'vin'), 'type').some((r) => r.label === 'Gin'));
  // Le Médoc est dans Bordeaux : ses bouteilles comptent sur les deux cases, mais jamais celles du gin.
  const tiles = regionTiles(scopeCategory(d, 'vin'));
  assert.equal(tiles.reduce((n, t) => n + t.bottles, 0), 15 + tiles.find((t) => t.region === 'Médoc').bottles);
  assert.equal(regionTiles(scopeCategory(d, 'spiritueux')).reduce((n, t) => n + t.bottles, 0), 0);
});

test('du plat au vin : jamais de spiritueux ; export IA : âge, sans « sans millésime »', () => {
  const { d, gin } = withGin();
  assert.ok(!suggestForDish(d, 'apero', 2026).some((s) => s.item.wine.id === gin.id));
  const text = exportForAI(d, { have: true, quantities: true });
  assert.match(text, /Highlands|Gin Fictif/);
  const line = text.split('\n').find((l) => l.includes('Gin Fictif'));
  assert.doesNotMatch(line, /sans millésime/);
  assert.match(line, /gin/);
  assert.doesNotMatch(line, /%/, 'plus de degré dans l’export IA');
  assert.doesNotMatch(line, /Distillerie Test/, 'jamais le producteur dans l’export IA');
  const old = d.wines.find((w) => w.name === 'Riesling Fictif');
  assert.match(text.split('\n').find((l) => l.includes('Alsace Grand Cru')), /sans millésime/);
  assert.ok(old);
});

test('une cave avec spiritueux reste valide (même version de modèle)', () => {
  const { d } = withGin();
  assert.doesNotThrow(() => validateData(d));
});

test('stats par catégorie : les caves et les notes suivent la catégorie choisie', () => {
  const { d, c1 } = withGin();
  const sp = scopeCategory(d, 'spiritueux');
  assert.equal(stockByCave(sp).find((c) => c.id === c1).count, 2);
  assert.equal(stockByCave(scopeCategory(d, 'vin')).find((c) => c.id === c1).count, 11);
  assert.equal(sp.tastings.length, 0);
  assert.equal(scopeCategory(d, 'vin').tastings.length, 3);
});
