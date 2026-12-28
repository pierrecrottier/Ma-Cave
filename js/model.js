// Modèle de données de la cave (version 2), migration depuis la version 1 et contrôle de forme.
import { validateWine } from './wine.js';

export const SCHEMA_VERSION = 2;

export function newId() {
  return globalThis.crypto.randomUUID();
}

export function defaultCave() {
  return { id: newId(), name: 'Ma cave', comment: '' };
}

export function emptyData() {
  return {
    schemaVersion: SCHEMA_VERSION,
    wines: [],
    caves: [defaultCave()],
    lots: [],
    placements: [],
    movements: [],
    tastings: [],
    wishes: [],
    settings: { lastBackupAt: null, lastChangeAt: null, firstUnsavedChangeAt: null },
  };
}

/** Convertit une cave d'une ancienne version vers la version courante (sans modifier l'original). */
export function migrate(data) {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Le contenu de la cave est illisible.');
  }
  if (data.schemaVersion === SCHEMA_VERSION) return data;
  if (data.schemaVersion === 1) {
    return {
      ...data,
      schemaVersion: 2,
      caves: [defaultCave()],
      lots: [], placements: [], movements: [], tastings: [], wishes: [],
    };
  }
  throw new Error('Cette cave vient d\u2019une autre version de l\u2019appli (version inconnue).');
}

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/** Vérifie la forme et la cohérence d'un contenu déchiffré (déjà migré). Renvoie la liste des problèmes. */
export function validateData(data) {
  if (!isObj(data)) return ['Le contenu de la cave est illisible.'];
  const errors = [];
  if (data.schemaVersion !== SCHEMA_VERSION) errors.push('Cette cave vient d\u2019une autre version de l\u2019appli.');
  for (const k of ['wines', 'caves', 'lots', 'placements', 'movements', 'tastings', 'wishes']) {
    if (!Array.isArray(data[k])) errors.push(`La liste « ${k} » est illisible.`);
  }
  if (!isObj(data.settings)) errors.push('Les réglages sont illisibles.');
  if (errors.length) return errors;

  data.wines.forEach((w, i) => {
    const ok = isObj(w) && typeof w.id === 'string' && typeof w.name === 'string' && isObj(w.producer)
      && Array.isArray(w.grapes) && w.grapes.every((g) => typeof g === 'string');
    if (!ok || validateWine(w).length) errors.push(`La fiche n°${i + 1} est illisible.`);
  });
  const ids = (list) => new Set(list.filter(isObj).map((x) => x.id));
  const wineIds = ids(data.wines);
  const caveIds = ids(data.caves);
  const lotIds = ids(data.lots);
  const placementIds = ids(data.placements);
  if (!data.caves.every((c) => isObj(c) && typeof c.id === 'string' && typeof c.name === 'string')) errors.push('Une cave est illisible.');
  if (!data.lots.every((l) => isObj(l) && wineIds.has(l.wineId) && Number.isFinite(l.qty))) errors.push('Une entrée est illisible.');
  if (!data.placements.every((p) => isObj(p) && lotIds.has(p.lotId) && caveIds.has(p.caveId) && Number.isFinite(p.qty))) errors.push('Un rangement est illisible.');
  if (!data.movements.every((m) => isObj(m) && placementIds.has(m.placementId) && Number.isFinite(m.qty)
    && (m.toPlacementId == null || placementIds.has(m.toPlacementId)))) errors.push('Une sortie ou un transfert est illisible.');
  if (!data.tastings.every((t) => isObj(t) && wineIds.has(t.wineId) && Number.isFinite(t.rating))) errors.push('Une dégustation est illisible.');
  if (!data.wishes.every((x) => isObj(x) && typeof x.id === 'string' && typeof x.name === 'string')) errors.push('Une envie est illisible.');
  return errors;
}

/** Migre puis contrôle : renvoie { data, errors, migrated }. */
export function loadData(raw) {
  let data;
  try {
    data = migrate(raw);
  } catch (e) {
    return { data: null, errors: [e.message], migrated: false };
  }
  return { data, errors: validateData(data), migrated: data !== raw };
}
