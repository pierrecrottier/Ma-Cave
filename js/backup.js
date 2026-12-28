// Sauvegarde chiffrée : fichier JSON contenant l'enregistrement chiffré du coffre, rien en clair.
import { openRecord, adoptRecord, FORMAT } from './vault.js';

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
  return obj;
}

/**
 * Restaure une sauvegarde. On déchiffre d'abord ; le stockage n'est touché
 * que si le déchiffrement réussit.
 */
export async function restoreBackup(storage, text, password) {
  const record = parseBackup(text);
  const { dataKey, data } = await openRecord(record, password);
  const current = await storage.read();
  const revision = Math.max(record.revision, current?.revision ?? 0) + 1;
  const restored = { ...record, revision };
  await storage.write(restored);
  return adoptRecord(storage, restored, dataKey, data);
}

export function markBackedUp(data, now = Date.now()) {
  return { ...data, settings: { ...data.settings, lastBackupAt: now, firstUnsavedChangeAt: null } };
}

/** Vrai si des modifications ne sont pas sauvegardées depuis 7 jours ou plus. */
export function needsBackupReminder(data, now = Date.now()) {
  const since = data.settings.firstUnsavedChangeAt;
  return since !== null && since !== undefined && now - since >= REMINDER_DAYS * 24 * 3600 * 1000;
}
