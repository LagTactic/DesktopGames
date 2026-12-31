// The two boards in the world: drawing, clicking, taking turns, and getting him
// to walk over and sit down to a game properly.
import { iso, unIso, CHESS, TTT, SPOTS } from '../world.js';
import { pieceSprite } from '../art.js';
import * as chess from './chess-rules.js';
import { chooseMove } from './chess-ai.js';
import { chooseSquare, winner } from './tictactoe.js';

const other = (c) => (c === 'w' ? 'b' : 'w');
const colorName = (c) => (c === 'w' ? 'white (cream pieces)' : 'black (plum pieces)');
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export class Boards {
  constructor(actor, hooks) {
    this.actor = actor;
    this.hooks = hooks;             // { started, move, over, changed, promote, sound }
    this.difficulty = 'gentle';
    this.active = null;             // 'chess' | 'ttt' | null
    this.ready = false;
    this.chess = this.newChess('w');
    this.ttt = this.newTTT('X');
    this.sel = null;
    this.legal = [];
    this.anim = null;
    this.thinking = false;
    this.token = 0;
    this.tttDrop = [];
    try {
      this.worker = new Worker(new URL('./chess-ai.js', import.meta.url), { type: 'module' });
    } catch { this.worker = null; }
  }

  newChess(playerColor) { return { s: chess.fromFEN(), player: playerColor, last: null, over: null, moves: [], score: 0, used: false }; }
  newTTT(starter) { return { b: Array(9).fill(''), player: 'X', turn: starter, starter, over: null, used: false }; }

  // ---- geometry -------------------------------------------------------------
  chessCell(sq) {
    const f = sq & 7, r = sq >> 3;
    return this.chess.player === 'w' ? [f, 7 - r] : [7 - f, r];
  }
  cellToSquare(cu, cv) { return this.chess.player === 'w' ? (7 - cv) * 8 + cu : cv * 8 + (7 - cu); }
  squarePos(sq) { const [cu, cv] = this.chessCell(sq); return iso(CHESS.u + (cu + 0.5) * CHESS.size, CHESS.v + (cv + 0.5) * CHESS.size); }
  tttPos(i) { return iso(TTT.u + ((i % 3) + 0.5) * TTT.size, TTT.v + (Math.floor(i / 3) + 0.5) * TTT.size); }

  get yourTurn() {
    if (!this.ready || this.anim || this.thinking) return false;
    if (this.active === 'chess') return !this.chess.over && this.chess.s.turn === this.chess.player;
    if (this.active === 'ttt') return !this.ttt.over && this.ttt.turn === this.ttt.player;
    return false;
  }

  // ---- lifecycle ------------------------------------------------------------
  start(type, opts = {}) {
    const g = type === 'chess' ? this.chess : this.ttt;
    const wantsColor = type === 'chess' && opts.black && this.chess.player !== 'b';
    const fresh = opts.fresh || g.over || !g.used || wantsColor;
    if (fresh) {
      this.anim = null;
      if (type === 'chess') this.chess = this.newChess(opts.black ? 'b' : 'w');
      else this.ttt = this.newTTT(g.used ? (g.starter === 'X' ? 'O' : 'X') : 'X');
    } else if (this.active === type && this.ready) return;
    (type === 'chess' ? this.chess : this.ttt).used = true;
    this.active = type;
    this.ready = false;
    this.sel = null; this.legal = []; this.thinking = false;
    const token = ++this.token;
    const a = this.actor;
    const spot = type === 'chess' ? 'chessboard' : 'tictactoe';
    a.interrupt();
    a.mode = 'game';
    a.umbrellaWanted = null;
    a.goTo(spot, { speed: 2.4 }).call(() => {
      if (token !== this.token) return;
      this.ready = true;
      a.doing = `playing ${type === 'chess' ? 'chess' : 'tic-tac-toe'} with the player`;
      this.hooks.changed();
      this.hooks.started(`${this.describe()}. ${fresh ? 'A new game.' : 'You are picking up where you left off.'}`);
      this.maybeHisTurn();
    });
    this.hooks.changed();
  }

  /** Walk away but keep the position for later. */
  leave() {
    if (!this.active) return;
    this.token++;
    this.active = null; this.ready = false; this.sel = null; this.legal = []; this.thinking = false;
    this.finishAnim();
    this.actor.interrupt();
    this.actor.mode = 'free';
    this.hooks.changed();
  }

  end() {
    const type = this.active;
    if (!type) return;
    if (type === 'chess') this.chess.used = false; else this.ttt.used = false;
    this.leave();
    this.anim = null;
    if (type === 'chess') this.chess = this.newChess('w'); else this.ttt = this.newTTT('X');
  }

  // ---- his turn ---------------------------------------------------------------
  maybeHisTurn() {
    if (!this.ready || this.thinking || this.anim) return;
    if (this.active === 'chess' && !this.chess.over && this.chess.s.turn !== this.chess.player) this.hisChessMove();
    if (this.active === 'ttt' && !this.ttt.over && this.ttt.turn !== this.ttt.player) this.hisTTTMove();
  }

  think(state) {
    if (!this.worker) return Promise.resolve(chooseMove(state, this.difficulty));
    const id = this.token;
    return new Promise((resolve) => {
      this.worker.onmessage = (e) => { if (e.data.id === id) resolve(e.data.result); };
      this.worker.onerror = () => { this.worker = null; resolve(chooseMove(state, this.difficulty)); };
      this.worker.postMessage({ id, state, difficulty: this.difficulty });
    });
  }

  async hisChessMove() {
    this.thinking = true;
    const token = this.token, game = this.chess, a = this.actor;
    this.hooks.changed();
    a.interrupt();
    a.hold(30, 'stand', { eye: 'down', face: 'SW', doing: 'thinking about his chess move' });
    if (Math.random() < 0.4) a.setEmote('think', 1.4);
    const [result] = await Promise.all([this.think(game.s), new Promise((r) => setTimeout(r, 700 + Math.random() * 1300))]);
    if (token !== this.token || game !== this.chess || !result) return;
    const move = result.move;
    const [cu] = this.chessCell(move.to);
    const u = CHESS.u + (cu + 0.5) * CHESS.size;
    a.interrupt();
    a.walk(u, SPOTS.chessboard.v, { speed: 2.4, doing: 'moving a piece' });
    a.hold(0.45, 'reach', { face: 'SW', eye: 'down' });
    a.call(() => {
      if (token !== this.token) return;
      this.thinking = false;
      a.doing = 'playing chess with the player';
      this.applyChess(move, 'him', result.score);
    });
  }

  applyChess(move, who, score) {
    const game = this.chess, s = game.s;
    const notation = chess.san(s, move);
    const from = this.squarePos(move.from), to = this.squarePos(move.to);
    const captured = move.captured ? { piece: move.captured, sq: move.flag === 'ep' ? move.to + (s.turn === 'w' ? -8 : 8) : move.to } : null;
    let rook = null;
    if (move.flag === 'castle') {
      const [rf, rt] = move.to > move.from ? [move.from + 3, move.from + 1] : [move.from - 4, move.from - 1];
      rook = { sq: rt, from: this.squarePos(rf), to: this.squarePos(rt) };
    }
    chess.play(s, move);
    game.last = move;
    game.moves.push(notation);
    this.sel = null; this.legal = [];
    this.anim = { t: 0, dur: 0.55, from, to, sq: move.to, captured, rook, done: () => this.afterChess(move, who, notation, score) };
    this.hooks.changed();
  }

  afterChess(move, who, notation, score) {
    const game = this.chess;
    this.hooks.sound(move.captured ? 'capture' : 'place');
    const st = chess.status(game.s);
    const what = move.captured ? `${chess.PIECE_NAMES[move.piece.toLowerCase()]} took ${who === 'him' ? 'the player\'s' : 'your'} ${chess.PIECE_NAMES[move.captured.toLowerCase()]}` : `${chess.PIECE_NAMES[move.piece.toLowerCase()]} to ${chess.squareName(move.to)}`;
    if (st.over) {
      game.over = st.winner ? (st.winner === game.player ? 'you win' : 'he wins') : `draw: ${st.result}`;
      const outcome = st.winner ? (st.winner === game.player ? 'The player checkmated you.' : 'You checkmated the player.') : `It is a draw (${st.result}).`;
      this.actor.setEmote(st.winner === game.player ? 'surprised' : 'happy', 3);
      this.hooks.changed();
      this.hooks.over(`Chess. ${outcome} Final moves: ${game.moves.slice(-6).join(' ')}.`);
      return;
    }
    let swing = 0;
    if (who === 'him') { swing = score - game.score; game.score = score; }
    const notable = !!(move.captured || st.check || move.promo || move.flag === 'castle' || Math.abs(swing) > 150);
    const detail = `${who === 'him' ? 'You just played' : 'The player just played'} ${notation} (${what})${st.check ? ', giving check' : ''}${move.flag === 'castle' ? ', castling' : ''}.`
      + (swing > 150 ? ' The player just left something for you to take.' : swing < -150 ? ' You did not see that coming; your position got worse.' : '')
      + (game.moves.length <= 2 ? ' The game has just begun.' : '');
    this.hooks.move(detail, notable, who);
    this.hooks.changed();
    this.maybeHisTurn();
  }

  async hisTTTMove() {
    this.thinking = true;
    const token = this.token, game = this.ttt, a = this.actor;
    this.hooks.changed();
    a.interrupt();
    a.hold(20, 'stand', { eye: 'down', face: 'SW', doing: 'thinking about tic-tac-toe' });
    await new Promise((r) => setTimeout(r, 700 + Math.random() * 900));
    if (token !== this.token || game !== this.ttt) return;
    const i = chooseSquare(game.b, game.turn, this.difficulty);
    a.interrupt();
    a.walk(TTT.u + ((i % 3) + 0.5) * TTT.size, SPOTS.tictactoe.v, { speed: 2.2, doing: 'placing a pebble' });
    a.hold(0.4, 'reach', { face: 'SW', eye: 'down' });
    a.call(() => {
      if (token !== this.token) return;
      this.thinking = false;
      a.doing = 'playing tic-tac-toe with the player';
      this.placeTTT(i, 'him');
    });
  }

  placeTTT(i, who) {
    const g = this.ttt;
    g.b[i] = g.turn;
    g.turn = g.turn === 'X' ? 'O' : 'X';
    this.tttDrop[i] = 0.3;
    this.hooks.sound('place');
    const w = winner(g.b);
    if (w) {
      g.over = w.mark ? (w.mark === g.player ? 'you win' : 'he wins') : 'draw';
      g.line = w.line;
      this.actor.setEmote(w.mark && w.mark !== g.player ? 'happy' : w.mark ? 'surprised' : 'think', 2.5);
      this.hooks.changed();
      this.hooks.over(`Tic-tac-toe. ${w.mark ? (w.mark === g.player ? 'The player won.' : 'You won.') : 'It was a draw.'}`);
      return;
    }
    const where = ['top left', 'top middle', 'top right', 'middle left', 'centre', 'middle right', 'bottom left', 'bottom middle', 'bottom right'][i];
    this.hooks.move(`Tic-tac-toe: ${who === 'him' ? 'you put a pebble ring' : 'the player put crossed twigs'} in the ${where}.`, false, who);
    this.hooks.changed();
    this.maybeHisTurn();
  }

  // ---- clicking ---------------------------------------------------------------
  chessSquareAt(x, y) {
    const { u, v } = unIso(x, y);
    const cu = Math.floor((u - CHESS.u) / CHESS.size), cv = Math.floor((v - CHESS.v) / CHESS.size);
    return cu >= 0 && cv >= 0 && cu < 8 && cv < 8 ? this.cellToSquare(cu, cv) : -1;
  }

  /**
   * Which of your pieces is under the pointer. Tall pieces overlap the squares
   * behind them, so this measures distance to each piece's body rather than
   * taking whatever sprite is in front.
   */
  pieceAt(x, y) {
    let best = -1, score = Infinity;
    this.chess.s.b.forEach((p, sq) => {
      if (!p || chess.colorOf(p) !== this.chess.player) return;
      const q = this.squarePos(sq), h = pieceSprite(p.toLowerCase(), chess.colorOf(p)).height;
      const dy = Math.max(0, y - q.y, q.y - h * 0.72 - y);
      const d = Math.hypot(x - q.x, dy);
      // ties go to the piece whose middle is closest
      const rank = d + Math.hypot(x - q.x, y - (q.y - h * 0.35)) * 0.12;
      if (d <= 6 && rank < score) { best = sq; score = rank; }
    });
    return best;
  }

  /** The square a click at this point would act on. */
  aim(x, y) {
    const ground = this.chessSquareAt(x, y), piece = this.pieceAt(x, y);
    if (this.sel !== null && this.legal.some((m) => m.to === ground)) return ground;
    if (piece >= 0) return piece;
    return ground;
  }

  tttSquareAt(x, y) {
    const { u, v } = unIso(x, y);
    const a = Math.floor((u - TTT.u) / TTT.size), b = Math.floor((v - TTT.v) / TTT.size);
    return a >= 0 && b >= 0 && a < 3 && b < 3 ? b * 3 + a : -1;
  }

  /** Returns true if the click was part of a game. */
  click(x, y) {
    if (this.active === 'ttt') {
      const i = this.tttSquareAt(x, y);
      if (i < 0) return false;
      if (this.ttt.over) this.start('ttt', { fresh: true });
      else if (this.yourTurn && !this.ttt.b[i]) this.placeTTT(i, 'you');
      return true;
    }
    if (this.active !== 'chess') return false;
    const game = this.chess;
    const sq = this.aim(x, y);
    if (sq < 0) return false;
    if (!this.yourTurn) return true;
    const moves = this.legal.filter((m) => m.to === sq);
    if (this.sel !== null && moves.length) { this.commit(moves); return true; }
    if (chess.colorOf(game.s.b[sq]) !== game.player || sq === this.sel) { this.sel = null; this.legal = []; return true; }
    this.sel = sq;
    this.legal = chess.legalMoves(game.s).filter((m) => m.from === sq);
    this.hooks.sound('lift');
    return true;
  }

  async commit(moves) {
    let move = moves[0];
    if (move.promo) {
      const token = this.token;
      this.thinking = true;
      const choice = await this.hooks.promote();
      this.thinking = false;
      if (token !== this.token || !choice) return;
      move = moves.find((m) => m.promo.toLowerCase() === choice);
    }
    this.actor.face('SW');
    this.applyChess(move, 'you');
  }

  // ---- what the model is told ---------------------------------------------------
  describe() {
    if (this.active === 'chess') {
      const g = this.chess;
      let diff = 0;
      for (const p of g.s.b) if (p) diff += VAL[p.toLowerCase()] * (chess.colorOf(p) === g.player ? -1 : 1);
      const material = diff === 0 ? 'material is even' : diff > 0 ? `you are ahead by ${diff} points of material` : `you are behind by ${-diff} points of material`;
      const turn = g.over ? `game over (${g.over})` : g.s.turn === g.player ? "it is the player's turn" : 'it is your turn';
      return `Chess. You play ${colorName(other(g.player))}, the player ${colorName(g.player)}; ${turn}; ${material}. Recent moves: ${g.moves.slice(-8).join(' ') || 'none yet'}. Position (FEN): ${chess.toFEN(g.s)}`;
    }
    if (this.active === 'ttt') {
      const g = this.ttt;
      const rows = [0, 3, 6].map((r) => g.b.slice(r, r + 3).map((m) => m || '.').join('')).join('/');
      return `Tic-tac-toe. You are O (pebbles), the player is X (twigs); ${g.over ? `game over (${g.over})` : g.turn === 'X' ? "it is the player's turn" : 'it is your turn'}; board ${rows}`;
    }
    const paused = [this.chess.used && !this.chess.over && 'chess', this.ttt.used && !this.ttt.over && 'tic-tac-toe'].filter(Boolean);
    return paused.length ? `No game right now. Unfinished and waiting: ${paused.join(' and ')}.` : null;
  }

  // ---- drawing ------------------------------------------------------------------
  finishAnim() {
    const a = this.anim;
    this.anim = null;
    a?.done();
  }

  update(dt) {
    for (let i = 0; i < 9; i++) if (this.tttDrop[i] > 0) this.tttDrop[i] -= dt;
    if (this.anim && (this.anim.t += dt) >= this.anim.dur) this.finishAnim();
  }

  diamond(p, color, u, v, size, inset = 0) {
    const a = iso(u + inset, v + inset), c = iso(u + size - inset, v + size - inset);
    const mid = (a.y + c.y) / 2, h = (c.y - a.y) / 2;
    for (let y = Math.ceil(a.y); y < c.y; y++) {
      const w = (1 - Math.abs(y + 0.5 - mid) / h) * h * 2;
      p(color, a.x - w, y, w * 2, 1);
    }
  }

  drawMarks(p, hover, t) {
    const sq = (s, color, inset) => { const [cu, cv] = this.chessCell(s); this.diamond(p, color, CHESS.u + cu * CHESS.size, CHESS.v + cv * CHESS.size, CHESS.size, inset); };
    const g = this.chess;
    if (g.last) { sq(g.last.from, 'rgba(214,178,104,0.30)'); sq(g.last.to, 'rgba(214,178,104,0.42)'); }
    if (this.active === 'chess') {
      if (chess.inCheck(g.s)) { const k = g.s.b.indexOf(g.s.turn === 'w' ? 'K' : 'k'); if (k >= 0) sq(k, `rgba(178,74,70,${0.55 + 0.15 * Math.sin(t * 4)})`); }
      if (this.sel !== null) sq(this.sel, 'rgba(240,214,140,0.7)');
      for (const m of this.legal) sq(m.to, m.captured ? 'rgba(178,84,74,0.62)' : 'rgba(104,132,96,0.8)', m.captured ? 0.05 : 0.24);
      const h = hover && this.yourTurn ? this.aim(hover.x, hover.y) : -1;
      this.hover = h;
      if (h >= 0) sq(h, 'rgba(255,246,214,0.28)');
    }
    if (this.active === 'ttt' && hover && this.yourTurn) {
      const i = this.tttSquareAt(hover.x, hover.y);
      if (i >= 0 && !this.ttt.b[i]) this.diamond(p, 'rgba(255,240,200,0.18)', TTT.u + (i % 3) * TTT.size, TTT.v + Math.floor(i / 3) * TTT.size, TTT.size, 0.1);
    }
    // marks scratched or set into the dirt
    this.ttt.b.forEach((m, i) => {
      if (!m) return;
      const q = this.tttPos(i), lift = Math.max(0, this.tttDrop[i] || 0) * 30;
      const x = Math.round(q.x), y = Math.round(q.y - lift);
      const won = this.ttt.line?.includes(i);
      if (m === 'X') {
        p.line('rgba(30,22,18,0.4)', x - 7, y - 2, x + 7, y + 4, 2);
        p.line(won ? '#d5ac68' : '#b28a5e', x - 7, y - 4, x + 6, y + 3, 2);
        p.line(won ? '#e8c686' : '#c9a273', x - 6, y + 3, x + 7, y - 4, 2);
        p('#6f8a55', x + 6, y - 6, 2, 2);
      } else {
        [[-7, 0], [-4, -3], [1, -4], [5, -2], [6, 1], [2, 3], [-3, 3]].forEach(([dx, dy], k) => {
          p('rgba(30,22,18,0.4)', x + dx - 1, y + dy + 1, 4, 2);
          p(won ? '#e4dccb' : k % 2 ? '#a5a2a8' : '#c3c0c4', x + dx - 1, y + dy - 1, 3, 2);
        });
      }
    });
  }

  drawables() {
    const out = [];
    const a = this.anim;
    const hidden = new Set(a ? [a.sq, a.rook?.sq] : []);
    const piece = (p, x, y, alpha = 1, lift = 0) => {
      const img = pieceSprite(p.toLowerCase(), chess.colorOf(p));
      out.push({ y: y + 0.5, draw: (ctx) => {
        ctx.fillStyle = `rgba(10,8,14,${0.28 * alpha})`;
        ctx.fillRect(Math.round(x * 2) - 9, Math.round(y * 2) - 1, 20, 6);
        ctx.globalAlpha = alpha;
        ctx.drawImage(img, Math.round(x * 2) - 11, Math.round((y - lift) * 2) - img.height * 2 + 6, img.width * 2, img.height * 2);
        ctx.globalAlpha = 1;
      } });
    };
    this.chess.s.b.forEach((p, sq) => {
      if (!p || hidden.has(sq)) return;
      const q = this.squarePos(sq);
      const lift = this.active !== 'chess' ? 0 : sq === this.sel ? 3 : sq === this.hover && chess.colorOf(p) === this.chess.player && this.yourTurn ? 1 : 0;
      piece(p, q.x, q.y, 1, lift);
    });
    if (a) {
      const k = Math.min(1, a.t / a.dur), e = k * k * (3 - 2 * k);
      const slide = (from, to, sq, arc) => piece(this.chess.s.b[sq], from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e, 1, Math.sin(Math.PI * k) * arc);
      slide(a.from, a.to, a.sq, 11);
      if (a.rook) slide(a.rook.from, a.rook.to, a.rook.sq, 6);
      if (a.captured) { const q = this.squarePos(a.captured.sq); piece(a.captured.piece, q.x, q.y, 1 - e, e * 6); }
    }
    return out;
  }
}
