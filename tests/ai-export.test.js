import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { exportForAI, FORBIDDEN_NOTICE } from '../js/ai-export.js';

const FORBIDDEN = ['31,9', '31.9', 'Caviste Fictif', 'Halles', 'Cave Secrète', 'Sous-sol', 'Casier B2', 'B2', 'C1', 'rue des Vignes', 'Beaune', 'Camille', 'Domaine Alpha'];

test('l\'export ne contient jamais prix, cave, casier, lieu d\'achat, adresse ni donateur', () => {
  const { d } = fixture();
  for (const opts of [
    { loved: true, have: true, quantities: true },
    { loved: true, have: true, quantities: false },
    { loved: false, have: true, quantities: true },
    { loved: true, have: false, quantities: false },
  ]) {
    const text = exportForAI(d, opts, 2026);
    for (const bad of FORBIDDEN) assert.ok(!text.includes(bad), `« ${bad} » trouvé avec ${JSON.stringify(opts)}`);
  }
});

test('« ce que j\'aime » : notes et commentaires des dégustations (hors cave comprises)', () => {
  const { d } = fixture();
  const text = exportForAI(d, { loved: true, have: false, quantities: false, minRating: 4 }, 2026);
  assert.match(text, /Pommard/);
  assert.match(text, /4,5\/5/);
  assert.match(text, /Soyeux, cerise noire\./);
  assert.match(text, /Provence|Vin de passage/);
  assert.doesNotMatch(text, /Pauillac/, 'note 3 < minRating 4');
  assert.doesNotMatch(text, /Ce que j\u2019ai en cave/);
});

test('sélection explicite des dégustations', () => {
  const { d } = fixture();
  const id = d.tastings.find((t) => t.comment.startsWith('Un peu fermé')).id;
  const text = exportForAI(d, { loved: true, have: false, quantities: false, tastingIds: [id] }, 2026);
  assert.match(text, /Pauillac/);
  assert.doesNotMatch(text, /Pommard/);
});

test('« ce que j\'ai » : vins en stock (appellation, millésime, type, cépages), quantités seulement si cochées', () => {
  const { d } = fixture();
  const sans = exportForAI(d, { loved: false, have: true, quantities: false }, 2026);
  assert.match(sans, /Pommard 2019/);
  assert.match(sans, /rouge/);
  assert.match(sans, /Pinot noir/);
  assert.match(sans, /Cabernet sauvignon, Merlot/);
  assert.doesNotMatch(sans, /Vin de passage|Provence/, 'hors cave : pas en stock');
  assert.doesNotMatch(sans, /×|\b4 bouteilles/);
  const avec = exportForAI(d, { loved: false, have: true, quantities: true }, 2026);
  assert.match(avec, /Pommard 2019.*4 bouteilles/);
  assert.match(avec, /Alsace Grand Cru.*6 bouteilles/);
});

test('un vin sans millésime ni appellation reste lisible ; texte vide si rien n\'est choisi', () => {
  const { d } = fixture();
  assert.match(exportForAI(d, { loved: false, have: true, quantities: false }, 2026), /Alsace Grand Cru/);
  assert.equal(exportForAI(d, { loved: false, have: false, quantities: false }, 2026), '');
  assert.match(FORBIDDEN_NOTICE, /prix/);
});
