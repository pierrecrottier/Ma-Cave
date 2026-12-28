import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStorage } from '../js/storage.js';

test('read sur un stockage vide donne null', async () => {
  assert.equal(await createMemoryStorage().read(), null);
});

test('write puis read redonne une copie égale', async () => {
  const s = createMemoryStorage();
  const rec = { format: 1, revision: 1, payload: { iv: 'abc', data: 'def' } };
  await s.write(rec);
  assert.deepEqual(await s.read(), rec);
});

test('clear vide le stockage', async () => {
  const s = createMemoryStorage();
  await s.write({ a: 1 });
  await s.clear();
  assert.equal(await s.read(), null);
});

test('modifier l\'objet lu ou écrit ne change pas l\'objet stocké', async () => {
  const s = createMemoryStorage();
  const rec = { payload: { data: 'x' } };
  await s.write(rec);
  rec.payload.data = 'modifié';
  const lu = await s.read();
  lu.payload.data = 'encore modifié';
  assert.deepEqual(await s.read(), { payload: { data: 'x' } });
});

test('write avec une révision attendue périmée est refusé (CONFLICT)', async () => {
  const s = createMemoryStorage();
  await s.write({ revision: 1 }, 0);
  await s.write({ revision: 2 }, 1);
  await assert.rejects(s.write({ revision: 2 }, 1), (e) => e.code === 'CONFLICT');
  assert.deepEqual(await s.read(), { revision: 2 });
});
