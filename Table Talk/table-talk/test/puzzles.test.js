import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../public/vendor/chess.js';
import { PUZZLES } from '../public/js/puzzle-data.js';

test('every puzzle line is legal and mates end in checkmate', () => {
  assert.ok(PUZZLES.length >= 40);
  for (const p of PUZZLES) {
    const c = new Chess(p.fen);
    for (const u of p.line) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    if (p.kind !== 'tactic') assert.ok(c.isCheckmate(), p.fen);
  }
});
