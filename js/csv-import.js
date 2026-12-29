// Import CSV (Vivino ou autre) : l'utilisateur choisit les colonnes, voit un aperçu avec doublons et lignes rejetées,
// puis valide. Les en-têtes réels de Vivino ne sont pas connus : rien n'est supposé, on ne fait que proposer.
import { newWine, addWine, canonicalGrape, parseVintage, categoryOf } from './wine.js';
import { suggestionLists } from './referentiel.js';
import { addEntry } from './cellar.js';
import { addTasting } from './tasting.js';
import { fold, localDay, isCurrency, DEFAULT_CURRENCY } from './util.js';

export const FIELDS = [
  { id: 'name', label: 'Nom du vin', required: true, hints: ['wine name', 'name', 'nom', 'vin', 'cuvee'] },
  // « exact » : colonne reconnue seulement sous ce nom précis (« Adresse du producteur » n'est pas « Producteur »).
  { id: 'address', label: 'Adresse du producteur', exact: true, hints: ['adresse du producteur', 'adresse producteur', 'producer address'] },
  { id: 'producer', label: 'Producteur', hints: ['winery', 'producer', 'producteur', 'domaine', 'chateau'] },
  { id: 'vintage', label: 'Millésime', hints: ['vintage', 'millesime', 'annee', 'year'] },
  { id: 'noVintage', label: 'Sans millésime (oui / non)', exact: true, hints: ['sans millesime', 'non millesime'] },
  { id: 'type', label: 'Type', hints: ['type', 'style', 'couleur', 'color'] },
  { id: 'category', label: 'Catégorie (vin / spiritueux)', hints: ['categorie', 'category'] },
  { id: 'region', label: 'Région', hints: ['region'] },
  { id: 'country', label: 'Pays', hints: ['country', 'pays'] },
  { id: 'appellation', label: 'Appellation', hints: ['appellation', 'sub region', 'subregion'] },
  { id: 'grapes', label: 'Cépages', hints: ['grapes', 'grape', 'cepage', 'varietal'] },
  { id: 'age', label: 'Âge en années (spiritueux)', hints: ['age (ans)', 'age ans', 'vieillissement', 'age statement', 'age'] },
  { id: 'drinkFrom', label: 'À boire à partir de (année)', hints: ['a boire a partir', 'boire a partir', 'drink from', 'apogee debut'] },
  { id: 'drinkTo', label: 'À boire jusqu’à (année)', hints: ['a boire jusqu', 'boire jusqu', 'drink until', 'drink to', 'apogee fin'] },
  { id: 'size', label: 'Contenance (cl)', hints: ['contenance', 'volume', 'bottle size', 'taille', 'format'] },
  { id: 'outflag', label: 'Hors cave (oui / non)', exact: true, hints: ['hors cave', 'hors-cave'] },
  { id: 'status', label: 'Ma cave / Hors cave', hints: ['statut', 'status', 'ma cave', 'hors cave', 'localisation'] },
  { id: 'quantity', label: 'Quantité en stock', hints: ['quantity', 'quantite', 'bottles', 'bouteilles', 'qty'] },
  { id: 'price', label: 'Prix unitaire', hints: ['prix unitaire', 'prix', 'price'] },
  { id: 'currency', label: 'Devise', hints: ['devise', 'currency', 'monnaie'] },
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
    if (idx < 0 && !f.exact) idx = folded.findIndex((h, i) => !used.has(i) && f.hints.some((hint) => h.includes(hint)));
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
  // Vin muté (vin doux naturel, porto, banyuls…) : reconnu avant « doux », qui le ferait passer pour un moelleux.
  if (/\bmute\b|mutage|fortified|vin doux naturel|\bvdn\b/.test(t) && !rose) {
    if (/rouge|red/.test(t)) return { type: 'rouge muté', known: true };
    if (white) return { type: 'blanc muté', known: true };
    return { type: 'rouge muté', known: false };
  }
  if (/rouge|red/.test(t) && !rose) return { type: 'rouge', known: true };
  if (rose) return { type: sparkling ? 'rosé effervescent' : sweet ? 'rosé moelleux' : 'rosé', known: true };
  if (white || sparkling || sweet) return { type: sparkling ? 'blanc effervescent' : sweet ? 'blanc moelleux' : 'blanc sec', known: true };
  return { type: 'rouge', known: false };
}

/** Entier écrit « 2019.0 » ou « 2,0 » par un tableur : ramené à « 2019 » ; tout autre texte reste tel quel. */
const wholeNumber = (raw) => String(raw ?? '').trim().replace(/^(\d+)[.,]0+$/, '$1');

/** Oui / non d'une case : true, false, null (vide) ou undefined (texte non reconnu). */
function parseYesNo(text) {
  const t = fold(text).trim();
  if (!t) return null;
  if (/^(oui|o|yes|y|true|vrai|x|1)$/.test(t)) return true;
  if (/^(non|n|no|false|faux|0)$/.test(t)) return false;
  return undefined;
}

/** Lit la colonne « Ma cave / Hors cave ». null = vide ou non reconnu. */
function parseStatus(text) {
  const t = fold(text).replace(/[-_]/g, ' ').trim();
  if (!t) return null;
  if (/^(hors cave|hors|bu|bue|boit|consomme|termine|epuise|vendu|non|no|0)$/.test(t)) return 'out';
  if (/^(ma cave|en cave|cave|dans la cave|en stock|stock|oui|yes|1)$/.test(t)) return 'in';
  return 'unknown';
}

/** Genre de spiritueux d'après le texte ; null si non reconnu. */
const SPIRIT_PATTERNS = [
  ['gin', /\bgin\b/], ['whisky', /whisk(e)?y|bourbon|scotch|single malt/], ['rhum', /\b(rhum|rum|ron)\b/],
  ['cognac et armagnac', /cognac|armagnac/], ['calvados', /calvados/], ['vodka', /vodka/], ['tequila et mezcal', /tequila|mezcal/], ['liqueur', /liqueur/],
];
function guessSpiritKind(text) {
  const t = fold(text);
  if (!t) return null;
  const hit = SPIRIT_PATTERNS.find(([, re]) => re.test(t));
  return hit ? hit[0] : null;
}

function parseCategory(text) {
  const t = fold(text);
  if (!t) return null;
  if (/^(vins?|wines?)$/.test(t)) return 'vin';
  if (/^(spiritueux|spiritueuses?|spirits?)$/.test(t)) return 'spiritueux';
  return 'unknown';
}

/** Contenance en cl : « 75 », « 150 cl », « 1,5 L », « 50 ml », « magnum »… null = vide, NaN = illisible ou hors limites. */
const SIZE_WORDS = { 'demi bouteille': 37.5, demi: 37.5, bouteille: 75, magnum: 150, jeroboam: 300, litre: 100 };
function parseSize(text) {
  const t = fold(text).replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (t in SIZE_WORDS) return SIZE_WORDS[t];
  const m = t.match(/^(\d+(?:[.,]\d+)?)\s*(ml|cl|l)?$/);
  if (!m) return NaN;
  const n = Number(m[1].replace(',', '.'));
  const cl = m[2] === 'l' ? n * 100 : m[2] === 'ml' ? n / 10 : n;
  return cl > 0 && cl <= 3000 ? cl : NaN;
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
  const seen = new Map(data.wines.map((w) => [key(w.name, w.vintage, w.producer?.name), { wine: w, existing: true }]));
  const plan = { items: [], duplicates: [], merges: [], rejected: [], warnings: [] };
  const known = suggestionLists(data).grapes;

  /** Bouteilles (statut, quantité, contenance) et note d'une ligne. */
  const readStock = (row, spirit, warn) => {
    const rawQty = wholeNumber(cell(row, 'quantity'));
    const rawStatus = cell(row, 'status');
    let status = parseStatus(rawStatus);
    // Colonne « Hors cave » (oui / vide) : oui = hors cave ; non = en cave ; vide = la quantité décide.
    const rawFlag = cell(row, 'outflag');
    const flag = parseYesNo(rawFlag);
    if (flag === undefined) warn(`« Hors cave » : « ${rawFlag} » non reconnu (oui ou non attendu) : la quantité décide.`);
    else if (flag === true) status = 'out';
    else if (flag === false && status === null) status = 'in';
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

    let size = spirit ? 70 : 75;
    const rawSize = cell(row, 'size');
    if (rawSize) {
      const parsedSize = parseSize(rawSize);
      if (Number.isNaN(parsedSize)) warn(`Contenance illisible (« ${rawSize} ») : ${size} cl par défaut.`);
      else size = parsedSize;
    }

    let tasting = null;
    const rawRating = cell(row, 'rating').replace(',', '.');
    if (rawRating) {
      const r = Number(rawRating);
      if (Number.isFinite(r) && Math.round(r * 10) / 10 > 0 && r <= 5) {
        const rawDate = cell(row, 'date');
        const day = parseDay(rawDate);
        if (rawDate && !day) warn(`Date illisible (« ${rawDate} ») : la date du jour est utilisée.`);
        tasting = { rating: Math.round(r * 10) / 10, comment: cell(row, 'comment'), date: day };
      } else {
        warn(`La note (${cell(row, 'rating')}) n\u2019est pas comprise entre 0,1 et 5 : elle est ignorée.`);
      }
    } else if (cell(row, 'comment')) {
      warn('Commentaire sans note : il est ignoré.');
    }
    // Prix et devise : portés par l'entrée, donc seulement s'il y a des bouteilles. Euro par défaut.
    let price = null; let currency = DEFAULT_CURRENCY;
    const rawPrice = cell(row, 'price');
    if (rawPrice && quantity > 0) {
      const n = Number(rawPrice.replace(/\s/g, '').replace(/[^\d.,-]/g, '').replace(',', '.'));
      if (rawPrice.replace(/[^\d]/g, '') && Number.isFinite(n) && n >= 0) price = n; else warn(`Prix illisible (« ${rawPrice} ») : ignoré.`);
    } else if (rawPrice) {
      warn('Prix ignoré : ce vin n’a pas de bouteille en cave (le prix est attaché à l’entrée).');
    }
    const rawCurrency = cell(row, 'currency').toUpperCase();
    if (price !== null && rawCurrency) {
      if (isCurrency(rawCurrency)) currency = rawCurrency; else warn(`Devise « ${rawCurrency} » inconnue : euro par défaut.`);
    }
    return { quantity, size, tasting, price, currency };
  };

  parsed.rows.forEach((row, index) => {
    const line = index + 2; // la ligne 1 contient les en-têtes
    const warn = (reason) => plan.warnings.push({ line, reason });
    const name = cell(row, 'name');
    if (!name) { plan.rejected.push({ line, reason: 'Le nom du vin est vide.' }); return; }

    const rawVintage = wholeNumber(cell(row, 'vintage'));
    const vintage = parseVintage(rawVintage);
    if (parseYesNo(cell(row, 'noVintage')) === true && vintage !== null && !Number.isNaN(vintage)) warn(`Millésime ${vintage} renseigné alors que la ligne est « sans millésime » : l’année est gardée.`);
    if (Number.isNaN(vintage) || (vintage !== null && (vintage < 1000 || vintage > 2999))) { plan.rejected.push({ line, reason: `Millésime illisible (« ${rawVintage} »).` }); return; }

    const producer = cell(row, 'producer');
    const k = key(name, vintage, producer);
    const target = seen.get(k);
    if (target) {
      const stock = readStock(row, categoryOf(target.wine) === 'spiritueux', warn);
      if (target.existing) {
        // Déjà dans l'appli : ignoré, sauf si l'utilisateur demande d'y ajouter le stock et la note (case de l'aperçu).
        plan.duplicates.push({ line, reason: 'Ce vin existe déjà (même nom, millésime et producteur).' });
        if (stock.quantity > 0 || stock.tasting) plan.merges.push({ line, wineId: target.wine.id, ...stock });
      } else {
        // Même vin sur plusieurs lignes du fichier : regroupé sur une seule fiche.
        target.item.extras.push({ line, ...stock });
        warn(`Même vin que la ligne ${target.item.line} : ses bouteilles et sa note sont ajoutées à cette fiche.`);
      }
      return;
    }

    const rawCategory = cell(row, 'category');
    const typeText = cell(row, 'type');
    let category = parseCategory(rawCategory);
    if (category === 'unknown') { warn(`Catégorie « ${rawCategory} » non reconnue : « vin » par défaut.`); category = 'vin'; }
    if (category === null) category = guessSpiritKind(typeText) ? 'spiritueux' : 'vin';
    const spirit = category === 'spiritueux';

    let type = 'rouge';
    if (spirit) {
      type = guessSpiritKind(typeText);
      if (!type) { type = 'autre spiritueux'; if (typeText) warn(`Genre « ${typeText} » non reconnu : « autre spiritueux » par défaut.`); }
    } else if (mapping.type >= 0) {
      const g = guessType(typeText);
      type = g.type;
      if (!g.known) warn(`Type « ${typeText} » non reconnu : « rouge » par défaut.`);
    }

    let age = null;
    if (spirit) {
      const rawAge = wholeNumber(cell(row, 'age'));
      if (rawAge) {
        if (/^\d+$/.test(rawAge) && Number(rawAge) <= 100) age = Number(rawAge);
        else warn(`Âge illisible (« ${rawAge} ») : ignoré.`);
      }
    }

    const { quantity, size, tasting, price, currency } = readStock(row, spirit, warn);

    let drinkFrom = null; let drinkTo = null;
    for (const [id, label] of spirit ? [] : [['drinkFrom', 'de'], ['drinkTo', 'jusqu’à']]) {
      const raw = wholeNumber(cell(row, id));
      if (!raw) continue;
      if (!/^\d{4}$/.test(raw) || Number(raw) < 1000 || Number(raw) > 2999) { warn(`Période de dégustation (${label}) illisible (« ${raw} ») : ignorée.`); continue; }
      if (id === 'drinkFrom') drinkFrom = Number(raw); else drinkTo = Number(raw);
    }
    if (drinkFrom !== null && drinkTo !== null && drinkFrom > drinkTo) {
      warn(`Période de dégustation inversée (${drinkFrom} > ${drinkTo}) : ignorée.`);
      drinkFrom = null; drinkTo = null;
    }

    const wine = newWine({
      name, category, type, vintage, drinkFrom, drinkTo, age,
      producer: { name: producer, address: cell(row, 'address') },
      region: cell(row, 'region'), country: cell(row, 'country'), appellation: cell(row, 'appellation'),
      grapes: spirit ? [] : cell(row, 'grapes').split(/[,;/]/).map((g) => g.trim()).filter(Boolean).map((g) => canonicalGrape(g, known)),
    });
    const item = { line, wine, quantity, size, tasting, price, currency, extras: [] };
    seen.set(k, { wine, item });
    plan.items.push(item);
  });
  return plan;
}

/** Applique l'aperçu validé. Les vins sans quantité sont notés « hors cave ». `mergeExisting` : ajoute aussi le stock et les notes aux vins déjà présents. */
export function applyImportPlan(data, plan, { caveId, casier = 'À ranger', mergeExisting = false }, now = Date.now()) {
  let d = data;
  const give = (wine, { quantity, size, tasting, price = null, currency = DEFAULT_CURRENCY }) => {
    if (quantity > 0) {
      d = addEntry(d, {
        wineId: wine.id, size: size ?? (categoryOf(wine) === 'spiritueux' ? 70 : 75), qty: quantity, origin: 'achat', date: localDay(new Date(now)), price, currency,
        placements: [{ caveId, casier, qty: quantity }],
      }, now);
    }
    if (tasting) {
      d = addTasting(d, { wineId: wine.id, date: tasting.date || localDay(new Date(now)), rating: tasting.rating, comment: tasting.comment }, now);
    }
  };
  for (const item of plan.items) {
    d = addWine(d, item.wine, now);
    give(item.wine, item);
    for (const extra of item.extras ?? []) give(item.wine, extra);
  }
  if (mergeExisting) {
    for (const m of plan.merges ?? []) give(d.wines.find((w) => w.id === m.wineId), m);
  }
  return d;
}
