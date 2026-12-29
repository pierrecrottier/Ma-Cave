import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData, validateData } from '../js/model.js';
import { newWine, addWine } from '../js/wine.js';
import { wineStock, addCave } from '../js/cellar.js';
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
  assert.deepEqual(plan.duplicates.map((r) => r.line), [], 'le même vin à la ligne 6 est regroupé sur la ligne 2, pas ignoré');
  assert.ok(plan.warnings.some((w) => w.line === 6 && /ligne 2/.test(w.reason)));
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
  assert.equal(wineStock(d2, pom.id), 4, '3 bouteilles + 1 de la ligne regroupée');
  const rie = d2.wines.find((w) => w.name === 'Riesling Fictif');
  assert.equal(wineStock(d2, rie.id), 0, 'sans quantité : vin noté hors cave');
  assert.equal(d2.tastings.length, 3, 'deux notes pour le pommard (lignes 2 et 6), une pour le riesling');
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

test('colonne « Statut » : Ma cave / Hors cave décide du stock, sans colonne c’est la quantité qui décide', () => {
  const csv = 'Nom;Statut;Quantité;Note\n'
    + 'A;Ma cave;3;4\n'      // en cave, 3 bouteilles, noté
    + 'B;Ma cave;;\n'         // en cave sans quantité : 1 bouteille, avertissement
    + 'C;Hors cave;2;3\n'     // hors cave : la quantité est ignorée, avertissement
    + 'D;hors cave;;5\n'      // hors cave, noté
    + 'E;En cave;2;\n'        // variante d’écriture
    + 'F;Bu;;4\n'            // variante hors cave
    + 'G;Peut-être;2;\n';     // inconnu : la quantité décide, avertissement
  const parsed = parseCsv(csv);
  const map = guessMapping(parsed.headers);
  assert.ok(FIELDS.some((f) => f.id === 'status'));
  assert.equal(map.status, 1);
  const d0 = emptyData();
  const plan = buildImportPlan(d0, parsed, map);
  const qty = Object.fromEntries(plan.items.map((i) => [i.wine.name, i.quantity]));
  assert.deepEqual(qty, { A: 3, B: 1, C: 0, D: 0, E: 2, F: 0, G: 2 });
  assert.equal(plan.items.find((i) => i.wine.name === 'A').tasting.rating, 4);
  assert.equal(plan.items.find((i) => i.wine.name === 'D').tasting.rating, 5);
  const lines = plan.warnings.map((w) => w.line).sort();
  assert.deepEqual(lines, [3, 4, 8], 'B (quantité par défaut), C (quantité ignorée), G (statut inconnu)');
  const d = applyImportPlan(d0, plan, { caveId: d0.caves[0].id }, Date.UTC(2026, 5, 1));
  assert.equal(wineStock(d, d.wines.find((w) => w.name === 'C').id), 0);
  assert.equal(wineStock(d, d.wines.find((w) => w.name === 'B').id), 1);
});

test('sans colonne Statut : comportement inchangé (quantité vide = hors cave)', () => {
  const plan = buildImportPlan(emptyData(), parseCsv('Nom;Quantité\nA;2\nB;\n'), { ...guessMapping(['Nom', 'Quantité']) });
  assert.deepEqual(plan.items.map((i) => i.quantity), [2, 0]);
  assert.equal(plan.warnings.length, 0);
});

test('millésime « NM » / « NV » / « non millésimé » accepté à l’import (sans millésime)', () => {
  const p = parseCsv('Nom;Millésime\nA;NM\nB;nv\nC;Non millésimé\nD;2019\nE;19\n');
  const plan = buildImportPlan(emptyData(), p, guessMapping(p.headers));
  assert.deepEqual(plan.items.map((i) => [i.wine.name, i.wine.vintage]), [['A', null], ['B', null], ['C', null], ['D', 2019]]);
  assert.equal(plan.rejected.length, 1);
  assert.equal(plan.rejected[0].line, 6);
});

test('période de dégustation importée (de / jusqu’à), années invalides ou inversées ignorées avec avertissement', () => {
  const csv = 'Nom;À boire à partir de;À boire jusqu\'à\n'
    + 'A;2024;2032\n'     // les deux
    + 'B;2026;\n'          // début seul
    + 'C;;2030\n'          // fin seule
    + 'D;2035;2030\n'      // inversée : ignorée
    + 'E;bientôt;2030\n'   // illisible : cette borne est ignorée
    + 'F;;\n';             // rien
  const p = parseCsv(csv);
  const m = guessMapping(p.headers);
  assert.ok(FIELDS.some((f) => f.id === 'drinkFrom') && FIELDS.some((f) => f.id === 'drinkTo'));
  const plan = buildImportPlan(emptyData(), p, m);
  const got = Object.fromEntries(plan.items.map((i) => [i.wine.name, [i.wine.drinkFrom, i.wine.drinkTo]]));
  assert.deepEqual(got, { A: [2024, 2032], B: [2026, null], C: [null, 2030], D: [null, null], E: [null, 2030], F: [null, null] });
  assert.deepEqual(plan.warnings.map((w) => w.line).sort(), [5, 6]);
  const d = applyImportPlan(emptyData(), plan, { caveId: emptyData().caves[0].id }, 1);
  assert.equal(d.wines.length, 6);
});

test('spiritueux : colonne Catégorie, genre deviné, âge lu, cépages ignorés, flacon de 70 cl', () => {
  const csv = 'Nom;Catégorie;Type;Pays;Cépages;Âge (ans);Quantité\n'
    + 'Gin Fictif;Spiritueux;Gin;Écosse;Merlot;;2\n'
    + 'Whisky Fictif;spiritueux;Single malt whisky;Écosse;;12;1\n'
    + 'Rhum Fictif;Spiritueux;;Martinique;;;1\n'
    + 'Cognac Fictif;Spiritueux;Truc inconnu;France;;1,5;1\n'
    + 'Pommard Fictif;Vin;rouge;France;Pinot noir;;3\n'
    + 'Sans Catégorie;;Gin;France;;;1\n';
  const parsed = parseCsv(csv);
  const map = guessMapping(parsed.headers);
  assert.ok(['category', 'age'].every((id) => FIELDS.some((f) => f.id === id) && map[id] >= 0), JSON.stringify(map));
  assert.equal(map.grapes, 4, 'Cépages ne doit pas être pris pour la colonne Âge');
  const d0 = emptyData();
  const plan = buildImportPlan(d0, parsed, map);
  const by = Object.fromEntries(plan.items.map((i) => [i.wine.name, i]));
  assert.equal(by['Gin Fictif'].wine.category, 'spiritueux');
  assert.equal(by['Gin Fictif'].wine.type, 'gin');
  assert.equal('abv' in by['Gin Fictif'].wine, false);
  assert.ok(!FIELDS.some((f) => f.id === 'abv'), 'plus de colonne degré');
  assert.deepEqual(by['Gin Fictif'].wine.grapes, []);
  assert.equal(by['Whisky Fictif'].wine.type, 'whisky');
  assert.equal(by['Whisky Fictif'].wine.age, 12);
  assert.equal(by['Rhum Fictif'].wine.type, 'autre spiritueux', 'genre non renseigné');
  assert.equal(by['Cognac Fictif'].wine.type, 'autre spiritueux');
  assert.equal(by['Cognac Fictif'].wine.age, null, 'âge non entier ignoré');
  assert.equal(by['Pommard Fictif'].wine.category, 'vin');
  assert.equal(by['Sans Catégorie'].wine.category, 'spiritueux', 'genre reconnu sans catégorie : spiritueux');
  assert.ok(plan.warnings.some((w) => w.line === 5), 'avertissement pour la ligne du cognac');
  const d = applyImportPlan(d0, plan, { caveId: d0.caves[0].id }, Date.UTC(2026, 5, 1));
  assert.equal(d.lots.find((l) => l.wineId === by['Gin Fictif'].wine.id).size, 70);
  assert.equal(d.lots.find((l) => l.wineId === by['Pommard Fictif'].wine.id).size, 75);
});

test('catégorie : vin ou spiritueux, genre et âge ; spiritueux sans cépages ni période', () => {
  const csv = 'Nom;Catégorie;Type;Cépages;À boire à partir de;Âge (ans);Quantité en stock\n'
    + 'Pommard;vin;rouge;Pinot noir;2024;;3\n'
    + 'Gin Fictif;spiritueux;gin;Merlot;2020;;2\n'     // cépages et période ignorés
    + 'Whisky 12;Spiritueux;Whiskey;;;12;1\n'               // genre par synonyme, âge
    + 'Armagnac Test;;Armagnac;;;;1\n'                    // catégorie vide : déduite du genre
    + 'Vin Sans Cat;;rouge;;;;1\n'                          // catégorie vide + type de vin : vin
    + 'Truc;spiritueux;sirop;;;1.5;1\n'                      // genre inconnu, âge invalide
    + 'Machin;boisson;;;;;1\n';                             // catégorie inconnue : vin, avertissement
  const p = parseCsv(csv);
  const m = guessMapping(p.headers);
  for (const id of ['category', 'age']) assert.ok(FIELDS.some((f) => f.id === id), id);
  assert.equal(m.category, 1); assert.equal(m.age, 5); assert.equal(m.grapes, 3);
  const d0 = emptyData();
  const plan = buildImportPlan(d0, p, m);
  const by = Object.fromEntries(plan.items.map((i) => [i.wine.name, i.wine]));
  assert.equal(by['Pommard'].category, 'vin');
  assert.deepEqual(by['Pommard'].grapes, ['Pinot noir']); assert.equal(by['Pommard'].drinkFrom, 2024);
  assert.equal(by['Gin Fictif'].category, 'spiritueux'); assert.equal(by['Gin Fictif'].type, 'gin');
  assert.deepEqual(by['Gin Fictif'].grapes, []); assert.equal(by['Gin Fictif'].drinkFrom, null);
  assert.equal(by['Whisky 12'].type, 'whisky'); assert.equal(by['Whisky 12'].age, 12);
  assert.equal(by['Armagnac Test'].category, 'spiritueux'); assert.equal(by['Armagnac Test'].type, 'cognac et armagnac');
  assert.equal(by['Vin Sans Cat'].category, 'vin');
  assert.equal(by['Truc'].type, 'autre spiritueux'); assert.equal(by['Truc'].age, null);
  assert.equal(by['Machin'].category, 'vin');
  assert.deepEqual(plan.warnings.map((w) => w.line).sort(), [7, 7, 8], 'Truc : genre, âge ; Machin : catégorie');
  assert.equal(plan.rejected.length, 0);
  const d = applyImportPlan(d0, plan, { caveId: d0.caves[0].id }, 1);
  assert.equal(d.wines.length, 7);
  const gin = d.wines.find((w) => w.name === 'Gin Fictif');
  assert.equal(d.lots.find((l) => l.wineId === gin.id).size, 70, 'un spiritueux est entré en 70 cl');
});

test('contenance : cl, l, ml, mots courants ; vide = 75 cl (vin) ou 70 cl (spiritueux) ; illisible signalé', () => {
  const csv = 'Nom;Catégorie;Contenance;Quantité\n'
    + 'A;vin;75;1\n'            // 75 cl
    + 'B;vin;150 cl;1\n'        // avec unité
    + 'C;vin;1,5 L;1\n'         // litres, virgule
    + 'D;vin;Magnum;1\n'        // mot courant
    + 'E;vin;demi-bouteille;1\n'
    + 'F;vin;;1\n'              // vide : 75
    + 'G;spiritueux;;1\n'       // vide : 70
    + 'H;spiritueux;0,7 l;1\n'  // 70 cl
    + 'I;vin;50 ml;1\n'         // 5 cl
    + 'J;vin;beaucoup;1\n'      // illisible : 75, avertissement
    + 'K;vin;0;1\n'             // nul : avertissement
    + 'L;vin;5000;1\n'          // absurde : avertissement
    + 'M;vin;62,5;1\n'          // nombre seul = cl
    + 'N;vin;12;0\n';           // hors cave : la contenance n'a pas d'effet (pas de lot)
  const p = parseCsv(csv); const m = guessMapping(p.headers);
  assert.ok(FIELDS.some((f) => f.id === 'size')); assert.equal(m.size, 2);
  const d0 = emptyData();
  const plan = buildImportPlan(d0, p, m);
  const by = Object.fromEntries(plan.items.map((i) => [i.wine.name, i]));
  const sizes = Object.fromEntries(plan.items.map((i) => [i.wine.name, i.size]));
  assert.deepEqual(sizes, { A: 75, B: 150, C: 150, D: 150, E: 37.5, F: 75, G: 70, H: 70, I: 5, J: 75, K: 75, L: 75, M: 62.5, N: 12 });
  assert.deepEqual(plan.warnings.map((w) => w.line).sort((a, b) => a - b), [11, 12, 13]);
  const d = applyImportPlan(d0, plan, { caveId: d0.caves[0].id }, 1);
  const lotSize = (n) => d.lots.find((l) => l.wineId === d.wines.find((w) => w.name === n).id)?.size;
  assert.equal(lotSize('B'), 150); assert.equal(lotSize('G'), 70); assert.equal(lotSize('M'), 62.5); assert.equal(lotSize('N'), undefined);
});

test('même vin sur plusieurs lignes du fichier : stock, contenances et notes sont regroupés sur une seule fiche', () => {
  const csv = 'Nom;Producteur;Millésime;Quantité;Contenance;Note;Commentaire\n'
    + 'Pommard Fictif;Domaine Test;2019;3;75;4;Bien\n'
    + 'Pommard Fictif;Domaine Test;2019;1;150;5;Magnifique\n'
    + 'Pommard Fictif;Domaine Test;2019;;;;\n';
  const parsed = parseCsv(csv);
  const d0 = emptyData();
  const plan = buildImportPlan(d0, parsed, guessMapping(parsed.headers));
  assert.equal(plan.items.length, 1);
  assert.ok(plan.warnings.some((w) => w.line === 3 && /ligne 2/.test(w.reason)));
  const d = applyImportPlan(d0, plan, { caveId: d0.caves[0].id }, Date.UTC(2026, 5, 1));
  assert.equal(d.wines.length, 1);
  assert.deepEqual(d.lots.map((l) => [l.size, l.qty]).sort(), [[150, 1], [75, 3]]);
  assert.equal(wineStock(d, d.wines[0].id), 4);
  assert.deepEqual(d.tastings.map((t) => t.rating).sort(), [4, 5]);
});

test('vin déjà dans l’appli : ignoré par défaut, ajouté (stock et notes) seulement si on le demande', () => {
  const d0 = emptyData();
  const base = addWine(d0, newWine({ name: 'Pommard Fictif', vintage: 2019, producer: { name: 'Domaine Test', address: '' } }), 1);
  const id = base.wines[0].id;
  const csv = 'Nom;Producteur;Millésime;Quantité;Note;Commentaire\n'
    + 'Pommard Fictif;Domaine Test;2019;2;4,5;Très bon\n'
    + 'Pommard Fictif;Domaine Test;2019;;;\n';
  const parsed = parseCsv(csv);
  const plan = buildImportPlan(base, parsed, guessMapping(parsed.headers));
  assert.equal(plan.items.length, 0);
  assert.equal(plan.duplicates.length, 2);
  assert.equal(plan.merges.length, 1, 'seule la ligne qui apporte du stock ou une note est proposée');
  assert.deepEqual([plan.merges[0].quantity, plan.merges[0].tasting.rating], [2, 4.5]);
  const cave = base.caves[0].id;
  const untouched = applyImportPlan(base, plan, { caveId: cave }, 5);
  assert.equal(wineStock(untouched, id), 0);
  assert.equal(untouched.tastings.length, 0);
  const merged = applyImportPlan(base, plan, { caveId: cave, mergeExisting: true }, 5);
  assert.equal(merged.wines.length, 1);
  assert.equal(wineStock(merged, id), 2);
  assert.equal(merged.tastings[0].comment, 'Très bon');
});

test('un calvados est reconnu comme spiritueux, même sous un autre libellé', () => {
  const p = parseCsv('Nom;Type\nCalvados Pays d\'Auge Fictif;calvados\nPommeau Test;Calvados Pays d’Auge');
  const plan = buildImportPlan(emptyData(), p, guessMapping(p.headers));
  assert.deepEqual(plan.items.map((i) => [i.wine.category, i.wine.type]), [['spiritueux', 'calvados'], ['spiritueux', 'calvados']]);
});

test('vins mutés : « rouge muté », « blanc muté », « vin doux naturel » reconnus, sans être pris pour un vin moelleux', () => {
  const p = parseCsv('name,type\nA,Rouge muté\nB,Blanc muté\nC,Vin doux naturel blanc\nD,Red fortified\nE,rouge mutage\nF,Blanc moelleux\nG,Rouge');
  const plan = buildImportPlan(emptyData(), p, { name: 0, type: 1 });
  assert.deepEqual(plan.items.map((i) => i.wine.type), ['rouge muté', 'blanc muté', 'blanc muté', 'rouge muté', 'rouge muté', 'blanc moelleux', 'rouge']);
  assert.equal(plan.warnings.length, 0);
});

// ---------- fichier « complet » : colonne Hors cave (oui / vide), prix, devise, adresse, sans millésime ----------

const FULL_HEADERS = ['Nom du vin ou spiritueux', 'Catégorie', 'Producteur', 'Millésime', 'Type / genre', 'Région', 'Pays', 'Appellation', 'Cépages',
  'À boire à partir de', 'À boire jusqu’à', 'Âge (ans)', 'Hors Cave', 'Quantité en stock', 'Contenance (cl)', 'Note', 'Commentaire',
  'Date de dégustation', 'Sans millésime', 'Adresse du producteur', 'Prix unitaire', 'Devise'];

test('modèle complet : les 22 colonnes sont reconnues, chacune une seule fois', () => {
  const m = guessMapping(FULL_HEADERS);
  const idx = Object.entries(m).filter(([, i]) => i >= 0).map(([, i]) => i).sort((a, b) => a - b);
  assert.deepEqual(idx, FULL_HEADERS.map((_, i) => i), 'colonne non reconnue ou prise deux fois');
  assert.equal(m.outflag, 12); assert.equal(m.status, -1);
  assert.equal(m.address, 19); assert.equal(m.producer, 2);
  assert.equal(m.price, 20); assert.equal(m.currency, 21); assert.equal(m.noVintage, 18);
});

test('« Ma cave / Hors cave » (ancien modèle) reste le statut, pas la case oui / vide', () => {
  const m = guessMapping(['Nom du vin ou spiritueux', 'Ma cave / Hors cave', 'Quantité en stock']);
  assert.equal(m.status, 1); assert.equal(m.outflag, -1);
});

test('colonne « Hors cave » : oui = hors cave (quantité ignorée), vide ou non = la quantité décide', () => {
  const p = parseCsv('Nom;Hors Cave;Quantité en stock\nA;Oui;\nB;;2\nC;Non;3\nD;Oui;4\nE;Non;\nF;peut-être;2');
  const plan = buildImportPlan(emptyData(), p, guessMapping(p.headers));
  assert.deepEqual(plan.items.map((i) => i.quantity), [0, 2, 3, 0, 1, 2]);
  const said = (line) => plan.warnings.filter((w) => w.line === line).map((w) => w.reason).join(' | ');
  assert.equal(said(2), '', 'oui sans quantité : rien à signaler, c’est un vin hors cave');
  assert.match(said(5), /quantité est ignorée/);
  assert.match(said(6), /1 bouteille/, '« non » sans quantité : en cave, 1 bouteille');
  assert.match(said(7), /non reconnu/);
});

test('nombres entiers écrits « 2019.0 » ou « 2,0 » (export de tableur) : acceptés', () => {
  const p = parseCsv('Nom;Millésime;Quantité en stock;À boire à partir de;À boire jusqu’à\nA;2019.0;2,0;2024.0;2030.0');
  const plan = buildImportPlan(emptyData(), p, guessMapping(p.headers));
  assert.equal(plan.rejected.length, 0);
  const it = plan.items[0];
  assert.deepEqual([it.wine.vintage, it.quantity, it.wine.drinkFrom, it.wine.drinkTo], [2019, 2, 2024, 2030]);
});

test('prix unitaire et devise : portés par l’entrée de la ligne, euro par défaut, jamais pour un vin sans bouteille', () => {
  const p = parseCsv('Nom;Quantité en stock;Prix unitaire;Devise\nA;2;12,50;EUR\nB;1;30;ars\nC;1;abc;EUR\nD;1;10;XXX\nE;1;15;\nF;;15;EUR\nG;1;0;EUR');
  const plan = buildImportPlan(emptyData(), p, guessMapping(p.headers));
  const got = plan.items.map((i) => [i.price, i.currency]);
  assert.deepEqual(got, [[12.5, 'EUR'], [30, 'ARS'], [null, 'EUR'], [10, 'EUR'], [15, 'EUR'], [null, 'EUR'], [0, 'EUR']]);
  const said = (line) => plan.warnings.filter((w) => w.line === line).map((w) => w.reason).join(' | ');
  assert.match(said(4), /Prix illisible/);
  assert.match(said(5), /Devise « XXX » inconnue/);
  assert.match(said(7), /Prix ignoré/, 'prix sur une ligne sans bouteille : signalé, jamais perdu en silence');
  const withCave = addCave(emptyData(), { name: 'Cave Test' }, 1);
  const d2 = applyImportPlan(withCave, plan, { caveId: withCave.caves[0].id });
  const lot = (name) => d2.lots.find((l) => l.wineId === d2.wines.find((w) => w.name === name).id);
  assert.deepEqual([lot('A').price, lot('A').currency], [12.5, 'EUR']);
  assert.deepEqual([lot('B').price, lot('B').currency], [30, 'ARS']);
  assert.equal(lot('C').price, null);
  assert.deepEqual(validateData(d2), []);
});

test('adresse du producteur et « sans millésime »', () => {
  const p = parseCsv('Nom;Producteur;Adresse du producteur;Millésime;Sans millésime\nA;Dom X;1 rue Test 75000 Paris;;oui\nB;Dom Y;;2020;oui\nC;Dom Z;;2021;non');
  const plan = buildImportPlan(emptyData(), p, guessMapping(p.headers));
  assert.equal(plan.items[0].wine.producer.name, 'Dom X');
  assert.equal(plan.items[0].wine.producer.address, '1 rue Test 75000 Paris');
  assert.equal(plan.items[0].wine.vintage, null);
  assert.equal(plan.items[1].wine.vintage, 2020, 'l’année saisie est gardée');
  assert.match(plan.warnings.find((w) => w.line === 3).reason, /sans millésime/i);
  assert.equal(plan.items[2].wine.vintage, 2021);
});

test('import : une note au dixième (3,9) est gardée, une note à trois décimales est arrondie', () => {
  const p = parseCsv('name,vintage,rating\nA,2020,"3,9"\nB,2020,3.94\n');
  const plan = buildImportPlan(emptyData(), p, { name: 0, vintage: 1, rating: 2 });
  assert.equal(plan.items.find((i) => i.wine.name === 'A').tasting.rating, 3.9);
  assert.equal(plan.items.find((i) => i.wine.name === 'B').tasting.rating, 3.9);
});
