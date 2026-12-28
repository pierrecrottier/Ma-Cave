// Liste d'envies : vins que l'on aimerait acheter (aucun lien avec le stock).
import { newId } from './model.js';
import { touchSettings } from './wine.js';

const touch = (data, now) => ({ ...data, settings: touchSettings(data.settings, now) });

export function addWish(data, { name, comment = '' }, now = Date.now()) {
  const clean = String(name ?? '').trim();
  if (!clean) throw new Error('Le nom de l\u2019envie est obligatoire.');
  return touch({ ...data, wishes: [...data.wishes, { id: newId(), name: clean, comment: String(comment).trim() }] }, now);
}

export function deleteWish(data, id, now = Date.now()) {
  if (!data.wishes.some((w) => w.id === id)) throw new Error('Envie introuvable.');
  return touch({ ...data, wishes: data.wishes.filter((w) => w.id !== id) }, now);
}
