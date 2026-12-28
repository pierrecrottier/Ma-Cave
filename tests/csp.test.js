import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const CSP = "default-src 'self'; connect-src 'self'; img-src 'self' blob: data:; form-action 'none'";

function walk(dir, out = []) {
  for (const name of readdirSync(join(root, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(root, rel)).isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}

test('index.html contient exactement la politique de sécurité du cahier', () => {
  const html = read('index.html');
  assert.ok(html.includes(`content="${CSP}"`), 'CSP absente ou différente');
  assert.ok(html.includes('http-equiv="Content-Security-Policy"'));
});

test('index.html : aucun script ni style en ligne', () => {
  const html = read('index.html');
  for (const m of html.matchAll(/<script\b[^>]*>/gi)) {
    assert.match(m[0], /\bsrc=/, `script en ligne : ${m[0]}`);
  }
  assert.doesNotMatch(html, /<style\b/i);
  assert.doesNotMatch(html, /\sstyle=/i);
  assert.doesNotMatch(html, /\son[a-z]+=/i, 'gestionnaire en ligne');
});

test('aucune URL externe dans le code de l\'appli', () => {
  const files = ['index.html', 'manifest.webmanifest', ...walk('css'), ...walk('js')];
  for (const f of files) {
    const text = read(f);
    const hit = text.match(/https?:\/\/[^\s"'`)]+/);
    // l'espace de noms SVG n'est pas une requête réseau
    if (hit && hit[0].startsWith('http://www.w3.org/')) continue;
    assert.equal(hit, null, `URL externe dans ${f} : ${hit && hit[0]}`);
  }
});

test('le code n\'écrit aucun style en ligne ni innerHTML (CSP du cahier)', () => {
  for (const f of walk('js')) {
    const text = read(f);
    assert.doesNotMatch(text, /\.style\b|setAttribute\(\s*['"]style['"]|\bstyle\s*:/, `style en ligne dans ${f}`);
    assert.doesNotMatch(text, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/, `HTML dynamique dans ${f}`);
  }
});
