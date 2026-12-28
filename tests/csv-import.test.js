import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData, validateData } from '../js/model.js';
import { newWine, addWine } from '../js/wine.js';
import { wineStock } from '../js/cellar.js';
import { parseCsv, guessMapping, buildImportPlan, applyImportPlan, FIELDS } from '../js/csv-import.js';

const CSV = '\uFEFFWine name,Winery,Vintage,Region,Country,Quantity,Your Rating,Review,Date\r\n'
  + 'Pommard Fictif,Domaine Alpha,2019,Bourgogne,France,3,4.5,"Soyeux, ""cerise""",2026-05-01\r\n'
  + 'Riesling Fictif,Domaine Bêta,N.V.,Alsace,France,,3,,\r\n'
  + ',Domaine Sans Nom,2018,,,1,,,\r\n'
  + 'Vin Daté,Domaine Gamma,20x8,,,1,,,\r\n'
  + 'Pommard Fictif,Domaine Alpha,2019,Bourgogne,France,1,4,,\r\n'
  + 'Note Folle,Domaine Delta,2020,,,,9,,\r\n'
  + '"Multi\nligne",Domaine Epsilon,2021,,,2,,"a\nb",\r\n';

test('parseCsv : BOM, guillemets, virgule dans un champ, retours à la ligne, CRLF', () => {
  const p = parseCsv(CSV);
  assert.equal(p.headers[0], 'Wine name');
  assert.equal(p.rows.length, 7);
  assert.equal(p.rows[0][7], 'Soyeux, "cerise"');
  assert.equal(p.rows[6][0], 'Multi\nligne');
  assert.equal(p.rows[6][7], 'a\nb');
});

test('parseCsv : détecte le point-virgule et la tabulation, ignore les lignes vides', () => {
  assert.deepEqual(parseCsv('a;b;c\n1;2;3\n\n4;5;6\n').rows, [['1', '2', '3'], ['4', '5', '6']]);
  assert.deepEqual(parseCsv('a\tb\n1\t2').headers, ['a', 'b']);
  assert.deepEqual(parseCsv('').rows, []);
});

test('guessMapping propose des colonnes sans rien imposer', () => {
  const m = guessMapping(parseCsv(CSV).headers);
  assert.equal(m.name, 0); assert.equal(m.producer, 1); assert.equal(m.vintage, 2);
  assert.equal(m.region, 3); assert.equal(m.country, 4); assert.equal(m.quantity, 5);
  assert.equal(m.rating, 6); assert.equal(m.comment, 7); assert.equal(m.date, 8);
  assert.equal(m.grapes, -1);
  assert.ok(FIELDS.find((f) => f.id === 'name').required);
});

test('aperçu : lignes à ajouter, doublons et lignes rejetées signalés avec leur numéro', () => {
  const p = parseCsv(CSV);
  const plan = buildImportPlan(emptyData(), p, guessMapping(p.headers));
  assert.deepEqual(plan.items.map((i) => i.wine.name), ['Pommard Fictif', 'Riesling Fictif', 'Note Folle', 'Multi\nligne']);
  assert.equal(plan.items[0].wine.vintage, 2019);
  assert.equal(plan.items[1].wine.vintage, null, 'N.V. = sans millésime');
  assert.deepEqual(plan.rejected.map((r) => r.line), [4, 5]);
  assert.match(plan.rejected[0].reason, /nom/i);
  assert.match(plan.rejected[1].reason, /millésime/i);
  assert.deepEqual(plan.duplicates.map((r) => r.line), [6]);
  assert.match(plan.warnings.map((w) => w.reason).join(' '), /note/i);
  assert.equal(plan.items.find((i) => i.wine.name === 'Note Folle').tasting, null, 'note 9 ignorée avec avertissement');
});

test('doublon avec un vin déjà en cave', () => {
  const p = parseCsv('name,vintage\nPommard Fictif,2019\nPOMMARD fictif,2018');
  const d = addWine(emptyData(), newWine({ name: 'Pommard Fictif', type: 'rouge', vintage: 2019 }), 1);
  const plan = buildImportPlan(d, p, { name: 0, vintage: 1 });
  assert.equal(plan.duplicates.length, 1);
  assert.equal(plan.items.length, 1);
});

test('import : vins, notes (y compris vins absents de la cave) et quantités rangées dans une cave', () => {
  const p = parseCsv(CSV);
  const d = emptyData();
  const plan = buildImportPlan(d, p, guessMapping(p.headers));
  const d2 = applyImportPlan(d, plan, { caveId: d.caves[0].id, casier: 'À ranger' }, 99);
  assert.equal(d2.wines.length, 4);
  const pom = d2.wines.find((w) => w.name === 'Pommard Fictif');
  assert.equal(wineStock(d2, pom.id), 3);
  const rie = d2.wines.find((w) => w.name === 'Riesling Fictif');
  assert.equal(wineStock(d2, rie.id), 0, 'sans quantité : vin noté hors cave');
  assert.equal(d2.tastings.length, 2);
  assert.equal(d2.tastings.find((t) => t.wineId === pom.id).comment, 'Soyeux, "cerise"');
  assert.equal(d2.tastings.find((t) => t.wineId === pom.id).date, '2026-05-01');
  assert.deepEqual(validateData(d2), []);
  assert.equal(d.wines.length, 0);
});

test('type deviné depuis le texte, rouge par défaut avec avertissement', () => {
  const p = parseCsv('name,type\nA,White\nB,Rosé\nC,Sparkling\nD,Dessert\nE,Truc');
  const plan = buildImportPlan(emptyData(), p, { name: 0, type: 1 });
  assert.deepEqual(plan.items.map((i) => i.wine.type), ['blanc sec', 'rosé', 'blanc effervescent', 'blanc moelleux', 'rouge']);
  assert.equal(plan.warnings.length, 1);
});

test('un guillemet au milieu d\'un champ ne devient pas une citation', () => {
  const p = parseCsv('name,vintage\nCuvée 5" noire,2019\nAutre,2020\n');
  assert.equal(p.rows.length, 2);
  assert.equal(p.rows[0][0], 'Cuvée 5" noire');
});

test('première ligne vide : le séparateur est lu sur la première ligne non vide', () => {
  const p = parseCsv('\n\nname,vintage\nA,2019\n');
  assert.deepEqual(p.headers, ['name', 'vintage']);
});

test('millésime hors 1000–2999 rejeté ; date américaine ignorée avec avertissement ; commentaire sans note signalé', () => {
  const p = parseCsv('name,vintage,rating,review,date\nA,9999,,,\nB,2020,4,ok,12/25/2020\nC,2020,,Très bon,\n');
  const plan = buildImportPlan(emptyData(), p, { name: 0, vintage: 1, rating: 2, comment: 3, date: 4 });
  assert.deepEqual(plan.rejected.map((r) => r.line), [2]);
  assert.equal(plan.items[0].tasting.date, null);
  assert.ok(plan.warnings.some((w) => w.line === 3 && /date/i.test(w.reason)));
  assert.ok(plan.warnings.some((w) => w.line === 4 && /commentaire/i.test(w.reason)));
  const d = applyImportPlan(emptyData(), plan, { caveId: emptyData().caves[0].id }, 5);
  assert.deepEqual(validateData(d), []);
});

test('cépages importés : orthographe unifiée avec la liste connue', () => {
  const p = parseCsv('name,grapes\nA,cabernet SAUVIGNON; merlot\n');
  const plan = buildImportPlan(emptyData(), p, { name: 0, grapes: 1 });
  assert.deepEqual(plan.items[0].wine.grapes, ['Cabernet sauvignon', 'Merlot']);
});
