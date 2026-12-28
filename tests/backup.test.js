import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStorage } from '../js/storage.js';
import { createVault, unlockVault } from '../js/vault.js';
import { emptyData } from '../js/model.js';
import { newWine, addWine } from '../js/wine.js';
import {
  backupFileName, serializeBackup, parseBackup, restoreBackup, needsBackupReminder, markBackedUp, BackupError,
} from '../js/backup.js';

const PW = 'phrase de passe fictive';
const DAY = 24 * 3600 * 1000;
const code = (c) => (e) => (e instanceof BackupError || e.name === 'VaultError') && e.code === c;

async function makeCave() {
  const s = createMemoryStorage();
  const data = addWine(emptyData(), newWine({ name: 'Pommard Fictif Unique', type: 'rouge' }), 1);
  const v = await createVault(s, PW, data);
  return { s, v, data };
}

test('backupFileName : cave-AAAA-MM-JJ.json (jour local)', () => {
  assert.equal(backupFileName(new Date(2026, 11, 28, 23, 59)), 'cave-2026-12-28.json');
  assert.equal(backupFileName(new Date(2026, 0, 5)), 'cave-2026-01-05.json');
});

test('aller-retour sauvegarde → restauration sur une cave vide', async () => {
  const { v, data } = await makeCave();
  const text = serializeBackup(v.exportRecord());
  const vide = createMemoryStorage();
  const restored = await restoreBackup(vide, text, PW);
  assert.deepEqual(restored.data, data);
  assert.deepEqual((await unlockVault(vide, PW)).data, data);
});

test('le fichier de sauvegarde ne contient aucun nom de vin en clair', async () => {
  const { v } = await makeCave();
  assert.ok(!serializeBackup(v.exportRecord()).includes('Pommard'));
});

test('mauvais mot de passe : la cave actuelle reste inchangée', async () => {
  const { v } = await makeCave();
  const text = serializeBackup(v.exportRecord());
  const cible = createMemoryStorage();
  const autre = await createVault(cible, 'autre mot de passe', emptyData());
  const avant = JSON.stringify(await cible.read());
  await assert.rejects(restoreBackup(cible, text, 'mauvais mot de passe'), code('WRONG_PASSWORD'));
  assert.equal(JSON.stringify(await cible.read()), avant);
  assert.ok(autre);
});

test('texte tronqué, JSON invalide, format inconnu : messages distincts, cave inchangée', async () => {
  const { v } = await makeCave();
  const text = serializeBackup(v.exportRecord());
  const cible = createMemoryStorage();
  await createVault(cible, 'autre mot de passe', emptyData());
  const avant = JSON.stringify(await cible.read());
  const messages = new Set();
  for (const [bad, c] of [
    [text.slice(0, text.length / 2), 'NOT_JSON'],
    ['pas du json', 'NOT_JSON'],
    [JSON.stringify({ ...JSON.parse(text), format: 99 }), 'UNKNOWN_FORMAT'],
    [JSON.stringify({ format: 1 }), 'INCOMPLETE'],
    ['[]', 'INCOMPLETE'],
  ]) {
    await assert.rejects(restoreBackup(cible, bad, PW), (e) => { messages.add(e.message); return e.code === c; });
  }
  assert.ok(messages.size >= 3);
  assert.equal(JSON.stringify(await cible.read()), avant);
});

test('une sauvegarde dont les données sont altérées est refusée sans dégât', async () => {
  const { v } = await makeCave();
  const rec = JSON.parse(serializeBackup(v.exportRecord()));
  rec.payload.data = rec.payload.data.slice(0, -8) + 'AAAAAAAA';
  const cible = createMemoryStorage();
  await createVault(cible, 'autre mot de passe', emptyData());
  const avant = JSON.stringify(await cible.read());
  await assert.rejects(restoreBackup(cible, JSON.stringify(rec), PW));
  assert.equal(JSON.stringify(await cible.read()), avant);
});

test('la restauration remplace la cave et augmente la révision', async () => {
  const { v } = await makeCave();
  const text = serializeBackup(v.exportRecord());
  const cible = createMemoryStorage();
  const v1 = await createVault(cible, 'autre mot de passe', emptyData());
  await v1.save(emptyData());
  const revAvant = (await cible.read()).revision;
  await restoreBackup(cible, text, PW);
  assert.ok((await cible.read()).revision > revAvant);
  await assert.rejects(v1.save(emptyData()), (e) => e.code === 'CONFLICT');
});

test('parseBackup renvoie l\'enregistrement', async () => {
  const { v } = await makeCave();
  assert.deepEqual(parseBackup(serializeBackup(v.exportRecord())), v.exportRecord());
});

test('rappel de sauvegarde à 7 jours', () => {
  const d = (s) => ({ settings: { lastBackupAt: null, lastChangeAt: null, firstUnsavedChangeAt: null, ...s } });
  const t0 = 1_000_000_000;
  assert.equal(needsBackupReminder(d({}), t0), false);
  const modif = d({ lastChangeAt: t0, firstUnsavedChangeAt: t0 });
  assert.equal(needsBackupReminder(modif, t0 + 7 * DAY - 1), false);
  assert.equal(needsBackupReminder(modif, t0 + 7 * DAY), true);
});

test('markBackedUp efface les modifications non sauvegardées', () => {
  const t0 = 1_000_000_000;
  const d = { settings: { lastBackupAt: null, lastChangeAt: t0, firstUnsavedChangeAt: t0 } };
  const d2 = markBackedUp(d, t0 + 8 * DAY);
  assert.equal(d2.settings.lastBackupAt, t0 + 8 * DAY);
  assert.equal(d2.settings.firstUnsavedChangeAt, null);
  assert.equal(needsBackupReminder(d2, t0 + 30 * DAY), false);
  assert.equal(d.settings.firstUnsavedChangeAt, t0);
});

import { backupAndMark } from '../js/backup.js';

test('restauration : un contenu mal formé est refusé AVANT toute écriture', async () => {
  const mauvais = createMemoryStorage();
  const vm = await createVault(mauvais, PW, { schemaVersion: 1, wines: 'pas un tableau', settings: {} });
  const text = serializeBackup(vm.exportRecord());
  const cible = createMemoryStorage();
  await createVault(cible, 'autre mot de passe', emptyData());
  const avant = JSON.stringify(await cible.read());
  await assert.rejects(restoreBackup(cible, text, PW), code('INVALID_CONTENT'));
  assert.equal(JSON.stringify(await cible.read()), avant);
});

test('restauration : les champs inconnus du fichier ne sont pas stockés', async () => {
  const { v } = await makeCave();
  const rec = { ...JSON.parse(serializeBackup(v.exportRecord())), evil: 'x', kdf: { ...v.exportRecord().kdf, extra: 1 } };
  const cible = createMemoryStorage();
  await restoreBackup(cible, JSON.stringify(rec), PW);
  const stocke = await cible.read();
  assert.equal(stocke.evil, undefined);
  assert.equal(stocke.kdf.extra, undefined);
});

test('restauration : une cave créée entre-temps n\'est pas écrasée (CONFLICT)', async () => {
  const { v } = await makeCave();
  const text = serializeBackup(v.exportRecord());
  const cible = createMemoryStorage();
  const realRead = cible.read.bind(cible);
  let stale = false;
  cible.read = async () => { if (stale) { stale = false; return null; } return realRead(); };
  await createVault(cible, 'cave concurrente', emptyData());
  stale = true; // la prochaine lecture (celle de la restauration) arrive trop tôt : elle ne voit pas la cave
  const avant = JSON.stringify(await realRead());
  await assert.rejects(restoreBackup(cible, text, PW), code('CONFLICT'));
  assert.equal(JSON.stringify(await realRead()), avant);
});

test('backupAndMark : partage réussi → fichier chiffré et cave marquée sauvegardée', async () => {
  const s = createMemoryStorage();
  const v = await createVault(s, PW, addWine(emptyData(), newWine({ name: 'Pommard Fictif Unique', type: 'rouge' }), 1));
  let fichier = null;
  const res = await backupAndMark(v, async (name, text) => { fichier = { name, text }; return 'shared'; }, 5000);
  assert.equal(res, 'shared');
  assert.ok(!fichier.text.includes('Pommard'));
  assert.equal(v.data.settings.lastBackupAt, 5000);
  assert.equal(v.data.settings.firstUnsavedChangeAt, null);
  const rest = await restoreBackup(createMemoryStorage(), fichier.text, PW);
  assert.equal(rest.data.settings.lastBackupAt, 5000);
});

test('backupAndMark : partage annulé ou en échec → rien n\'est écrit', async () => {
  const s = createMemoryStorage();
  const v = await createVault(s, PW, addWine(emptyData(), newWine({ name: 'x', type: 'rouge' }), 1));
  const avant = JSON.stringify(await s.read());
  assert.equal(await backupAndMark(v, async () => 'cancelled', 5000), 'cancelled');
  assert.equal(JSON.stringify(await s.read()), avant);
  await assert.rejects(backupAndMark(v, async () => { throw new Error('boum'); }, 5000));
  assert.equal(JSON.stringify(await s.read()), avant);
});

test('backupAndMark : cave verrouillée pendant le partage → erreur claire, fichier déjà envoyé', async () => {
  const s = createMemoryStorage();
  const v = await createVault(s, PW, emptyData());
  await assert.rejects(
    backupAndMark(v, async () => { v.lock(); return 'shared'; }, 5000),
    code('NOT_MARKED'),
  );
});

test('restaurer une sauvegarde de l\'étape 1 : la cave est convertie au schéma actuel et utilisable', async () => {
  const s0 = createMemoryStorage();
  const v1 = { schemaVersion: 1, wines: [], settings: { lastBackupAt: null, lastChangeAt: null, firstUnsavedChangeAt: null } };
  const old = await createVault(s0, PW, v1);
  const text = serializeBackup(old.exportRecord());
  const s = createMemoryStorage();
  const restored = await restoreBackup(s, text, PW);
  assert.equal(restored.data.schemaVersion, 2);
  assert.ok(Array.isArray(restored.data.lots) && restored.data.caves.length === 1);
  const again = await unlockVault(s, PW);
  assert.equal(again.data.schemaVersion, 2);
});
