// Import CSV (Vivino ou autre) : l'utilisateur choisit les colonnes, voit un aperçu avec doublons et lignes rejetées,
// puis valide. Les en-têtes réels de Vivino ne sont pas connus : rien n'est supposé, on ne fait que proposer.
import { newWine, addWine, canonicalGrape, parseVintage } from './wine.js';
import { suggestionLists } from './referentiel.js';
import { addEntry } from './cellar.js';
import { addTasting } from './tasting.js';
import { fold, localDay } from './util.js';

export const FIELDS = [
  { id: 'name', label: 'Nom du vin', required: true, hints: ['wine name', 'name', 'nom', 'vin', 'cuvee'] },
  { id: 'producer', label: 'Producteur', hints: ['winery', 'producer', 'producteur', 'domaine', 'chateau'] },
  { id: 'vintage', label: 'Millésime', hints: ['vintage', 'millesime', 'annee', 'year'] },
  { id: 'type', label: 'Type', hints: ['type', 'style', 'couleur', 'color'] },
  { id: 'region', label: 'Région', hints: ['region'] },
  { id: 'country', label: 'Pays', hints: ['country', 'pays'] },
  { id: 'appellation', label: 'Appellation', hints: ['appellation', 'sub region', 'subregion'] },
  { id: 'grapes', label: 'Cépages', hints: ['grapes', 'grape', 'cepage', 'varietal'] },
  { id: 'drinkFrom', label: 'À boire à partir de (année)', hints: ['a boire a partir', 'boire a partir', 'drink from', 'apogee debut'] },
  { id: 'drinkTo', label: 'À boire jusqu’à (année)', hints: ['a boire jusqu', 'boire jusqu', 'drink until', 'drink to', 'apogee fin'] },
  { id: 'status', label: 'Ma cave / Hors cave', hints: ['statut', 'status', 'ma cave', 'hors cave', 'localisation'] },
  { id: 'quantity', label: 'Quantité en stock', hints: ['quantity', 'quantite', 'bottles', 'bouteilles', 'qty'] },
  { id: 'rating', label: 'Note', hints: ['your rating', 'rating', 'note', 'score'] },
  { id: 'comment', label: 'Commentaire', hints: ['review', 'comment', 'commentaire', 'notes de degustation', 'tasting note'] },
  { id: 'date', label: 'Date de dégustation', hints: ['date', 'scan date', 'tasted', 'rated'] },
];

// ---------- lecture du CSV ----------

export function parseCsv(text) {
  const src = String(text).replace(/^\uFEFF/, '');
  const first = src.split(/\r?\n/).find((l) => l.trim() !== '') ?? '';
  const delim = [';', '\t', ','].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const records = [];
  let row = []; let field = ''; let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false; } else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === delim) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      records.push(row); row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); records.push(row); }
  const nonEmpty = records.filter((r) => r.some((x) => x.trim() !== ''));
  return { headers: (nonEmpty[0] || []).map((h) => h.trim()), rows: nonEmpty.slice(1) };
}

export function guessMapping(headers) {
  const folded = headers.map(fold);
  const used = new Set();
  const map = {};
  for (const f of FIELDS) {
    let idx = -1;
    for (const hint of f.hints) {
      idx = folded.findIndex((h, i) => !used.has(i) && h === hint);
      if (idx >= 0) break;
    }
    if (idx < 0) idx = folded.findIndex((h, i) => !used.has(i) && f.hints.some((hint) => h.includes(hint)));
    map[f.id] = idx;
    if (idx >= 0) used.add(idx);
  }
  return map;
}

// ---------- aperçu ----------

function guessType(text) {
  const t = fold(text);
  if (!t) return { type: 'rouge', known: true };
  const rose = /\brose\b/.test(t) || t.startsWith('rose');
  const white = /blanc|white/.test(t);
  const sparkling = /effervescent|sparkling|mousseux|petillant|champagne|cremant/.test(t);
  const sweet = /moelleux|dessert|liquoreux|sweet|doux/.test(t);
  if (/rouge|red/.test(t) && !rose) return { type: 'rouge', known: true };
  if (rose) return { type: sparkling ? 'rosé effervescent' : sweet ? 'rosé moelleux' : 'rosé', known: true };
  if (white || sparkling || sweet) return { type: sparkling ? 'blanc effervescent' : sweet ? 'blanc moelleux' : 'blanc sec', known: true };
  return { type: 'rouge', known: false };
}

/** Lit la colonne « Ma cave / Hors cave ». null = vide ou non reconnu. */
function parseStatus(text) {
  const t = fold(text).replace(/[-_]/g, ' ').trim();
  if (!t) return null;
  if (/^(hors cave|hors|bu|bue|boit|consomme|termine|epuise|vendu|non|no|0)$/.test(t)) return 'out';
  if (/^(ma cave|en cave|cave|dans la cave|en stock|stock|oui|yes|1)$/.test(t)) return 'in';
  return 'unknown';
}

function parseDay(text) {
  const t = String(text).trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12 && Number(m[1]) >= 1 && Number(m[1]) <= 31) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

export function buildImportPlan(data, parsed, mapping) {
  const cell = (row, id) => (mapping[id] >= 0 && mapping[id] != null ? String(row[mapping[id]] ?? '').trim() : '');
  const key = (name, vintage, producer) => `${fold(name)}|${vintage ?? ''}|${fold(producer)}`;
  const seen = new Set(data.wines.map((w) => key(w.name, w.vintage, w.producer?.name)));
  const plan = { items: [], duplicates: [], rejected: [], warnings: [] };
  const known = suggestionLists(data).grapes;

  parsed.rows.forEach((row, index) => {
    const line = index + 2; // la ligne 1 contient les en-têtes
    const warn = (reason) => plan.warnings.push({ line, reason });
    const name = cell(row, 'name');
    if (!name) { plan.rejected.push({ line, reason: 'Le nom du vin est vide.' }); return; }

    const rawVintage = cell(row, 'vintage');
    const vintage = parseVintage(rawVintage);
    if (Number.isNaN(vintage) || (vintage !== null && (vintage < 1000 || vintage > 2999))) { plan.rejected.push({ line, reason: `Millésime illisible (« ${rawVintage} »).` }); return; }

    const producer = cell(row, 'producer');
    const k = key(name, vintage, producer);
    if (seen.has(k)) { plan.duplicates.push({ line, reason: 'Ce vin existe déjà (même nom, millésime et producteur).' }); return; }
    seen.add(k);

    let type = 'rouge';
    if (mapping.type >= 0) {
      const g = guessType(cell(row, 'type'));
      type = g.type;
      if (!g.known) warn(`Type « ${cell(row, 'type')} » non reconnu : « rouge » par défaut.`);
    }

    const rawQty = cell(row, 'quantity');
    const rawStatus = cell(row, 'status');
    const status = parseStatus(rawStatus);
    let quantity = 0;
    if (rawQty) {
      if (/^\d+$/.test(rawQty)) quantity = Number(rawQty);
      else warn(`Quantité illisible (« ${rawQty} ») : le vin est importé sans stock.`);
    }
    if (status === 'unknown') warn(`Statut « ${rawStatus} » non reconnu : la quantité décide (Ma cave si elle est renseignée).`);
    else if (status === 'out') {
      if (quantity > 0) warn('Statut « hors cave » : la quantité est ignorée.');
      quantity = 0;
    } else if (status === 'in' && quantity === 0 && !rawQty) {
      quantity = 1;
      warn('Statut « ma cave » sans quantité : 1 bouteille.');
    }

    let tasting = null;
    const rawRating = cell(row, 'rating').replace(',', '.');
    if (rawRating) {
      const r = Number(rawRating);
      if (Number.isFinite(r) && r > 0 && r <= 5) {
        const rawDate = cell(row, 'date');
        const day = parseDay(rawDate);
        if (rawDate && !day) warn(`Date illisible (« ${rawDate} ») : la date du jour est utilisée.`);
        tasting = { rating: r, comment: cell(row, 'comment'), date: day };
      } else {
        warn(`La note (${cell(row, 'rating')}) n\u2019est pas comprise entre 0,5 et 5 : elle est ignorée.`);
      }
    } else if (cell(row, 'comment')) {
      warn('Commentaire sans note : il est ignoré.');
    }

    let drinkFrom = null; let drinkTo = null;
    for (const [id, label] of [['drinkFrom', 'de'], ['drinkTo', 'jusqu’à']]) {
      const raw = cell(row, id);
      if (!raw) continue;
      if (!/^\d{4}$/.test(raw) || Number(raw) < 1000 || Number(raw) > 2999) { warn(`Période de dégustation (${label}) illisible (« ${raw} ») : ignorée.`); continue; }
      if (id === 'drinkFrom') drinkFrom = Number(raw); else drinkTo = Number(raw);
    }
    if (drinkFrom !== null && drinkTo !== null && drinkFrom > drinkTo) {
      warn(`Période de dégustation inversée (${drinkFrom} > ${drinkTo}) : ignorée.`);
      drinkFrom = null; drinkTo = null;
    }

    const wine = newWine({
      name, type, vintage, drinkFrom, drinkTo,
      producer: { name: producer, address: '' },
      region: cell(row, 'region'), country: cell(row, 'country'), appellation: cell(row, 'appellation'),
      grapes: cell(row, 'grapes').split(/[,;/]/).map((g) => g.trim()).filter(Boolean).map((g) => canonicalGrape(g, known)),
    });
    plan.items.push({ line, wine, quantity, tasting });
  });
  return plan;
}

/** Applique l'aperçu validé. Les vins sans quantité sont notés « hors cave ». */
export function applyImportPlan(data, plan, { caveId, casier = 'À ranger' }, now = Date.now()) {
  let d = data;
  for (const item of plan.items) {
    d = addWine(d, item.wine, now);
    if (item.quantity > 0) {
      d = addEntry(d, {
        wineId: item.wine.id, size: 75, qty: item.quantity, origin: 'achat', date: localDay(new Date(now)),
        placements: [{ caveId, casier, qty: item.quantity }],
      }, now);
    }
    if (item.tasting) {
      d = addTasting(d, { wineId: item.wine.id, date: item.tasting.date || localDay(new Date(now)), rating: item.tasting.rating, comment: item.tasting.comment }, now);
    }
  }
  return d;
}
