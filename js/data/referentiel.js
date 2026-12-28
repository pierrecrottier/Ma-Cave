// Référentiel embarqué : cépages et appellations avec leurs accords.
// Contenu rédigé pour l'appli (valeurs générales) : à relire et corriger par l'utilisateur (« À confirmer » du cahier).
export const DISHES = [
  { id: 'viande-rouge', label: 'Viande rouge' },
  { id: 'volaille', label: 'Volaille' },
  { id: 'poisson', label: 'Poisson et fruits de mer' },
  { id: 'fromage', label: 'Fromages' },
  { id: 'dessert', label: 'Dessert' },
  { id: 'pates', label: 'Pâtes et risotto' },
];

export const GRAPES_REF = {
  'Cabernet franc': { profile: 'Rouge souple, notes de poivron mûr et de fruits rouges.', pairings: ['volaille', 'fromage', 'pates'] },
  'Cabernet sauvignon': { profile: 'Rouge structuré, tannique, cassis et cèdre.', pairings: ['viande-rouge', 'fromage'] },
  Chardonnay: { profile: 'Blanc rond ou vif selon l\u2019origine, notes de beurre, de pomme ou d\u2019agrumes.', pairings: ['poisson', 'volaille', 'fromage'] },
  Chenin: { profile: 'Blanc vif, de sec à moelleux, pomme, coing et miel.', pairings: ['poisson', 'fromage', 'dessert'] },
  Gamay: { profile: 'Rouge léger et fruité, fraise et framboise.', pairings: ['volaille', 'pates', 'fromage'] },
  Grenache: { profile: 'Rouge ou rosé chaleureux, fruits mûrs et épices.', pairings: ['viande-rouge', 'pates'] },
  Merlot: { profile: 'Rouge rond et fruité, prune et chocolat.', pairings: ['viande-rouge', 'volaille', 'pates'] },
  Muscat: { profile: 'Blanc aromatique, raisin frais, fleurs, souvent doux.', pairings: ['dessert', 'fromage'] },
  'Pinot noir': { profile: 'Rouge fin et délicat, cerise et sous-bois.', pairings: ['volaille', 'fromage'] },
  Riesling: { profile: 'Blanc tendu et aromatique, agrumes et minéralité.', pairings: ['poisson', 'volaille', 'fromage'] },
  'Sauvignon blanc': { profile: 'Blanc vif et herbacé, agrumes et buis.', pairings: ['poisson', 'fromage'] },
  Sémillon: { profile: 'Blanc riche, miel et fruits confits, base des liquoreux.', pairings: ['dessert', 'fromage', 'volaille'] },
  Syrah: { profile: 'Rouge puissant, poivre, olive noire et fruits noirs.', pairings: ['viande-rouge', 'pates'] },
  Viognier: { profile: 'Blanc ample et parfumé, abricot et fleurs blanches.', pairings: ['poisson', 'volaille'] },
};

export const APPELLATIONS_REF = {
  Pommard: { profile: 'Bourgogne rouge ferme et charpenté.', pairings: ['viande-rouge', 'volaille'] },
  'Gevrey-Chambertin': { profile: 'Bourgogne rouge puissant et profond.', pairings: ['viande-rouge', 'fromage'] },
  Pauillac: { profile: 'Médoc rouge de garde, cassis et graphite.', pairings: ['viande-rouge'] },
  'Saint-Émilion Grand Cru': { profile: 'Bordeaux rouge à dominante de merlot, soyeux.', pairings: ['viande-rouge', 'volaille', 'fromage'] },
  'Haut-Médoc': { profile: 'Médoc rouge classique, structuré.', pairings: ['viande-rouge', 'fromage'] },
  Sauternes: { profile: 'Liquoreux doré, miel et abricot.', pairings: ['dessert', 'fromage'] },
  Chablis: { profile: 'Blanc sec et tendu, pierre à fusil et citron.', pairings: ['poisson'] },
  Sancerre: { profile: 'Blanc vif de Loire, agrumes et herbes.', pairings: ['poisson', 'fromage'] },
  'Alsace Grand Cru': { profile: 'Blanc d\u2019Alsace dense et aromatique.', pairings: ['poisson', 'volaille', 'fromage'] },
  'Pic Saint-Loup': { profile: 'Languedoc rouge épicé et frais.', pairings: ['viande-rouge', 'pates'] },
  Vacqueyras: { profile: 'Rhône rouge généreux, épices et garrigue.', pairings: ['viande-rouge', 'pates'] },
  'Côtes de Provence': { profile: 'Rosé sec et léger, fruits rouges.', pairings: ['poisson', 'pates'] },
};
