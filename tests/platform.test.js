import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectPlatform } from '../js/ui/platform.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const IPAD_NEW = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

test('iPhone → ios', () => assert.equal(detectPlatform(IPHONE), 'ios'));
test('iPad récent (se présente comme un Mac tactile) → ios', () => {
  assert.equal(detectPlatform(IPAD_NEW, 5), 'ios');
  assert.equal(detectPlatform(IPAD_NEW, 0), 'other');
});
test('Android → android', () => assert.equal(detectPlatform(ANDROID), 'android'));
test('ordinateur → other', () => assert.equal(detectPlatform(DESKTOP), 'other'));
