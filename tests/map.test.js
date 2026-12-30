import { test } from 'node:test';
import assert from 'node:assert/strict';
import { regionTiles, mapTiles, mapPlace, winesAt } from '../js/stats.js';
import { REGION_COUNTRY } from '../js/data/referentiel.js';
import { configureReferentiel } from '../js/ref-config.js';
import { fixture } from './fixture.js';

const withWine = (d, wineName, fields) => ({ ...d, wines: d.wines.map((w) => (w.name === wineName ? { ...w, ...fields } : w)) });
const show = (tiles) => tiles.map((t) => [t.label, t.bottles]);

test('carte par niveaux : monde, pays, région, appellation, avec les mêmes totaux à chaque étage', () => {
  const { d } = fixture();
  const d2 = withWine(d, 'Pommard Fictif', { country: 'Afrique du Sud', region: 'Western Cape', appellation: 'Stellenbosch' });
  assert.deepEqual(show(mapTiles(d2, [])), [['France', 11], ['Afrique du Sud', 4]]);
  assert.deepEqual(show(mapTiles(d2, ['Afrique du Sud'])), [['Western Cape', 4]]);
  assert.deepEqual(show(mapTiles(d2, ['Afrique du Sud', 'Western Cape'])), [['Stellenbosch', 4]]);
  assert.deepEqual(show(mapTiles(d2, ['France', 'Bordeaux'])), [['Pauillac', 3], ['Sauternes', 2]]);
  assert.deepEqual(winesAt(d2, ['France', 'Bordeaux', 'Pauillac']).map((i) => i.wine.name), ['Pauillac Fictif']);
  assert.deepEqual(mapTiles(d2, ['France', 'Bordeaux']).map((t) => t.items.map((i) => i.wine.name)), [['Pauillac Fictif'], ['Sauternes Fictif']], 'chaque case porte ses vins');
  assert.equal(regionTiles(d2).reduce((n, t) => n + t.bottles, 0), 11);
});

test('carte : chaque région du référentiel se range dans son pays, même si la fiche ne le dit pas', () => {
  for (const [region, country] of Object.entries(REGION_COUNTRY)) assert.deepEqual(mapPlace({ region, country: '', appellation: '' }), [country, region, '']);
});

test('carte : la région saisie fait foi ; sans elle, c’est celle de l’appellation', () => {
  assert.deepEqual(mapPlace({ country: '', region: '', appellation: 'Corbières' }), ['France', 'Languedoc-Roussillon', 'Corbières']);
  assert.deepEqual(mapPlace({ country: 'France', region: 'Loire', appellation: 'Corbières' }), ['France', 'Loire', 'Corbières']);
  assert.deepEqual(mapPlace({ country: '', region: '', appellation: 'Bordeaux' }), ['France', 'Bordeaux', 'Bordeaux'], 'nom à la fois région et appellation');
});

test('carte : ce qui manque a sa propre case, en dernier, et rien n’est perdu', () => {
  const { d } = fixture();
  let d2 = withWine(d, 'Riesling Fictif', { country: 'Espagne', region: '', appellation: 'Cava' });
  d2 = withWine(d2, 'Pommard Fictif', { country: 'espagne', region: 'Rioja', appellation: '' });
  assert.deepEqual(show(mapTiles(d2, ['Espagne'])), [['Rioja', 4], ['Sans région', 6]]);
  assert.deepEqual(show(mapTiles(d2, ['Espagne', ''])), [['Cava', 6]]);
  assert.deepEqual(show(mapTiles(d2, ['Espagne', 'Rioja'])), [['Sans appellation', 4]]);
  const d3 = withWine(d, 'Pommard Fictif', { country: '', region: 'Région inventée', appellation: '' });
  assert.deepEqual(show(mapTiles(d3, [])), [['France', 11], ['Pays non renseigné', 4]]);
  assert.deepEqual(show(mapTiles(d3, [''])), [['Région inventée', 4]]);
});

test('carte : une sous-région ajoutée par l’utilisateur est comptée dans la région qui la contient', () => {
  configureReferentiel({ referentiel: { added: { regions: ['Haute vallée'] }, parents: { 'Haute vallée': 'Loire' } } });
  try {
    assert.deepEqual(mapPlace({ country: '', region: 'Haute vallée', appellation: 'Chinon' }), ['France', 'Loire', 'Chinon']);
  } finally { configureReferentiel(null); }
});

test('carte mosaïque : le niveau de couleur d’une case suit son nombre de bouteilles (0 = vide, 1 à 5 = de plus en plus foncé)', async () => {
  const { heatLevel } = await import('../js/stats.js');
  assert.equal(heatLevel(0, 24), 0);
  assert.equal(heatLevel(0, 0), 0);
  assert.equal(heatLevel(1, 24), 1, 'au moins le niveau 1 dès une bouteille');
  assert.equal(heatLevel(24, 24), 5, 'la case la plus fournie est la plus foncée');
  const levels = [1, 3, 6, 12, 18, 24].map((n) => heatLevel(n, 24));
  assert.deepEqual(levels, [...levels].sort((a, b) => a - b), 'croissant');
  assert.equal(heatLevel(5, 5), 5, 'une seule case remplie : foncée');
});
