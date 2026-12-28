import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CURRENCIES, DEFAULT_CURRENCY, formatMoney } from '../js/util.js';
import { emptyData, validateData } from '../js/model.js';
import { newWine, addWine } from '../js/wine.js';
import { addEntry, lastCurrency } from '../js/cellar.js';

const norm = (s) => s.replace(/[\u00a0\u202f]/g, ' ');

function setup() {
  let d = emptyData();
  const w = newWine({ name: 'Pommard Fictif', type: 'rouge' });
  d = addWine(d, w, 1);
  return { d, w, cave: d.caves[0].id };
}
const entry = (w, cave, extra = {}) => ({
  wineId: w.id, size: 75, qty: 2, date: '2026-12-20', origin: 'achat', price: 18.5,
  placements: [{ caveId: cave, casier: 'A1', rangee: '', qty: 2 }], ...extra,
});

test('devises proposées : euro par défaut, francs suisses, dollars, livres… sans doublon', () => {
  assert.equal(DEFAULT_CURRENCY, 'EUR');
  const codes = CURRENCIES.map((c) => c.code);
  assert.ok(['EUR', 'CHF', 'USD', 'GBP'].every((c) => codes.includes(c)));
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(CURRENCIES.every((c) => /^[A-Z]{3}$/.test(c.code) && c.label.length > 3));
});

test('formatMoney : montant avec sa devise, virgule décimale ; sans devise = euro (anciennes entrées)', () => {
  assert.equal(norm(formatMoney(18.5, 'EUR')), '18,50 €');
  assert.equal(norm(formatMoney(18.5)), '18,50 €');
  assert.equal(norm(formatMoney(18.5, undefined)), '18,50 €');
  assert.match(norm(formatMoney(18.5, 'CHF')), /^18,50 CHF$/);
  assert.match(norm(formatMoney(1250, 'USD')), /^1 ?250,00 \$/);
  assert.match(norm(formatMoney(1200, 'JPY')), /^1 ?200 /, 'le yen n\'a pas de décimales');
  assert.equal(norm(formatMoney(18.5, 'XXX-inconnue')), '18,50 €', 'devise illisible : on retombe sur l\'euro plutôt que de planter');
});

test('addEntry : la devise est gardée avec le prix, euro par défaut, devise inconnue refusée', () => {
  const { d, w, cave } = setup();
  const chf = addEntry(d, entry(w, cave, { currency: 'CHF' }), 2);
  assert.equal(chf.lots[0].currency, 'CHF');
  assert.equal(chf.lots[0].price, 18.5);
  assert.equal(addEntry(d, entry(w, cave), 2).lots[0].currency, 'EUR', 'sans devise : euro');
  assert.equal(addEntry(d, entry(w, cave, { price: null, currency: 'USD' }), 2).lots[0].currency, 'USD');
  assert.throws(() => addEntry(d, entry(w, cave, { currency: 'ZZZ' }), 2), /devise/i);
  assert.throws(() => addEntry(d, entry(w, cave, { currency: 'chf ' }), 2), /devise/i, 'le code doit être exact');
  assert.deepEqual(validateData(chf), []);
});

test('lastCurrency : la dernière devise utilisée avec un prix, sinon l\'euro', () => {
  const { d, w, cave } = setup();
  assert.equal(lastCurrency(d), 'EUR');
  const d1 = addEntry(d, entry(w, cave, { currency: 'CHF' }), 2);
  assert.equal(lastCurrency(d1), 'CHF');
  const d2 = addEntry(d1, entry(w, cave, { price: null, currency: 'USD', placements: [{ caveId: cave, casier: 'A2', rangee: '', qty: 2 }] }), 3);
  assert.equal(lastCurrency(d2), 'CHF', 'une entrée sans prix ne change pas la devise habituelle');
  const old = { ...d1, lots: d1.lots.map(({ currency, ...rest }) => rest) };
  assert.equal(lastCurrency(old), 'EUR', 'anciennes entrées sans devise : euro');
});
