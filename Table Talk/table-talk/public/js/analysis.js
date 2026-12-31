// Pure chess analysis: win probability, static exchanges, move classification, accuracy.
// No DOM, no models. Everything here is derived from the rules and Stockfish output.
import { Chess } from '../vendor/chess.js';
import { bookName } from './book.js';
import { VALUE, parse, gain, captures, toSquare, toIndex } from './see.js';

export { VALUE };

export const PIECE_NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export const CLASSES = [
  { id: 'brilliant', label: 'Brilliant', color: '#1fbfa3', mark: '!!', nag: '$3' },
  { id: 'genius', label: 'Accidental genius', color: '#e45fb0', mark: '!?!', nag: '$1' },
  { id: 'great', label: 'Great', color: '#749bc0', mark: '!', nag: '$1' },
  { id: 'tricky', label: 'Tricky', color: '#7c66ee', mark: '!?', nag: '$5' },
  { id: 'book', label: 'Book', color: '#d5a47d', mark: 'book' },
  { id: 'best', label: 'Best', color: '#81b64c', mark: 'star' },
  { id: 'excellent', label: 'Excellent', color: '#81b64c', mark: 'thumb' },
  { id: 'good', label: 'Good', color: '#95b776', mark: 'check' },
  { id: 'inaccuracy', label: 'Inaccuracy', color: '#f7c631', mark: '?!', nag: '$6' },
  { id: 'mistake', label: 'Mistake', color: '#ffa459', mark: '?', nag: '$2' },
  { id: 'miss', label: 'Miss', color: '#ff7769', mark: 'cross' },
  { id: 'blunder', label: 'Blunder', color: '#fa412d', mark: '??', nag: '$4' },
  { id: 'megablunder', label: 'Mega blunder', color: '#b3161b', mark: '???', nag: '$4' },
];
export const CLASS = Object.fromEntries(CLASSES.map((c) => [c.id, c]));

/** Winning chances (0-100) for the side whose score this is. */
export function winPct(cp) {
  if (cp >= 90000) return 100;
  if (cp <= -90000) return 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function moveFromUci(fen, uci) {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return null;
  }
}
export const sanOf = (fen, uci) => moveFromUci(fen, uci)?.san ?? uci;

/** Material the side to move can win by capturing on `square` (static exchange). */
export const exchangeGain = (fen, square) => gain(parse(fen), toIndex(square), fen.split(' ')[1]);

// Pieces of `color` that the other side could profitably capture.
function hanging(board, color) {
  const out = new Map();
  board.forEach((piece, i) => {
    if (!piece || piece.color !== color || piece.type === 'k' || piece.type === 'p') return;
    const won = gain(board, i, color === 'w' ? 'b' : 'w');
    if (won > 0) out.set(toSquare(i), { type: piece.type, gain: won });
  });
  return out;
}

// If they take the offered piece, can we take at least as much straight back?
function regained(board, square, color, value) {
  const them = color === 'w' ? 'b' : 'w';
  const t = toIndex(square);
  const taker = captures(board, them).filter((m) => m.to === t).sort((a, b) => VALUE[a.piece] - VALUE[b.piece])[0];
  if (!taker) return false;
  const next = board.slice();
  next[t] = next[taker.from];
  next[taker.from] = null;
  return captures(next, color).some((m) => m.to !== t && gain(next, m.to, color) >= value);
}

/** Does this move give up material? Returns {amount, piece, square} or null. */
export function sacrificeOf(move) {
  const now = hanging(parse(move.after), move.color);
  if (!now.size) return null;
  // Pieces that were already loose before this move do not count as a new offer.
  const before = hanging(parse(move.before), move.color);
  let best = null;
  for (const [square, h] of now) {
    if (square !== move.to && before.has(square)) continue;
    const taken = move.captured ? VALUE[move.captured] : 0;
    const amount = h.gain - taken;
    if (amount < 2 || (best && amount <= best.amount)) continue;
    if (regained(parse(move.after), square, move.color, h.gain)) continue; // a tactic, not an offer
    best = { amount, piece: h.type, square };
  }
  return best;
}

/** Opponent replies that look winning at a glance: candidate traps. */
export function temptingCaptures(fenAfter) {
  const board = parse(fenAfter);
  const color = fenAfter.split(' ')[1];
  return captures(board, color)
    .filter((m) => VALUE[m.captured] >= 3 && m.piece !== 'k')
    .filter((m) => VALUE[m.captured] >= VALUE[m.piece] || gain(board, m.to, color) > 0)
    .sort((a, b) => VALUE[b.captured] - VALUE[a.captured])
    .map((m) => m.uci);
}

/**
 * Is the move a trap? A tempting capture that Stockfish says is clearly bad for the opponent.
 * `reply` = analysis of the position after the move (scores from the opponent's side),
 * `probe(uci)` = searches one specific reply when it is not among those lines.
 */
export async function findTrap(move, reply, probe) {
  if (!reply.lines.length) return null;
  const best = winPct(reply.lines[0].cp);
  for (const uci of temptingCaptures(move.after).slice(0, 2)) {
    const line = reply.lines.find((l) => l.uci === uci) || (await probe(uci));
    if (line && best - winPct(line.cp) >= 20) return { uci, san: sanOf(move.after, uci) };
  }
  return null;
}

/** Evaluation of a finished or analysed position, from White's point of view. */
export function whiteEval(fen, analysis) {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return { cp: chess.turn() === 'w' ? -100000 : 100000, mate: 0 };
  if (chess.isGameOver() || !analysis?.lines.length) return { cp: 0, mate: null };
  const sign = chess.turn() === 'w' ? 1 : -1;
  const top = analysis.lines[0];
  return { cp: sign * top.cp, mate: top.mate === null ? null : sign * top.mate };
}

/**
 * Classify one move.
 * @param move     chess.js verbose move
 * @param before   analysis of move.before (MultiPV)
 * @param after    analysis of move.after
 * @param context  {previous: class of the opponent's last move, previousLoss, lastMove, trap, inBook}
 */
export function classify(move, before, after, context = {}) {
  const top = before.lines[0];
  const played = before.lines.find((l) => l.uci === move.lan);
  const bestWin = top ? winPct(top.cp) : 50;
  const isBest = !top || top.uci === move.lan;

  const result = new Chess(move.after);
  let playedWin;
  if (result.isCheckmate()) playedWin = 100;
  else if (result.isGameOver()) playedWin = 50;
  else if (played) playedWin = winPct(played.cp);
  else if (after.lines.length) playedWin = 100 - winPct(after.lines[0].cp);
  else playedWin = bestWin;

  const loss = isBest || result.isCheckmate() ? 0 : Math.max(0, bestWin - playedWin);
  const info = {
    loss,
    winBefore: bestWin,
    winAfter: playedWin,
    bestUci: top?.uci ?? null,
    bestSan: top ? sanOf(move.before, top.uci) : null,
    opening: null,
    sacrifice: null,
    trap: context.trap ?? null,
    missedMate: false,
  };
  const done = (cls) => ({ cls, ...info });

  const opening = bookName(move.after);
  if (opening && context.inBook !== false && loss < 10) {
    info.opening = opening;
    return done('book');
  }

  const forced = new Chess(move.before).moves().length === 1;
  const near = isBest || loss <= 2;
  info.sacrifice = sacrificeOf(move);

  // Brilliant: a sound piece sacrifice, not in a bad position afterwards,
  // and not already completely winning without it.
  const other = before.lines.find((l) => l.uci !== move.lan);
  const otherWin = other ? winPct(other.cp) : 0;
  if (near && !forced && info.sacrifice && !move.promotion && !result.isCheckmate()
      && playedWin >= 45 && otherWin < 90) {
    return done(context.clumsy ? 'genius' : 'brilliant');
  }

  if (top?.mate > 0 && !result.isCheckmate()) {
    const stillMating = (played?.mate > 0) || (after.lines[0]?.mate < 0);
    info.missedMate = !stillMating;
  }

  // Great: critical to the outcome. It alone keeps a winning (or equal) position, or it is the
  // only good move. Obvious recaptures and free pieces do not count.
  const zone = (w) => (w >= 70 ? 2 : w >= 30 ? 1 : 0);
  const recapture = move.captured && context.lastMove?.captured && context.lastMove.to === move.to;
  const freePiece = move.captured && VALUE[move.captured] > VALUE[move.piece];
  const gap = playedWin - otherWin;
  const critical = other && ((zone(playedWin) > zone(otherWin) && gap >= 12) || gap >= 20);
  if (isBest && !forced && !recapture && !freePiece && !result.isCheckmate() && critical && playedWin >= 30) {
    return done(context.clumsy ? 'genius' : 'great');
  }

  // Miss: the opponent handed over a winning chance and it slipped away.
  const opponentErred = ['mistake', 'blunder', 'megablunder', 'miss'].includes(context.previous) || context.previousLoss >= 10;
  const chanceLost = (opponentErred && bestWin >= 65 && playedWin < 65 && playedWin >= 30) || (info.missedMate && playedWin < 90);
  if (loss >= 10 && chanceLost) return done('miss');

  // Mega blunder: throwing away most of the game in one go, or walking into mate in one.
  const walkedIntoMate = after.lines[0]?.mate === 1 && bestWin > 15;
  if (loss > 20 && (loss >= 45 || walkedIntoMate || info.sacrifice?.piece === 'q')) return done('megablunder');
  if (loss > 20) return done('blunder');
  if (loss > 10) return done('mistake');
  if (loss > 5) return done('inaccuracy');
  if (info.trap && !forced && loss <= 5) return done('tricky');
  if (isBest || loss <= 0.3) return done('best');
  if (loss <= 2) return done('excellent');
  return done('good');
}

const moveAccuracy = (loss) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));

/** Accuracy per side: blend of the plain and harmonic means, so blunders weigh more. */
export function accuracy(plies) {
  const out = {};
  for (const color of ['w', 'b']) {
    const scores = plies.filter((p) => p.color === color && p.cls)
      .map((p) => (p.cls === 'book' ? 100 : moveAccuracy(p.loss)));
    if (!scores.length) { out[color] = null; continue; }
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const harmonic = scores.length / scores.reduce((a, b) => a + 1 / Math.max(b, 10), 0);
    out[color] = (mean + harmonic) / 2;
  }
  return out;
}

export function countClasses(plies) {
  const counts = Object.fromEntries(CLASSES.map((c) => [c.id, { w: 0, b: 0 }]));
  for (const p of plies) if (p.cls) counts[p.cls][p.color] += 1;
  return counts;
}

export function material(fen) {
  const total = { w: 0, b: 0 };
  for (const ch of fen.split(' ')[0]) {
    const t = ch.toLowerCase();
    if (VALUE[t] && t !== 'k') total[ch === t ? 'b' : 'w'] += VALUE[t];
  }
  return total;
}
