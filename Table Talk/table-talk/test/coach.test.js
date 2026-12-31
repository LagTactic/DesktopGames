import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../public/vendor/chess.js';
import { hasFace } from '../public/js/faces.js';
import { explain } from '../public/js/coach.js';
import { PERSONALITIES, features } from '../public/js/personalities.js';

const ply = (fen, san, extra) => {
  const m = new Chess(fen).move(san);
  return { san: m.san, lan: m.lan, color: m.color, before: m.before, after: m.after, ...extra };
};

test('coach names the hanging piece and the better move', () => {
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  const e = explain(ply(fen, 'Ng5', { cls: 'blunder', loss: 30, bestUci: 'f1b5', bestSan: 'Bb5', bestLine: ['f1b5', 'a7a6'], replyLine: ['d8g5'] }));
  assert.match(e.points[0], /knight on g5 can be won: they play Qxg5/);
  assert.match(e.points[1], /Better was Bb5/);
  assert.equal(e.theme, 'left a piece hanging');
});

test('coach reports an allowed mate', () => {
  const fen = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2';
  const e = explain(ply(fen, 'g4', { cls: 'blunder', loss: 50, bestUci: 'b1c3', bestLine: ['b1c3'], replyLine: ['d8h4'], replyMate: 1 }));
  assert.match(e.points[0], /forced mate in 1, starting with Qh4#/);
});

test('every bot is complete and new traits work', () => {
  assert.equal(Object.keys(PERSONALITIES).length, 19);
  for (const [id, p] of Object.entries(PERSONALITIES)) assert.ok(hasFace(id) && p.likes && p.hates, id);
  for (const p of Object.values(PERSONALITIES)) assert.ok(p.name && p.voice && p.openings && p.give && p.discipline);
  const c = new Chess();
  const first = c.move('e4');
  assert.equal(features(c.move('e5'), 0, first).mirror, 1);
});

test('a line cut off before the recapture is not counted as winning material', () => {
  const e = explain(ply(new Chess().fen(), 'a3', { cls: 'mistake', loss: 12, bestUci: 'e2e4', bestLine: ['e2e4', 'b8c6', 'f1b5', 'a7a6', 'b5c6'], replyLine: ['e7e5'] }));
  assert.doesNotMatch(e.points.join(' '), /points of material/);
});
