import { scripted, settleKing } from '../public/js/choose.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../public/vendor/chess.js';
import { classify, sacrificeOf, exchangeGain, accuracy, winPct, temptingCaptures, findTrap } from '../public/js/analysis.js';
import { bookName } from '../public/js/book.js';
import { PERSONALITIES, rankCandidates, pickMove } from '../public/js/personalities.js';
import { cleanLine, tooSimilar, inventsSquares } from '../public/js/commentary.js';
import { toPgn } from '../public/js/game.js';

const mv = (fen, san) => new Chess(fen).move(san);
const lines = (fen, list) => ({ lines: list.map(([san, cp, mate = null]) => ({ uci: mv(fen, san).lan, cp, mate, pv: [] })) });
const START = new Chess().fen();

test('opening book loads every line', () => {
  assert.ok(bookName(mv(START, 'e4').after));
  assert.equal(bookName(mv(START, 'h4').after), null);
});

test('static exchange and sacrifice detection', () => {
  // Greek gift: Bxh7+ offers a bishop for a pawn.
  const fen = 'rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1';
  const sac = sacrificeOf(mv(fen, 'Bxh7+'));
  assert.equal(sac.piece, 'b');
  assert.equal(sac.amount, 2);
  assert.equal(sacrificeOf(mv(START, 'e4')), null);
  assert.equal(sacrificeOf(mv(START, 'Nf3')), null);
  // An equal trade is not a sacrifice.
  assert.equal(sacrificeOf(mv('4k3/8/2p5/3n4/8/2N5/8/4K3 w - - 0 1', 'Nxd5')), null);
  assert.equal(exchangeGain('4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1', 'd5'), 9);
});

test('classification thresholds', () => {
  const fen = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2';
  const mate = mv(fen, 'Qh4#');
  assert.equal(classify(mate, lines(fen, [['Qh4#', 99900, 1], ['d5', 100]]), { lines: [] }, { inBook: false }).cls !== 'blunder', true);
  const quiet = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  const before = lines(quiet, [['d4', 40], ['d3', 30], ['a3', 0], ['h3', -5]]);
  const run = (san, afterCp) => {
    const m = mv(quiet, san);
    return classify(m, before, { lines: [{ uci: 'x', cp: afterCp, mate: null }] }, { inBook: false }).cls;
  };
  assert.equal(run('d4', -40), 'best');
  assert.equal(run('a4', 150), 'mistake');
  assert.equal(run('Nc3', 300), 'blunder');
  assert.equal(run('Ke2', 700), 'megablunder');
});

test('accuracy and win probability', () => {
  assert.equal(Math.round(winPct(0)), 50);
  const a = accuracy([{ color: 'w', cls: 'best', loss: 0 }, { color: 'b', cls: 'blunder', loss: 40 }]);
  assert.ok(a.w > 99 && a.b < 30);
});

test('trap detection needs a tempting capture that the engine refutes', async () => {
  const fen = '4k3/8/8/3p4/8/2N5/8/3QK3 b - - 0 1';
  const move = mv(fen, 'd4');
  assert.deepEqual(temptingCaptures(move.after), []);
  // Offering the d5 pawn's neighbour a knight: taking it is tempting.
  assert.deepEqual(temptingCaptures(mv('4k3/8/3p4/8/8/2N5/8/4K3 w - - 0 1', 'Ne4').after), []);
  assert.deepEqual(temptingCaptures(mv('4k3/8/8/3p4/8/2N5/8/4K3 w - - 0 1', 'Ne4').after), ['d5e4']);
  assert.equal(await findTrap(move, { lines: [] }, async () => null), null);
});

test('every personality only ever picks a legal candidate', () => {
  const chess = new Chess('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5');
  const fen = chess.fen();
  const analysis = lines(fen, [['O-O', 30], ['c3', 25], ['Nc3', 20], ['Bg5', 5], ['Bxf7+', -40], ['Ng5', -90], ['a3', -10], ['Be3', 10]]);
  for (const id of Object.keys(PERSONALITIES)) {
    const seen = new Set();
    for (let i = 0; i < 25; i++) {
      const ranked = rankCandidates(fen, analysis, analysis, id, PERSONALITIES[id].strength);
      const pick = pickMove(ranked, id, PERSONALITIES[id].strength);
      assert.ok(chess.moves().includes(pick.move.san));
      seen.add(pick.move.san);
    }
    console.log(id.padEnd(12), [...seen].join(' '));
  }
});

test('commentary filters', () => {
  assert.equal(cleanLine('<think>hmm</think>\nTricky: "Oh? Safe, you think?"'), 'Oh? Safe, you think?');
  assert.ok(tooSimilar('Naturally I found a brilliant move', ['Naturally, I found a brilliant move!']));
  assert.ok(inventsSquares('Your queen on h5 is doomed', 'the knight went from g1 to f3'));
});

test('PGN round-trips through chess.js', () => {
  const chess = new Chess();
  const plies = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'].map((s, i) => {
    const m = chess.move(s);
    return { san: m.san, color: m.color, cls: i === 5 ? 'blunder' : 'best', loss: 0 };
  });
  const player = { kind: 'ai', personality: 'tricky', model: 'gemma4:12b' };
  const pgn = toPgn({ date: '2026-12-28T00:00:00Z', players: { w: player, b: { kind: 'human' } }, plies, result: '1-0' });
  const loaded = new Chess();
  loaded.loadPgn(pgn);
  assert.equal(loaded.history().length, 7);
});

test('Sunny always opens with the Bongcloud', () => {
  const c = new Chess();
  const play = (u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4) });
  assert.equal(scripted(c, 'hippie', 0), 'e2e4'); play('e2e4');
  assert.equal(scripted(c, 'hippie', 1), 'e7e5'); play('e7e5');
  assert.equal(scripted(c, 'hippie', 2), 'e1e2'); play('e1e2');
  assert.equal(scripted(c, 'hippie', 3), 'e8e7'); play('e8e7');
  assert.equal(scripted(c, 'hippie', 4), null);
  assert.equal(scripted(new Chess(), 'goblin', 0), null);
});

test('Sunny does not walk the king out twice, or shuffle it', () => {
  const c = new Chess();
  for (const m of ['e4', 'e5', 'Ke2', 'Nc6', 'Ke1', 'Nf6']) c.move(m);
  assert.equal(scripted(c, 'hippie', 6), null);
  const ranked = [{ move: { piece: 'k' } }, { move: { piece: 'n' } }];
  assert.deepEqual(settleKing(c, 'hippie', ranked), [ranked[1]]);
});
