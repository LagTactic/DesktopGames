// Match controller: rules (chess.js), turns, engine analysis and classification.
// It knows nothing about the DOM; the UI listens to its events.
import { Chess } from '../vendor/chess.js';
import { classify, findTrap, whiteEval, accuracy, CLASS } from './analysis.js';
import { pickMove, PERSONALITIES } from './personalities.js';
import { candidates } from './choose.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MULTIPV = 8;

export class Game extends EventTarget {
  /**
   * @param config {players:{w,b}, depth, thinkMs, moveDelay, modelPicks, pickTimeout, waitForTalk}
   */
  constructor(engine, director, config) {
    super();
    Object.assign(this, { engine, director, config });
    this.chess = new Chess();
    this.plies = [];
    this.lines = [];
    this.cache = new Map();
    this.pending = Promise.resolve();
    this.paused = false;
    this.over = null;
    this.token = 0;
    this.running = false;
    this.disposed = false;
    this.startFen = this.chess.fen();
    this.startEval = { cp: 30, mate: null };
  }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get turn() { return this.chess.turn(); }
  get isAiTurn() { return this.config.players[this.turn].kind === 'ai'; }
  get watching() { return this.config.players.w.kind === 'ai' && this.config.players.b.kind === 'ai'; }

  analyse(fen) {
    if (!this.cache.has(fen)) {
      const chess = new Chess(fen);
      const job = chess.isGameOver()
        ? Promise.resolve({ fen, depth: 0, lines: [] })
        : this.engine.search(fen, { depth: this.config.depth, movetime: this.config.thinkMs, multipv: MULTIPV });
      this.cache.set(fen, job);
      job.catch(() => this.cache.delete(fen));
    }
    return this.cache.get(fen);
  }

  async start() {
    this.analyse(this.startFen).then((a) => {
      this.startEval = whiteEval(this.startFen, a);
      this.emit('analysis');
    }).catch((err) => this.fail(err));
    this.run();
  }

  fail(err) {
    this.paused = true;
    this.emit('failure', err.message);
    this.emit('state');
  }

  /** Plays AI turns until it is a human's turn, the game ends, or it is paused. */
  async run() {
    if (this.running) return;
    this.running = true;
    try {
      while (!this.disposed && !this.paused && !this.over && this.isAiTurn) await this.aiTurn();
    } catch (err) {
      this.fail(err);
    } finally {
      this.running = false;
      this.emit('thinking', null);
    }
    // A change made while we were waiting (undo, resume) may need another turn.
    if (!this.disposed && !this.paused && !this.over && this.isAiTurn) queueMicrotask(() => this.run());
  }

  async aiTurn() {
    const token = this.token;
    const stale = () => token !== this.token || this.paused || this.disposed || this.over;
    const color = this.turn;
    const player = this.config.players[color];
    const fen = this.chess.fen();
    const began = performance.now();
    await this.pending;
    // Let the remarks about the last move finish before anyone moves again.
    if (this.config.waitForTalk) await this.director.settle();
    if (stale()) return;
    this.emit('thinking', color);

    const truth = await this.analyse(fen);
    if (stale()) return;
    if (!truth.lines.length) throw new Error('Stockfish returned no move for this position');

    const ranked = await candidates(this.engine, new Chess(fen), player, truth,
      { depth: this.config.depth, movetime: this.config.thinkMs, plyCount: this.plies.length, lastMove: this.plies.at(-1) });
    if (stale()) return;

    let announcement = null;
    let preferred = null;
    if (this.config.modelPicks && ranked.length > 1 && this.plies.length >= 2) {
      // Only moves close to the favourite are offered, so the model cannot drag play far off course.
      const offer = ranked.filter((c) => ranked[0].utility - c.utility <= 8).slice(0, 4);
      if (offer.length > 1) {
        preferred = await this.director.preference(color, offer, whiteEval(fen, truth), this.config.pickTimeout);
        if (stale()) return;
      }
    }
    const uci = pickMove(ranked, player.personality, player.strength, preferred?.uci).uci;
    if (preferred?.uci === uci) announcement = preferred;

    const wait = this.config.moveDelay - (performance.now() - began);
    if (wait > 0) await sleep(wait);
    if (stale()) return;
    if (announcement) this.director.announce(color, announcement.say, this.plies.length, announcement.prompt);
    if (this.config.waitForTalk) await this.director.settle();
    if (stale()) return;
    this.commit({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }

  /** A move made by the human. Returns false if it is not legal or not their turn. */
  humanMove(move) {
    if (this.over || this.isAiTurn) return false;
    if (this.paused) this.paused = false;
    try {
      this.commit(move);
    } catch {
      return false;
    }
    this.run();
    return true;
  }

  /** The only place a move is made. chess.js throws on anything illegal. */
  commit(input) {
    const move = this.chess.move(input);
    const ply = {
      color: move.color, piece: move.piece, from: move.from, to: move.to, san: move.san, lan: move.lan,
      captured: move.captured ?? null, promotion: move.promotion ?? null, flags: move.flags,
      before: move.before, after: move.after, cls: null, loss: 0,
    };
    this.plies.push(ply);
    const index = this.plies.length - 1;
    this.emit('move', { ply, index });
    this.pending = this.pending.then(() => this.judge(move, ply, index)).catch((err) => { this.fail(err); return false; });
    this.checkEnd();
  }

  async judge(move, ply, index) {
    if (this.disposed || this.plies[index] !== ply) return false;
    let before = await this.analyse(move.before);
    if (before.lines.length && !before.lines.some((l) => l.uci === move.lan)) {
      // Score the played move from the same position as the best one, so they compare fairly.
      const own = await this.engine.search(move.before,
        { depth: this.config.depth, movetime: this.config.thinkMs, searchmoves: [move.lan] });
      before = { ...before, lines: [...before.lines, ...own.lines] };
    }
    const after = await this.analyse(move.after);
    if (this.disposed || this.plies[index] !== ply) return false;
    const previous = this.plies[index - 1];
    const trap = after.lines.length
      ? await findTrap(move, after, async (uci) => (await this.engine.search(move.after,
        { depth: this.config.depth, movetime: Math.min(1000, this.config.thinkMs), searchmoves: [uci] })).lines[0])
      : null;
    if (this.disposed || this.plies[index] !== ply) return false;
    const result = classify(move, before, after, {
      previous: previous?.cls,
      previousLoss: previous?.loss,
      lastMove: previous,
      trap,
      inBook: index === 0 || previous?.cls === 'book',
      // A great find by someone who is not supposed to find it: a weak bot, or right after their own slip.
      clumsy: ['inaccuracy', 'mistake', 'miss', 'blunder', 'megablunder'].includes(this.plies[index - 2]?.cls)
        || (this.config.players[move.color].kind === 'ai' && this.config.players[move.color].strength <= 5),
    });
    Object.assign(ply, result, { eval: whiteEval(move.after, after), ...engineLines(before, after) });
    this.emit('classified', { ply, index });
    const big = this.director.react(ply, index, ply.eval);
    if (this.over && index === this.plies.length - 1) this.emit('gameover', this.over);
    return big;
  }

  checkEnd() {
    const c = this.chess;
    if (!c.isGameOver()) return;
    if (c.isCheckmate()) {
      const winner = c.turn() === 'w' ? 'b' : 'w';
      this.over = { result: winner === 'w' ? '1-0' : '0-1', winner, reason: 'Checkmate' };
    } else {
      const reason = c.isStalemate() ? 'Stalemate' : c.isInsufficientMaterial() ? 'Insufficient material'
        : c.isThreefoldRepetition() ? 'Threefold repetition' : 'Fifty-move rule';
      this.over = { result: '1/2-1/2', winner: null, reason };
    }
    this.emit('state');
  }

  resign(color) {
    if (this.over) return;
    const winner = color === 'w' ? 'b' : 'w';
    this.over = { result: winner === 'w' ? '1-0' : '0-1', winner, reason: 'Resignation' };
    this.token++;
    this.emit('state');
    this.pending.then(() => this.emit('gameover', this.over));
  }

  setPaused(paused) {
    this.paused = paused;
    if (paused) this.token++;
    this.emit('state');
    if (!paused) this.run();
  }

  /** Takes back the last move (in games with a human, back to the human's turn). */
  undo() {
    if (!this.plies.length) return;
    this.token++;
    this.over = null;
    do {
      this.chess.undo();
      this.plies.pop();
    } while (this.plies.length && !this.watching && this.isAiTurn);
    this.director.rewind(this.plies.length);
    this.lines = this.lines.filter((l) => l.ply < this.plies.length);
    if (this.watching) this.paused = true;
    this.emit('rewound');
    this.emit('state');
    this.run();
  }

  record() {
    return {
      id: this.id ??= `g${Date.now()}`,
      date: new Date().toISOString(),
      players: this.config.players,
      plies: this.plies,
      lines: this.lines,
      startEval: this.startEval,
      result: this.over?.result ?? '*',
      reason: this.over?.reason ?? 'Unfinished',
    };
  }

  dispose() {
    this.disposed = true;
    this.token++;
    this.director.dispose();
    this.engine.stop();
  }
}

/** The parts of Stockfish's output a coach needs: the best continuation and their best reply. */
export const engineLines = (before, after) => ({
  bestLine: before.lines[0]?.pv.slice(0, 6) ?? [],
  bestMate: before.lines[0]?.mate ?? null,
  replyLine: after.lines[0]?.pv.slice(0, 6) ?? [],
  replyMate: after.lines[0]?.mate ?? null,
});

export const playerName = (p) => (p.kind === 'human' ? 'You' : PERSONALITIES[p.personality].name);

export function toPgn(game) {
  const tag = (k, v) => `[${k} "${String(v).replace(/[\\"]/g, '\\$&')}"]`;
  const name = (p) => (p.kind === 'human' ? 'Human' : `${PERSONALITIES[p.personality].name} (Stockfish + ${p.model})`);
  const acc = accuracy(game.plies);
  const head = [
    tag('Event', 'Table Talk match'), tag('Site', 'Local'), tag('Date', game.date.slice(0, 10).replaceAll('-', '.')),
    tag('Round', '-'), tag('White', name(game.players.w)), tag('Black', name(game.players.b)), tag('Result', game.result),
    ...(acc.w != null ? [tag('WhiteAccuracy', acc.w.toFixed(1))] : []),
    ...(acc.b != null ? [tag('BlackAccuracy', acc.b.toFixed(1))] : []),
  ];
  const tokens = game.plies.map((p, i) => {
    let s = p.color === 'w' ? `${i / 2 + 1}. ` : '';
    if (p.color === 'b' && i > 0) s = `${Math.floor(i / 2) + 1}... `;
    s += p.san;
    if (p.cls && CLASS[p.cls].nag) s += ` ${CLASS[p.cls].nag}`;
    if (p.cls) s += ` {${CLASS[p.cls].label}}`;
    return s;
  });
  tokens.push(game.result);
  const body = tokens.join(' ').replace(/(.{1,80})(\s+|$)/g, '$1\n');
  return `${head.join('\n')}\n\n${body}`;
}
