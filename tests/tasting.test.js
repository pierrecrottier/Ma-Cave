import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData, validateData } from '../js/model.js';
import { newWine, addWine } from '../js/wine.js';
import { addEntry, wineStock, isOffCellar } from '../js/cellar.js';
import {
  addTasting, updateTasting, deleteTasting, tastingsOfWine, averageRating, drinkStatus, STATUS_LABELS,
} from '../js/tasting.js';

function base() {
  const w = newWine({ name: 'Pommard Fictif', type: 'rouge' });
  const d = addWine(emptyData(), w, 1);
  return { d, w };
}

test('dégustation : date, note sur 5 (décimales acceptées), commentaire libre', () => {
  const { d, w } = base();
  const d2 = addTasting(d, { wineId: w.id, date: '2026-12-20', rating: 4.5, comment: 'Soyeux, épicé.' }, 2);
  assert.equal(d2.tastings.length, 1);
  assert.equal(d2.tastings[0].comment, 'Soyeux, épicé.');
  assert.deepEqual(validateData(d2), []);
  assert.deepEqual(Object.keys(d2.tastings[0]).sort(), ['comment', 'date', 'id', 'rating', 'wineId']);
});

test('dégustation : validations (note hors 0–5, vin inconnu)', () => {
  const { d, w } = base();
  for (const rating of [0, -1, 5.5, NaN, null, 'x']) assert.throws(() => addTasting(d, { wineId: w.id, date: '2026-12-20', rating }, 2));
  assert.throws(() => addTasting(d, { wineId: 'inconnu', date: '2026-12-20', rating: 3 }, 2));
});

test('un vin dégusté hors cave ne change pas le stock', () => {
  const { d, w } = base();
  const d2 = addTasting(d, { wineId: w.id, date: '2026-12-20', rating: 3 }, 2);
  assert.equal(wineStock(d2, w.id), 0);
  assert.equal(isOffCellar(d2, w.id), true);
  assert.equal(d2.lots.length, 0);
});

test('moyenne, liste triée du plus récent, modification et suppression', () => {
  const { d, w } = base();
  let d2 = addTasting(d, { wineId: w.id, date: '2026-01-10', rating: 3 }, 2);
  d2 = addTasting(d2, { wineId: w.id, date: '2026-06-10', rating: 4 }, 3);
  assert.equal(averageRating(d2, w.id), 3.5);
  assert.equal(averageRating(d, w.id), null);
  assert.deepEqual(tastingsOfWine(d2, w.id).map((t) => t.date), ['2026-06-10', '2026-01-10']);
  const id = d2.tastings[0].id;
  d2 = updateTasting(d2, id, { rating: 5, comment: 'Revu' }, 4);
  assert.equal(d2.tastings[0].rating, 5);
  d2 = deleteTasting(d2, id, 5);
  assert.equal(d2.tastings.length, 1);
  assert.throws(() => updateTasting(d2, 'inconnu', {}, 6));
});

test('statut de dégustation : bornes incluses, inconnu si non saisie', () => {
  const w = (from, to) => ({ drinkFrom: from, drinkTo: to });
  assert.equal(drinkStatus(w(2026, 2030), 2025), 'a-conserver');
  assert.equal(drinkStatus(w(2026, 2030), 2026), 'a-boire');
  assert.equal(drinkStatus(w(2026, 2030), 2030), 'a-boire');
  assert.equal(drinkStatus(w(2026, 2030), 2031), 'apogee-depassee');
  assert.equal(drinkStatus(w(null, null), 2026), 'inconnu');
  assert.equal(drinkStatus(w(2028, null), 2027), 'a-conserver');
  assert.equal(drinkStatus(w(2028, null), 2040), 'a-boire');
  assert.equal(drinkStatus(w(null, 2026), 2026), 'a-boire');
  assert.equal(drinkStatus(w(null, 2026), 2027), 'apogee-depassee');
  assert.deepEqual(STATUS_LABELS, { 'a-conserver': 'À conserver', 'a-boire': 'À boire', 'apogee-depassee': 'Après son apogée', inconnu: 'Période inconnue' });
});

test('un vin sans période affiche « inconnu » et se garde en cave', () => {
  const { d, w } = base();
  const d2 = addEntry(d, { wineId: w.id, size: 75, qty: 1, origin: 'offert', placements: [{ caveId: d.caves[0].id, casier: 'A1', qty: 1 }] }, 2);
  assert.equal(drinkStatus(d2.wines[0], 2026), 'inconnu');
});

test('dégustation : la note se règle au dixième (3,9), arrondie au dixième près', () => {
  const { d, w } = base();
  let d2 = addTasting(d, { wineId: w.id, date: '2026-12-20', rating: 3.9 }, 2);
  assert.equal(d2.tastings[0].rating, 3.9);
  d2 = addTasting(d2, { wineId: w.id, date: '2026-12-21', rating: 4.04 }, 3);
  assert.equal(d2.tastings[1].rating, 4);
  d2 = updateTasting(d2, d2.tastings[0].id, { rating: 3.94 }, 4);
  assert.equal(d2.tastings[0].rating, 3.9);
  assert.throws(() => addTasting(d, { wineId: w.id, date: '2026-12-20', rating: 0.04 }, 2), 'moins de 0,05 : arrondi à 0, refusé');
  assert.ok(Math.abs(averageRating(d2, w.id) - 3.95) < 1e-9, 'moyenne de 3,9 et 4');
});
