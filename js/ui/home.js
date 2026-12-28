// Accueil (H1) : deux actions principales, explorer, « à boire maintenant », réglages.
import { h } from './dom.js';
import { icon } from './icons.js';
import { openSheet, wineRow, section, footer } from './widgets.js';
import { buildItems, sortItems } from '../query.js';
import { formatDay } from '../util.js';

const EXPLORE = [
  ['heart', 'Envies', 'wishes'],
  ['chart', 'Stats et carte', 'stats'],
  ['glass', 'Profil de goût', 'profile'],
  ['book', 'Référentiel', 'referentiel'],
  ['fork', 'Du plat au vin', 'dish'],
];

function backupPopup(ctx) {
  const last = ctx.data.settings.lastBackupAt;
  openSheet('Pensez à sauvegarder', (close) => h('div', { class: 'stack' },
    h('div', { class: 'popup-icon' }, icon('shield')),
    h('p', {}, last ? `Dernière sauvegarde : ${formatDay(new Date(last).toISOString().slice(0, 10))}.` : 'Aucune sauvegarde pour l’instant.'),
    h('p', { class: 'muted' }, 'Des modifications ne sont pas encore sauvegardées. Le fichier est chiffré, vous choisissez où l’envoyer.'),
    h('div', { class: 'actions' },
      h('button', { class: 'btn primary', type: 'button', onClick: () => { close(); ctx.go('backup'); } }, 'Sauvegarder maintenant'),
      h('button', { class: 'btn', type: 'button', onClick: () => close() }, 'Plus tard'))),
  { className: 'compact' });
}

export function homeScreen(ctx) {
  const items = buildItems(ctx.data, ctx.year);
  const drink = sortItems(items.filter((i) => i.stock > 0 && i.status === 'a-boire'), { key: 'rating', dir: 'desc' }).slice(0, 5);

  const q = h('input', { type: 'search', placeholder: 'Chercher un vin, une région, un cépage…', 'aria-label': 'Chercher un vin', autocomplete: 'off' });
  const search = h('form', { class: 'searchbox', role: 'search', onSubmit: (e) => {
    e.preventDefault();
    ctx.view.cave.filters.q = q.value.trim();
    ctx.tab('cave');
  } }, icon('search'), q);

  const el = h('main', { class: 'screen' },
    h('header', { class: 'home-head' },
      h('h1', { class: 'hero' }, 'Ma cave'),
      h('button', { class: 'icon-btn round', type: 'button', 'aria-label': 'Verrouiller la cave', onClick: () => ctx.lock() }, icon('lock'))),
    search,
    h('button', { class: 'tile primary', type: 'button', onClick: () => ctx.go('taste') }, icon('star'), h('span', {}, 'Noter un vin')),
    h('button', { class: 'tile', type: 'button', onClick: () => ctx.go('addwine') }, h('span', { class: 'tile-icon' }, icon('plus')), h('span', {}, 'Ajouter un vin à ma cave')),
    section('Explorer', h('div', { class: 'mini-grid' }, EXPLORE.map(([ic, label, route]) =>
      h('button', { class: 'mini', type: 'button', onClick: () => ctx.go(route) }, icon(ic), h('span', {}, label))))),
    section('À boire maintenant',
      drink.length
        ? h('div', { class: 'list' }, drink.map((i) => wineRow(i, { onOpen: (id) => ctx.go('fiche', { wineId: id }) })))
        : h('p', { class: 'muted' }, ctx.data.wines.length ? 'Aucun vin n’est dans sa période de dégustation.' : 'Ajoutez un premier vin pour le voir ici.')),
    section('Réglages', h('div', { class: 'menu' }, [
      ['cellars', 'Mes caves', 'caves'], ['file', 'Importer un fichier CSV', 'import'],
      ['shield', 'Sauvegarde et restauration', 'backup'], ['key', 'Changer le mot de passe', 'password'],
    ].map(([ic, label, route]) => h('button', { class: 'menu-row', type: 'button', onClick: () => ctx.go(route) }, icon(ic), h('span', {}, label), icon('chevron'))))),
    footer());

  if (ctx.reminder() && !ctx.session.reminderShown) {
    ctx.session.reminderShown = true;
    setTimeout(() => { if (document.body.contains(el)) backupPopup(ctx); }, 0);
  }
  return el;
}
