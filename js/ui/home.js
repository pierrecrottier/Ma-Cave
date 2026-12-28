// Accueil (H1) : deux actions principales, explorer, « à boire maintenant », réglages.
import { h } from './dom.js';
import { icon } from './icons.js';
import { openSheet, section, footer } from './widgets.js';
import { sinceLabel } from '../util.js';

const EXPLORE = [
  ['heart', 'Mes envies', 'wishes'],
  ['chart', 'Stats et carte', 'stats'],
  ['glass', 'Mon profil de goût', 'profile'],
  ['fork', 'Du plat au vin', 'dish'],
];

function backupPopup(ctx) {
  const last = ctx.data.settings.lastBackupAt;
  openSheet('Pensez à sauvegarder', (close) => h('div', { class: 'popup' },
    h('div', { class: 'popup-icon' }, icon('shield')),
    h('h2', { class: 'popup-title' }, 'Pensez à sauvegarder'),
    h('p', { class: 'muted' }, last ? `Dernière sauvegarde ${sinceLabel(last, ctx.now())}.` : 'Aucune sauvegarde pour l’instant.'),
    h('button', { class: 'btn primary wide', type: 'button', onClick: () => { close(); ctx.go('backup'); } }, 'Sauvegarder maintenant'),
    h('button', { class: 'btn link', type: 'button', onClick: () => close() }, 'Plus tard')),
  { className: 'compact center' });
}

export function homeScreen(ctx) {
  const q = h('input', { type: 'search', placeholder: 'Chercher un vin, une appellation…', 'aria-label': 'Chercher un vin', autocomplete: 'off' });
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
    h('button', { class: 'tile primary', type: 'button', onClick: () => ctx.go('taste') }, h('span', { class: 'tile-icon' }, icon('star')), h('span', {}, 'Nouvelle notation'), icon('chevron', 'tile-chevron')),
    h('button', { class: 'tile', type: 'button', onClick: () => ctx.go('addwine') }, h('span', { class: 'tile-icon' }, icon('plus')), h('span', {}, 'Ajouter un vin à ma cave'), icon('chevron', 'tile-chevron')),
    section('Explorer', h('div', { class: 'mini-grid' }, EXPLORE.map(([ic, label, route]) =>
      h('button', { class: 'mini', type: 'button', onClick: () => ctx.go(route) }, icon(ic), h('span', {}, label))))),
    section('Réglages', h('div', { class: 'menu' }, [
      ['cellars', 'Mes caves', 'caves'], ['book', 'Référentiel', 'referentiel'], ['file', 'Importer un fichier CSV', 'import'],
      ['shield', 'Sauvegarde et restauration', 'backup'], ['key', 'Changer le mot de passe', 'password'],
    ].map(([ic, label, route]) => h('button', { class: 'menu-row', type: 'button', onClick: () => ctx.go(route) }, icon(ic), h('span', {}, label), icon('chevron'))))),
    footer());

  if (ctx.reminder() && !ctx.session.reminderShown) {
    ctx.session.reminderShown = true;
    setTimeout(() => { if (document.body.contains(el)) backupPopup(ctx); }, 0);
  }
  return el;
}
