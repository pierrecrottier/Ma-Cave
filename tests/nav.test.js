import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNavigator } from '../js/nav.js';

// Historique de navigateur simulé : go() est synchrone ici, et ne bouge pas au-delà des extrémités.
function fakeHistory() {
  const h = { entries: [null], pos: 0, onpop: () => {},
    pushState(state) { h.entries.splice(h.pos + 1); h.entries.push(state); h.pos += 1; },
    replaceState(state) { h.entries[h.pos] = state; },
    go(n) { const to = h.pos + n; if (to < 0 || to >= h.entries.length) return; h.pos = to; h.onpop(); },
    back() { h.go(-1); } };
  return h;
}
function setup({ dialogs = [] } = {}) {
  const history = fakeHistory(); const renders = [];
  const nav = createNavigator({ history, render: () => renders.push(nav.stack.map((s) => s.name).join('>')) });
  history.onpop = () => nav.onPopState({ dialogsOpen: () => dialogs.length > 0, closeDialogs: () => { dialogs.length = 0; } });
  return { nav, history, renders, dialogs };
}

test('go / retour de l’appli : la pile et l’historique du navigateur restent alignés', () => {
  const { nav, history, renders } = setup();
  nav.tab('home'); nav.go('cave'); nav.go('fiche', { wineId: 'a' });
  assert.equal(history.pos, 2);
  nav.back();
  assert.deepEqual(nav.stack.map((s) => s.name), ['home', 'cave']);
  assert.equal(history.pos, 1);
  assert.equal(renders.at(-1), 'home>cave');
  nav.back();
  assert.equal(history.pos, 0);
  assert.equal(renders.at(-1), 'home');
});

test('up : remonte de plusieurs écrans d’un coup, historique aligné, un seul affichage', () => {
  const { nav, history, renders } = setup();
  nav.tab('home'); nav.go('stats'); nav.go('stats', { path: ['France'] }); nav.go('stats', { path: ['France', 'Loire'] });
  const before = renders.length;
  nav.up(2);
  assert.deepEqual(nav.top(), { name: 'stats', params: {} });
  assert.equal(history.pos, 1);
  assert.equal(renders.length, before + 1);
  history.back();
  assert.deepEqual(nav.stack.map((s) => s.name), ['home']);
});

test('bouton Retour du téléphone : remonte d’un écran, sans effet à la racine', () => {
  const { nav, history } = setup();
  nav.tab('home'); nav.go('cave'); nav.go('fiche', {});
  history.back();
  assert.deepEqual(nav.stack.map((s) => s.name), ['home', 'cave']);
  history.back();
  assert.deepEqual(nav.stack.map((s) => s.name), ['home']);
  history.back();
  assert.deepEqual(nav.stack.map((s) => s.name), ['home'], 'à la racine, rien ne se passe');
});

test('onglet ou réinitialisation : l’historique revient d’autant, un seul affichage, plus de retours « dans le vide »', () => {
  const { nav, history, renders } = setup();
  nav.tab('home'); nav.go('cave'); nav.go('fiche', {}); nav.go('tasting', {});
  const before = renders.length;
  nav.tab('notations');
  assert.equal(renders.length, before + 1, 'un seul affichage');
  assert.equal(renders.at(-1), 'notations');
  assert.equal(history.pos, 0);
  nav.reset('fiche', { wineId: 'b' });
  assert.deepEqual(nav.stack.map((s) => s.name), ['home', 'fiche']);
  assert.equal(history.pos, 1);
  history.back();
  assert.deepEqual(nav.stack.map((s) => s.name), ['home']);
});

test('feuille ouverte : le Retour du téléphone la ferme sans changer d’écran', () => {
  const { nav, history, dialogs } = setup({ dialogs: ['filtres'] });
  nav.tab('home'); nav.go('cave'); nav.go('fiche', {});
  history.back();
  assert.deepEqual(nav.stack.map((s) => s.name), ['home', 'cave', 'fiche']);
  assert.equal(dialogs.length, 0);
  assert.equal(history.pos, 2, 'la position de l’historique est rétablie');
  history.back();
  assert.deepEqual(nav.stack.map((s) => s.name), ['home', 'cave']);
});

test('après un verrouillage (pile vidée) : rouvrir ne crée aucune entrée d’historique', () => {
  const { nav, history } = setup();
  nav.tab('home'); nav.go('cave');
  nav.clear();
  nav.tab('home');
  assert.deepEqual(nav.stack.map((s) => s.name), ['home']);
  assert.equal(history.pos, 0);
});
