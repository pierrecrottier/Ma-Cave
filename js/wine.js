// Fiche vin : modèle, validation et opérations pures (jamais de modification en place).
export const WINE_TYPES = [
  'rouge', 'blanc sec', 'blanc moelleux', 'blanc effervescent',
  'rosé', 'rosé moelleux', 'rosé effervescent',
];

export const CATEGORIES = ['vin', 'spiritueux'];
export const SPIRIT_KINDS = ['gin', 'whisky', 'rhum', 'cognac et armagnac', 'vodka', 'tequila et mezcal', 'liqueur', 'autre spiritueux'];

/** Un vin enregistré avant l'arrivée des catégories (sans champ) est un vin. */
export const categoryOf = (w) => (w?.category === 'spiritueux' ? 'spiritueux' : 'vin');
export const typesFor = (category) => (category === 'spiritueux' ? SPIRIT_KINDS : WINE_TYPES);
/** Millésime affiché : « NM » pour un vin sans année ; rien pour un spiritueux sans année. */
export const vintageText = (w) => (w.vintage != null ? String(w.vintage) : categoryOf(w) === 'vin' ? 'NM' : '');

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

const trimText = (v) => (typeof v === 'string' ? v.trim() : v ?? '');
const toIntOrNull = (v) => (v === '' || v === undefined || v === null ? null : v);

export function newWine(fields = {}) {
  return normalize({
    id: globalThis.crypto.randomUUID(),
    name: '', category: 'vin', type: 'rouge', country: '', region: '', appellation: '',
    producer: { name: '', address: '' },
    vintage: null, grapes: [], drinkFrom: null, drinkTo: null, abv: null, age: null,
    ...fields,
  });
}

/** Nombre décimal saisi à la française (« 43,5 ») ; vide = null ; illisible = NaN (refusé par la validation). */
const toNumberOrNull = (v) => {
  if (v === '' || v === undefined || v === null) return null;
  if (typeof v === 'number') return v;
  const t = String(v).trim().replace(',', '.').replace(/\s*%$/, '');
  return t !== '' && /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
};

function normalize(w) {
  const spirit = categoryOf(w) === 'spiritueux';
  return {
    ...w,
    category: spirit ? 'spiritueux' : 'vin',
    abv: spirit ? toNumberOrNull(w.abv) : null,
    age: spirit ? toIntOrNull(w.age) : null,
    name: typeof w.name === 'string' ? w.name.trim() : w.name,
    country: trimText(w.country), region: trimText(w.region), appellation: trimText(w.appellation),
    producer: { name: trimText(w.producer?.name), address: trimText(w.producer?.address) },
    vintage: toIntOrNull(w.vintage),
    drinkFrom: spirit ? null : toIntOrNull(w.drinkFrom),
    drinkTo: spirit ? null : toIntOrNull(w.drinkTo),
    grapes: spirit ? [] : mergeGrapes(w.grapes),
  };
}

/** Lit le champ Millésime : une année, ou « NM » / « NV » / « non millésimé » (= sans millésime). Texte invalide : NaN, refusé par la validation. */
export function parseVintage(text) {
  const t = String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
  if (t === '' || /^(n\.?\s?[mv]\.?|non\s?millesime(e)?|sans(\s?millesime)?)$/.test(t)) return null;
  return /^\d{4}$/.test(t) ? Number(t) : NaN;
}

const isYear = (v) => Number.isInteger(v) && v >= 1000 && v <= 2999;

export function validateWine(w) {
  const errors = [];
  if (typeof w.name !== 'string' || w.name.trim() === '') errors.push('Le nom du vin est obligatoire.');
  const spirit = categoryOf(w) === 'spiritueux';
  if (!typesFor(spirit ? 'spiritueux' : 'vin').includes(w.type)) errors.push(spirit ? 'Choisissez un genre de spiritueux.' : 'Choisissez un type de vin.');
  if (spirit) {
    if (w.abv !== null && !(Number.isFinite(w.abv) && w.abv > 0 && w.abv <= 100)) errors.push('Le degré d\u2019alcool doit être compris entre 0 et 100 %.');
    if (w.age !== null && !(Number.isInteger(w.age) && w.age >= 0 && w.age <= 100)) errors.push('L\u2019âge doit être un nombre entier d\u2019années.');
  }
  if (w.vintage !== null && !isYear(w.vintage)) errors.push('Le millésime doit être une année, par exemple 2018.');
  for (const [key, label] of [['drinkFrom', 'de'], ['drinkTo', 'à']]) {
    if (w[key] !== null && !isYear(w[key])) errors.push(`La période de dégustation (${label}) doit être une année.`);
  }
  if (isYear(w.drinkFrom) && isYear(w.drinkTo) && w.drinkFrom > w.drinkTo) {
    errors.push('La période de dégustation « de » ne peut pas dépasser « à ».');
  }
  return errors;
}

export function touchSettings(settings, now) {
  return { ...settings, lastChangeAt: now, firstUnsavedChangeAt: settings.firstUnsavedChangeAt ?? now };
}

export function addWine(data, wine, now = Date.now()) {
  const w = normalize(wine);
  const errors = validateWine(w);
  if (errors.length) throw new Error(errors.join(' '));
  return {
    ...data,
    wines: [...data.wines, w],
    settings: touchSettings(data.settings, now),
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
  return { ...data, wines, settings: touchSettings(data.settings, now) };
}

export function listWines(data) {
  return data.wines.slice().sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
