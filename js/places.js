// Hiérarchie des lieux (région, appellation) : un lieu peut être contenu dans un autre (Corbières dans Languedoc).
import { PARENT_REF, REGIONS_REF } from './data/referentiel.js';
import { fold } from './util.js';

const parents = new Map(Object.entries(PARENT_REF).map(([child, parent]) => [fold(child), parent]));
const regionNames = new Map(REGIONS_REF.map((r) => [fold(r), r]));

/** Le lieu qui en contient un autre, avec l'orthographe du référentiel ; '' s'il n'y en a pas. */
export const parentOf = (place) => parents.get(fold(place)) ?? '';

/** Tous les lieux qui contiennent celui-ci, du plus proche au plus large. */
export function ancestors(place) {
  const out = [];
  for (let p = parentOf(place); p && out.length < 8 && !out.some((x) => fold(x) === fold(p)); p = parentOf(p)) out.push(p);
  return out;
}

/**
 * Les lieux d'un vin : sa région et tout ce qui la contient, plus son appellation.
 * Les lieux qui contiennent l'appellation ne comptent que si la région n'est pas renseignée : une région saisie fait foi.
 */
export function placesOf(wine) {
  const set = new Set();
  if (wine.region) { set.add(fold(wine.region)); for (const a of ancestors(wine.region)) set.add(fold(a)); }
  if (wine.appellation) {
    set.add(fold(wine.appellation));
    if (!wine.region) for (const a of ancestors(wine.appellation)) set.add(fold(a));
  }
  return set;
}

/** Vrai si le vin est dans ce lieu, ou dans un lieu que celui-ci contient. */
export const wineIsWithin = (wine, place) => Boolean(place) && placesOf(wine).has(fold(place));

/** Région à proposer quand on choisit une appellation : le lieu le plus proche qui est une région du référentiel. */
export function regionFor(appellation) {
  if (regionNames.has(fold(appellation))) return '';
  return ancestors(appellation).find((a) => regionNames.has(fold(a))) ?? '';
}

/** Les régions sous lesquelles un vin est rangé (répartition, profil de goût, liste du filtre) : la sienne et celles qui la contiennent. */
export function regionLabels(wine) {
  const own = wine.region ? [wine.region, ...ancestors(wine.region)] : ancestors(wine.appellation ?? '');
  return [...new Map(own.map((n) => [fold(n), n])).values()];
}
