import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ITERATIONS, deriveKey, generateDataKey, wrapDataKey, unwrapDataKey,
  encryptJson, decryptJson, toBase64, fromBase64,
} from '../js/crypto.js';

const FAST = 1000; // itérations réduites pour les tests qui ne portent pas sur le coût
const salt = () => crypto.getRandomValues(new Uint8Array(16));

test('ITERATIONS respecte le minimum du cahier (600 000)', () => {
  assert.ok(ITERATIONS >= 600000);
});

test('aller-retour encryptJson/decryptJson avec accents et emoji', async () => {
  const key = await generateDataKey();
  const value = { nom: 'Château Fictif « Réserve » 🍷', n: 3, liste: ['Sémillon', 'Merlot'] };
  const sealed = await encryptJson(key, value);
  assert.deepEqual(await decryptJson(key, sealed), value);
});

test('deux chiffrements du même texte donnent des iv et des octets différents', async () => {
  const key = await generateDataKey();
  const a = await encryptJson(key, { x: 'Pommard Fictif' });
  const b = await encryptJson(key, { x: 'Pommard Fictif' });
  assert.equal(a.iv.length, 12);
  assert.notDeepEqual(a.iv, b.iv);
  assert.notDeepEqual(a.data, b.data);
});

test('un octet modifié fait échouer le déchiffrement', async () => {
  const key = await generateDataKey();
  const sealed = await encryptJson(key, { x: 1 });
  const bad = { iv: sealed.iv, data: sealed.data.slice() };
  bad.data[0] ^= 1;
  await assert.rejects(decryptJson(key, bad));
});

test('le résultat chiffré ne contient pas le texte en clair', async () => {
  const key = await generateDataKey();
  const sealed = await encryptJson(key, { nom: 'Pommard Fictif Unique' });
  const needle = 'Pommard Fictif Unique';
  assert.ok(!Buffer.from(sealed.data).toString('latin1').includes(needle));
  assert.ok(!toBase64(sealed.data).includes(needle));
  assert.ok(!Buffer.from(sealed.data).toString('utf8').includes(needle));
});

test('emballer puis déballer la clé avec le bon mot de passe', async () => {
  const s = salt();
  const pk = await deriveKey('une phrase de passe', s, FAST);
  const dk = await generateDataKey();
  const sealed = await encryptJson(dk, { ok: true });
  const { iv, wrapped } = await wrapDataKey(dk, pk);
  const dk2 = await unwrapDataKey(wrapped, iv, await deriveKey('une phrase de passe', s, FAST));
  assert.deepEqual(await decryptJson(dk2, sealed), { ok: true });
});

test('un mauvais mot de passe fait échouer le déballage', async () => {
  const s = salt();
  const dk = await generateDataKey();
  const { iv, wrapped } = await wrapDataKey(dk, await deriveKey('bon mot de passe', s, FAST));
  await assert.rejects(unwrapDataKey(wrapped, iv, await deriveKey('mauvais mot de passe', s, FAST)));
});

test('le mot de passe est normalisé (é composé ou décomposé) et accepte les emoji', async () => {
  const s = salt();
  const dk = await generateDataKey();
  const { iv, wrapped } = await wrapDataKey(dk, await deriveKey('caf\u00e9 🍷 secret', s, FAST));
  await unwrapDataKey(wrapped, iv, await deriveKey('cafe\u0301 🍷 secret', s, FAST));
});

test('le coût réel (600 000 itérations) fonctionne', async () => {
  const s = salt();
  const dk = await generateDataKey();
  const { iv, wrapped } = await wrapDataKey(dk, await deriveKey('mot de passe', s));
  await unwrapDataKey(wrapped, iv, await deriveKey('mot de passe', s));
});

test('base64 aller-retour', () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 251, 255]);
  assert.deepEqual(fromBase64(toBase64(bytes)), bytes);
});
