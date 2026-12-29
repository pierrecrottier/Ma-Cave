// Caves, entrées, rangements, sorties et transferts. Fonctions pures : elles renvoient une nouvelle cave.
// Le stock n'est jamais stocké : il est calculé (quantité placée, moins les sorties et transferts non annulés,
// plus les transferts reçus).
import { newId } from './model.js';
import { touchSettings } from './wine.js';
import { DEFAULT_CURRENCY, isCurrency } from './util.js';

export const MOVEMENT_REASONS = ['bu', 'offert', 'vendu', 'casse'];
export const ORIGINS = ['achat', 'offert'];
/** Casier par défaut quand on n'en indique pas : les bouteilles restent comptées en cave, à ranger plus tard. */
export const UNSORTED = 'À ranger';

const fail = (msg) => { throw new Error(msg); };
const isoDay = (now) => new Date(now).toISOString().slice(0, 10);
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const touch = (data, now) => ({ ...data, settings: touchSettings(data.settings, now) });

// ---------- caves ----------

export function addCave(data, { name, comment = '' }, now = Date.now()) {
  const clean = String(name ?? '').trim();
  if (!clean) fail('Le nom de la cave est obligatoire.');
  if (data.caves.some((c) => same(c.name, clean))) fail('Une cave porte déjà ce nom.');
  return touch({ ...data, caves: [...data.caves, { id: newId(), name: clean, comment: String(comment).trim() }] }, now);
}

export function renameCave(data, id, name, now = Date.now()) {
  const clean = String(name ?? '').trim();
  if (!data.caves.some((c) => c.id === id)) fail('Cave introuvable.');
  if (!clean) fail('Le nom de la cave est obligatoire.');
  if (data.caves.some((c) => c.id !== id && same(c.name, clean))) fail('Une cave porte déjà ce nom.');
  return touch({ ...data, caves: data.caves.map((c) => (c.id === id ? { ...c, name: clean } : c)) }, now);
}

export function deleteCave(data, id, now = Date.now()) {
  if (!data.caves.some((c) => c.id === id)) fail('Cave introuvable.');
  if (caveStock(data, id) > 0) fail('Cette cave n\u2019est pas vide : transférez ou sortez d\u2019abord ses bouteilles.');
  if (data.caves.length === 1) fail('La dernière cave ne peut pas être supprimée : la cave doit rester vide mais existante.');
  if (data.placements.some((p) => p.caveId === id)) {
    fail('Cette cave a servi : elle ne peut pas être supprimée, car l\u2019historique de ses bouteilles serait perdu. Renommez-la plutôt.');
  }
  return touch({ ...data, caves: data.caves.filter((c) => c.id !== id) }, now);
}

// ---------- stock (calculé) ----------

export function placementStock(data, placementId) {
  const p = data.placements.find((x) => x.id === placementId);
  if (!p) return 0;
  let qty = p.qty;
  for (const m of data.movements) {
    if (m.cancelled) continue;
    if (m.placementId === placementId) qty -= m.qty;
    if (m.toPlacementId === placementId) qty += m.qty;
  }
  return qty;
}

export const lotsOfWine = (data, wineId) => data.lots.filter((l) => l.wineId === wineId);

function placementsOfWine(data, wineId) {
  const lots = new Set(lotsOfWine(data, wineId).map((l) => l.id));
  return data.placements.filter((p) => lots.has(p.lotId));
}

export const wineStock = (data, wineId) => placementsOfWine(data, wineId).reduce((n, p) => n + placementStock(data, p.id), 0);
export const caveStock = (data, caveId) => data.placements.filter((p) => p.caveId === caveId).reduce((n, p) => n + placementStock(data, p.id), 0);
/** « Hors cave » = aucune bouteille en stock : jamais entré, ou dernière bouteille sortie. Il revient dans la cave dès qu'on en ajoute une. */
export const isOffCellar = (data, wineId) => wineStock(data, wineId) === 0;

export function movementsOfWine(data, wineId) {
  const ids = new Set(placementsOfWine(data, wineId).map((p) => p.id));
  return data.movements.filter((m) => ids.has(m.placementId));
}

/** Où se trouve chaque bouteille : un élément par rangement non vide. */
export function wineLocations(data, wineId) {
  const caveName = (id) => data.caves.find((c) => c.id === id)?.name ?? '';
  return placementsOfWine(data, wineId)
    .map((p) => ({ placementId: p.id, lotId: p.lotId, caveId: p.caveId, caveName: caveName(p.caveId), casier: p.casier, rangee: p.rangee || '', qty: placementStock(data, p.id) }))
    .filter((l) => l.qty > 0)
    .sort((a, b) => a.caveName.localeCompare(b.caveName, 'fr') || a.casier.localeCompare(b.casier, 'fr', { numeric: true }) || a.rangee.localeCompare(b.rangee, 'fr', { numeric: true }));
}

// ---------- entrées ----------

export function addEntry(data, e, now = Date.now()) {
  if (!data.wines.some((w) => w.id === e.wineId)) fail('Vin introuvable.');
  if (!Number.isInteger(e.qty) || e.qty < 1) fail('La quantité doit être un nombre entier d\u2019au moins 1.');
  if (!(typeof e.size === 'number' && Number.isFinite(e.size) && e.size > 0)) fail('La contenance (en cl) doit être un nombre positif.');
  if (!ORIGINS.includes(e.origin)) fail('L\u2019origine doit être « achat » ou « offert ».');
  const price = e.price === null || e.price === undefined || e.price === '' ? null : Number(e.price);
  if (price !== null && (!Number.isFinite(price) || price < 0)) fail('Le prix doit être un nombre positif.');
  const currency = e.currency ?? DEFAULT_CURRENCY;
  if (!isCurrency(currency)) fail('Devise inconnue : choisissez-en une dans la liste.');
  if (!Array.isArray(e.placements) || e.placements.length === 0) fail('Indiquez où ranger les bouteilles.');

  const merged = new Map();
  for (const pl of e.placements) {
    if (!data.caves.some((c) => c.id === pl.caveId)) fail('Cave introuvable.');
    const casier = String(pl.casier ?? '').trim() || UNSORTED;
    if (!Number.isInteger(pl.qty) || pl.qty < 1) fail('Chaque emplacement doit contenir au moins une bouteille.');
    const rangee = String(pl.rangee ?? '').trim();
    const key = `${pl.caveId}\u0000${casier.toLowerCase()}\u0000${rangee.toLowerCase()}`;
    const cur = merged.get(key);
    if (cur) cur.qty += pl.qty; else merged.set(key, { caveId: pl.caveId, casier, rangee, qty: pl.qty });
  }
  const total = [...merged.values()].reduce((n, p) => n + p.qty, 0);
  if (total !== e.qty) fail(`La quantité répartie (${total}) ne correspond pas au total (${e.qty}).`);

  const lot = {
    id: newId(), wineId: e.wineId, size: e.size, qty: e.qty, date: e.date || isoDay(now), origin: e.origin,
    price, currency, place: String(e.place ?? '').trim(), boughtOn: e.boughtOn || '', offeredBy: String(e.offeredBy ?? '').trim(),
  };
  const placements = [...merged.values()].map((p) => ({ id: newId(), lotId: lot.id, ...p }));
  return touch({ ...data, lots: [...data.lots, lot], placements: [...data.placements, ...placements] }, now);
}

/** Corrige les informations d'une entrée (date, prix, devise, lieu et date d'achat, ou « offert par »). La quantité, la contenance et l'origine ne changent pas. */
export function updateLot(data, lotId, changes, now = Date.now()) {
  const lot = data.lots.find((l) => l.id === lotId);
  if (!lot) fail('Entrée introuvable.');
  const has = (k) => Object.hasOwn(changes, k);
  const price = !has('price') ? lot.price : (changes.price === null || changes.price === undefined || changes.price === '' ? null : Number(changes.price));
  if (price !== null && (!Number.isFinite(price) || price < 0)) fail('Le prix doit être un nombre positif.');
  const currency = has('currency') ? changes.currency : (lot.currency ?? DEFAULT_CURRENCY);
  if (!isCurrency(currency)) fail('Devise inconnue : choisissez-en une dans la liste.');
  const text = (k) => (has(k) ? String(changes[k] ?? '').trim() : lot[k]);
  const purchase = lot.origin === 'achat';
  const next = {
    ...lot, price, currency, date: has('date') && changes.date ? changes.date : lot.date,
    place: purchase ? text('place') : '', boughtOn: purchase ? (has('boughtOn') ? changes.boughtOn || '' : lot.boughtOn) : '',
    offeredBy: purchase ? '' : text('offeredBy'),
  };
  return touch({ ...data, lots: data.lots.map((l) => (l.id === lotId ? next : l)) }, now);
}

// ---------- sorties, transferts, annulation ----------

function checkQty(data, placementId, qty) {
  const p = data.placements.find((x) => x.id === placementId);
  if (!p) fail('Emplacement introuvable.');
  if (!Number.isInteger(qty) || qty < 1) fail('La quantité doit être un nombre entier d\u2019au moins 1.');
  if (qty > placementStock(data, placementId)) fail('La quantité dépasse le stock de cet emplacement.');
  return p;
}

export function removeBottles(data, { placementId, qty, reason, date }, now = Date.now()) {
  if (!MOVEMENT_REASONS.includes(reason)) fail('Choisissez un motif : bu, offert, vendu ou cassé.');
  checkQty(data, placementId, qty);
  const m = { id: newId(), placementId, toPlacementId: null, date: date || isoDay(now), reason, qty, cancelled: false };
  return touch({ ...data, movements: [...data.movements, m] }, now);
}

export function transfer(data, { placementId, qty, toCaveId, toCasier, toRangee = '', date }, now = Date.now()) {
  const from = checkQty(data, placementId, qty);
  if (!data.caves.some((c) => c.id === toCaveId)) fail('Cave de destination introuvable.');
  const casier = String(toCasier ?? '').trim();
  const rangee = String(toRangee ?? '').trim();
  if (!casier) fail('Le casier de destination est obligatoire.');
  const at = (p) => p.caveId === toCaveId && same(p.casier, casier) && same(p.rangee || '', rangee);
  if (at(from)) fail('Choisissez un autre emplacement : c\u2019est le même que celui de départ.');
  let placements = data.placements;
  let dest = placements.find((p) => p.lotId === from.lotId && at(p));
  if (!dest) {
    dest = { id: newId(), lotId: from.lotId, caveId: toCaveId, casier, rangee, qty: 0 };
    placements = [...placements, dest];
  }
  const m = { id: newId(), placementId, toPlacementId: dest.id, date: date || isoDay(now), reason: 'transfert', qty, cancelled: false };
  return touch({ ...data, placements, movements: [...data.movements, m] }, now);
}

export function cancelMovement(data, movementId, now = Date.now()) {
  const m = data.movements.find((x) => x.id === movementId);
  if (!m) fail('Opération introuvable.');
  if (m.cancelled) fail('Cette opération est déjà annulée.');
  if (m.toPlacementId && placementStock(data, m.toPlacementId) < m.qty) {
    fail('Impossible d\u2019annuler ce transfert : le stock à l\u2019arrivée est insuffisant (des bouteilles en ont déjà été sorties).');
  }
  return touch({ ...data, movements: data.movements.map((x) => (x.id === movementId ? { ...x, cancelled: true } : x)) }, now);
}

// ---------- casiers ----------

const sameCasier = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/** Casiers déjà utilisés dans une cave (pour proposer une liste à la saisie). */
export function casiersOfCave(data, caveId) {
  const set = new Set(data.placements.filter((p) => p.caveId === caveId).map((p) => p.casier));
  return [...set].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
}

/** Ce qui se trouve actuellement dans un casier : [{ wine, qty }]. */
export function casierContents(data, caveId, casier) {
  const byWine = new Map();
  for (const p of data.placements) {
    if (p.caveId !== caveId || !sameCasier(p.casier, casier)) continue;
    const qty = placementStock(data, p.id);
    if (qty <= 0) continue;
    const lot = data.lots.find((l) => l.id === p.lotId);
    byWine.set(lot.wineId, (byWine.get(lot.wineId) ?? 0) + qty);
  }
  return [...byWine.entries()].map(([id, qty]) => ({ wine: data.wines.find((w) => w.id === id), qty }));
}

/** Ce que la suppression d'une fiche effacerait : pour le dire clairement avant de confirmer. */
export function wineDeletionImpact(data, id) {
  return {
    bottles: wineStock(data, id),
    entries: lotsOfWine(data, id).length,
    movements: movementsOfWine(data, id).length,
    tastings: data.tastings.filter((t) => t.wineId === id).length,
  };
}

/** Supprime la fiche avec ses entrées, emplacements, sorties et notes. Les autres vins ne changent pas. */
export function deleteWine(data, id, now = Date.now()) {
  if (!data.wines.some((w) => w.id === id)) fail('Vin introuvable.');
  const lotIds = new Set(lotsOfWine(data, id).map((l) => l.id));
  const placementIds = new Set(data.placements.filter((p) => lotIds.has(p.lotId)).map((p) => p.id));
  return touch({
    ...data,
    wines: data.wines.filter((w) => w.id !== id),
    lots: data.lots.filter((l) => !lotIds.has(l.id)),
    placements: data.placements.filter((p) => !placementIds.has(p.id)),
    movements: data.movements.filter((m) => !placementIds.has(m.placementId) && !placementIds.has(m.toPlacementId)),
    tastings: data.tastings.filter((t) => t.wineId !== id),
  }, now);
}

/** Devise habituelle : celle de la dernière entrée avec un prix (l'euro si aucune, ou pour d'anciennes entrées sans devise). */
export function lastCurrency(data) {
  const lot = [...data.lots].reverse().find((l) => l.price != null);
  return lot && isCurrency(lot.currency) ? lot.currency : DEFAULT_CURRENCY;
}
