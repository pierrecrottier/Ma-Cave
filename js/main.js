import { startApp } from './ui/app.js';
import { createIdbStorage, requestPersistence } from './storage-idb.js';

startApp(document.getElementById('app'), {
  storage: createIdbStorage(),
  onCreated: () => { requestPersistence(); },
});

// Mode hors connexion : le service worker met le code en cache.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* l'appli fonctionne quand même en ligne */ });
  });
}
