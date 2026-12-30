import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData, validateData } from '../js/model.js';
import { newWine, addWine } from '../js/wine.js';
import {
  addCave, renameCave, deleteCave, addEntry, wineStock, placementStock, caveStock, wineLocations,
  removeBottles, cancelMovement, transfer, isOffCellar, lotsOfWine, movementsOfWine, MOVEMENT_REASONS, UNSORTED, updateLot, entryPlacements,
} from '../js/cellar.js';

function base() {
  let d = emptyData();
  const w = newWine({ name: 'Pommard Fictif', type: 'rouge' });
  d = addWine(d, w, 1);
  return { d, w, cave: d.caves[0].id };
}
const entry = (w, cave, extra = {}) => ({
  wineId: w.id, size: 75, qty: 6, date: '2026-12-20', origin: 'achat', price: 18.5, place: 'Cave des Halles',
  boughtOn: '2026-12-18', placements: [{ caveId: cave, casier: 'B2', rangee: '', qty: 6 }], ...extra,
});

test('caves : créer, renommer, refuser les doublons et les noms vides', () => {
  let d = emptyData();
  d = addCave(d, { name: 'Cave du sous-sol', comment: 'Frais' }, 1);
  assert.equal(d.caves.length, 2);
  const id = d.caves[1].id;
  d = renameCave(d, id, 'Maison de campagne', 2);
  assert.equal(d.caves[1].name, 'Maison de campagne');
  assert.throws(() => addCave(d, { name: '  ' }, 3));
  assert.throws(() => addCave(d, { name: 'maison de CAMPAGNE' }, 3));
  assert.throws(() => renameCave(d, 'inconnue', 'x', 3));
});

test('caves : on ne supprime une cave que si elle est vide, et jamais la dernière', () => {
  const { d: d0, w, cave } = base();
  let d = addCave(d0, { name: 'Autre cave' }, 1);
  const autre = d.caves[1].id;
  d = addEntry(d, entry(w, cave), 2);
  assert.throws(() => deleteCave(d, cave), /vide/);
  const d2 = deleteCave(d, autre, 3);
  assert.equal(d2.caves.length, 1);
  assert.throws(() => deleteCave(d2, cave), /vide|dernière/);
  const e = addCave(emptyData(), { name: 'B' }, 1);
  const vide = deleteCave(e, e.caves[0].id, 2);
  assert.equal(vide.caves.length, 1);
  assert.equal(vide.caves[0].name, 'B');
});

test('entrée : crée un lot et un rangement, le stock est calculé', () => {
  const { d, w, cave } = base();
  const d2 = addEntry(d, entry(w, cave), 2);
  assert.equal(d.lots.length, 0, 'entrée non modifiée');
  assert.equal(d2.lots.length, 1);
  assert.equal(d2.lots[0].size, 75);
  assert.equal(d2.lots[0].price, 18.5);
  assert.equal(wineStock(d2, w.id), 6);
  assert.equal(caveStock(d2, cave), 6);
  assert.deepEqual(validateData(d2), []);
});

test('entrée : cadeau sans prix et sans lieu s\'enregistre', () => {
  const { d, w, cave } = base();
  const d2 = addEntry(d, entry(w, cave, { origin: 'offert', price: null, place: '', boughtOn: '', offeredBy: 'Camille', qty: 2, placements: [{ caveId: cave, casier: 'A1', qty: 2 }] }), 2);
  assert.equal(d2.lots[0].offeredBy, 'Camille');
  assert.equal(d2.lots[0].price, null);
  assert.equal(wineStock(d2, w.id), 2);
});

test('entrée : contenances libres (37,5 / 75 / 150 / 50) acceptées, 0 ou négatif refusé', () => {
  const { d, w, cave } = base();
  for (const size of [37.5, 75, 150, 50, 62.5]) addEntry(d, entry(w, cave, { size }), 2);
  for (const size of [0, -75, NaN, null]) assert.throws(() => addEntry(d, entry(w, cave, { size }), 2));
});

test('entrée : validations (quantité, origine, vin, cave, casier, total réparti)', () => {
  const { d, w, cave } = base();
  assert.throws(() => addEntry(d, entry(w, cave, { qty: 0, placements: [] }), 2));
  assert.throws(() => addEntry(d, entry(w, cave, { qty: 1.5 }), 2));
  assert.throws(() => addEntry(d, entry(w, cave, { origin: 'troc' }), 2));
  assert.throws(() => addEntry(d, entry({ id: 'inconnu' }, cave), 2));
  assert.throws(() => addEntry(d, entry(w, cave, { placements: [{ caveId: 'x', casier: 'A', qty: 6 }] }), 2));
  assert.throws(() => addEntry(d, entry(w, cave, { placements: [{ caveId: cave, casier: 'A', qty: 5 }] }), 2), /réparti|total/i);
});

test('entrée répartie sur plusieurs casiers : un rangement par casier', () => {
  const { d, w, cave } = base();
  const d2 = addEntry(d, entry(w, cave, { placements: [{ caveId: cave, casier: 'B2', qty: 3 }, { caveId: cave, casier: 'B3', rangee: '2', qty: 3 }] }), 2);
  assert.equal(d2.placements.length, 2);
  assert.equal(wineStock(d2, w.id), 6);
  assert.deepEqual(wineLocations(d2, w.id).map((l) => [l.casier, l.qty]), [['B2', 3], ['B3', 3]]);
});

test('un casier accepte deux vins différents', () => {
  const { d, w, cave } = base();
  const w2 = newWine({ name: 'Autre Fictif', type: 'blanc sec' });
  let d2 = addWine(d, w2, 1);
  d2 = addEntry(d2, entry(w, cave, { qty: 2, placements: [{ caveId: cave, casier: 'B2', qty: 2 }] }), 2);
  d2 = addEntry(d2, entry(w2, cave, { qty: 3, placements: [{ caveId: cave, casier: 'B2', qty: 3 }] }), 3);
  assert.equal(caveStock(d2, cave), 5);
  assert.equal(wineStock(d2, w.id), 2);
  assert.equal(wineStock(d2, w2.id), 3);
});

test('sortie : le stock baisse, motif obligatoire, jamais négatif', () => {
  const { d, w, cave } = base();
  const d2 = addEntry(d, entry(w, cave), 2);
  const pid = d2.placements[0].id;
  const d3 = removeBottles(d2, { placementId: pid, qty: 2, reason: 'bu', date: '2026-12-25' }, 3);
  assert.equal(wineStock(d3, w.id), 4);
  assert.equal(placementStock(d3, pid), 4);
  assert.throws(() => removeBottles(d3, { placementId: pid, qty: 5, reason: 'bu', date: '2026-12-25' }, 4), /stock/i);
  assert.throws(() => removeBottles(d3, { placementId: pid, qty: 1, reason: 'jeté', date: '2026-12-25' }, 4));
  assert.throws(() => removeBottles(d3, { placementId: pid, qty: 0, reason: 'bu', date: '2026-12-25' }, 4));
  assert.throws(() => removeBottles(d3, { placementId: 'inconnu', qty: 1, reason: 'bu', date: '2026-12-25' }, 4));
  const d4 = removeBottles(d3, { placementId: pid, qty: 4, reason: 'vendu', date: '2026-12-26' }, 5);
  assert.equal(wineStock(d4, w.id), 0);
  assert.deepEqual(MOVEMENT_REASONS, ['bu', 'offert', 'vendu', 'casse']);
});

test('annulation d\'une sortie : le stock revient, pas de double annulation', () => {
  const { d, w, cave } = base();
  let d2 = addEntry(d, entry(w, cave), 2);
  const pid = d2.placements[0].id;
  d2 = removeBottles(d2, { placementId: pid, qty: 3, reason: 'bu', date: '2026-12-25' }, 3);
  const mid = d2.movements[0].id;
  const d3 = cancelMovement(d2, mid, 4);
  assert.equal(wineStock(d3, w.id), 6);
  assert.equal(d3.movements[0].cancelled, true);
  assert.throws(() => cancelMovement(d3, mid, 5), /déjà/);
  assert.throws(() => cancelMovement(d3, 'inconnu', 5));
});

test('transfert : 2 bouteilles d\'un lot de 6 donnent 4 et 2, total inchangé, sans nouvelle fiche', () => {
  const { d, w, cave } = base();
  const d1 = addCave(d, { name: 'Maison de campagne' }, 1);
  const autre = d1.caves[1].id;
  const d2 = addEntry(d1, entry(w, cave), 2);
  const pid = d2.placements[0].id;
  const d3 = transfer(d2, { placementId: pid, qty: 2, toCaveId: autre, toCasier: 'C1', toRangee: '', date: '2026-12-27' }, 3);
  assert.equal(wineStock(d3, w.id), 6);
  assert.equal(d3.wines.length, 1);
  assert.equal(d3.lots.length, 1);
  assert.equal(placementStock(d3, pid), 4);
  assert.equal(caveStock(d3, cave), 4);
  assert.equal(caveStock(d3, autre), 2);
  assert.deepEqual(wineLocations(d3, w.id).map((l) => l.qty).sort(), [2, 4]);
  assert.deepEqual(validateData(d3), []);
});

test('transfert : même emplacement refusé, quantité trop grande refusée, fusion avec un rangement existant', () => {
  const { d, w, cave } = base();
  let d2 = addEntry(d, entry(w, cave, { placements: [{ caveId: cave, casier: 'B2', qty: 4 }, { caveId: cave, casier: 'B3', qty: 2 }] }), 2);
  const [pB2, pB3] = d2.placements.map((p) => p.id);
  assert.throws(() => transfer(d2, { placementId: pB2, qty: 1, toCaveId: cave, toCasier: 'B2', toRangee: '', date: '2026-12-27' }, 3), /même/);
  assert.throws(() => transfer(d2, { placementId: pB2, qty: 5, toCaveId: cave, toCasier: 'Z', toRangee: '', date: '2026-12-27' }, 3), /stock/i);
  const d3 = transfer(d2, { placementId: pB2, qty: 1, toCaveId: cave, toCasier: 'B3', toRangee: '', date: '2026-12-27' }, 3);
  assert.equal(d3.placements.length, 2, 'fusion : pas de nouveau rangement');
  assert.equal(placementStock(d3, pB3), 3);
  assert.equal(placementStock(d3, pB2), 3);
});

test('annuler un transfert : le stock revient, sauf si l\'arrivée a déjà servi', () => {
  const { d, w, cave } = base();
  let d2 = addEntry(d, entry(w, cave), 2);
  const pid = d2.placements[0].id;
  d2 = transfer(d2, { placementId: pid, qty: 2, toCaveId: cave, toCasier: 'C1', toRangee: '', date: '2026-12-27' }, 3);
  const tid = d2.movements[0].id;
  const back = cancelMovement(d2, tid, 4);
  assert.equal(placementStock(back, pid), 6);
  const dest = d2.placements.find((p) => p.id !== pid).id;
  const used = removeBottles(d2, { placementId: dest, qty: 2, reason: 'bu', date: '2026-12-28' }, 4);
  assert.throws(() => cancelMovement(used, tid, 5), /stock/i);
});

test('wineLocations ignore les rangements vides ; isOffCellar ; lotsOfWine ; movementsOfWine', () => {
  const { d, w, cave } = base();
  assert.equal(isOffCellar(d, w.id), true);
  let d2 = addEntry(d, entry(w, cave, { qty: 2, placements: [{ caveId: cave, casier: 'A1', qty: 2 }] }), 2);
  assert.equal(isOffCellar(d2, w.id), false);
  d2 = removeBottles(d2, { placementId: d2.placements[0].id, qty: 2, reason: 'bu', date: '2026-12-25' }, 3);
  assert.deepEqual(wineLocations(d2, w.id), []);
  assert.equal(isOffCellar(d2, w.id), true, 'dernière bouteille sortie : stock 0 = « hors cave »');
  const d3 = addEntry(d2, entry(w, cave, { qty: 1, placements: [{ caveId: cave, casier: 'A2', qty: 1 }] }), 4);
  assert.equal(isOffCellar(d3, w.id), false, 'une bouteille de retour : il revient dans la cave');
  assert.equal(lotsOfWine(d2, w.id).length, 1);
  assert.equal(movementsOfWine(d2, w.id).length, 1);
});

test('casiersOfCave et casierContents : casiers connus d\'une cave et ce qu\'ils contiennent', async () => {
  const { fixture } = await import('./fixture.js');
  const { casiersOfCave, casierContents } = await import('../js/cellar.js');
  const { d, c1, c2, wines } = fixture();
  assert.deepEqual(casiersOfCave(d, c1), ['A1', 'C1', 'C2']);
  assert.deepEqual(casiersOfCave(d, c2), ['Casier B2']);
  assert.deepEqual(casierContents(d, c1, 'c1').map((x) => [x.wine.id, x.qty]), [[wines.pau.id, 3]], 'insensible à la casse');
  assert.deepEqual(casierContents(d, c1, 'inconnu'), []);
});

test('deleteCave : une cave qui a servi n\'est jamais supprimée (le stock ne change pas)', () => {
  const { d: d0, w, cave } = base();
  let d = addCave(d0, { name: 'Cave B' }, 1);
  const b = d.caves[1].id;
  d = addEntry(d, entry(w, cave), 2);
  const placementId = d.placements[0].id;
  const total = wineStock(d, w.id);
  d = transfer(d, { placementId, qty: total, toCaveId: b, toCasier: 'X1' }, 3);
  assert.equal(caveStock(d, cave), 0);
  assert.throws(() => deleteCave(d, cave, 4), /a servi/);
  assert.equal(wineStock(d, w.id), total);
});

test('casier facultatif : sans casier, les bouteilles vont dans « À ranger »', () => {
  const { d, w, cave } = base();
  for (const casier of ['', '   ', undefined]) {
    const d2 = addEntry(d, entry(w, cave, { placements: [{ caveId: cave, casier, qty: 6 }] }), 2);
    assert.deepEqual(wineLocations(d2, w.id).map((l) => [l.casier, l.qty]), [[UNSORTED, 6]]);
  }
  assert.equal(UNSORTED, 'À ranger');
  // Plusieurs lignes sans casier se regroupent dans « À ranger ».
  const d3 = addEntry(d, entry(w, cave, { placements: [{ caveId: cave, casier: '', qty: 2 }, { caveId: cave, casier: ' ', qty: 4 }] }), 2);
  assert.deepEqual(wineLocations(d3, w.id).map((l) => [l.casier, l.qty]), [[UNSORTED, 6]]);
});

test('modifier une entrée : prix, devise, lieu, dates ; le stock ne bouge pas, ni la contenance si on n’y touche pas', () => {
  const { d, w, cave } = base();
  const d1 = addEntry(d, entry(w, cave), 2);
  const lot = d1.lots[0];
  const d2 = updateLot(d1, lot.id, { date: '2026-12-20', price: '21,5'.replace(',', '.'), currency: 'CHF', place: ' Cave du coin ', boughtOn: '2026-12-19' }, 5);
  const l2 = d2.lots[0];
  assert.deepEqual([l2.date, l2.price, l2.currency, l2.place, l2.boughtOn], ['2026-12-20', 21.5, 'CHF', 'Cave du coin', '2026-12-19']);
  assert.deepEqual([l2.qty, l2.size, l2.origin], [lot.qty, lot.size, lot.origin]);
  assert.equal(wineStock(d2, w.id), wineStock(d1, w.id));
  assert.equal(d1.lots[0].price, lot.price, 'l’original n’est pas modifié');
  assert.equal(updateLot(d1, lot.id, { price: '' }, 5).lots[0].price, null, 'prix vidé : non renseigné');
  assert.ok(d2.settings.lastChangeAt >= 5);
  assert.throws(() => updateLot(d1, 'inconnu', {}, 5), /introuvable/i);
  assert.throws(() => updateLot(d1, lot.id, { price: -3 }, 5), /prix/i);
  assert.throws(() => updateLot(d1, lot.id, { price: 'abc' }, 5), /prix/i);
  assert.throws(() => updateLot(d1, lot.id, { currency: 'XXX' }, 5), /devise/i);
  // Une entrée offerte garde « offert par » et n'a pas de lieu d'achat.
  const d3 = addEntry(d, entry(w, cave, { origin: 'offert', price: null, place: '', boughtOn: '', offeredBy: 'Camille' }), 2);
  const l3 = updateLot(d3, d3.lots[0].id, { offeredBy: ' Léa ', place: 'ignoré', boughtOn: '2026-01-01' }, 5).lots[0];
  assert.deepEqual([l3.offeredBy, l3.place, l3.boughtOn], ['Léa', '', '']);
});

test('modifier la contenance d’une entrée : vaut pour toutes ses bouteilles, sans toucher au stock ni aux autres entrées', () => {
  const { d, w, cave } = base();
  let d1 = addEntry(addEntry(d, entry(w, cave), 2), entry(w, cave), 3);
  const [lot, other] = d1.lots;
  const from = d1.placements.find((p) => p.lotId === lot.id).id;
  d1 = removeBottles(d1, { placementId: from, qty: 1, reason: 'bu' }, 4);
  d1 = transfer(d1, { placementId: from, qty: 1, toCaveId: cave, toCasier: 'Z9' }, 4);
  const d2 = updateLot(d1, lot.id, { size: 150 }, 5);
  assert.deepEqual(d2.lots[0], { ...lot, size: 150 });
  assert.deepEqual(d2.lots[1], other);
  assert.deepEqual([d2.placements, d2.movements], [d1.placements, d1.movements]);
  assert.deepEqual(wineLocations(d2, w.id), wineLocations(d1, w.id));
  assert.equal(d1.lots[0].size, 75, 'l’original n’est pas modifié');
  assert.ok(d2.settings.lastChangeAt >= 5);
  assert.equal(updateLot(d1, lot.id, { size: 62.5 }, 5).lots[0].size, 62.5);
  for (const size of [0, -75, NaN, null, '150']) assert.throws(() => updateLot(d1, lot.id, { size }, 5), /contenance/i);
});

test('modifier les rangements d’une entrée : quantité, casier, ajout, retrait ; jamais moins que ce qui est parti', () => {
  const { d, w, cave } = base();
  let d1 = addEntry(d, entry(w, cave, { qty: 6, placements: [{ caveId: cave, casier: 'A1', qty: 6 }] }), 2);
  const lotId = d1.lots[0].id;
  const a = d1.placements[0].id;
  d1 = removeBottles(d1, { placementId: a, qty: 2, reason: 'bu' }, 3);
  d1 = transfer(d1, { placementId: a, qty: 1, toCaveId: cave, toCasier: 'B2' }, 3);
  assert.deepEqual(entryPlacements(d1, lotId).map((p) => [p.id, p.qty, p.gone]), [[a, 6, 3]]);
  const edit = (placements, from = d1) => updateLot(from, lotId, { placements }, 5);
  const line = (x) => ({ id: a, caveId: cave, casier: 'A1', rangee: '', qty: 6, ...x });
  const where = (x) => wineLocations(x, w.id).map((l) => [l.casier, l.rangee, l.qty]);

  // Quantité : le stock suit, les mouvements ne changent pas.
  const more = edit([line({ qty: 8 })]);
  assert.deepEqual([more.lots[0].qty, wineStock(more, w.id)], [8, 6]);
  assert.deepEqual(more.movements, d1.movements);
  assert.equal(wineStock(edit([line({ qty: 3 })]), w.id), 1, 'le minimum est accepté');
  assert.throws(() => edit([line({ qty: 2 })]), /3 bouteilles en sont déjà parties/);
  assert.throws(() => edit([line({ qty: 0 })]), /quantité/i);

  // Casier corrigé : seules les bouteilles restantes bougent, pas celles déjà transférées.
  assert.deepEqual(where(edit([line({ casier: 'C3', rangee: '2' })])), [['B2', '', 1], ['C3', '2', 3]]);
  assert.deepEqual(where(edit([line({ casier: ' ' })])), [[UNSORTED, '', 3], ['B2', '', 1]].sort((x, y) => x[0].localeCompare(y[0], 'fr', { numeric: true })));
  assert.throws(() => edit([line({ casier: 'b2' })]), /déjà utilisé/);

  // Ajout d'un casier, y compris là où des bouteilles ont été transférées.
  assert.deepEqual(where(edit([line({ qty: 5 }), { caveId: cave, casier: 'D4', qty: 2 }])), [['A1', '', 2], ['B2', '', 1], ['D4', '', 2]]);
  const onB2 = edit([line(), { caveId: cave, casier: 'B2', qty: 2 }]);
  assert.deepEqual(where(onB2), [['A1', '', 3], ['B2', '', 3]]);
  assert.equal(onB2.placements.length, 2);
  assert.throws(() => edit([line(), { caveId: cave, casier: 'a1', qty: 1 }]), /identiques/);

  // Retrait : possible sans mouvement, refusé si des bouteilles en sont parties.
  const two = edit([line(), { caveId: cave, casier: 'D4', qty: 2 }]);
  assert.deepEqual(edit([line()], two).placements.map((p) => p.casier).sort(), ['A1', 'B2']);
  assert.throws(() => edit([{ caveId: cave, casier: 'D4', qty: 9 }]), /déjà parties/);

  // Un mouvement annulé garde son emplacement : la cave reste lisible.
  let c = addEntry(d, entry(w, cave, { qty: 2, placements: [{ caveId: cave, casier: 'A1', qty: 2 }] }), 2);
  c = removeBottles(c, { placementId: c.placements[0].id, qty: 1, reason: 'bu' }, 3);
  c = cancelMovement(c, c.movements[0].id, 4);
  c = updateLot(c, c.lots[0].id, { placements: [{ caveId: cave, casier: 'E5', qty: 1 }] }, 5);
  assert.deepEqual([where(c), c.lots[0].qty], [[['E5', '', 1]], 1]);
  assert.deepEqual(validateData(c), []);
  // Transfert annulé : on peut corriger le casier vers cet emplacement redevenu vide.
  const undone = cancelMovement(d1, d1.movements[1].id, 4);
  assert.deepEqual(where(edit([line({ casier: 'B2' })], undone)), [['B2', '', 4]]);
  assert.throws(() => edit([line({ caveId: 'inconnue' })]), /cave/i);
  assert.throws(() => edit([]), /ranger/i);
});

test('modifier l’origine d’une entrée : achat vers offert et retour', () => {
  const { d, w, cave } = base();
  const d1 = addEntry(d, entry(w, cave), 2);
  const id = d1.lots[0].id;
  const o = updateLot(d1, id, { origin: 'offert', offeredBy: 'Léa', place: 'ignoré' }, 5);
  assert.deepEqual([o.lots[0].origin, o.lots[0].offeredBy, o.lots[0].place, o.lots[0].boughtOn, o.lots[0].price], ['offert', 'Léa', '', '', 18.5]);
  const a = updateLot(o, id, { origin: 'achat', place: 'Caviste' }, 6).lots[0];
  assert.deepEqual([a.origin, a.offeredBy, a.place], ['achat', '', 'Caviste']);
  assert.throws(() => updateLot(d1, id, { origin: 'volé' }, 5), /origine/i);
});
