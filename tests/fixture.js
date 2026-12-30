// Cave fictive partagée par les tests (aucune donnée réelle).
import { emptyData } from '../js/model.js';
import { newWine, addWine } from '../js/wine.js';
import { addCave, addEntry, removeBottles } from '../js/cellar.js';
import { addTasting } from '../js/tasting.js';

export function fixture() {
  let d = emptyData();
  d = addCave(d, { name: 'Cave Secrète du Sous-sol' }, 1);
  const [c1, c2] = d.caves.map((c) => c.id);
  const mk = (f) => newWine(f);
  const wines = {
    pom: mk({ name: 'Pommard Fictif', type: 'rouge', country: 'France', region: 'Bourgogne', appellation: 'Pommard', vintage: 2019, grapes: ['Pinot noir'], drinkFrom: 2024, drinkTo: 2030, producer: { name: 'Domaine Alpha', address: '12 rue des Vignes, Beaune' } }),
    pau: mk({ name: 'Pauillac Fictif', type: 'rouge', country: 'France', region: 'Bordeaux', appellation: 'Pauillac', vintage: 2010, grapes: ['Cabernet sauvignon', 'Merlot'], drinkFrom: 2015, drinkTo: 2025 }),
    sau: mk({ name: 'Sauternes Fictif', type: 'blanc moelleux', country: 'France', region: 'Bordeaux', appellation: 'Sauternes', vintage: 2022, grapes: ['Sémillon'], drinkFrom: 2024, drinkTo: 2040 }),
    rie: mk({ name: 'Riesling Fictif', type: 'blanc sec', country: 'France', region: 'Alsace', appellation: 'Alsace Grand Cru', vintage: null, grapes: ['Riesling'] }),
    hors: mk({ name: 'Vin de passage', type: 'rosé', country: 'France', region: 'Provence', vintage: 2023, grapes: ['Grenache'] }),
  };
  for (const w of Object.values(wines)) d = addWine(d, w, 1);
  const put = (w, caveId, casier, qty, extra = {}) => {
    d = addEntry(d, { wineId: w.id, size: 75, qty, origin: 'achat', price: 31.9, place: 'Caviste Fictif des Halles', boughtOn: '2026-01-01', date: '2026-01-02', placements: [{ caveId, casier, qty }], ...extra }, 2);
  };
  put(wines.pom, c2, 'Casier B2', 4);
  put(wines.pau, c1, 'C1', 3, { origin: 'offert', price: null, place: '', offeredBy: 'Tante Camille' });
  put(wines.sau, c1, 'C2', 2);
  put(wines.rie, c1, 'A1', 6);
  d = addTasting(d, { wineId: wines.pom.id, date: '2026-06-01', rating: 4.5, comment: 'Soyeux, cerise noire.' }, 3);
  d = addTasting(d, { wineId: wines.pau.id, date: '2026-06-02', rating: 3, comment: 'Un peu fermé.' }, 3);
  d = addTasting(d, { wineId: wines.hors.id, date: '2026-06-03', rating: 4, comment: 'Frais, parfait en terrasse.' }, 3);
  return { d, wines, c1, c2 };
}
