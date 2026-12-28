import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION } from '../js/version.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

function swFiles() {
  const src = read('sw.js');
  const m = src.match(/const FILES = \[([\s\S]*?)\];/);
  assert.ok(m, 'liste FILES introuvable dans sw.js');
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}

/** Fichiers réellement chargés : index.html, puis les imports relatifs de chaque module. */
function loadedFiles() {
  const html = read('index.html');
  const found = new Set(['./', 'index.html']);
  const queue = [];
  for (const m of html.matchAll(/(?:href|src)="([^"#]+)"/g)) {
    if (/^(https?:|data:)/.test(m[1])) continue;
    found.add(m[1]);
    if (m[1].endsWith('.js')) queue.push(m[1]);
  }
  const manifest = JSON.parse(read('manifest.webmanifest'));
  for (const icon of manifest.icons) found.add(icon.src);
  while (queue.length) {
    const file = queue.pop();
    for (const m of read(file).matchAll(/from\s+'(\.[^']+)'/g)) {
      const target = posix.normalize(posix.join(posix.dirname(file), m[1]));
      if (!found.has(target)) { found.add(target); queue.push(target); }
    }
  }
  return found;
}

test('la liste du service worker contient chaque fichier chargé par l\'appli', () => {
  const listed = new Set(swFiles());
  for (const f of loadedFiles()) assert.ok(listed.has(f), `absent du cache : ${f}`);
});

test('la liste du service worker ne contient aucun fichier inexistant', () => {
  for (const f of swFiles()) {
    if (f === './') continue;
    assert.ok(existsSync(join(root, f)), `fichier inexistant : ${f}`);
  }
});

test('le nom du cache suit le numéro de version', () => {
  assert.match(read('sw.js'), new RegExp(`const VERSION = '${VERSION.replace(/\./g, '\\.')}'`));
});

test('le service worker ne contacte aucun autre domaine', () => {
  assert.doesNotMatch(read('sw.js'), /https?:\/\//);
});

test('polices : chaque fichier cité par le CSS existe, est un woff2 et est mis en cache hors connexion', () => {
  const files = swFiles();
  const urls = [];
  for (const css of ['css/app.css', 'css/screens.css', 'css/ui.css']) {
    for (const m of read(css).matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
      if (/^(https?:|data:)/.test(m[1])) assert.fail(`ressource externe dans ${css} : ${m[1]}`);
      urls.push(posix.normalize(posix.join(posix.dirname(css), m[1])));
    }
  }
  assert.ok(urls.length >= 2, 'au moins Fraunces et Inter');
  for (const u of urls) {
    assert.ok(existsSync(join(root, u)), `fichier manquant : ${u}`);
    assert.equal(readFileSync(join(root, u)).subarray(0, 4).toString('latin1'), 'wOF2', `${u} n'est pas un woff2`);
    assert.ok(files.includes(u), `${u} absent de FILES dans sw.js`);
  }
});
