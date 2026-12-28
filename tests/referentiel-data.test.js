import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DISHES, GRAPES_REF, APPELLATIONS_REF, REGIONS_REF, COUNTRIES_REF } from '../js/data/referentiel.js';
import { BASE_GRAPES } from '../js/grapes.js';
import { MAP_REGIONS } from '../js/stats.js';
import { suggestionLists } from '../js/referentiel.js';
import { fixture } from './fixture.js';
import { fold } from '../js/util.js';

const dishIds = DISHES.map((d) => d.id);

test('plats : identifiants uniques, libellés non vides, au moins 14 familles', () => {
  assert.ok(DISHES.length >= 14, `${DISHES.length} plats`);
  assert.equal(new Set(dishIds).size, dishIds.length);
  for (const d of DISHES) assert.ok(d.label.trim().length > 2, d.id);
  for (const id of ['viande-rouge', 'volaille', 'poisson', 'fromage', 'dessert', 'pates']) assert.ok(dishIds.includes(id), `plat d'origine conservé : ${id}`);
});

for (const [kind, ref, min] of [['cépages', GRAPES_REF, 60], ['appellations', APPELLATIONS_REF, 110]]) {
  test(`${kind} : assez nombreux, noms uniques (accents et casse ignorés), profil et accords valides`, () => {
    const names = Object.keys(ref);
    assert.ok(names.length >= min, `${names.length} ${kind}`);
    assert.equal(new Set(names.map(fold)).size, names.length, 'doublon de nom');
    for (const [name, e] of Object.entries(ref)) {
      assert.ok(e.profile.trim().length >= 10 && e.profile.length <= 120, `profil de ${name}`);
      assert.ok(e.pairings.length >= 1 && e.pairings.length <= 6, `accords de ${name}`);
      assert.equal(new Set(e.pairings).size, e.pairings.length, `accords en double : ${name}`);
      for (const p of e.pairings) assert.ok(dishIds.includes(p), `${name} : plat inconnu « ${p} »`);
    }
  });

  test(`${kind} : chaque plat a au moins 6 accords (« Du plat au vin » n'est jamais vide)`, () => {
    for (const id of dishIds) {
      const n = Object.values(ref).filter((e) => e.pairings.includes(id)).length;
      assert.ok(n >= 6, `${kind} pour « ${id} » : ${n}`);
    }
  });
}

test('cépages de départ : tous présents dans le référentiel', () => {
  for (const g of BASE_GRAPES) assert.ok(g in GRAPES_REF, g);
});

test('régions et pays : contiennent toutes les régions de la carte, sans doublon', () => {
  const folded = REGIONS_REF.map(fold);
  assert.equal(new Set(folded).size, folded.length);
  for (const t of MAP_REGIONS) assert.ok(folded.includes(fold(t.region)), t.region);
  assert.ok(COUNTRIES_REF.includes('France') && COUNTRIES_REF.length >= 12);
  assert.equal(new Set(COUNTRIES_REF.map(fold)).size, COUNTRIES_REF.length);
});

test('suggestions de la fiche : référentiel complet + valeurs déjà saisies, sans doublon', () => {
  const { d } = fixture();
  const withCustom = { ...d, wines: d.wines.map((w, i) => (i === 0 ? { ...w, region: 'Bourgogne', appellation: 'Cuvée du Lieu-dit', grapes: ['MALBEC', 'Cépage maison'], country: 'France' } : w)) };
  const s = suggestionLists(withCustom);
  for (const list of Object.values(s)) assert.equal(new Set(list.map(fold)).size, list.length, 'doublon');
  assert.ok(s.grapes.includes('Malbec') && !s.grapes.includes('MALBEC'), 'orthographe du référentiel');
  assert.ok(s.grapes.includes('Cépage maison'));
  assert.ok(s.appellations.includes('Pommard') && s.appellations.includes('Cuvée du Lieu-dit'));
  assert.ok(s.regions.includes('Bourgogne') && s.regions.includes('Médoc'));
  assert.ok(s.countries.includes('France') && s.countries.includes('Italie'));
});

test('spiritueux : régions et pays proposés à part, sans polluer les listes des vins', async () => {
  const { SPIRIT_REGIONS_REF, SPIRIT_COUNTRIES_REF } = await import('../js/data/referentiel.js');
  const { d } = fixture();
  const s = suggestionLists(d);
  for (const r of ['Highlands', 'Speyside', 'Islay', 'Cognac', 'Armagnac', 'Pays d’Auge', 'Jalisco', 'Kentucky']) assert.ok(s.spiritRegions.includes(r), r);
  for (const c of ['Écosse', 'Irlande', 'Japon', 'Mexique', 'Cuba', 'France', 'États-Unis']) assert.ok(s.spiritCountries.includes(c), c);
  for (const list of [SPIRIT_REGIONS_REF, SPIRIT_COUNTRIES_REF, s.spiritRegions, s.spiritCountries]) assert.equal(new Set(list.map(fold)).size, list.length, 'doublon');
  assert.ok(!s.regions.includes('Highlands') && !s.countries.includes('Écosse'), 'les listes des vins restent inchangées');
  assert.ok(!REGIONS_REF.map(fold).some((r) => SPIRIT_REGIONS_REF.map(fold).includes(r)), 'une région n’est ni vin ni spiritueux');
});
