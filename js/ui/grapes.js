// Cépages proposés au départ. La liste s'enrichit avec les cépages saisis dans les fiches.
export const BASE_GRAPES = [
  'Cabernet franc', 'Cabernet sauvignon', 'Chardonnay', 'Chenin', 'Gamay', 'Grenache',
  'Merlot', 'Muscat', 'Pinot noir', 'Riesling', 'Sauvignon blanc', 'Sémillon', 'Syrah', 'Viognier',
];

export function knownGrapes(wines) {
  const out = BASE_GRAPES.slice();
  const seen = new Set(out.map((g) => g.toLowerCase()));
  for (const w of wines) {
    for (const g of w.grapes) {
      if (!seen.has(g.toLowerCase())) { seen.add(g.toLowerCase()); out.push(g); }
    }
  }
  return out.sort((a, b) => a.localeCompare(b, 'fr'));
}
