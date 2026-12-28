// Sauvegarde chiffrée : fichier JSON contenant l'enregistrement chiffré du coffre, rien en clair.
import { openRecord, adoptRecord, FORMAT } from './vault.js';
import { loadData } from './model.js';

export const REMINDER_DAYS = 7;

export class BackupError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'BackupError';
    this.code = code;
  }
}

export function backupFileName(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `cave-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.json`;
}

export function serializeBackup(record) {
  return JSON.stringify(record, null, 2);
}

export function parseBackup(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new BackupError('NOT_JSON', 'Ce fichier n\'est pas une sauvegarde lisible (il est peut-être incomplet).');
  }
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new BackupError('INCOMPLETE', 'Ce fichier ne ressemble pas à une sauvegarde de Ma cave.');
  }
  if (obj.format !== undefined && obj.format !== FORMAT) {
    throw new BackupError('UNKNOWN_FORMAT', 'Cette sauvegarde vient d\'une autre version de l\'appli et ne peut pas être lue ici.');
  }
  if (!obj.kdf || !obj.wrappedKey || !obj.payload || !Number.isInteger(obj.revision)) {
    throw new BackupError('INCOMPLETE', 'Cette sauvegarde est incomplète.');
  }
  // Liste blanche : on ne garde que les champs connus.
  const sealed = (o) => ({ iv: o && o.iv, data: o && o.data });
  return {
    format: FORMAT,
    kdf: { name: obj.kdf.name, iterations: obj.kdf.iterations, salt: obj.kdf.salt },
    wrappedKey: sealed(obj.wrappedKey),
    payload: sealed(obj.payload),
    revision: obj.revision,
  };
}

/**
 * Restaure une sauvegarde. On déchiffre d'abord ; le stockage n'est touché
 * que si le déchiffrement réussit.
 */
export async function restoreBackup(storage, text, password) {
  const record = parseBackup(text);
  const { dataKey, data } = await openRecord(record, password);
  const loaded = loadData(data);
  if (loaded.errors.length) {
    throw new BackupError('INVALID_CONTENT', 'Le contenu de cette sauvegarde est inattendu : elle n\u2019a pas été restaurée et votre cave actuelle est intacte.');
  }
  const current = await storage.read();
  const expected = current?.revision ?? 0;
  const restored = { ...record, revision: Math.max(record.revision, expected) + 1 };
  try {
    await storage.write(restored, expected);
  } catch (e) {
    if (e && e.code === 'CONFLICT') {
      throw new BackupError('CONFLICT', 'La cave a changé pendant la restauration. Rien n\u2019a été remplacé : recommencez.');
    }
    throw e;
  }
  const vault = await adoptRecord(storage, restored, dataKey, loaded.data);
  if (loaded.migrated) await vault.save(loaded.data); // une sauvegarde ancienne est convertie tout de suite
  return vault;
}

export function markBackedUp(data, now = Date.now()) {
  return { ...data, settings: { ...data.settings, lastBackupAt: now, firstUnsavedChangeAt: null } };
}

/** Vrai si des modifications ne sont pas sauvegardées depuis 7 jours ou plus. */
export function needsBackupReminder(data, now = Date.now()) {
  const since = data.settings.firstUnsavedChangeAt;
  return since !== null && since !== undefined && now - since >= REMINDER_DAYS * 24 * 3600 * 1000;
}

/**
 * Sauvegarde : on prépare le fichier avec la date de sauvegarde déjà marquée, on l'envoie,
 * et on n'écrit dans la cave que si l'envoi a réussi. Annulé ou en échec : rien n'est modifié.
 */
export async function backupAndMark(vault, share, now = Date.now()) {
  const marked = markBackedUp(vault.data, now);
  const text = serializeBackup(await vault.sealedRecord(marked));
  const result = await share(backupFileName(new Date(now)), text);
  if (result === 'cancelled') return 'cancelled';
  try {
    await vault.save(marked);
  } catch (e) {
    throw new BackupError('NOT_MARKED', 'Le fichier a bien été envoyé, mais la date de sauvegarde n\u2019a pas pu être enregistrée. Recommencez si besoin.');
  }
  return result;
}
