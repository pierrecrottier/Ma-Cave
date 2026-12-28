import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData } from '../js/model.js';
import {
  WINE_TYPES, newWine, validateWine, addWine, updateWine, listWines, canonicalGrape,
} from '../js/wine.js';

const base = () => newWine({ name: 'Château Fictif', type: 'rouge', vintage: 2018 });

test('types de vin : ceux du cahier et les vins mutés', () => {
  assert.deepEqual(WINE_TYPES, ['rouge', 'rouge muté', 'blanc sec', 'blanc moelleux', 'blanc muté', 'blanc effervescent', 'rosé', 'rosé moelleux', 'rosé effervescent']);
});

test('nom obligatoire', () => {
  assert.ok(validateWine({ ...base(), name: '   ' }).length > 0);
  assert.deepEqual(validateWine(base()), []);
});

test('type hors liste refusé', () => {
  assert.ok(validateWine({ ...base(), type: 'orange' }).length > 0);
});

test('un vin sans millésime est valide', () => {
  assert.deepEqual(validateWine({ ...base(), vintage: null }), []);
});

test('millésime invalide refusé (texte, décimal)', () => {
  assert.ok(validateWine({ ...base(), vintage: 'abc' }).length > 0);
  assert.ok(validateWine({ ...base(), vintage: 2018.5 }).length > 0);
});

test('période : de > à refusé, bornes égales et période absente acceptées', () => {
  assert.ok(validateWine({ ...base(), drinkFrom: 2030, drinkTo: 2025 }).length > 0);
  assert.deepEqual(validateWine({ ...base(), drinkFrom: 2026, drinkTo: 2026 }), []);
  assert.deepEqual(validateWine({ ...base(), drinkFrom: null, drinkTo: null }), []);
  assert.deepEqual(validateWine({ ...base(), drinkFrom: 2026, drinkTo: null }), []);
});

test('identifiants uniques', () => {
  assert.notEqual(base().id, base().id);
});

test('addWine ne modifie pas l\'entrée et met à jour lastChangeAt', () => {
  const d = emptyData();
  const d2 = addWine(d, base(), 1234);
  assert.equal(d.wines.length, 0);
  assert.equal(d2.wines.length, 1);
  assert.equal(d2.settings.lastChangeAt, 1234);
});

test('addWine refuse un vin invalide', () => {
  assert.throws(() => addWine(emptyData(), { ...base(), name: '' }, 1));
});

test('updateWine ne modifie pas l\'original', () => {
  const w = base();
  const d = addWine(emptyData(), w, 1);
  const d2 = updateWine(d, w.id, { region: 'Bordeaux' }, 2);
  assert.equal(d.wines[0].region, '');
  assert.equal(d2.wines[0].region, 'Bordeaux');
  assert.equal(d2.settings.lastChangeAt, 2);
});

test('updateWine : id inconnu ou résultat invalide lèvent une erreur', () => {
  const w = base();
  const d = addWine(emptyData(), w, 1);
  assert.throws(() => updateWine(d, 'inconnu', { region: 'x' }, 2));
  assert.throws(() => updateWine(d, w.id, { name: '' }, 2));
});

test('cépages : ordre conservé, doublons fusionnés sans tenir compte des accents ni de la casse', () => {
  const w = newWine({ name: 'x', type: 'rouge', grapes: ['Merlot', 'Sémillon', 'semillon', 'MERLOT', 'Malbec'] });
  assert.deepEqual(w.grapes, ['Merlot', 'Sémillon', 'Malbec']);
});

test('canonicalGrape reprend l\'orthographe connue', () => {
  assert.equal(canonicalGrape('semillon', ['Merlot', 'Sémillon']), 'Sémillon');
  assert.equal(canonicalGrape('  MERLOT ', ['Merlot']), 'Merlot');
  assert.equal(canonicalGrape('gamay blanc', ['Merlot']), 'Gamay blanc');
});

test('listWines trie par nom (ordre français)', () => {
  let d = emptyData();
  for (const n of ['Zinfandel', 'Éclat', 'Alpha']) d = addWine(d, newWine({ name: n, type: 'rouge' }), 1);
  assert.deepEqual(listWines(d).map((w) => w.name), ['Alpha', 'Éclat', 'Zinfandel']);
});

test('firstUnsavedChangeAt garde la plus ancienne modification non sauvegardée', () => {
  const w = base();
  let d = addWine(emptyData(), w, 100);
  d = updateWine(d, w.id, { region: 'Rhône' }, 200);
  assert.equal(d.settings.firstUnsavedChangeAt, 100);
  assert.equal(d.settings.lastChangeAt, 200);
});

test('les textes de la fiche sont nettoyés : espaces en trop retirés (région, appellation, pays, producteur)', () => {
  const w = newWine({ name: ' Vin ', region: 'Bordeaux ', appellation: ' Pommard', country: 'France ', producer: { name: ' Dom ', address: ' 1 rue ' } });
  assert.deepEqual([w.region, w.appellation, w.country, w.producer.name, w.producer.address], ['Bordeaux', 'Pommard', 'France', 'Dom', '1 rue']);
});

import { parseVintage } from '../js/wine.js';

test('parseVintage : année, « NM » et variantes = sans millésime, le reste est refusé', () => {
  assert.equal(parseVintage('2019'), 2019);
  assert.equal(parseVintage(' 2019 '), 2019);
  for (const nm of ['', '  ', 'NM', 'nm', 'N.M.', 'N M', 'NV', 'nv', 'Non millésimé', 'non millesime', 'sans millésime']) assert.equal(parseVintage(nm), null, nm);
  for (const bad of ['abc', '19', '20190', '2019a', '12/2019']) assert.ok(Number.isNaN(parseVintage(bad)), bad);
  assert.ok(validateWine(newWine({ name: 'X', vintage: parseVintage('abc') })).some((e) => /millésime/.test(e)));
});
