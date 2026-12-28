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

/** Texte d'un emplacement : « Casier B2 · rangée 2 ». Le mot « Casier » n'est pas répété s'il est déjà dans le nom. */
export function casierLabel(casier, rangee) {
  const c = String(casier ?? '').trim();
  const r = String(rangee ?? '').trim();
  const named = c ? (/^casier\b/i.test(c) ? c : `Casier ${c}`) : '';
  if (named && r) return `${named} · rangée ${r}`;
  return named || (r ? `Rangée ${r}` : '');
}

/** « aujourd’hui », « hier » ou « il y a N jours » : pour dire depuis quand date une sauvegarde. */
export function sinceLabel(ts, now = Date.now()) {
  const days = Math.max(0, Math.floor((now - ts) / (24 * 3600 * 1000)));
  if (days === 0) return 'aujourd’hui';
  if (days === 1) return 'hier';
  return `il y a ${days} jours`;
}
