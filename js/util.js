// Petits outils partagés (texte français, dates).
export const collatorFr = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

// L'apostrophe courbe (’), que l'iPhone écrit tout seul, vaut l'apostrophe droite du référentiel.
export const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").toLowerCase().trim();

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

// ---------- prix et devises ----------

export const DEFAULT_CURRENCY = 'EUR';
/** Devises proposées pour un prix d'achat. L'euro est la devise par défaut. */
export const CURRENCIES = [
  { code: 'EUR', label: 'Euro (€)' }, { code: 'CHF', label: 'Franc suisse (CHF)' }, { code: 'USD', label: 'Dollar US ($)' },
  { code: 'GBP', label: 'Livre sterling (£)' }, { code: 'CAD', label: 'Dollar canadien (CA$)' }, { code: 'AUD', label: 'Dollar australien (A$)' },
  { code: 'NZD', label: 'Dollar néo-zélandais (NZ$)' }, { code: 'JPY', label: 'Yen (¥)' }, { code: 'SEK', label: 'Couronne suédoise (SEK)' },
  { code: 'DKK', label: 'Couronne danoise (DKK)' }, { code: 'NOK', label: 'Couronne norvégienne (NOK)' }, { code: 'PLN', label: 'Zloty (PLN)' },
  { code: 'CZK', label: 'Couronne tchèque (CZK)' }, { code: 'HUF', label: 'Forint (HUF)' }, { code: 'ZAR', label: 'Rand (ZAR)' },
  { code: 'ARS', label: 'Peso argentin (ARS)' }, { code: 'CLP', label: 'Peso chilien (CLP)' }, { code: 'HKD', label: 'Dollar de Hong Kong (HK$)' },
  { code: 'SGD', label: 'Dollar de Singapour (S$)' }, { code: 'CNY', label: 'Yuan (CN¥)' },
];
export const isCurrency = (code) => CURRENCIES.some((c) => c.code === code);

/** Montant écrit avec sa devise (« 18,50 € », « 18,50 CHF »). Sans devise ou devise illisible : euro. */
export function formatMoney(amount, currency = DEFAULT_CURRENCY) {
  const code = isCurrency(currency) ? currency : DEFAULT_CURRENCY;
  return new Intl.NumberFormat('fr-FR', { 'style': 'currency', currency: code }).format(amount); // clé entre guillemets : c'est une option de formatage, pas un style CSS
}
