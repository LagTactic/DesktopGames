import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromFEN, perft, legalMoves, status, san, play, toFEN } from '../public/js/games/chess-rules.js';
import { chooseMove } from '../public/js/games/chess-ai.js';
import { chooseSquare, winner } from '../public/js/games/tictactoe.js';

// Published move-count totals. If any rule is wrong, these do not match.
const PERFT = [
  ['start', undefined, 4, 197281],
  ['castling and pins', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
  ['en passant', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
  ['promotion', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
  ['discovered checks', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
];
for (const [name, fen, depth, nodes] of PERFT) {
  test(`legal moves: ${name}`, () => assert.equal(perft(fromFEN(fen), depth), nodes));
}

const find = (s, text) => legalMoves(s).find((m) => san(s, m).replace(/[+#]/, '') === text);

test('checkmate, stalemate, insufficient material, repetition', () => {
  const s = fromFEN();
  for (const m of ['f3', 'e5', 'g4', 'Qh4']) play(s, find(s, m));
  assert.deepEqual(status(s), { over: true, result: 'checkmate', winner: 'b' });
  assert.equal(status(fromFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).result, 'stalemate');
  assert.equal(status(fromFEN('7k/8/6K1/8/8/8/8/5B2 w - - 0 1')).over, true);
  const r = fromFEN();
  for (const m of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) play(r, find(r, m));
  assert.equal(status(r).result, 'threefold repetition');
  assert.match(toFEN(r), /^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR w KQkq/);
});

test('his chess: finds mate in one and takes a free queen', () => {
  for (const level of ['gentle', 'normal', 'sharp']) {
    const mate = fromFEN('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    assert.equal(san(mate, chooseMove(mate, level).move), 'Rd8#');
  }
  const free = fromFEN('4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1');
  assert.equal(san(free, chooseMove(free, 'normal').move), 'exd5');
});

test('tic-tac-toe: takes wins, and sharp never loses', () => {
  assert.equal(chooseSquare(['O', 'O', '', 'X', 'X', '', '', '', ''], 'O'), 2);
  // every possible line of play by X against the sharp opponent
  const explore = (b) => {
    for (let i = 0; i < 9; i++) {
      if (b[i]) continue;
      const n = b.slice(); n[i] = 'X';
      let w = winner(n);
      assert.notEqual(w?.mark, 'X');
      if (w) continue;
      n[chooseSquare(n, 'O', 'sharp', () => 0)] = 'O';
      if (!winner(n)) explore(n);
    }
  };
  explore(Array(9).fill(''));
});
