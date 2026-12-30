import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData } from '../js/model.js';
import { newWine, addWine, typesFor, validateWine } from '../js/wine.js';
import { configureReferentiel } from '../js/ref-config.js';
import { parentOf, ancestors, wineIsWithin, regionFor } from '../js/places.js';
import {
  addRef, renameRef, removeRef, setParent, setRegionCountry, refUsage, refNames, placeTree, suggestionLists, listRef,
} from '../js/referentiel.js';

afterEach(() => configureReferentiel(null)); // le réglage est global : on le remet à l'état d'origine entre les tests

const withWines = (...fields) => fields.reduce((d, f) => addWine(d, newWine(f), 1), emptyData());
// Applique les corrections comme le fait l'appli après chaque enregistrement.
const live = (d) => { configureReferentiel(d.settings); return d; };
// Une sous-région créée par l'utilisateur : Médoc dans Bordeaux, avec Pauillac et Margaux dedans.
const withMedoc = (d) => live(['Pauillac', 'Margaux'].reduce((x, a) => setParent(x, a, 'Médoc'), addRef(d, 'regions', 'Médoc', { parent: 'Bordeaux' })));

test('types de vin et genres de spiritueux : ajouter, renommer (les fiches suivent), retirer si inutilisé', () => {
  let d = withWines({ name: 'A', type: 'rosé moelleux' }, { name: 'B', category: 'spiritueux', type: 'gin' });
  d = live(addRef(d, 'wineTypes', '  Rosé  Pétillant ', {}, 5));
  assert.ok(typesFor('vin').includes('rosé pétillant'), 'rangé en minuscules comme les autres types');
  assert.deepEqual(validateWine(newWine({ name: 'C', type: 'rosé pétillant' })), []);
  assert.throws(() => addRef(d, 'wineTypes', 'ROSÉ pétillant'), /existe déjà/);
  assert.throws(() => addRef(d, 'wineTypes', '   '), /nom/i);
  d = live(addRef(d, 'spiritKinds', 'pastis'));
  assert.ok(typesFor('spiritueux').includes('pastis'));
  // Renommer un type d'origine : les fiches qui l'ont suivent.
  assert.equal(refUsage(d, 'wineTypes', 'rosé moelleux'), 1);
  d = live(renameRef(d, 'wineTypes', 'rosé moelleux', 'rosé doux', 6));
  assert.equal(d.wines.find((w) => w.name === 'A').type, 'rosé doux');
  assert.ok(!typesFor('vin').includes('rosé moelleux') && typesFor('vin').includes('rosé doux'));
  // Retirer : refusé tant qu'une fiche l'utilise, accepté sinon.
  assert.throws(() => removeRef(d, 'wineTypes', 'rosé doux'), /1 fiche/);
  d = live(removeRef(d, 'wineTypes', 'rosé pétillant', 7));
  assert.ok(!typesFor('vin').includes('rosé pétillant'));
  d = live(removeRef(d, 'wineTypes', 'blanc muté'));
  assert.ok(!typesFor('vin').includes('blanc muté'));
  assert.ok(d.settings.lastChangeAt >= 7, 'la cave est marquée modifiée');
  d = live(addRef(d, 'wineTypes', 'blanc muté'));
  assert.ok(typesFor('vin').includes('blanc muté'), 'un type d’origine retiré peut être remis');
  assert.throws(() => renameRef(d, 'wineTypes', 'inconnu', 'x'), /introuvable/i);
});

test('fusionner deux types : renommer vers un type existant', () => {
  let d = withWines({ name: 'A', type: 'rosé moelleux' }, { name: 'B', type: 'rosé' });
  d = live(renameRef(d, 'wineTypes', 'rosé moelleux', 'rosé'));
  assert.deepEqual(d.wines.map((w) => w.type), ['rosé', 'rosé']);
  assert.ok(!typesFor('vin').includes('rosé moelleux'));
  assert.equal(typesFor('vin').filter((t) => t === 'rosé').length, 1);
});

test('cépages : créer, renommer (fiches et profil suivent), fusionner, retirer si inutilisé', () => {
  let d = withWines({ name: 'A', grapes: ['Garnacha', 'Syrah'] }, { name: 'B', grapes: ['Grenache'] });
  d = live(addRef(d, 'grapes', 'nielluccio', { profile: 'Rouge corse.', pairings: ['porc'] }));
  const created = listRef(d, 'grapes').find((e) => e.name === 'Nielluccio');
  assert.deepEqual([created.profile, created.pairings], ['Rouge corse.', ['porc']]);
  assert.throws(() => addRef(d, 'grapes', 'NIELLUCCIO'), /existe déjà/);
  // Fusion : Garnacha devient Grenache sur les fiches, sans doublon.
  d = live(renameRef(d, 'grapes', 'Garnacha', 'Grenache'));
  assert.deepEqual(d.wines[0].grapes, ['Grenache', 'Syrah']);
  assert.equal(refUsage(d, 'grapes', 'Grenache'), 2);
  // Renommer un cépage d'origine garde son profil.
  const before = listRef(d, 'grapes').find((e) => e.name === 'Cabernet franc');
  d = live(renameRef(d, 'grapes', 'Cabernet franc', 'Cabernet Franc'));
  const after = listRef(d, 'grapes').find((e) => e.name === 'Cabernet Franc');
  assert.deepEqual([after.profile, after.pairings], [before.profile, before.pairings]);
  assert.ok(!listRef(d, 'grapes').some((e) => e.name === 'Cabernet franc'));
  assert.ok(suggestionLists(d).grapes.includes('Cabernet Franc') && !suggestionLists(d).grapes.includes('Cabernet franc'));
  assert.throws(() => removeRef(d, 'grapes', 'Grenache'), /2 fiches/);
  d = live(removeRef(d, 'grapes', 'Nielluccio'));
  assert.ok(!refNames(d, 'grapes').includes('Nielluccio'));
  d = live(removeRef(d, 'grapes', 'Barbera'));
  assert.ok(!suggestionLists(d).grapes.includes('Barbera'), 'un cépage d’origine inutilisé disparaît des propositions');
});

test('pays, régions et sous-régions : créer, classer, placer sous un pays ou une région', () => {
  let d = withMedoc(withWines({ name: 'A', country: 'France', region: 'Bordeaux' }));
  d = live(addRef(d, 'countries', 'Géorgie'));
  d = live(addRef(d, 'regions', 'Kakhétie', { country: 'Géorgie' }));
  d = live(addRef(d, 'regions', 'Telavi', { parent: 'Kakhétie' }));
  assert.throws(() => addRef(d, 'regions', 'Imérétie', { country: 'Atlantide' }), /pays/i);
  assert.equal(parentOf('Telavi'), 'Kakhétie');
  assert.deepEqual(ancestors('Telavi'), ['Kakhétie']);
  const tree = placeTree(d);
  const geo = tree.find((c) => c.country === 'Géorgie');
  assert.deepEqual(geo.regions.map((r) => [r.name, r.children.map((c) => c.name)]), [['Kakhétie', ['Telavi']]]);
  const france = tree.find((c) => c.country === 'France').regions.find((r) => r.name === 'Bordeaux');
  assert.ok(france.children.some((c) => c.name === 'Médoc'), 'Médoc est une sous-région de Bordeaux');
  assert.ok(tree.find((c) => c.country === 'France').regions.every((r) => r.name !== 'Médoc'), 'une sous-région n’est pas listée en premier niveau');
  assert.ok(suggestionLists(d).regions.includes('Kakhétie') && suggestionLists(d).countries.includes('Géorgie'));
  // Un vin de Telavi est aussi dans Kakhétie : le filtre et la carte suivent la parenté.
  assert.ok(wineIsWithin({ region: 'Telavi', appellation: '', grapes: [] }, 'Kakhétie'));
});

test('parentés : déplacer, détacher, refuser les boucles', () => {
  let d = emptyData();
  assert.equal(parentOf('Pauillac'), 'Bordeaux');
  d = live(setParent(d, 'Pauillac', 'Bourgogne', 3));
  assert.equal(parentOf('Pauillac'), 'Bourgogne');
  d = live(setParent(d, 'Pauillac', ''));
  assert.equal(parentOf('Pauillac'), '', 'détachée : plus de lieu qui la contient');
  d = live(setParent(d, 'Pauillac', 'Bordeaux'));
  assert.equal(parentOf('Pauillac'), 'Bordeaux');
  assert.equal(JSON.stringify(d.settings.referentiel?.parents ?? {}), '{}', 'revenir à l’origine n’laisse aucune correction');
  assert.throws(() => setParent(d, 'Bordeaux', 'Pauillac'), /boucle|contenu/i);
  assert.throws(() => setParent(d, 'Jura', 'Jura'), /lui-même|boucle/i);
  assert.throws(() => setParent(d, 'Jura', 'Lieu inconnu'), /introuvable|inconnu/i);
  // Le pays d'une région se corrige aussi.
  d = live(setRegionCountry(d, 'Douro', 'Espagne'));
  assert.equal(placeTree(d).find((c) => c.country === 'Espagne').regions.some((r) => r.name === 'Douro'), true);
  assert.throws(() => setRegionCountry(d, 'Douro', 'Atlantide'), /pays/i);
});

test('renommer un lieu : les fiches et les parentés suivent', () => {
  let d = [{ name: 'A', country: 'France', region: 'Bordeaux', appellation: 'Pauillac' }, { name: 'B', country: 'France', region: 'Médoc', appellation: 'Margaux' }]
    .reduce((x, f) => addWine(x, newWine(f), 1), withMedoc(emptyData()));
  d = live(renameRef(d, 'regions', 'Médoc', 'Médoc (rive gauche)'));
  assert.equal(d.wines[1].region, 'Médoc (rive gauche)');
  assert.equal(parentOf('Médoc (rive gauche)'), 'Bordeaux', 'sa propre parenté suit');
  assert.equal(parentOf('Pauillac'), 'Médoc (rive gauche)', 'ses enfants suivent');
  assert.equal(parentOf('Médoc'), '');
  assert.ok(wineIsWithin(d.wines[0], 'Bordeaux'));
  d = live(renameRef(d, 'countries', 'France', 'République française'));
  assert.equal(d.wines[0].country, 'République française');
  assert.equal(placeTree(d).find((c) => c.country === 'République française').regions.some((r) => r.name === 'Bordeaux'), true, 'les régions suivent leur pays');
  d = live(renameRef(d, 'appellations', 'Pauillac', 'Pauillac AOC'));
  assert.equal(d.wines[0].appellation, 'Pauillac AOC');
  assert.equal(parentOf('Pauillac AOC'), 'Médoc (rive gauche)');
  assert.equal(regionFor('Pauillac AOC'), 'Médoc (rive gauche)');
});

test('retirer un lieu : refusé s’il est utilisé ou s’il en contient d’autres', () => {
  let d = withWines({ name: 'A', country: 'France', region: 'Bordeaux', appellation: 'Pauillac' });
  assert.throws(() => removeRef(d, 'regions', 'Bordeaux'), /1 fiche/);
  assert.throws(() => removeRef(d, 'regions', 'Jura'), /contient/);
  assert.throws(() => removeRef(d, 'appellations', 'Pauillac'), /1 fiche/);
  assert.throws(() => removeRef(d, 'countries', 'France'), /1 fiche|contient/);
  d = live(removeRef(d, 'appellations', 'Pomerol'));
  assert.ok(!refNames(d, 'appellations').includes('Pomerol'));
  assert.equal(parentOf('Pomerol'), '', 'sa parenté disparaît avec lui');
  d = live(addRef(d, 'regions', 'Région à moi', { country: 'France' }));
  d = live(removeRef(d, 'regions', 'Région à moi'));
  assert.ok(!suggestionLists(d).regions.includes('Région à moi'));
});

test('appellations : créer avec sa parenté et son profil, renommer', () => {
  let d = emptyData();
  d = live(addRef(d, 'appellations', 'Bordeaux Côtes de Francs', { parent: 'Bordeaux', profile: 'Rouge souple.' }));
  assert.equal(parentOf('Bordeaux Côtes de Francs'), 'Bordeaux');
  assert.equal(regionFor('Bordeaux Côtes de Francs'), 'Bordeaux');
  assert.equal(listRef(d, 'appellations').find((e) => e.name === 'Bordeaux Côtes de Francs').profile, 'Rouge souple.');
  assert.throws(() => addRef(d, 'appellations', 'pomerol'), /existe déjà/);
});

test('sans correction, rien ne change : les valeurs d’origine restent celles de l’appli', () => {
  const d = live(emptyData());
  assert.deepEqual(typesFor('vin').slice(0, 3), ['rouge', 'rouge muté', 'blanc sec']);
  assert.equal(parentOf('Pommard'), 'Bourgogne');
  assert.equal(suggestionLists(d).regions.includes('Bordeaux'), true);
});
