// Orchestration : états de l'appli (création, verrouillée, ouverte), verrouillage automatique, navigation.
import { mount } from './dom.js';
import { detectPlatform } from './platform.js';
import { createScreen, unlockScreen, listScreen, wineFormScreen } from './screens.js';
import { backupScreen, restoreScreen, shareBackup } from './backup-screen.js';
import { knownGrapes } from '../grapes.js';
import { createVault, unlockVault, hasVault, VaultError } from '../vault.js';
import { createAutoLock } from '../autolock.js';
import { newWine, addWine, updateWine, listWines } from '../wine.js';
import { emptyData, loadData } from '../model.js';
import { restoreBackup, backupAndMark, needsBackupReminder, BackupError } from '../backup.js';

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'scroll', 'input'];

export async function startApp(root, { storage, onCreated = () => {}, now = () => Date.now() }) {
  document.body.dataset.platform = detectPlatform(navigator.userAgent, navigator.maxTouchPoints);

  let vault = null;

  const autoLock = createAutoLock({ now, onLock: () => lock() });
  for (const ev of ACTIVITY_EVENTS) document.addEventListener(ev, () => { if (vault) autoLock.touch(); }, { passive: true, capture: true });
  for (const ev of ['visibilitychange', 'focus', 'pageshow']) {
    window.addEventListener(ev, () => { if (vault && !document.hidden) autoLock.check(); });
  }
  document.addEventListener('visibilitychange', () => { if (vault && !document.hidden) autoLock.check(); });
  setInterval(() => { if (vault) autoLock.check(); }, 15000);

  function lock(notice = '') {
    if (vault) vault.lock();
    vault = null;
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
      if (e instanceof VaultError && e.code === 'CONFLICT') {
        // On verrouille et on explique sur l'écran de déverrouillage, sans écraser l'autre fenêtre.
        lock(e.message);
        throw e;
      }
      throw friendly(e);
    }
  }

  function opened(v) {
    if (vault && vault !== v) vault.lock();
    vault = v;
    autoLock.touch();
    showList();
  }

  function showCreate() {
    mount(root, createScreen({
      onCreate: async (password) => {
        try {
          const v = await createVault(storage, password, emptyData());
          onCreated();
          opened(v);
        } catch (e) { throw friendly(e); }
      },
      onRestore: () => showRestore(false, showCreate),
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
            throw new BackupError('INVALID_CONTENT', 'Les données de cette cave ne sont pas lisibles par cette version de l\u2019appli. Rien n\u2019a été modifié.');
          }
          if (loaded.migrated) await v.save(loaded.data);
          opened(v);
        } catch (e) { throw friendly(e); }
      },
      onRestore: () => showRestore(true, showUnlock),
    }));
  }

  function showRestore(replacing, back) {
    mount(root, restoreScreen({
      replacing, onBack: back,
      onRestore: async (text, password) => {
        try { opened(await restoreBackup(storage, text, password)); } catch (e) { throw friendly(e); }
      },
    }));
  }

  function showList() {
    mount(root, listScreen({
      wines: listWines(vault.data),
      reminder: needsBackupReminder(vault.data, now()),
      onAdd: () => showForm(null),
      onOpen: (id) => showForm(vault.data.wines.find((w) => w.id === id)),
      onLock: lock,
      onBackup: showBackup,
    }));
  }

  function showForm(wine) {
    mount(root, wineFormScreen({
      wine,
      known: knownGrapes(vault.data.wines),
      onCancel: showList,
      onSave: async (fields) => {
        const data = wine
          ? updateWine(vault.data, wine.id, fields, now())
          : addWine(vault.data, newWine(fields), now());
        await save(data);
        showList();
      },
    }));
  }

  function showBackup() {
    mount(root, backupScreen({
      lastBackupAt: vault.data.settings.lastBackupAt,
      onBack: showList,
      onRestore: async (text, password) => {
        try { opened(await restoreBackup(storage, text, password)); } catch (e) { throw friendly(e); }
      },
      onBackup: async () => {
        try {
          const result = await backupAndMark(vault, shareBackup, now());
          if (result !== 'cancelled') showBackup();
          return result;
        } catch (e) { throw friendly(e); }
      },
    }));
  }

  if (await hasVault(storage)) showUnlock(); else showCreate();
}
