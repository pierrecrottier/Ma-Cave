import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStorage } from '../js/storage.js';
import { createVault, unlockVault, hasVault, VaultError } from '../js/vault.js';

const DATA = { wines: [{ id: '1', name: 'Pommard Fictif Unique' }] };
const PW = 'phrase de passe fictive';

const code = (c) => (e) => e instanceof VaultError && e.code === c;

test('création puis déverrouillage redonnent les données', async () => {
  const s = createMemoryStorage();
  assert.equal(await hasVault(s), false);
  const v = await createVault(s, PW, DATA);
  v.lock();
  assert.equal(await hasVault(s), true);
  const v2 = await unlockVault(s, PW);
  assert.deepEqual(v2.data, DATA);
});

test('mot de passe : 7 caractères refusé, 8 accepté, accents et emoji acceptés', async () => {
  await assert.rejects(createVault(createMemoryStorage(), 'abcdefg', DATA), code('PASSWORD_TOO_SHORT'));
  await assert.rejects(createVault(createMemoryStorage(), '', DATA), code('PASSWORD_TOO_SHORT'));
  await createVault(createMemoryStorage(), 'abcdefgh', DATA);
  const s = createMemoryStorage();
  const pw = 'été🍷été🍷';
  (await createVault(s, pw, DATA)).lock();
  assert.deepEqual((await unlockVault(s, pw)).data, DATA);
});

test('mauvais mot de passe : WRONG_PASSWORD et stockage identique', async () => {
  const s = createMemoryStorage();
  (await createVault(s, PW, DATA)).lock();
  const avant = JSON.stringify(await s.read());
  for (let i = 0; i < 3; i++) {
    await assert.rejects(unlockVault(s, 'mauvais mot de passe'), code('WRONG_PASSWORD'));
  }
  assert.equal(JSON.stringify(await s.read()), avant);
  assert.deepEqual((await unlockVault(s, PW)).data, DATA);
});

test('unlockVault sans coffre : NO_VAULT', async () => {
  await assert.rejects(unlockVault(createMemoryStorage(), PW), code('NO_VAULT'));
});

test('après lock(), data et save sont refusés (LOCKED)', async () => {
  const v = await createVault(createMemoryStorage(), PW, DATA);
  v.lock();
  assert.throws(() => v.data, code('LOCKED'));
  await assert.rejects(v.save(DATA), code('LOCKED'));
});

test('le stockage ne contient ni nom de vin ni mot de passe en clair', async () => {
  const s = createMemoryStorage();
  (await createVault(s, PW, DATA)).lock();
  const txt = JSON.stringify(await s.read());
  assert.ok(!txt.includes('Pommard'));
  assert.ok(!txt.includes(PW));
});

test('deux save successifs donnent deux iv différents et incrémentent la révision', async () => {
  const s = createMemoryStorage();
  const v = await createVault(s, PW, DATA);
  const r1 = await s.read();
  await v.save({ wines: [] });
  const r2 = await s.read();
  assert.notEqual(r1.payload.iv, r2.payload.iv);
  assert.equal(r2.revision, r1.revision + 1);
  assert.equal(r2.wrappedKey.data, r1.wrappedKey.data);
});

test('save sur une révision périmée (autre onglet) : CONFLICT, rien n\'est écrasé', async () => {
  const s = createMemoryStorage();
  const v1 = await createVault(s, PW, DATA);
  const v2 = await unlockVault(s, PW);
  await v2.save({ wines: [{ id: '2', name: 'Autre' }] });
  await assert.rejects(v1.save({ wines: [] }), code('CONFLICT'));
  assert.deepEqual((await unlockVault(s, PW)).data, { wines: [{ id: '2', name: 'Autre' }] });
});

test('createVault refuse d\'écraser un coffre existant', async () => {
  const s = createMemoryStorage();
  await createVault(s, PW, DATA);
  await assert.rejects(createVault(s, PW, { wines: [] }), code('VAULT_EXISTS'));
  assert.deepEqual((await unlockVault(s, PW)).data, DATA);
});

test('un enregistrement avec trop peu d\'itérations est refusé (INVALID)', async () => {
  const s = createMemoryStorage();
  (await createVault(s, PW, DATA)).lock();
  const rec = await s.read();
  rec.kdf.iterations = 1000;
  await s.write(rec);
  await assert.rejects(unlockVault(s, PW), code('INVALID'));
});

test('exportRecord renvoie l\'enregistrement chiffré courant', async () => {
  const s = createMemoryStorage();
  const v = await createVault(s, PW, DATA);
  assert.deepEqual(v.exportRecord(), await s.read());
});

import { openRecord } from '../js/vault.js';

test('sealedRecord prépare un enregistrement sans rien écrire', async () => {
  const s = createMemoryStorage();
  const v = await createVault(s, PW, DATA);
  const avant = JSON.stringify(await s.read());
  const rec = await v.sealedRecord({ wines: [{ id: '9', name: 'Autre fictif' }] });
  assert.equal(JSON.stringify(await s.read()), avant);
  assert.equal(rec.revision, v.revision + 1);
  assert.deepEqual((await openRecord(rec, PW)).data, { wines: [{ id: '9', name: 'Autre fictif' }] });
  v.lock();
  await assert.rejects(v.sealedRecord(DATA), code('LOCKED'));
});

test('changement de mot de passe : l\'ancien ne marche plus, le nouveau oui, données et révision cohérentes', async () => {
  const s = createMemoryStorage();
  const v = await createVault(s, PW, DATA);
  const avant = await s.read();
  await v.changePassword(PW, 'un tout nouveau mot de passe');
  const apres = await s.read();
  assert.equal(apres.revision, avant.revision + 1);
  assert.notEqual(apres.kdf.salt, avant.kdf.salt);
  assert.notEqual(apres.wrappedKey.data, avant.wrappedKey.data);
  v.lock();
  await assert.rejects(unlockVault(s, PW), code('WRONG_PASSWORD'));
  assert.deepEqual((await unlockVault(s, 'un tout nouveau mot de passe')).data, DATA);
});

test('changement de mot de passe : ancien incorrect ou nouveau trop court refusés, rien n\'est écrit', async () => {
  const s = createMemoryStorage();
  const v = await createVault(s, PW, DATA);
  const avant = JSON.stringify(await s.read());
  await assert.rejects(v.changePassword('mauvais', 'un tout nouveau mot de passe'), code('WRONG_PASSWORD'));
  await assert.rejects(v.changePassword(PW, 'court'), code('PASSWORD_TOO_SHORT'));
  assert.equal(JSON.stringify(await s.read()), avant);
  v.lock();
  await assert.rejects(v.changePassword(PW, 'un tout nouveau mot de passe'), code('LOCKED'));
});
