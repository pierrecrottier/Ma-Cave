
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { casierLabel } from '../js/util.js';

test('casierLabel : préfixe « Casier » sans le doubler, ajoute la rangée', () => {
  assert.equal(casierLabel('B2', ''), 'Casier B2');
  assert.equal(casierLabel('B2', '2'), 'Casier B2 · rangée 2');
  assert.equal(casierLabel('Casier B2', ''), 'Casier B2');
  assert.equal(casierLabel('casier c4', '1'), 'casier c4 · rangée 1');
  assert.equal(casierLabel('', ''), '');
  assert.equal(casierLabel('', '3'), 'Rangée 3');
});

import { sinceLabel } from '../js/util.js';

test('sinceLabel : aujourd’hui, hier, il y a N jours', () => {
  const DAY = 24 * 3600 * 1000;
  const now = Date.UTC(2026, 11, 28, 12);
  assert.equal(sinceLabel(now - 3600 * 1000, now), 'aujourd’hui');
  assert.equal(sinceLabel(now - DAY, now), 'hier');
  assert.equal(sinceLabel(now - 8 * DAY - 5000, now), 'il y a 8 jours');
  assert.equal(sinceLabel(now + DAY, now), 'aujourd’hui');
});

import { fold } from '../js/util.js';

test('fold : accents, casse et forme de l’apostrophe ignorés', () => {
  assert.equal(fold(' Crémant d’Alsace '), fold("cremant d'alsace"));
});
