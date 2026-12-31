import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barDrop } from '../public/js/farewell.js';

test('the goodbye bar starts open, only ever comes down, and shuts completely', () => {
  assert.equal(barDrop(0), 0);
  assert.equal(barDrop(1), 1);
  assert.equal(barDrop(1.7), 1);
  let last = 0;
  for (let k = 0; k <= 1; k += 0.01) {
    assert.ok(barDrop(k) >= last, `at ${k}`);
    last = barDrop(k);
  }
});
