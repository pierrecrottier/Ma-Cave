import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitSize } from '../js/photo.js';

test('fitSize : réduit au plus 1024 px sans déformer, n\'agrandit jamais', () => {
  assert.deepEqual(fitSize(4000, 3000), { width: 1024, height: 768 });
  assert.deepEqual(fitSize(3000, 4000), { width: 768, height: 1024 });
  assert.deepEqual(fitSize(800, 600), { width: 800, height: 600 });
  assert.deepEqual(fitSize(1, 5000), { width: 1, height: 1024 });
});
