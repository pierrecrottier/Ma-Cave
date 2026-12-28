// Coffre : enregistrement chiffré + clé de données en mémoire tant que l'appli est déverrouillée.
import {
  ITERATIONS, SALT_BYTES, randomBytes, deriveKey, generateDataKey,
  wrapDataKey, unwrapDataKey, encryptJson, decryptJson, toBase64, fromBase64,
} from './crypto.js';

export const FORMAT = 1;
export const MIN_PASSWORD_LENGTH = 8;

export class VaultError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'VaultError';
    this.code = code;
  }
}

const clone = (x) => JSON.parse(JSON.stringify(x));
const pack = ({ iv, data, wrapped }) => ({ iv: toBase64(iv), data: toBase64(data ?? wrapped) });
const unpackSealed = (o) => ({ iv: fromBase64(o.iv), data: fromBase64(o.data) });

function checkPassword(password) {
  if (typeof password !== 'string' || [...password].length < MIN_PASSWORD_LENGTH) {
    throw new VaultError('PASSWORD_TOO_SHORT', `Le mot de passe doit faire au moins ${MIN_PASSWORD_LENGTH} caractères.`);
  }
}

function checkRecord(rec) {
  const ok = rec && rec.format === FORMAT && rec.kdf && rec.wrappedKey && rec.payload
    && typeof rec.kdf.salt === 'string' && Number.isInteger(rec.revision);
  if (!ok) throw new VaultError('INVALID', 'Données de la cave illisibles ou d\'un format inconnu.');
  if (!(rec.kdf.iterations >= ITERATIONS)) {
    throw new VaultError('INVALID', 'Les paramètres de chiffrement sont trop faibles.');
  }
}

export async function hasVault(storage) {
  return (await storage.read()) !== null;
}

class Vault {
  #storage; #dataKey; #data; #record;

  constructor(storage, dataKey, data, record) {
    this.#storage = storage;
    this.#dataKey = dataKey;
    this.#data = data;
    this.#record = record;
  }

  get data() {
    if (!this.#dataKey) throw new VaultError('LOCKED', 'La cave est verrouillée.');
    return this.#data;
  }

  get revision() { return this.#record.revision; }

  async save(newData) {
    if (!this.#dataKey) throw new VaultError('LOCKED', 'La cave est verrouillée.');
    const sealed = await encryptJson(this.#dataKey, newData);
    const next = clone(this.#record);
    next.payload = pack(sealed);
    next.revision = this.#record.revision + 1;
    try {
      await this.#storage.write(next, this.#record.revision);
    } catch (e) {
      if (e && e.code === 'CONFLICT') {
        throw new VaultError('CONFLICT', 'La cave a été modifiée ailleurs. Verrouillez puis rouvrez-la.');
      }
      throw e;
    }
    this.#record = next;
    this.#data = clone(newData);
  }

  /** Prépare l'enregistrement chiffré qu'aurait `save(newData)`, sans rien écrire (sert aux sauvegardes). */
  async sealedRecord(newData) {
    if (!this.#dataKey) throw new VaultError('LOCKED', 'La cave est verrouillée.');
    const next = clone(this.#record);
    next.payload = pack(await encryptJson(this.#dataKey, newData));
    next.revision = this.#record.revision + 1;
    return next;
  }

  /** Change le mot de passe : la clé de données est ré-emballée avec un nouveau sel. Les données ne sont pas touchées. */
  async changePassword(oldPassword, newPassword) {
    if (!this.#dataKey) throw new VaultError('LOCKED', 'La cave est verrouillée.');
    checkPassword(newPassword);
    await openRecord(this.#record, oldPassword); // rejette WRONG_PASSWORD si l'ancien est faux
    const salt = randomBytes(SALT_BYTES);
    const wrapped = await wrapDataKey(this.#dataKey, await deriveKey(newPassword, salt, ITERATIONS));
    const next = clone(this.#record);
    next.kdf = { name: 'PBKDF2-SHA-256', iterations: ITERATIONS, salt: toBase64(salt) };
    next.wrappedKey = pack(wrapped);
    next.revision = this.#record.revision + 1;
    try {
      await this.#storage.write(next, this.#record.revision);
    } catch (e) {
      if (e && e.code === 'CONFLICT') throw new VaultError('CONFLICT', 'La cave a été modifiée ailleurs. Verrouillez puis rouvrez-la.');
      throw e;
    }
    this.#record = next;
  }

  /** Efface la clé et les données de la mémoire. */
  lock() {
    this.#dataKey = null;
    this.#data = null;
  }

  get locked() { return !this.#dataKey; }

  /** Enregistrement chiffré courant (sans aucune donnée en clair). */
  exportRecord() { return clone(this.#record); }
}

export async function createVault(storage, password, initialData) {
  checkPassword(password);
  if (await hasVault(storage)) {
    throw new VaultError('VAULT_EXISTS', 'Une cave existe déjà sur cet appareil.');
  }
  const salt = randomBytes(SALT_BYTES);
  const passwordKey = await deriveKey(password, salt, ITERATIONS);
  const dataKey = await generateDataKey();
  const wrapped = await wrapDataKey(dataKey, passwordKey);
  const record = {
    format: FORMAT,
    kdf: { name: 'PBKDF2-SHA-256', iterations: ITERATIONS, salt: toBase64(salt) },
    wrappedKey: pack(wrapped),
    payload: pack(await encryptJson(dataKey, initialData)),
    revision: 1,
  };
  await storage.write(record, 0);
  return new Vault(storage, dataKey, clone(initialData), record);
}

/** Déchiffre un enregistrement avec un mot de passe. Ne touche pas au stockage. */
export async function openRecord(record, password) {
  checkRecord(record);
  const passwordKey = await deriveKey(password, fromBase64(record.kdf.salt), record.kdf.iterations);
  let dataKey;
  try {
    const w = unpackSealed(record.wrappedKey);
    dataKey = await unwrapDataKey(w.data, w.iv, passwordKey);
  } catch {
    throw new VaultError('WRONG_PASSWORD', 'Mot de passe incorrect.');
  }
  let data;
  try {
    data = await decryptJson(dataKey, unpackSealed(record.payload));
  } catch {
    throw new VaultError('INVALID', 'Les données de la cave sont corrompues.');
  }
  return { dataKey, data };
}

export async function unlockVault(storage, password) {
  const record = await storage.read();
  if (record === null) throw new VaultError('NO_VAULT', 'Aucune cave sur cet appareil.');
  const { dataKey, data } = await openRecord(record, password);
  return new Vault(storage, dataKey, data, record);
}

/** Construit un coffre à partir d'un enregistrement déjà déchiffré (utilisé par la restauration). */
export function adoptRecord(storage, record, dataKey, data) {
  return new Vault(storage, dataKey, data, record);
}
