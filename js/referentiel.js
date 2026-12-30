// Référentiel : valeurs d'origine embarquées + corrections de l'utilisateur (gardées chiffrées avec la cave).
// L'utilisateur peut ajouter, renommer et retirer : cépages, appellations, types de vin, genres de spiritueux, pays,
// régions et sous-régions, et gérer qui contient qui. Les valeurs d'origine retirées sont notées dans `removed`,
// les ajouts dans `added` (ou dans `grapes` / `appellations`, avec leur profil), les parentés corrigées dans `parents`.
import {
  GRAPES_REF, APPELLATIONS_REF, REGIONS_REF, COUNTRIES_REF, SPIRIT_REGIONS_REF, SPIRIT_COUNTRIES_REF,
  PARENT_REF, BASE_WINE_TYPES, BASE_SPIRIT_KINDS, REGION_COUNTRY, REGION_PROFILES,
} from './data/referentiel.js';
import { effectiveReferentiel } from './ref-config.js';
import { touchSettings, categoryOf, canonicalGrape } from './wine.js';
import { collatorFr, fold } from './util.js';

export const REF_KINDS = ['grapes', 'appellations', 'wineTypes', 'spiritKinds', 'countries', 'regions'];
const KINDS = { grapes: GRAPES_REF, appellations: APPELLATIONS_REF };
const BASE_LISTS = { wineTypes: BASE_WINE_TYPES, spiritKinds: BASE_SPIRIT_KINDS, countries: COUNTRIES_REF, regions: REGIONS_REF };
const KIND_LABELS = { grapes: 'cépage', appellations: 'appellation', wineTypes: 'type de vin', spiritKinds: 'genre de spiritueux', countries: 'pays', regions: 'région' };

const fail = (msg) => { throw new Error(msg); };
const same = (a, b) => fold(a) === fold(b);
const clean = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');
const overrides = (data, kind) => data.settings.referentiel?.[kind] ?? {};
const removedOf = (data, kind) => data.settings.referentiel?.removed?.[kind] ?? [];

// Une seule entrée par nom, sans tenir compte des accents ni de la casse ; la première orthographe l'emporte.
function mergeNames(...lists) {
  const seen = new Map();
  for (const n of lists.flat()) {
    const t = clean(n);
    if (t && !seen.has(fold(t))) seen.set(fold(t), t);
  }
  return [...seen.values()];
}
const minus = (names, removed) => { const gone = new Set(removed.map(fold)); return names.filter((n) => !gone.has(fold(n))); };
const sorted = (names) => names.slice().sort((a, b) => collatorFr.compare(a, b));

function names(data, kind) {
  const base = minus(Object.keys(KINDS[kind]), removedOf(data, kind));
  const used = kind === 'grapes' ? data.wines.flatMap((w) => w.grapes) : data.wines.map((w) => w.appellation);
  return sorted(mergeNames(base, Object.keys(overrides(data, kind)), used));
}

/** Toutes les valeurs d'un référentiel : celles d'origine (moins les retirées), les ajouts et celles déjà saisies dans les fiches. */
export function refNames(data, kind) {
  if (kind === 'grapes' || kind === 'appellations') return names(data, kind);
  const eff = effectiveReferentiel(data.settings);
  if (kind === 'wineTypes' || kind === 'spiritKinds') {
    const list = kind === 'wineTypes' ? eff.wineTypes : eff.spiritKinds;
    const wanted = kind === 'wineTypes' ? 'vin' : 'spiritueux';
    return mergeNames(list, data.wines.filter((w) => categoryOf(w) === wanted).map((w) => w.type)); // ordre de la liste : « autre » reste en dernier
  }
  const used = data.wines.map((w) => (kind === 'regions' ? w.region : w.country));
  return sorted(mergeNames(kind === 'regions' ? eff.regions : eff.countries, used));
}

export function listRef(data, kind) {
  const over = overrides(data, kind);
  return names(data, kind).map((name) => {
    const origin = KINDS[kind][name] ?? (kind === 'appellations' ? REGION_PROFILES[name] : null) ?? { profile: '', pairings: [] };
    const key = Object.keys(over).find((k) => same(k, name));
    const o = key ? over[key] : null;
    return o
      ? { name, profile: o.profile, pairings: o.pairings.slice(), corrected: true }
      : { name, profile: origin.profile, pairings: origin.pairings.slice(), corrected: false };
  });
}

// ---------- écriture ----------

const empty = () => ({ grapes: {}, appellations: {}, removed: {}, added: {}, parents: {}, regionCountry: {} });
const edit = (data) => {
  const r = data.settings.referentiel ?? {};
  return {
    ...r, grapes: { ...r.grapes }, appellations: { ...r.appellations }, parents: { ...r.parents }, regionCountry: { ...r.regionCountry },
    removed: Object.fromEntries(Object.entries(r.removed ?? {}).map(([k, v]) => [k, v.slice()])),
    added: Object.fromEntries(Object.entries(r.added ?? {}).map(([k, v]) => [k, v.slice()])),
  };
};
const save = (data, ref, now) => ({ ...data, settings: { ...touchSettings(data.settings, now), referentiel: { ...empty(), ...ref } } });
const keyOf = (obj, name) => Object.keys(obj).find((k) => same(k, name));
const push = (obj, kind, value) => { obj[kind] = [...(obj[kind] ?? []), value]; };
const drop = (obj, kind, name) => { obj[kind] = (obj[kind] ?? []).filter((n) => !same(n, name)); };

export function correctRef(data, kind, name, { profile, pairings }, now = Date.now()) {
  const ref = edit(data);
  ref[kind] = { ...ref[kind], [name]: { profile: String(profile ?? '').trim(), pairings: [...pairings] } };
  return save(data, ref, now);
}

export function resetRef(data, kind, name, now = Date.now()) {
  const ref = edit(data);
  const { [name]: _removed, ...rest } = ref[kind];
  ref[kind] = rest;
  return save(data, ref, now);
}

/** Nombre de fiches qui utilisent cette valeur. */
export function refUsage(data, kind, name) {
  const test = {
    grapes: (w) => w.grapes.some((g) => same(g, name)),
    appellations: (w) => same(w.appellation, name),
    wineTypes: (w) => categoryOf(w) === 'vin' && w.type === name,
    spiritKinds: (w) => categoryOf(w) === 'spiritueux' && w.type === name,
    countries: (w) => same(w.country, name),
    regions: (w) => same(w.region, name),
  }[kind];
  return data.wines.filter(test).length;
}

/** Les lieux (ou régions d'un pays) directement contenus dans celui-ci. */
export function childrenOf(data, name, kind = 'places') {
  const eff = effectiveReferentiel(data.settings);
  if (kind === 'countries') return [...eff.countryPairs.values()].filter(([, country]) => same(country, name)).map(([region]) => region);
  return [...eff.pairs.values()].filter(([, parent]) => same(parent, name)).map(([child]) => child);
}

const cleanName = (kind, raw) => {
  const t = clean(raw);
  return kind === 'wineTypes' || kind === 'spiritKinds' ? t.toLowerCase() : t;
};
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

function placeNames(data) { return mergeNames(refNames(data, 'regions'), refNames(data, 'appellations')); }

/** Fixe le lieu qui en contient un autre ('' : aucun), en gardant la liste des corrections la plus courte possible. */
function setParentIn(ref, name, parent) {
  const old = keyOf(ref.parents, name);
  if (old !== undefined) delete ref.parents[old];
  const baseKey = Object.keys(PARENT_REF).find((k) => same(k, name));
  const baseParent = baseKey ? PARENT_REF[baseKey] : '';
  if (parent === baseParent || (!parent && !baseKey)) return;
  ref.parents[baseKey ?? name] = parent;
}
function setCountryIn(ref, region, country) {
  const old = keyOf(ref.regionCountry, region);
  if (old !== undefined) delete ref.regionCountry[old];
  const baseKey = Object.keys(REGION_COUNTRY).find((k) => same(k, region));
  const baseCountry = baseKey ? REGION_COUNTRY[baseKey] : '';
  if (country === baseCountry || (!country && !baseKey)) return;
  ref.regionCountry[baseKey ?? region] = country;
}

export function addRef(data, kind, rawName, opts = {}, now = Date.now()) {
  if (!REF_KINDS.includes(kind)) fail('Référentiel inconnu.');
  const all = refNames(data, kind);
  let name = cleanName(kind, rawName);
  if (!name) fail(`Le nom du ${KIND_LABELS[kind]} est obligatoire.`);
  if (all.some((n) => same(n, name))) fail(`« ${all.find((n) => same(n, name))} » existe déjà.`);
  if (kind === 'grapes') name = canonicalGrape(name, all);
  const ref = edit(data);
  if (kind === 'grapes' || kind === 'appellations') {
    if (removedOf(data, kind).some((n) => same(n, name))) drop(ref.removed, kind, name);
    if (opts.profile || opts.pairings?.length || !Object.keys(KINDS[kind]).some((k) => same(k, name))) {
      ref[kind][name] = { profile: String(opts.profile ?? '').trim(), pairings: [...(opts.pairings ?? [])] };
    }
  } else if (removedOf(data, kind).some((n) => same(n, name))) {
    drop(ref.removed, kind, name); // un élément d'origine retiré puis remis
  } else {
    push(ref.added, kind, name);
  }
  if (kind === 'regions' || kind === 'appellations') {
    if (opts.parent) {
      const parent = placeNames(data).find((n) => same(n, opts.parent)) ?? fail('Lieu parent introuvable.');
      setParentIn(ref, name, parent);
    }
  }
  if (kind === 'regions' && opts.country) {
    const country = refNames(data, 'countries').find((n) => same(n, opts.country)) ?? fail('Choisissez un pays de la liste (créez-le d’abord).');
    setCountryIn(ref, name, country);
  }
  return save(data, ref, now);
}

export function renameRef(data, kind, from, to, now = Date.now()) {
  if (!REF_KINDS.includes(kind)) fail('Référentiel inconnu.');
  const all = refNames(data, kind);
  const current = all.find((n) => same(n, from)) ?? fail('Valeur introuvable.');
  const name = cleanName(kind, to);
  if (!name) fail(`Le nom du ${KIND_LABELS[kind]} est obligatoire.`);
  if (name === current) return data;
  const existing = all.find((n) => same(n, name) && !same(n, current));
  const target = existing ?? name; // un nom déjà pris : les deux valeurs sont fusionnées
  const merge = Boolean(existing);
  const eff = effectiveReferentiel(data.settings);
  const ref = edit(data);

  // 1. la liste elle-même
  if (kind === 'grapes' || kind === 'appellations') {
    const oldKey = keyOf(ref[kind], current);
    const base = Object.entries(KINDS[kind]).find(([k]) => same(k, current));
    const entry = oldKey !== undefined ? ref[kind][oldKey] : base ? { profile: base[1].profile, pairings: [...base[1].pairings] } : { profile: '', pairings: [] };
    if (oldKey !== undefined) delete ref[kind][oldKey];
    if (base) push(ref.removed, kind, base[0]);
    if (!merge) ref[kind][target] = entry;
    else if (keyOf(ref[kind], target) === undefined && !Object.keys(KINDS[kind]).some((k) => same(k, target))) ref[kind][target] = entry;
  } else {
    if ((ref.added[kind] ?? []).some((n) => same(n, current))) drop(ref.added, kind, current);
    if (BASE_LISTS[kind].some((n) => same(n, current))) push(ref.removed, kind, current);
    if (!merge) push(ref.added, kind, target);
  }

  // 2. les fiches
  const rename = (w) => {
    if (kind === 'grapes') {
      if (!w.grapes.some((g) => same(g, current))) return w;
      const seen = new Set();
      return { ...w, grapes: w.grapes.map((g) => (same(g, current) ? target : g)).filter((g) => !seen.has(fold(g)) && seen.add(fold(g))) };
    }
    const field = { appellations: 'appellation', countries: 'country', regions: 'region', wineTypes: 'type', spiritKinds: 'type' }[kind];
    const category = { wineTypes: 'vin', spiritKinds: 'spiritueux' }[kind];
    if (category && categoryOf(w) !== category) return w;
    return same(w[field], current) && (kind === 'wineTypes' || kind === 'spiritKinds' ? w.type === current : true) ? { ...w, [field]: target } : w;
  };
  const wines = data.wines.map(rename);

  // 3. qui contient qui, et le pays des régions
  if (kind === 'regions' || kind === 'appellations') {
    for (const [child, parent] of eff.pairs.values()) {
      const newChild = same(child, current) ? target : child;
      const newParent = same(parent, current) ? target : parent;
      if (newChild === child && newParent === parent) continue;
      if (newChild !== child) setParentIn(ref, child, '');
      if (!(merge && newChild === target && eff.parents.has(fold(target)))) setParentIn(ref, newChild, newParent);
    }
  }
  if (kind === 'regions' || kind === 'countries') {
    for (const [region, country] of eff.countryPairs.values()) {
      const newRegion = kind === 'regions' && same(region, current) ? target : region;
      const newCountry = kind === 'countries' && same(country, current) ? target : country;
      if (newRegion === region && newCountry === country) continue;
      if (newRegion !== region) setCountryIn(ref, region, '');
      if (!(merge && newRegion === target && eff.regionCountry.has(fold(target)))) setCountryIn(ref, newRegion, newCountry);
    }
  }
  return { ...save(data, ref, now), wines };
}

export function removeRef(data, kind, name, now = Date.now()) {
  if (!REF_KINDS.includes(kind)) fail('Référentiel inconnu.');
  const current = refNames(data, kind).find((n) => same(n, name)) ?? fail('Valeur introuvable.');
  const used = refUsage(data, kind, current);
  if (used) fail(`« ${current} » est utilisé par ${plural(used, 'fiche')} : renommez-le, ou modifiez d’abord ces fiches.`);
  const inside = kind === 'countries' ? childrenOf(data, current, 'countries') : kind === 'regions' || kind === 'appellations' ? childrenOf(data, current) : [];
  if (inside.length) fail(`« ${current} » contient encore ${plural(inside.length, kind === 'countries' ? 'région' : 'lieu')} : déplacez-${inside.length > 1 ? 'les' : 'le'} d’abord.`);
  const ref = edit(data);
  if (kind === 'grapes' || kind === 'appellations') {
    const key = keyOf(ref[kind], current);
    if (key !== undefined) delete ref[kind][key];
    const base = Object.keys(KINDS[kind]).find((k) => same(k, current));
    if (base) push(ref.removed, kind, base);
  } else {
    drop(ref.added, kind, current);
    if (BASE_LISTS[kind].some((n) => same(n, current))) push(ref.removed, kind, current);
  }
  if (kind === 'regions' || kind === 'appellations') setParentIn(ref, current, '');
  if (kind === 'regions') setCountryIn(ref, current, '');
  return save(data, ref, now);
}

/** Place un lieu (région ou appellation) sous un autre ; '' : plus de lieu qui le contient. */
export function setParent(data, name, parent, now = Date.now()) {
  const places = placeNames(data);
  const child = places.find((n) => same(n, name)) ?? fail('Lieu introuvable.');
  let target = '';
  if (parent) {
    target = places.find((n) => same(n, parent)) ?? fail('Lieu parent introuvable.');
    if (same(target, child)) fail('Un lieu ne peut pas se contenir lui-même.');
    const eff = effectiveReferentiel(data.settings);
    const up = []; // les lieux au-dessus du parent choisi
    for (let p = eff.parents.get(fold(target)); p && up.length < 12 && !up.some((x) => same(x, p)); p = eff.parents.get(fold(p))) up.push(p);
    if (up.some((x) => same(x, child))) fail(`« ${child} » contient déjà « ${target} » : le placer dessous créerait une boucle.`);
  }
  const ref = edit(data);
  setParentIn(ref, child, target);
  return save(data, ref, now);
}

export function setRegionCountry(data, region, country, now = Date.now()) {
  const found = refNames(data, 'regions').find((n) => same(n, region)) ?? fail('Région introuvable.');
  let target = '';
  if (country) target = refNames(data, 'countries').find((n) => same(n, country)) ?? fail('Choisissez un pays de la liste.');
  const ref = edit(data);
  setCountryIn(ref, found, target);
  return save(data, ref, now);
}

/** Les régions rangées par pays, puis par sous-région : [{ country, regions: [{ name, children: [...] }] }]. '' : pays non renseigné. */
export function placeTree(data) {
  const eff = effectiveReferentiel(data.settings);
  const regions = refNames(data, 'regions');
  const known = new Map(regions.map((r) => [fold(r), r]));
  const parentRegion = (r) => { const p = eff.parents.get(fold(r)); return p && known.has(fold(p)) && !same(p, r) ? known.get(fold(p)) : ''; };
  const countryOf = (r, depth = 0) => eff.regionCountry.get(fold(r)) ?? (depth < 8 && parentRegion(r) ? countryOf(parentRegion(r), depth + 1) : '');
  const node = (r, depth = 0) => ({ name: r, children: depth > 6 ? [] : regions.filter((c) => same(parentRegion(c), r)).map((c) => node(c, depth + 1)) });
  const top = regions.filter((r) => !parentRegion(r));
  const groups = refNames(data, 'countries').map((country) => ({ country, regions: top.filter((r) => same(countryOf(r), country)).map((r) => node(r)) }));
  const rest = top.filter((r) => !countryOf(r) || !groups.some((g) => same(g.country, countryOf(r))));
  return rest.length ? [...groups, { country: '', regions: rest.map((r) => node(r)) }] : groups;
}

/** Listes proposées dans la fiche d'un vin : référentiel complet + valeurs déjà saisies, pour garder une orthographe unique. */
export function suggestionLists(data) {
  const wines = data.wines;
  const spirits = wines.filter((w) => categoryOf(w) === 'spiritueux');
  return {
    grapes: refNames(data, 'grapes'),
    appellations: refNames(data, 'appellations'),
    regions: refNames(data, 'regions'),
    countries: refNames(data, 'countries'),
    // Pour un spiritueux : régions de production et pays propres (les valeurs déjà saisies sur des spiritueux s'y ajoutent).
    spiritRegions: sorted(mergeNames(SPIRIT_REGIONS_REF, spirits.map((w) => w.region))),
    spiritCountries: sorted(mergeNames(SPIRIT_COUNTRIES_REF, spirits.map((w) => w.country))),
  };
}
