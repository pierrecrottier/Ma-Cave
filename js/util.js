// Petits outils partagés (texte français, dates).
export const collatorFr = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

export const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Jour local au format AAAA-MM-JJ. */
export function localDay(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export function formatDay(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatRating(n) {
  return String(Number.isInteger(n) ? n : Math.round(n * 10) / 10).replace('.', ',');
}
