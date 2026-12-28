import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeBottles, wineStock, deleteWine, wineDeletionImpact } from '../js/cellar.js';
import { validateData } from '../js/model.js';
import { fixture } from './fixture.js';

test('supprimer une fiche : le vin, ses entrées, emplacements, sorties et notes disparaissent, les autres vins sont intacts', () => {
  const { d, wines } = fixture();
  const placement = d.placements.find((p) => d.lots.find((l) => l.id === p.lotId).wineId === wines.pom.id);
  const withMove = removeBottles(d, { placementId: placement.id, qty: 1, reason: 'bu', date: '2026-06-01' }, 10);
  const stockOthers = [wines.pau, wines.sau, wines.rie].map((w) => wineStock(withMove, w.id));
  const impact = wineDeletionImpact(withMove, wines.pom.id);
  assert.deepEqual(impact, { bottles: 3, entries: 1, movements: 1, tastings: 1 });
  const out = deleteWine(withMove, wines.pom.id, 99);
  assert.ok(!out.wines.some((w) => w.id === wines.pom.id));
  assert.ok(!out.lots.some((l) => l.wineId === wines.pom.id));
  assert.ok(!out.placements.some((p) => p.id === placement.id));
  assert.equal(out.movements.length, 0);
  assert.ok(!out.tastings.some((t) => t.wineId === wines.pom.id));
  assert.deepEqual([wines.pau, wines.sau, wines.rie].map((w) => wineStock(out, w.id)), stockOthers);
  assert.equal(out.tastings.length, withMove.tastings.length - 1);
  assert.equal(out.settings.lastChangeAt, 99);
  assert.doesNotThrow(() => validateData(out));
  assert.equal(withMove.wines.length, out.wines.length + 1, 'les données d’origine ne sont pas modifiées');
});

test('supprimer une fiche sans entrée (vin noté hors cave) et une fiche inconnue', () => {
  const { d, wines } = fixture();
  assert.deepEqual(wineDeletionImpact(d, wines.hors.id), { bottles: 0, entries: 0, movements: 0, tastings: 1 });
  const out = deleteWine(d, wines.hors.id, 5);
  assert.equal(out.tastings.some((t) => t.wineId === wines.hors.id), false);
  assert.throws(() => deleteWine(d, 'inconnu', 5), /introuvable/i);
});
