// Recherche inverse : d'un plat vers les vins en stock, à boire en premier.
import { buildItems } from './query.js';
import { listRef } from './referentiel.js';
import { DISHES } from './data/referentiel.js';
import { fold } from './util.js';

const RANK = { 'a-boire': 0, 'apogee-depassee': 1, 'a-conserver': 2, inconnu: 3 };

export function suggestForDish(data, dishId, year = new Date().getFullYear()) {
  const dish = DISHES.find((d) => d.id === dishId);
  if (!dish) return [];
  const grapes = new Map(listRef(data, 'grapes').map((g) => [fold(g.name), g]));
  const apps = new Map(listRef(data, 'appellations').map((a) => [fold(a.name), a]));
  const out = [];
  for (const item of buildItems(data, year)) {
    if (item.stock <= 0 || item.category !== 'vin') continue;
    const via = [];
    const app = apps.get(fold(item.wine.appellation));
    if (app?.pairings.includes(dishId)) via.push(`l\u2019appellation ${item.wine.appellation}`);
    for (const g of item.wine.grapes) if (grapes.get(fold(g))?.pairings.includes(dishId)) via.push(`le ${g}`);
    if (via.length) out.push({ item, reasons: via, why: `Accord via ${via.join(' et ')}` });
  }
  return out.sort((a, b) => RANK[a.item.status] - RANK[b.item.status] || (b.item.rating ?? 0) - (a.item.rating ?? 0) || a.item.wine.name.localeCompare(b.item.wine.name, 'fr'));
}
