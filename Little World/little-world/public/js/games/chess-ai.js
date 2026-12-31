// His chess brain: alpha-beta search with a quiet-position check. It chooses
// real moves; the language model only talks about them.
import { legalMoves, make, unmake, inCheck, key } from './chess-rules.js';

const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
// piece-square tables from white's side, rank 8 first
const PST = {
  p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
};
const KING_END = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];

export function evaluate(s) {
  let score = 0, heavy = 0;
  for (const p of s.b) if (p && !'pPkK'.includes(p)) heavy += VALUE[p.toLowerCase()];
  for (let i = 0; i < 64; i++) {
    const p = s.b[i];
    if (!p) continue;
    const t = p.toLowerCase(), white = p !== t;
    const idx = white ? (7 - (i >> 3)) * 8 + (i & 7) : i;
    const table = t === 'k' && heavy < 2600 ? KING_END : PST[t];
    score += (white ? 1 : -1) * (VALUE[t] + table[idx]);
  }
  return s.turn === 'w' ? score : -score;
}

const order = (m) => (m.captured ? 10 * VALUE[m.captured.toLowerCase()] - VALUE[m.piece.toLowerCase()] : 0) + (m.promo ? 800 : 0);

class Stop extends Error {}

function search(s, depth, alpha, beta, ply, ctx) {
  if ((++ctx.nodes & 1023) === 0 && Date.now() > ctx.deadline) throw new Stop();
  if (ply && ctx.seen.has(key(s))) return 0;
  const check = inCheck(s);
  if (check && ply < 8) depth++;
  if (depth <= 0) return quiet(s, alpha, beta, ctx);
  const moves = legalMoves(s).sort((a, b) => order(b) - order(a));
  if (!moves.length) return check ? -100000 + ply : 0;
  if (s.half >= 100) return 0;
  for (const m of moves) {
    const u = make(s, m);
    let score;
    try { score = -search(s, depth - 1, -beta, -alpha, ply + 1, ctx); } finally { unmake(s, m, u); }
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function quiet(s, alpha, beta, ctx) {
  const stand = evaluate(s);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  for (const m of legalMoves(s).filter((x) => x.captured || x.promo).sort((a, b) => order(b) - order(a))) {
    const u = make(s, m);
    const score = -quiet(s, -beta, -alpha, ctx);
    unmake(s, m, u);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

export const LEVELS = {
  gentle: { depth: 2, ms: 900, margin: 70 },
  normal: { depth: 3, ms: 1800, margin: 25 },
  sharp: { depth: 5, ms: 3500, margin: 4 },
};

export function chooseMove(state, difficulty = 'gentle') {
  const level = LEVELS[difficulty] || LEVELS.gentle;
  const s = { ...state, b: state.b.slice() };
  const ctx = { nodes: 0, deadline: Date.now() + level.ms, seen: new Set(state.keys.slice(0, -1)) };
  let scored = legalMoves(s).sort((a, b) => order(b) - order(a)).map((move) => ({ move, score: 0 }));
  if (!scored.length) return null;
  for (let depth = 1; depth <= level.depth; depth++) {
    const round = [];
    try {
      let best = -Infinity;
      for (const { move } of scored) {
        const u = make(s, move);
        let score;
        // window keeps scores within the margin exact, so he can choose between them
        try { score = -search(s, depth - 1, -Infinity, -(best - level.margin - 1), 1, ctx); } finally { unmake(s, move, u); }
        round.push({ move, score });
        best = Math.max(best, score);
      }
    } catch (e) {
      if (!(e instanceof Stop)) throw e;
      break;
    }
    scored = round.sort((a, b) => b.score - a.score);
  }
  const best = scored[0].score;
  // never pass up a mate; otherwise pick among the moves he thinks are about as good
  const pool = best > 90000 ? [scored[0]] : scored.filter((x) => x.score >= best - level.margin);
  const pick = pool[Math.floor(Math.random() ** 1.6 * pool.length)];
  return { move: pick.move, score: pick.score };
}

// runs as a worker in the browser
if (typeof self !== 'undefined' && typeof window === 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = (e) => self.postMessage({ id: e.data.id, result: chooseMove(e.data.state, e.data.difficulty) });
}
