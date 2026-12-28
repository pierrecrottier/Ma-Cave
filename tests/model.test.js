import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData, migrate, validateData, SCHEMA_VERSION } from '../js/model.js';
import { newWine, addWine } from '../js/wine.js';

test('emptyData v2 : une cave par défaut, tous les tableaux présents', () => {
  const d = emptyData();
  assert.equal(d.schemaVersion, SCHEMA_VERSION);
  assert.equal(SCHEMA_VERSION, 2);
  assert.equal(d.caves.length, 1);
  assert.equal(d.caves[0].name, 'Ma cave');
  for (const k of ['wines', 'lots', 'placements', 'movements', 'tastings', 'wishes']) assert.deepEqual(d[k], []);
  assert.equal(d.settings.lastBackupAt, null);
});

test('migrate : une cave v1 devient v2 sans rien perdre', () => {
  const w = newWine({ name: 'Pommard Fictif', type: 'rouge', grapes: ['Pinot noir'] });
  const v1 = { schemaVersion: 1, wines: [w], settings: { lastBackupAt: 5, lastChangeAt: 6, firstUnsavedChangeAt: 6 } };
  const v2 = migrate(v1);
  assert.equal(v2.schemaVersion, 2);
  assert.deepEqual(v2.wines, [w]);
  assert.equal(v2.caves.length, 1);
  assert.deepEqual(v2.settings, v1.settings);
  assert.deepEqual(validateData(v2), []);
  assert.equal(v1.schemaVersion, 1, 'l\'original n\'est pas modifié');
});

test('migrate : une cave déjà v2 est renvoyée telle quelle', () => {
  const d = emptyData();
  assert.equal(migrate(d), d);
});

test('migrate : une version future ou inconnue est refusée', () => {
  assert.throws(() => migrate({ schemaVersion: 99, wines: [] }), /version/i);
  assert.throws(() => migrate(null));
});

test('validateData accepte une cave valide', () => {
  assert.deepEqual(validateData(addWine(emptyData(), newWine({ name: 'x', type: 'rouge' }), 1)), []);
});

test('validateData refuse les contenus mal formés', () => {
  const bon = addWine(emptyData(), newWine({ name: 'x', type: 'rouge' }), 1);
  const cases = [
    null, 'texte', [], {}, { ...bon, schemaVersion: 1 }, { ...bon, wines: 'x' }, { ...bon, caves: null },
    { ...bon, lots: {} }, { ...bon, settings: null },
    { ...bon, wines: [{ ...bon.wines[0], grapes: 'Merlot' }] },
    { ...bon, wines: [{ ...bon.wines[0], name: 42 }] },
    { ...bon, wines: [{ ...bon.wines[0], producer: null }] },
    { ...bon, wines: [null] },
    { ...bon, lots: [{ id: 'l', wineId: 'inconnu', qty: 1 }] },
    { ...bon, placements: [{ id: 'p', lotId: 'inconnu', caveId: bon.caves[0].id, qty: 1 }] },
    { ...bon, movements: [{ id: 'm', placementId: 'inconnu', qty: 1 }] },
    { ...bon, tastings: [{ id: 't', wineId: 'inconnu', rating: 3 }] },
  ];
  for (const bad of cases) assert.ok(validateData(bad).length > 0, JSON.stringify(bad)?.slice(0, 80));
});
