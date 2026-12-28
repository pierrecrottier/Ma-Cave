// « Exporter pour l'IA » : produit un texte à relire puis à copier. L'appli n'appelle aucune IA.
// Jamais inclus : prix, noms de cave, casiers, adresses, lieux d'achat, nom de la personne qui a offert.
// On n'écrit donc que : appellation (ou nom du vin), millésime, type, cépages, note et commentaire, quantité si demandée.
import { wineStock } from './cellar.js';
import { collatorFr } from './util.js';
import { categoryOf } from './wine.js';

export const FORBIDDEN_NOTICE = 'Jamais inclus : prix, noms de cave, casiers, adresses, lieux d\u2019achat, nom de la personne qui a offert.';

const rating = (n) => `${String(Number.isInteger(n) ? n : n.toFixed(1)).replace('.', ',')}/5`;

const abvText = (n) => `${String(Number.isInteger(n) ? n : n.toFixed(1)).replace('.', ',')} %`;

function describe(w) {
  const label = w.appellation || w.name;
  if (categoryOf(w) === 'spiritueux') {
    const parts = [w.vintage != null ? `${label} ${w.vintage}` : label, w.type];
    if (w.age != null) parts.push(`${w.age} ans`);
    if (w.abv != null) parts.push(abvText(w.abv));
    return parts.join(' \u00B7 ');
  }
  const parts = [`${label} ${w.vintage ?? '(sans millésime)'}`, w.type];
  if (w.grapes.length) parts.push(w.grapes.join(', '));
  return parts.join(' \u00B7 ');
}

export function exportForAI(data, { loved = false, have = false, quantities = false, minRating = 4, tastingIds } = {}) {
  const blocks = [];

  if (loved) {
    const wineById = new Map(data.wines.map((w) => [w.id, w]));
    const chosen = data.tastings
      .filter((t) => (tastingIds ? tastingIds.includes(t.id) : t.rating >= minRating))
      .sort((a, b) => b.rating - a.rating || b.date.localeCompare(a.date));
    const lines = chosen.map((t) => {
      const w = wineById.get(t.wineId);
      const comment = t.comment ? ` \u2014 \u00AB ${t.comment} \u00BB` : '';
      return `- ${describe(w)} : ${rating(t.rating)}${comment}`;
    });
    if (lines.length) blocks.push(['Ce que j\u2019aime (mes notes sur 5) :', ...lines].join('\n'));
  }

  if (have) {
    const lines = data.wines
      .map((w) => ({ w, stock: wineStock(data, w.id) }))
      .filter((x) => x.stock > 0)
      .sort((a, b) => collatorFr.compare(a.w.appellation || a.w.name, b.w.appellation || b.w.name))
      .map(({ w, stock }) => `- ${describe(w)}${quantities ? ` \u00B7 ${stock} bouteille${stock > 1 ? 's' : ''}` : ''}`);
    if (lines.length) blocks.push(['Ce que j\u2019ai en cave :', ...lines].join('\n'));
  }

  return blocks.join('\n\n');
}
