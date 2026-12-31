// Complete chess rules: castling, en passant, promotion, check, mate and draws.
// Square 0 = a1, 63 = h8. Uppercase = white.

const KNIGHT = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
const KING = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
const DIAG = [[1,1],[1,-1],[-1,1],[-1,-1]];
const ORTHO = [[1,0],[-1,0],[0,1],[0,-1]];

export const colorOf = (p) => (p ? (p === p.toUpperCase() ? 'w' : 'b') : null);
export const squareName = (s) => 'abcdefgh'[s & 7] + ((s >> 3) + 1);
export const PIECE_NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export function fromFEN(fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1') {
  const [rows, turn, castle, ep, half, full] = fen.split(' ');
  const b = new Array(64).fill('');
  rows.split('/').forEach((row, i) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch);
      else b[(7 - i) * 8 + f++] = ch;
    }
  });
  const s = {
    b, turn: turn || 'w', castle: castle && castle !== '-' ? castle : '',
    ep: ep && ep !== '-' ? 'abcdefgh'.indexOf(ep[0]) + (Number(ep[1]) - 1) * 8 : -1,
    half: Number(half || 0), full: Number(full || 1), keys: [],
  };
  s.keys.push(key(s));
  return s;
}

export function key(s) {
  return `${s.b.map((p) => p || '.').join('')}${s.turn}${s.castle}${s.ep}`;
}

export function toFEN(s) {
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = '', gap = 0;
    for (let f = 0; f < 8; f++) {
      const p = s.b[r * 8 + f];
      if (!p) gap++;
      else { row += (gap || '') + p; gap = 0; }
    }
    rows.push(row + (gap || ''));
  }
  return `${rows.join('/')} ${s.turn} ${s.castle || '-'} ${s.ep < 0 ? '-' : squareName(s.ep)} ${s.half} ${s.full}`;
}

export function attacked(b, sq, by) {
  const f = sq & 7, r = sq >> 3, white = by === 'w';
  const at = (ff, rr) => (ff >= 0 && ff < 8 && rr >= 0 && rr < 8 ? b[rr * 8 + ff] : null);
  const is = (p, t) => p === (white ? t.toUpperCase() : t);
  const pr = white ? r - 1 : r + 1;
  if (is(at(f - 1, pr), 'p') || is(at(f + 1, pr), 'p')) return true;
  for (const [df, dr] of KNIGHT) if (is(at(f + df, r + dr), 'n')) return true;
  for (const [df, dr] of KING) if (is(at(f + df, r + dr), 'k')) return true;
  for (const [dirs, t] of [[DIAG, 'b'], [ORTHO, 'r']]) {
    for (const [df, dr] of dirs) {
      let x = f + df, y = r + dr;
      while (x >= 0 && x < 8 && y >= 0 && y < 8) {
        const p = b[y * 8 + x];
        if (p) { if (is(p, t) || is(p, 'q')) return true; break; }
        x += df; y += dr;
      }
    }
  }
  return false;
}

export const inCheck = (s, color = s.turn) => {
  const k = s.b.indexOf(color === 'w' ? 'K' : 'k');
  return k >= 0 && attacked(s.b, k, color === 'w' ? 'b' : 'w');
};

function pseudo(s) {
  const out = [], { b, turn } = s, white = turn === 'w';
  const add = (from, to, extra = {}) => out.push({ from, to, piece: b[from], captured: b[to], ...extra });
  for (let from = 0; from < 64; from++) {
    const p = b[from];
    if (!p || colorOf(p) !== turn) continue;
    const t = p.toLowerCase(), f = from & 7, r = from >> 3;
    const step = (dirs, slide) => {
      for (const [df, dr] of dirs) {
        let x = f + df, y = r + dr;
        while (x >= 0 && x < 8 && y >= 0 && y < 8) {
          const to = y * 8 + x;
          if (colorOf(b[to]) === turn) break;
          add(from, to);
          if (b[to] || !slide) break;
          x += df; y += dr;
        }
      }
    };
    if (t === 'n') step(KNIGHT, false);
    else if (t === 'b') step(DIAG, true);
    else if (t === 'r') step(ORTHO, true);
    else if (t === 'q') { step(DIAG, true); step(ORTHO, true); }
    else if (t === 'k') {
      step(KING, false);
      const home = white ? 4 : 60, enemy = white ? 'b' : 'w', rook = white ? 'R' : 'r';
      if (from === home && !attacked(b, home, enemy)) {
        if (s.castle.includes(white ? 'K' : 'k') && b[home + 3] === rook && !b[home + 1] && !b[home + 2] && !attacked(b, home + 1, enemy)) add(from, home + 2, { flag: 'castle' });
        if (s.castle.includes(white ? 'Q' : 'q') && b[home - 4] === rook && !b[home - 1] && !b[home - 2] && !b[home - 3] && !attacked(b, home - 1, enemy)) add(from, home - 2, { flag: 'castle' });
      }
    } else {
      const dir = white ? 8 : -8, start = white ? 1 : 6, last = white ? 7 : 0;
      const pawn = (to, extra = {}) => {
        if (to >> 3 === last) for (const q of ['q', 'r', 'b', 'n']) add(from, to, { ...extra, promo: white ? q.toUpperCase() : q });
        else add(from, to, extra);
      };
      if (!b[from + dir]) {
        pawn(from + dir);
        if (r === start && !b[from + 2 * dir]) add(from, from + 2 * dir, { flag: 'double' });
      }
      for (const df of [-1, 1]) {
        if (f + df < 0 || f + df > 7) continue;
        const to = from + dir + df;
        if (b[to] && colorOf(b[to]) !== turn) pawn(to);
        else if (to === s.ep) add(from, to, { flag: 'ep', captured: white ? 'p' : 'P' });
      }
    }
  }
  return out;
}

const LOSES = { 0: 'Q', 4: 'KQ', 7: 'K', 56: 'q', 60: 'kq', 63: 'k' };

/** Play a move in place; returns what is needed to undo it. */
export function make(s, m) {
  const undo = { castle: s.castle, ep: s.ep, half: s.half, full: s.full, target: s.b[m.to] };
  const { b } = s;
  b[m.to] = m.promo || m.piece;
  b[m.from] = '';
  if (m.flag === 'ep') b[m.to + (s.turn === 'w' ? -8 : 8)] = '';
  if (m.flag === 'castle') {
    const [rf, rt] = m.to > m.from ? [m.from + 3, m.from + 1] : [m.from - 4, m.from - 1];
    b[rt] = b[rf]; b[rf] = '';
  }
  for (const sq of [m.from, m.to]) if (LOSES[sq]) for (const c of LOSES[sq]) s.castle = s.castle.replace(c, '');
  s.ep = m.flag === 'double' ? (m.from + m.to) / 2 : -1;
  s.half = m.piece.toLowerCase() === 'p' || m.captured ? 0 : s.half + 1;
  if (s.turn === 'b') s.full++;
  s.turn = s.turn === 'w' ? 'b' : 'w';
  return undo;
}

export function unmake(s, m, u) {
  const { b } = s;
  s.turn = s.turn === 'w' ? 'b' : 'w';
  b[m.from] = m.piece;
  b[m.to] = u.target;
  if (m.flag === 'ep') b[m.to + (s.turn === 'w' ? -8 : 8)] = m.captured;
  if (m.flag === 'castle') {
    const [rf, rt] = m.to > m.from ? [m.from + 3, m.from + 1] : [m.from - 4, m.from - 1];
    b[rf] = b[rt]; b[rt] = '';
  }
  s.castle = u.castle; s.ep = u.ep; s.half = u.half; s.full = u.full;
}

export function legalMoves(s) {
  const me = s.turn;
  return pseudo(s).filter((m) => {
    const u = make(s, m);
    const ok = !inCheck(s, me);
    unmake(s, m, u);
    return ok;
  });
}

/** Play a real game move and remember the position for repetition. */
export function play(s, m) {
  make(s, m);
  s.keys.push(key(s));
}

export function status(s) {
  if (!legalMoves(s).length) return inCheck(s) ? { over: true, result: 'checkmate', winner: s.turn === 'w' ? 'b' : 'w' } : { over: true, result: 'stalemate' };
  if (s.half >= 100) return { over: true, result: 'fifty-move rule' };
  const now = s.keys[s.keys.length - 1];
  if (s.keys.filter((k) => k === now).length >= 3) return { over: true, result: 'threefold repetition' };
  const others = s.b.map((p, i) => ({ p: p.toLowerCase(), i })).filter((x) => x.p && x.p !== 'k');
  const minorOnly = others.length <= 1 && others.every((x) => x.p === 'b' || x.p === 'n');
  const sameBishops = others.length && others.every((x) => x.p === 'b' && ((x.i >> 3) + x.i) % 2 === ((others[0].i >> 3) + others[0].i) % 2);
  if (minorOnly || sameBishops) return { over: true, result: 'not enough pieces left to win' };
  return { over: false, check: inCheck(s) };
}

/** Standard algebraic notation, computed before the move is played. */
export function san(s, m) {
  let out;
  const t = m.piece.toLowerCase();
  if (m.flag === 'castle') out = m.to > m.from ? 'O-O' : 'O-O-O';
  else {
    out = t === 'p' ? (m.captured ? 'abcdefgh'[m.from & 7] : '') : t.toUpperCase();
    if (t !== 'p') {
      const twins = legalMoves(s).filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from);
      if (twins.length) {
        if (!twins.some((o) => (o.from & 7) === (m.from & 7))) out += 'abcdefgh'[m.from & 7];
        else if (!twins.some((o) => o.from >> 3 === m.from >> 3)) out += (m.from >> 3) + 1;
        else out += squareName(m.from);
      }
    }
    out += (m.captured ? 'x' : '') + squareName(m.to) + (m.promo ? `=${m.promo.toUpperCase()}` : '');
  }
  const u = make(s, m);
  if (inCheck(s)) out += legalMoves(s).length ? '+' : '#';
  unmake(s, m, u);
  return out;
}

export function perft(s, depth) {
  if (depth === 0) return 1;
  let n = 0;
  for (const m of legalMoves(s)) {
    const u = make(s, m);
    n += perft(s, depth - 1);
    unmake(s, m, u);
  }
  return n;
}
