import { startApp } from './ui/app.js';
import { createIdbStorage, requestPersistence } from './storage-idb.js';

startApp(document.getElementById('app'), {
  storage: createIdbStorage(),
  onCreated: () => { requestPersistence(); },
});
