// Orchestration : états de l'appli (création, verrouillée, ouverte), verrouillage automatique, navigation entre écrans.
import { h, mount } from './dom.js';
import { icon } from './icons.js';
import { detectPlatform } from './platform.js';
import { createScreen, unlockScreen } from './screens.js';
import { backupScreen, restoreScreen, shareBackup } from './backup-screen.js';
import { homeScreen } from './home.js';
import { caveScreen, defaultCaveView } from './cave.js';
import { ficheScreen } from './fiche.js';
import { outScreen, transferScreen } from './movements.js';
import { addWineScreen, newWineScreen, entryScreen, placementScreen, addedScreen } from './entry.js';
import { tasteScreen, tastingScreen, offCellarScreen, tastedScreen, notationsScreen } from './taste.js';
import { exportScreen, photoScreen, cavesScreen, passwordScreen, importScreen } from './tools.js';
import { wishesScreen, statsScreen, profileScreen, dishScreen } from './explore.js';
import { referentielScreen } from './referentiel-screen.js';
import { createVault, unlockVault, hasVault, VaultError } from '../vault.js';
import { createAutoLock } from '../autolock.js';
import { touchSettings } from '../wine.js';
import { createNavigator } from '../nav.js';
import { emptyData, loadData } from '../model.js';
import { restoreBackup, backupAndMark, needsBackupReminder, BackupError } from '../backup.js';
import { configureReferentiel } from '../ref-config.js';

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'scroll', 'input'];
const TABS = [['home', 'Accueil', 'home'], ['cave', 'Ma cave', 'cave'], ['notations', 'Mes notations', 'star']];
const MAIN = new Set(TABS.map((t) => t[0]));

const freshView = () => ({
  cave: defaultCaveView(),
  notations: { kind: 'all' },
  export: { loved: true, have: true, quantities: false, minRating: 4 },
  stats: { tab: 'repartition', by: 'type', category: 'tous' },
  profile: { by: 'grape', sort: 'avg', category: 'tous' },
  ref: { kind: 'grapes', name: null, sub: null, edit: false, q: '' },
  dish: { dish: null },
});

export async function startApp(root, { storage, onCreated = () => {}, now = () => Date.now() }) {
  document.body.dataset.platform = detectPlatform(navigator.userAgent, navigator.maxTouchPoints);

  let vault = null;
  const nav = createNavigator({ history, render: (scrollTo) => render(scrollTo) });
  let session = {};
  let view = freshView();
  let writes = Promise.resolve();

  const autoLock = createAutoLock({ now, onLock: () => lock() });
  for (const ev of ACTIVITY_EVENTS) document.addEventListener(ev, () => { if (vault && !autoLock.check()) autoLock.touch(); }, { passive: true, capture: true });
  for (const ev of ['visibilitychange', 'focus', 'pageshow']) {
    window.addEventListener(ev, () => { if (vault && !document.hidden) autoLock.check(); });
  }
  document.addEventListener('visibilitychange', () => { if (vault && !document.hidden) autoLock.check(); });
  setInterval(() => { if (vault) autoLock.check(); }, 15000);

  function lock(notice = '') {
    if (vault) vault.lock();
    vault = null; nav.clear(); session = {}; view = freshView();
    configureReferentiel(null);
    document.querySelectorAll('dialog').forEach((d) => { d.close(); d.remove(); });
    showUnlock(notice);
  }

  const friendly = (e) => {
    if (e instanceof VaultError || e instanceof BackupError) return e;
    return new Error('Une erreur est survenue. Rien n’a été modifié.');
  };

  // Une écriture refusée pour cause de conflit verrouille la cave : on évite d'écraser l'autre onglet.
  async function save(newData) {
    try {
      await vault.save(newData);
    } catch (e) {
      if (e instanceof VaultError && e.code === 'CONFLICT') { lock(e.message); throw e; }
      throw friendly(e);
    }
  }

  // ---------- navigation ----------

  const ctx = {
    get data() { return vault.data; },
    get year() { return new Date(now()).getFullYear(); },
    get session() { return session; },
    get view() { return view; },
    now,
    reminder: () => needsBackupReminder(vault.data, now()),
    // Les écritures passent l'une après l'autre : deux appuis rapprochés ne se télescopent jamais.
    update(fn) {
      const run = writes.then(async () => {
        const next = fn(vault.data);
        await save(next);
        configureReferentiel(next.settings); // types, pays, régions et parentés corrigés par l'utilisateur
        return next;
      });
      writes = run.catch(() => {});
      return run;
    },
    go: (name, params = {}) => nav.go(name, params),
    back: () => nav.back(),
    up: (n) => nav.up(n),
    replace: (name, params) => nav.replace(name, params),
    tab: (name) => nav.tab(name),
    reset: (name, params = {}) => nav.reset(name, params),
    lock: () => lock(),
    async changePassword(oldPassword, newPassword) {
      try {
        await vault.changePassword(oldPassword, newPassword);
        await save({ ...vault.data, settings: touchSettings(vault.data.settings, now()) });
      } catch (e) { throw friendly(e); }
    },
  };

  window.addEventListener('popstate', () => nav.onPopState({
    dialogsOpen: () => document.querySelector('dialog[open]') !== null,
    closeDialogs: () => document.querySelectorAll('dialog[open]').forEach((d) => d.close()),
  }));

  const ROUTES = {
    home: homeScreen, cave: caveScreen, notations: notationsScreen,
    fiche: ficheScreen, editwine: (c, p) => ficheScreen(c, { ...p, edit: true }), out: outScreen, transfer: transferScreen,
    addwine: addWineScreen, newwine: newWineScreen, entry: entryScreen, placement: placementScreen, added: addedScreen,
    taste: tasteScreen, tasting: tastingScreen, 'tasting-off': offCellarScreen, tasted: tastedScreen,
    export: exportScreen, photo: photoScreen, caves: cavesScreen, password: passwordScreen, import: importScreen,
    wishes: wishesScreen, stats: statsScreen, profile: profileScreen, referentiel: referentielScreen, dish: dishScreen,
    backup: (c) => backupScreen({
      lastBackupAt: c.data.settings.lastBackupAt,
      onBack: c.back,
      onRestore: async (text, password) => {
        try { opened(await restoreBackup(storage, text, password)); } catch (e) { throw friendly(e); }
      },
      onBackup: async () => {
        try {
          const result = await backupAndMark(vault, shareBackup, now());
          if (result !== 'cancelled') c.replace('backup');
          return result;
        } catch (e) { throw friendly(e); }
      },
    }),
  };

  function tabBar(active) {
    return h('nav', { class: 'tabbar', 'aria-label': 'Navigation principale' }, TABS.map(([name, label, ic]) =>
      h('button', { class: `tab-item${name === active ? ' on' : ''}`, type: 'button', 'aria-current': name === active ? 'page' : false, onClick: () => ctx.tab(name) }, icon(ic), h('span', {}, label))));
  }

  function render(scrollTo = 0) {
    const { name, params } = nav.top();
    let screen;
    try {
      screen = ROUTES[name](ctx, params ?? {});
    } catch (e) {
      console.error(e);
      nav.stack.splice(0, nav.stack.length, { name: 'home', params: {} });
      screen = ROUTES.home(ctx, {});
    }
    mount(root, screen, MAIN.has(name) ? tabBar(name) : null);
    window.scrollTo(0, scrollTo);
  }

  function opened(v) {
    if (vault && vault !== v) vault.lock();
    vault = v;
    configureReferentiel(v.data.settings);
    session = {}; view = freshView();
    autoLock.touch();
    ctx.tab('home');
  }

  // ---------- écrans hors cave ouverte ----------

  function showCreate() {
    mount(root, createScreen({
      onCreate: async (password) => {
        try {
          const v = await createVault(storage, password, emptyData());
          onCreated();
          opened(v);
        } catch (e) { throw friendly(e); }
      },
      onRestore: () => showRestore(false, () => showCreate()),
    }));
  }

  function showUnlock(notice = '') {
    mount(root, unlockScreen({
      notice,
      onUnlock: async (password) => {
        try {
          const v = await unlockVault(storage, password);
          const loaded = loadData(v.data);
          if (loaded.errors.length) {
            v.lock();
            throw new BackupError('INVALID_CONTENT', 'Les données de cette cave ne sont pas lisibles par cette version de l’appli. Rien n’a été modifié.');
          }
          if (loaded.migrated) await v.save(loaded.data);
          opened(v);
        } catch (e) { throw friendly(e); }
      },
      onRestore: () => showRestore(true, () => showUnlock()),
    }));
  }

  function showRestore(replacing, back) {
    mount(root, restoreScreen({
      replacing, onBack: () => back(),
      onRestore: async (text, password) => {
        try { opened(await restoreBackup(storage, text, password)); } catch (e) { throw friendly(e); }
      },
    }));
  }

  if (await hasVault(storage)) showUnlock(); else showCreate();
}
