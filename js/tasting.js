// Dégustations (avec ou sans vin en cave) et statut de dégustation calculé.
import { newId } from './model.js';
import { touchSettings } from './wine.js';

const fail = (msg) => { throw new Error(msg); };
const isoDay = (now) => new Date(now).toISOString().slice(0, 10);
const touch = (data, now) => ({ ...data, settings: touchSettings(data.settings, now) });

export const STATUS_LABELS = {
  'a-conserver': 'À conserver',
  'a-boire': 'À boire',
  'apogee-depassee': 'Après son apogée',
  inconnu: 'Période inconnue',
};

/** La note se règle au dixième (3,9) : tout ce qui est plus fin est arrondi. */
export const roundRating = (r) => Math.round(r * 10) / 10;

function checkRating(rating) {
  if (!(typeof rating === 'number' && Number.isFinite(rating) && roundRating(rating) > 0 && rating <= 5)) {
    fail('La note doit être comprise entre 0,1 et 5.');
  }
}

export function addTasting(data, { wineId, date, rating, comment = '' }, now = Date.now()) {
  if (!data.wines.some((w) => w.id === wineId)) fail('Vin introuvable.');
  checkRating(rating);
  const t = { id: newId(), wineId, date: date || isoDay(now), rating: roundRating(rating), comment: String(comment).trim() };
  return touch({ ...data, tastings: [...data.tastings, t] }, now);
}

export function updateTasting(data, id, changes, now = Date.now()) {
  const old = data.tastings.find((t) => t.id === id);
  if (!old) fail('Dégustation introuvable.');
  const next = { ...old, ...changes, id, wineId: old.wineId };
  checkRating(next.rating);
  next.rating = roundRating(next.rating);
  next.comment = String(next.comment ?? '').trim();
  return touch({ ...data, tastings: data.tastings.map((t) => (t.id === id ? next : t)) }, now);
}

export function deleteTasting(data, id, now = Date.now()) {
  if (!data.tastings.some((t) => t.id === id)) fail('Dégustation introuvable.');
  return touch({ ...data, tastings: data.tastings.filter((t) => t.id !== id) }, now);
}

/** Dégustations d'un vin, la plus récente d'abord. */
export function tastingsOfWine(data, wineId) {
  return data.tastings.filter((t) => t.wineId === wineId).sort((a, b) => b.date.localeCompare(a.date));
}

export function averageRating(data, wineId) {
  const list = data.tastings.filter((t) => t.wineId === wineId);
  if (!list.length) return null;
  return list.reduce((n, t) => n + t.rating, 0) / list.length;
}

/** À conserver (avant), à boire (pendant, bornes incluses), après son apogée (après), inconnu (non saisie). */
export function drinkStatus(wine, year) {
  const { drinkFrom: from, drinkTo: to } = wine;
  if (from == null && to == null) return 'inconnu';
  if (from != null && year < from) return 'a-conserver';
  if (to != null && year > to) return 'apogee-depassee';
  return 'a-boire';
}
