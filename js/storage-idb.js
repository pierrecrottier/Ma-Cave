// Stockage IndexedDB : un seul enregistrement chiffré. Testé à la main (pas sous Node).
import { conflictError } from './storage.js';

const DB_NAME = 'ma-cave';
const STORE = 'vault';
const KEY = 'vault';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Écriture annulée.'));
  });
}

export function createIdbStorage() {
  return {
    async read() {
      const db = await openDb();
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(KEY);
      await done(tx);
      db.close();
      return req.result ?? null;
    },
    async write(record, expectedRevision) {
      const db = await openDb();
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const finished = done(tx);
      let conflict = false;
      const getReq = store.get(KEY);
      getReq.onsuccess = () => {
        const current = getReq.result?.revision ?? 0;
        if (expectedRevision !== undefined && current !== expectedRevision) {
          conflict = true;
          tx.abort();
        } else {
          store.put(record, KEY);
        }
      };
      try {
        await finished;
      } catch (e) {
        if (conflict) throw conflictError();
        throw e;
      } finally {
        db.close();
      }
    },
    async clear() {
      const db = await openDb();
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      await done(tx);
      db.close();
    },
  };
}

/** Demande au navigateur de ne pas effacer les données. Renvoie false si impossible. */
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch { /* ignoré */ }
  return false;
}
