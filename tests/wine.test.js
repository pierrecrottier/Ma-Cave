import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WINE_TYPES, emptyData, newWine, validateWine, addWine, updateWine, listWines, canonicalGrape,
} from '../js/wine.js';

const base = () => newWine({ name: 'Château Fictif', type: 'rouge', vintage: 2018 });

test('types de vin : les sept du cahier', () => {
  assert.deepEqual(WINE_TYPES, ['rouge', 'blanc sec', 'blanc moelleux', 'blanc effervescent', 'rosé', 'rosé moelleux', 'rosé effervescent']);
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

test('emptyData', () => {
  assert.deepEqual(emptyData(), { schemaVersion: 1, wines: [], settings: { lastBackupAt: null, lastChangeAt: null, firstUnsavedChangeAt: null } });
});

test('firstUnsavedChangeAt garde la plus ancienne modification non sauvegardée', () => {
  const w = base();
  let d = addWine(emptyData(), w, 100);
  d = updateWine(d, w.id, { region: 'Rhône' }, 200);
  assert.equal(d.settings.firstUnsavedChangeAt, 100);
  assert.equal(d.settings.lastChangeAt, 200);
});

import { validateData } from '../js/wine.js';

test('validateData accepte une cave valide et vide', () => {
  assert.deepEqual(validateData(emptyData()), []);
  assert.deepEqual(validateData(addWine(emptyData(), newWine({ name: 'x', type: 'rouge' }), 1)), []);
});

test('validateData refuse les contenus mal formés', () => {
  const bons = addWine(emptyData(), newWine({ name: 'x', type: 'rouge' }), 1);
  for (const bad of [
    null, 'texte', [], {}, { schemaVersion: 2, wines: [], settings: {} },
    { schemaVersion: 1, wines: 'x', settings: {} },
    { schemaVersion: 1, wines: [], settings: null },
    { ...bons, wines: [{ ...bons.wines[0], grapes: 'Merlot' }] },
    { ...bons, wines: [{ ...bons.wines[0], name: 42 }] },
    { ...bons, wines: [{ ...bons.wines[0], producer: null }] },
    { ...bons, wines: [null] },
  ]) assert.ok(validateData(bad).length > 0, JSON.stringify(bad));
});
