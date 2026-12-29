// Référentiel « en vigueur » : les valeurs d'origine, corrigées par ce que l'utilisateur a ajouté, renommé ou retiré.
// Les corrections sont gardées dans settings.referentiel (chiffrées avec la cave). configureReferentiel() est appelée
// à l'ouverture de la cave et après chaque enregistrement : le reste de l'appli lit ces listes sans connaître les corrections.
import { PARENT_REF, REGIONS_REF, COUNTRIES_REF, BASE_WINE_TYPES, BASE_SPIRIT_KINDS, REGION_COUNTRY } from './data/referentiel.js';
import { fold } from './util.js';

const uniq = (names) => [...new Map(names.map((n) => [fold(n), n]).reverse()).values()].reverse();
const minus = (names, removed = []) => { const gone = new Set(removed.map(fold)); return names.filter((n) => !gone.has(fold(n))); };

/** Les listes en vigueur pour des réglages donnés. */
export function effectiveReferentiel(settings) {
  const r = settings?.referentiel ?? {};
  const removed = r.removed ?? {};
  const added = r.added ?? {};
  const pick = (base, kind) => uniq([...minus(base, removed[kind]), ...(added[kind] ?? [])]);
  // pairs : « lieu → lieu qui le contient » avec l'orthographe du lieu (clé : nom sans accents ni casse)
  const pairs = new Map(Object.entries(PARENT_REF).map(([child, parent]) => [fold(child), [child, parent]]));
  for (const [child, parent] of Object.entries(r.parents ?? {})) {
    if (parent) pairs.set(fold(child), [child, parent]); else pairs.delete(fold(child));
  }
  const parents = new Map([...pairs].map(([key, [, parent]]) => [key, parent]));
  const regions = pick(REGIONS_REF, 'regions');
  const countryPairs = new Map(Object.entries(REGION_COUNTRY).map(([region, country]) => [fold(region), [region, country]]));
  for (const [region, country] of Object.entries(r.regionCountry ?? {})) {
    if (country) countryPairs.set(fold(region), [region, country]); else countryPairs.delete(fold(region));
  }
  const regionCountry = new Map([...countryPairs].map(([key, [, country]]) => [key, country]));
  return {
    wineTypes: pick(BASE_WINE_TYPES, 'wineTypes'),
    spiritKinds: pick(BASE_SPIRIT_KINDS, 'spiritKinds'),
    countries: pick(COUNTRIES_REF, 'countries'),
    regions,
    regionMap: new Map(regions.map((n) => [fold(n), n])),
    parents,
    pairs,
    regionCountry,
    countryPairs,
  };
}

let current = effectiveReferentiel(null);
export const configureReferentiel = (settings) => { current = effectiveReferentiel(settings); };
export const currentReferentiel = () => current;
