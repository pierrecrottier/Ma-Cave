// Service worker : met le code en cache pour l'ouverture hors connexion. Aucune requête externe.
const VERSION = '0.3.23';
const CACHE = `ma-cave-${VERSION}`;
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'css/screens.css',
  'css/ui.css',
  'assets/fonts/Fraunces-latin.woff2',
  'assets/fonts/Inter-latin.woff2',
  'js/main.js',
  'js/version.js',
  'js/nav.js',
  'js/crypto.js',
  'js/vault.js',
  'js/storage.js',
  'js/storage-idb.js',
  'js/autolock.js',
  'js/model.js',
  'js/cellar.js',
  'js/tasting.js',
  'js/places.js',
  'js/query.js',
  'js/ai-export.js',
  'js/util.js',
  'js/photo.js',
  'js/ui/cave.js',
  'js/ui/entry.js',
  'js/ui/explore.js',
  'js/ui/referentiel-screen.js',
  'js/ui/fiche.js',
  'js/ui/home.js',
  'js/ui/icons.js',
  'js/ui/movements.js',
  'js/ui/taste.js',
  'js/ui/tools.js',
  'js/ui/widgets.js',
  'js/ui/wine-form.js',
  'js/csv-import.js',
  'js/stats.js',
  'js/wishes.js',
  'js/referentiel.js',
  'js/ref-config.js',
  'js/plat.js',
  'js/data/referentiel.js',
  'js/wine.js',
  'js/backup.js',
  'js/ui/app.js',
  'js/ui/backup-screen.js',
  'js/ui/dom.js',
  'js/grapes.js',
  'js/ui/platform.js',
  'js/ui/screens.js',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      if (req.mode === 'navigate') return caches.match('index.html');
      return fetch(req);
    }),
  );
});
