// Référentiel : valeurs d'origine embarquées + corrections de l'utilisateur (gardées chiffrées avec la cave).
import { GRAPES_REF, APPELLATIONS_REF, REGIONS_REF, COUNTRIES_REF, SPIRIT_REGIONS_REF, SPIRIT_COUNTRIES_REF } from './data/referentiel.js';
import { knownGrapes } from './grapes.js';
import { touchSettings, categoryOf } from './wine.js';
import { collatorFr, fold } from './util.js';

const KINDS = { grapes: GRAPES_REF, appellations: APPELLATIONS_REF };

const overrides = (data, kind) => data.settings.referentiel?.[kind] ?? {};

function names(data, kind) {
  const base = Object.keys(KINDS[kind]);
  const used = kind === 'grapes'
    ? knownGrapes(data.wines)
    : data.wines.map((w) => w.appellation).filter(Boolean);
  // Une seule entrée par nom, sans tenir compte des accents ni de la casse ; l'orthographe du référentiel l'emporte.
  const seen = new Map();
  for (const n of [...base, ...Object.keys(overrides(data, kind)), ...used]) if (!seen.has(fold(n))) seen.set(fold(n), n);
  return [...seen.values()].sort((a, b) => collatorFr.compare(a, b));
}

export function listRef(data, kind) {
  const over = overrides(data, kind);
  return names(data, kind).map((name) => {
    const origin = KINDS[kind][name] ?? { profile: '', pairings: [] };
    const o = over[name];
    return o
      ? { name, profile: o.profile, pairings: o.pairings.slice(), corrected: true }
      : { name, profile: origin.profile, pairings: origin.pairings.slice(), corrected: false };
  });
}

export function correctRef(data, kind, name, { profile, pairings }, now = Date.now()) {
  const referentiel = { grapes: {}, appellations: {}, ...(data.settings.referentiel || {}) };
  referentiel[kind] = { ...referentiel[kind], [name]: { profile: String(profile ?? '').trim(), pairings: [...pairings] } };
  return { ...data, settings: { ...touchSettings(data.settings, now), referentiel } };
}

export function resetRef(data, kind, name, now = Date.now()) {
  const referentiel = { grapes: {}, appellations: {}, ...(data.settings.referentiel || {}) };
  const { [name]: _removed, ...rest } = referentiel[kind];
  referentiel[kind] = rest;
  return { ...data, settings: { ...touchSettings(data.settings, now), referentiel } };
}

// Une seule entrée par nom (accents et casse ignorés) : l'orthographe du référentiel passe avant celle des fiches.
function mergeNames(base, used) {
  const seen = new Map();
  for (const n of [...base, ...used]) {
    const t = String(n ?? '').trim();
    if (t && !seen.has(fold(t))) seen.set(fold(t), t);
  }
  return [...seen.values()].sort((a, b) => collatorFr.compare(a, b));
}

/** Listes proposées dans la fiche d'un vin : référentiel complet + valeurs déjà saisies, pour garder une orthographe unique. */
export function suggestionLists(data) {
  const wines = data.wines;
  const spirits = wines.filter((w) => categoryOf(w) === 'spiritueux');
  const corrected = (kind) => Object.keys(overrides(data, kind));
  return {
    grapes: mergeNames([...Object.keys(GRAPES_REF), ...corrected('grapes')], wines.flatMap((w) => w.grapes)),
    appellations: mergeNames([...Object.keys(APPELLATIONS_REF), ...corrected('appellations')], wines.map((w) => w.appellation)),
    regions: mergeNames(REGIONS_REF, wines.map((w) => w.region)),
    countries: mergeNames(COUNTRIES_REF, wines.map((w) => w.country)),
    // Pour un spiritueux : régions de production et pays propres (les valeurs déjà saisies sur des spiritueux s'y ajoutent).
    spiritRegions: mergeNames(SPIRIT_REGIONS_REF, spirits.map((w) => w.region)),
    spiritCountries: mergeNames(SPIRIT_COUNTRIES_REF, spirits.map((w) => w.country)),
  };
}
