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
