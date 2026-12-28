import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAutoLock } from '../js/autolock.js';

const MIN = 60000;
function setup() {
  let t = 1_000_000;
  let locks = 0;
  const lock = createAutoLock({ now: () => t, onLock: () => { locks++; } });
  return { lock, advance: (ms) => { t += ms; }, locks: () => locks };
}

test('9 min 59 s sans activité : pas de verrouillage', () => {
  const { lock, advance, locks } = setup();
  lock.touch();
  advance(10 * MIN - 1000);
  assert.equal(lock.check(), false);
  assert.equal(locks(), 0);
});

test('10 min pile : verrouillage', () => {
  const { lock, advance, locks } = setup();
  lock.touch();
  advance(10 * MIN);
  assert.equal(lock.check(), true);
  assert.equal(locks(), 1);
});

test('touch() à 9 min repousse l\'échéance', () => {
  const { lock, advance } = setup();
  lock.touch();
  advance(9 * MIN);
  lock.touch();
  advance(9 * MIN);
  assert.equal(lock.check(), false);
  advance(1 * MIN);
  assert.equal(lock.check(), true);
});

test('un saut d\'horloge de 2 heures (veille) verrouille au premier check', () => {
  const { lock, advance } = setup();
  lock.touch();
  advance(2 * 60 * MIN);
  assert.equal(lock.check(), true);
});

test('check après verrouillage n\'appelle pas onLock deux fois', () => {
  const { lock, advance, locks } = setup();
  lock.touch();
  advance(11 * MIN);
  lock.check();
  lock.check();
  assert.equal(locks(), 1);
});

test('touch() après un verrouillage réarme la surveillance', () => {
  const { lock, advance, locks } = setup();
  lock.touch();
  advance(11 * MIN);
  lock.check();
  lock.touch();
  advance(11 * MIN);
  lock.check();
  assert.equal(locks(), 2);
});
