// Chiffrement : AES-256-GCM + PBKDF2-SHA-256 (Web Crypto, aucune dépendance).
const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const ITERATIONS = 600000;
export const SALT_BYTES = 16;
export const IV_BYTES = 12;

export function randomBytes(n) {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

/** Clé dérivée du mot de passe (sert uniquement à emballer la clé de données). */
export async function deriveKey(password, salt, iterations = ITERATIONS) {
  const material = await subtle.importKey(
    'raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey'],
  );
  return subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}

/** Clé de données aléatoire. Extractible uniquement pour pouvoir être emballée. */
export function generateDataKey() {
  return subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function wrapDataKey(dataKey, passwordKey) {
  const iv = randomBytes(IV_BYTES);
  const wrapped = new Uint8Array(
    await subtle.wrapKey('raw', dataKey, passwordKey, { name: 'AES-GCM', iv }),
  );
  return { iv, wrapped };
}

/** Rejette si le mot de passe est faux (étiquette GCM invalide). */
export function unwrapDataKey(wrapped, iv, passwordKey) {
  return subtle.unwrapKey(
    'raw', wrapped, passwordKey, { name: 'AES-GCM', iv },
    { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'],
  );
}

/** Nouveau vecteur d'initialisation à chaque appel. */
export async function encryptJson(dataKey, value) {
  const iv = randomBytes(IV_BYTES);
  const data = new Uint8Array(
    await subtle.encrypt({ name: 'AES-GCM', iv }, dataKey, enc.encode(JSON.stringify(value))),
  );
  return { iv, data };
}

export async function decryptJson(dataKey, { iv, data }) {
  const plain = await subtle.decrypt({ name: 'AES-GCM', iv }, dataKey, data);
  return JSON.parse(dec.decode(plain));
}

export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

export function fromBase64(text) {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
