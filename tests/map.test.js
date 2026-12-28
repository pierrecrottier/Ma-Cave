import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAP_REGIONS, regionTiles, foreignTiles, unmappedBottles } from '../js/stats.js';
import { REGIONS_REF } from '../js/data/referentiel.js';
import { fixture } from './fixture.js';
import { fold } from '../js/util.js';

const withRegion = (d, wineName, region) => ({ ...d, wines: d.wines.map((w) => (w.name === wineName ? { ...w, region } : w)) });

test('carte : chaque région du référentiel a sa case (grille de France ou section « hors de France »)', () => {
  const { d } = fixture();
  const shown = new Set([...regionTiles(d), ...foreignTiles(d)].map((t) => fold(t.region)));
  for (const r of REGIONS_REF) assert.ok(shown.has(fold(r)), `région sans case : ${r}`);
  assert.ok(foreignTiles(d).every((t) => !MAP_REGIONS.some((m) => fold(m.region) === fold(t.region))), 'pas de doublon avec la grille');
});

test('carte : les bouteilles d’une région étrangère du référentiel sont comptées sur sa case, pas « hors carte »', () => {
  const { d } = fixture();
  const d2 = withRegion(d, 'Pommard Fictif', 'Toscane');
  const toscane = foreignTiles(d2).find((t) => t.region === 'Toscane');
  assert.equal(toscane.bottles, 4);
  assert.equal(toscane.wines, 1);
  assert.equal(unmappedBottles(d2), 0);
  assert.equal(regionTiles(d2).find((t) => t.region === 'Bourgogne').bottles, 0);
});

test('carte : une région absente du référentiel reste comptée « hors carte »', () => {
  const { d } = fixture();
  const d2 = withRegion(d, 'Pommard Fictif', 'Région inventée');
  assert.equal(unmappedBottles(d2), 4);
  assert.ok(foreignTiles(d2).every((t) => t.bottles === 0));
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
