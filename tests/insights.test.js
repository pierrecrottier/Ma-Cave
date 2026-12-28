import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.js';
import { addWish, deleteWish } from '../js/wishes.js';
import { totals, stockBy, regionTiles, tasteProfile, MAP_REGIONS } from '../js/stats.js';
import { listRef, correctRef, resetRef } from '../js/referentiel.js';
import { suggestForDish } from '../js/plat.js';
import { DISHES } from '../js/data/referentiel.js';
import { validateData } from '../js/model.js';

test('envies : ajouter, supprimer, nom obligatoire', () => {
  const { d } = fixture();
  const d2 = addWish(d, { name: 'Un Chablis premier cru', comment: 'Pour Noël' }, 5);
  assert.equal(d2.wishes.length, 1);
  assert.throws(() => addWish(d, { name: '  ' }, 5));
  assert.equal(deleteWish(d2, d2.wishes[0].id, 6).wishes.length, 0);
  assert.throws(() => deleteWish(d2, 'inconnu', 6));
  assert.deepEqual(validateData(d2), []);
});

test('statistiques : totaux et répartition par type et région, sans aucune valeur d\'achat', () => {
  const { d } = fixture();
  assert.deepEqual(totals(d), { bottles: 15, wines: 4, caves: 2 });
  assert.deepEqual(stockBy(d, 'type'), [{ label: 'Rouge', count: 7 }, { label: 'Blanc sec', count: 6 }, { label: 'Blanc moelleux', count: 2 }]);
  assert.deepEqual(stockBy(d, 'region').map((r) => r.label), ['Alsace', 'Bordeaux', 'Bourgogne', 'Médoc']); // Bordeaux (5) contient le Médoc (3)
  assert.ok(!JSON.stringify([totals(d), stockBy(d, 'type')]).match(/31|prix|€/));
});

test('carte : une case par région, compte des bouteilles, régions hors carte regroupées', () => {
  const { d } = fixture();
  const tiles = regionTiles(d);
  assert.equal(tiles.length, MAP_REGIONS.length);
  const t = (r) => tiles.find((x) => x.region === r);
  assert.equal(t('Bourgogne').bottles, 4);
  assert.equal(t('Alsace').bottles, 6);
  assert.equal(t('Médoc').wines, 1);
  assert.equal(t('Champagne').bottles, 0);
});

test('profil de goût : moyenne et nombre de vins par cépage (hors cave compris), jamais notés', () => {
  const { d } = fixture();
  const p = tasteProfile(d, 'grape');
  const row = (l) => p.rows.find((r) => r.label === l);
  assert.deepEqual(row('Pinot noir'), { label: 'Pinot noir', avg: 4.5, count: 1 });
  assert.equal(row('Grenache').count, 1, 'le vin dégusté hors cave compte');
  assert.equal(p.rows[0].label, 'Pinot noir', 'meilleure moyenne d\u2019abord');
  assert.ok(p.never.includes('Syrah'));
  assert.ok(!p.never.includes('Merlot'));
});

test('profil de goût : autres regroupements', () => {
  const { d } = fixture();
  assert.deepEqual(tasteProfile(d, 'region').rows.map((r) => r.label).sort(), ['Bordeaux', 'Bourgogne', 'Médoc', 'Provence']); // une note du Médoc compte aussi pour Bordeaux
  assert.ok(tasteProfile(d, 'region').never.includes('Alsace'));
  assert.deepEqual(tasteProfile(d, 'type').rows.map((r) => r.label).sort(), ['Rosé', 'Rouge']);
  assert.deepEqual(tasteProfile(d, 'vintage').never, []);
  assert.ok(tasteProfile(d, 'vintage').rows.some((r) => r.label === 'Avant 2018'));
  assert.ok(tasteProfile(d, 'appellation').rows.some((r) => r.label === 'Pommard'));
  assert.ok(tasteProfile(d, 'producer').rows.some((r) => r.label === 'Domaine Alpha'));
});

test('référentiel : valeurs d\'origine, correction, retour à l\'origine', () => {
  const { d } = fixture();
  const base = listRef(d, 'grapes').find((g) => g.name === 'Merlot');
  assert.equal(base.corrected, false);
  assert.ok(base.pairings.length > 0);
  const d2 = correctRef(d, 'grapes', 'Merlot', { profile: 'Mon avis.', pairings: ['dessert'] }, 5);
  const cor = listRef(d2, 'grapes').find((g) => g.name === 'Merlot');
  assert.deepEqual([cor.corrected, cor.profile, cor.pairings], [true, 'Mon avis.', ['dessert']]);
  assert.deepEqual(validateData(d2), []);
  const d3 = resetRef(d2, 'grapes', 'Merlot', 6);
  assert.deepEqual(listRef(d3, 'grapes').find((g) => g.name === 'Merlot'), base);
  assert.ok(listRef(d, 'grapes').find((g) => g.name === 'Riesling'));
  assert.ok(listRef(d, 'appellations').find((a) => a.name === 'Pauillac'));
});

test('référentiel : un cépage créé dans une fiche apparaît, sans accord', () => {
  const { d, wines } = fixture();
  const w = { ...d.wines.find((x) => x.id === wines.hors.id), grapes: ['Gamay blanc'] };
  const d2 = { ...d, wines: d.wines.map((x) => (x.id === w.id ? w : x)) };
  const g = listRef(d2, 'grapes').find((x) => x.name === 'Gamay blanc');
  assert.deepEqual(g.pairings, []);
});

test('du plat au vin : seuls les vins en stock, à boire en premier, avec la raison', () => {
  const { d } = fixture();
  const poisson = suggestForDish(d, 'poisson', 2026).map((s) => s.item.wine.name);
  assert.deepEqual(poisson, ['Riesling Fictif']);
  const viande = suggestForDish(d, 'viande-rouge', 2026);
  assert.deepEqual(viande.map((s) => s.item.wine.name), ['Pommard Fictif', 'Pauillac Fictif']);
  assert.match(viande[0].why, /Pommard/);
  const dessert = suggestForDish(d, 'dessert', 2026);
  assert.equal(dessert[0].item.wine.name, 'Sauternes Fictif');
  assert.ok(!suggestForDish(d, 'dessert', 2026).some((s) => s.item.wine.name === 'Vin de passage'));
  assert.ok(DISHES.length >= 6);
  assert.deepEqual(suggestForDish(d, 'inconnu', 2026), []);
});

test('accords et « jamais notés » : insensibles à la casse et aux accents', () => {
  const { d, wines } = fixture();
  const d2 = { ...d, wines: d.wines.map((w) => (w.id === wines.pom.id ? { ...w, grapes: ['PINOT noir'], appellation: 'pommard' } : w)) };
  assert.ok(suggestForDish(d2, 'viande-rouge', 2026).some((s) => s.item.wine.id === wines.pom.id));
  const p = tasteProfile(d2, 'grape');
  assert.ok(!p.never.some((g) => g.toLowerCase() === 'pinot noir'));
});
