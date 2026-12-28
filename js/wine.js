// Fiche vin : modèle, validation et opérations pures (jamais de modification en place).
export const WINE_TYPES = [
  'rouge', 'blanc sec', 'blanc moelleux', 'blanc effervescent',
  'rosé', 'rosé moelleux', 'rosé effervescent',
];

export function emptyData() {
  return { schemaVersion: 1, wines: [], settings: { lastBackupAt: null, lastChangeAt: null, firstUnsavedChangeAt: null } };
}

const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Orthographe unifiée d'un cépage : celle déjà connue si elle existe, sinon première lettre en majuscule. */
export function canonicalGrape(input, known = []) {
  const clean = input.trim().replace(/\s+/g, ' ');
  const hit = known.find((k) => fold(k) === fold(clean));
  if (hit) return hit;
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

function mergeGrapes(list) {
  const seen = new Set();
  const out = [];
  for (const g of list || []) {
    const clean = String(g).trim().replace(/\s+/g, ' ');
    if (!clean || seen.has(fold(clean))) continue;
    seen.add(fold(clean));
    out.push(clean);
  }
  return out;
}

const toIntOrNull = (v) => (v === '' || v === undefined || v === null ? null : v);

export function newWine(fields = {}) {
  return normalize({
    id: globalThis.crypto.randomUUID(),
    name: '', type: 'rouge', country: '', region: '', appellation: '',
    producer: { name: '', address: '' },
    vintage: null, grapes: [], drinkFrom: null, drinkTo: null,
    ...fields,
  });
}

function normalize(w) {
  return {
    ...w,
    name: typeof w.name === 'string' ? w.name.trim() : w.name,
    producer: { name: '', address: '', ...(w.producer || {}) },
    vintage: toIntOrNull(w.vintage),
    drinkFrom: toIntOrNull(w.drinkFrom),
    drinkTo: toIntOrNull(w.drinkTo),
    grapes: mergeGrapes(w.grapes),
  };
}

const isYear = (v) => Number.isInteger(v) && v >= 1000 && v <= 2999;

export function validateWine(w) {
  const errors = [];
  if (typeof w.name !== 'string' || w.name.trim() === '') errors.push('Le nom du vin est obligatoire.');
  if (!WINE_TYPES.includes(w.type)) errors.push('Choisissez un type de vin.');
  if (w.vintage !== null && !isYear(w.vintage)) errors.push('Le millésime doit être une année, par exemple 2018.');
  for (const [key, label] of [['drinkFrom', 'de'], ['drinkTo', 'à']]) {
    if (w[key] !== null && !isYear(w[key])) errors.push(`La période de dégustation (${label}) doit être une année.`);
  }
  if (isYear(w.drinkFrom) && isYear(w.drinkTo) && w.drinkFrom > w.drinkTo) {
    errors.push('La période de dégustation « de » ne peut pas dépasser « à ».');
  }
  return errors;
}

function touched(settings, now) {
  return { ...settings, lastChangeAt: now, firstUnsavedChangeAt: settings.firstUnsavedChangeAt ?? now };
}

export function addWine(data, wine, now = Date.now()) {
  const w = normalize(wine);
  const errors = validateWine(w);
  if (errors.length) throw new Error(errors.join(' '));
  return {
    ...data,
    wines: [...data.wines, w],
    settings: touched(data.settings, now),
  };
}

export function updateWine(data, id, changes, now = Date.now()) {
  const index = data.wines.findIndex((w) => w.id === id);
  if (index === -1) throw new Error('Vin introuvable.');
  const w = normalize({ ...data.wines[index], ...changes, id });
  const errors = validateWine(w);
  if (errors.length) throw new Error(errors.join(' '));
  const wines = data.wines.slice();
  wines[index] = w;
  return { ...data, wines, settings: touched(data.settings, now) };
}

export function listWines(data) {
  return data.wines.slice().sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

/** Vérifie la forme d'un contenu déchiffré avant de le charger ou de remplacer la cave. */
export function validateData(data) {
  const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  if (!isObj(data)) return ['Le contenu de la cave est illisible.'];
  const errors = [];
  if (data.schemaVersion !== 1) errors.push('Cette cave vient d\u2019une autre version de l\u2019appli.');
  if (!Array.isArray(data.wines)) errors.push('La liste des vins est illisible.');
  if (!isObj(data.settings)) errors.push('Les réglages sont illisibles.');
  if (errors.length) return errors;
  data.wines.forEach((w, i) => {
    const ok = isObj(w) && typeof w.id === 'string' && typeof w.name === 'string' && isObj(w.producer)
      && Array.isArray(w.grapes) && w.grapes.every((g) => typeof g === 'string');
    if (!ok || validateWine(w).length) errors.push(`La fiche n°${i + 1} est illisible.`);
  });
  return errors;
}
