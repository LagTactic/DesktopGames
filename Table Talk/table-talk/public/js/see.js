// Fast attacker and static-exchange calculation on a plain 64-square array.
// chess.js stays the authority on rules; this only answers "who wins material here?" quickly.
export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const ALL = [...DIAG, ...ORTHO];

export const toIndex = (sq) => sq.charCodeAt(0) - 97 + (Number(sq[1]) - 1) * 8;
export const toSquare = (i) => String.fromCharCode(97 + (i % 8)) + (Math.floor(i / 8) + 1);

/** board[i] is null or {type, color}; index 0 = a1. */
export function parse(fen) {
  const board = new Array(64).fill(null);
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') f += Number(ch);
      else {
        const type = ch.toLowerCase();
        board[(7 - r) * 8 + f] = { type, color: ch === type ? 'b' : 'w' };
        f++;
      }
    }
  });
  return board;
}

/** Squares of `color` pieces that attack square `t` (ignoring pins). */
export function attackers(board, t, color) {
  const out = [];
  const tf = t % 8;
  const tr = t >> 3;
  const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);
  const is = (i, ...types) => i >= 0 && board[i]?.color === color && types.includes(board[i].type);
  const pawnRank = tr + (color === 'w' ? -1 : 1);
  for (const df of [-1, 1]) if (is(at(tf + df, pawnRank), 'p')) out.push(at(tf + df, pawnRank));
  for (const [df, dr] of KNIGHT) if (is(at(tf + df, tr + dr), 'n')) out.push(at(tf + df, tr + dr));
  for (const [df, dr] of ALL) if (is(at(tf + df, tr + dr), 'k')) out.push(at(tf + df, tr + dr));
  for (const [dirs, slider] of [[DIAG, 'b'], [ORTHO, 'r']]) {
    for (const [df, dr] of dirs) {
      let f = tf + df;
      let r = tr + dr;
      while (at(f, r) >= 0) {
        const i = at(f, r);
        if (board[i]) {
          if (is(i, slider, 'q')) out.push(i);
          break;
        }
        f += df; r += dr;
      }
    }
  }
  return out;
}

const other = (c) => (c === 'w' ? 'b' : 'w');

/** Would capturing from `s` on `t` leave the capturer's own king safe? */
function legalCapture(board, s, t) {
  const color = board[s].color;
  const next = board.slice();
  next[t] = next[s];
  next[s] = null;
  const king = next.findIndex((p) => p?.type === 'k' && p.color === color);
  return king < 0 || attackers(next, king, other(color)).length === 0;
}

/** Material `color` can win by starting a capture sequence on `t`. */
export function gain(board, t, color) {
  const target = board[t];
  if (!target || target.color === color) return 0;
  const from = attackers(board, t, color)
    .sort((a, b) => VALUE[board[a].type] - VALUE[board[b].type])
    .find((s) => legalCapture(board, s, t));
  if (from === undefined) return 0;
  const next = board.slice();
  const promotes = board[from].type === 'p' && (t >> 3 === 0 || t >> 3 === 7);
  next[t] = promotes ? { type: 'q', color } : board[from];
  next[from] = null;
  return Math.max(0, VALUE[target.type] + (promotes ? 8 : 0) - gain(next, t, other(color)));
}

/** All legal captures for `color` (en passant aside). */
export function captures(board, color) {
  const out = [];
  board.forEach((p, t) => {
    if (!p || p.color === color || p.type === 'k') return;
    for (const s of attackers(board, t, color)) {
      if (!legalCapture(board, s, t)) continue;
      const promotes = board[s].type === 'p' && (t >> 3 === 0 || t >> 3 === 7);
      out.push({ from: s, to: t, piece: board[s].type, captured: p.type, uci: toSquare(s) + toSquare(t) + (promotes ? 'q' : '') });
    }
  });
  return out;
}
