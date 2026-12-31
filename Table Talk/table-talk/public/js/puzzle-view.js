// Puzzles: a verified set, a three-minute rush, and positions from your own mistakes.
import { Chess } from '../vendor/chess.js';
import { Board } from './board.js';
import { PUZZLES } from './puzzle-data.js';
import { winPct } from './analysis.js';
import { loadHistory } from './storage.js';
import { face } from './faces.js';
import { boardTheme, applyBoardTheme } from './themes.js';

const RUSH_SECONDS = 180;
const NAMES = { mate1: 'Mate in 1', mate2: 'Mate in 2', tactic: 'Find the winning move', mine: 'Your mistake: do better' };
const BAD = ['mistake', 'miss', 'blunder', 'megablunder'];

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Positions from saved games where you (the human) went wrong. */
export const ownMistakes = (games) => games.flatMap((g) => (g.plies ?? [])
  .filter((p) => BAD.includes(p.cls) && p.bestUci && g.players?.[p.color]?.kind === 'human')
  .map((p) => ({ kind: 'mine', fen: p.before, line: [p.bestUci], played: p.san })));

export class PuzzleView {
  constructor(root, { settings, sounds, engine }) {
    Object.assign(this, { root, settings, sounds, engine });
    this.start('practice');
  }

  dispose() {
    this.disposed = true;
    this.token = {};
    clearInterval(this.clock);
  }

  start(mode) {
    clearInterval(this.clock);
    this.mode = mode;
    this.score = 0;
    this.strikes = 0;
    this.index = 0;
    this.over = false;
    const mine = ownMistakes(loadHistory());
    const easyFirst = ['mate1', 'tactic', 'mate2'].flatMap((k) => shuffle(PUZZLES.filter((p) => p.kind === k)));
    this.list = mode === 'mine' ? shuffle(mine) : mode === 'rush' ? easyFirst : shuffle(PUZZLES);
    this.render(mine.length);
    if (mode === 'rush') {
      this.ends = Date.now() + RUSH_SECONDS * 1000;
      this.clock = setInterval(() => this.tick(), 250);
    }
    this.load();
  }

  render(mineCount) {
    const tab = (id, label) => `<button data-puzzles="${id}" class="${this.mode === id ? 'on' : ''}">${label}</button>`;
    this.root.innerHTML = `<div class="page puzzle-page"><h1>Puzzles</h1>
      <div class="segmented" role="group" aria-label="Puzzle mode">${tab('practice', 'Practice')}${tab('rush', 'Rush: 3 minutes')}${tab('mine', `My mistakes (${mineCount})`)}</div>
      <div class="puzzle-layout"><div class="puzzle-board"></div>
        <aside class="card puzzle-side"><div class="host"><span class="avatar portrait" style="--c:#b98a2c">${face('coachPal')}</span><p class="said" role="status"></p></div>
          <h2 class="task"></h2><p class="turn"></p><p class="tally"></p>
          <div class="actions"></div></aside></div></div>`;
    this.root.querySelectorAll('[data-puzzles]').forEach((b) => { b.onclick = () => this.start(b.dataset.puzzles); });
    applyBoardTheme(this.root.querySelector('.puzzle-layout'), boardTheme(this.settings));
    this.board = new Board(this.root.querySelector('.puzzle-board'), {
      settings: this.settings, sounds: this.sounds, onMove: (m) => this.tryMove(m),
    });
  }

  $(sel) { return this.root.querySelector(sel); }

  say(text) { this.$('.said').textContent = text; }

  buttons(list) {
    const box = this.$('.actions');
    box.innerHTML = '';
    for (const [label, run] of list) {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = label;
      b.onclick = run;
      box.append(b);
    }
  }

  tally() {
    const left = Math.max(0, Math.ceil((this.ends - Date.now()) / 1000));
    this.$('.tally').textContent = this.mode === 'rush'
      ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}  ·  solved ${this.score}  ·  misses ${this.strikes}/3`
      : `Puzzle ${Math.min(this.index + 1, this.list.length)} of ${this.list.length}  ·  solved ${this.score}`;
  }

  tick() {
    this.tally();
    if (Date.now() >= this.ends) this.finish('Time!');
  }

  finish(why) {
    if (this.over) return;
    this.over = true;
    this.token = {};
    clearInterval(this.clock);
    this.board.setInteractive(false);
    this.say(`${why} You solved ${this.score}.`);
    this.buttons([['Play again', () => this.start(this.mode)]]);
  }

  load() {
    this.token = {};
    this.puzzle = this.list[this.index];
    this.step = 0;
    this.spoiled = false;
    if (!this.puzzle) {
      this.$('.task').textContent = this.mode === 'mine' ? 'Nothing to fix yet' : 'All done';
      this.$('.turn').textContent = this.mode === 'mine' ? 'Play a game against a bot. Your mistakes show up here.' : `You solved ${this.score}.`;
      this.say('Mrrp. Nap time.');
      this.$('.tally').textContent = '';
      this.board.setPosition(new Chess().fen());
      this.board.setInteractive(false);
      return this.buttons([]);
    }
    this.chess = new Chess(this.puzzle.fen);
    const color = this.chess.turn();
    if ((color === 'b') !== !!this.board.flipped) this.board.flip();
    this.board.setPosition(this.puzzle.fen);
    this.board.decorate({});
    this.board.setInteractive(color);
    this.$('.task').textContent = NAMES[this.puzzle.kind];
    this.$('.turn').textContent = `${color === 'w' ? 'White' : 'Black'} to move.${this.puzzle.played ? ` You played ${this.puzzle.played}.` : ''}`;
    this.say('Your move. Take your time, I am napping.');
    this.tally();
    this.buttons(this.mode === 'rush' ? [] : [['Hint', () => this.hint()], ['Show answer', () => this.reveal()], ['Skip', () => this.next()]]);
  }

  next() {
    this.index += 1;
    this.load();
  }

  hint() {
    const from = this.puzzle.line[this.step * 2].slice(0, 2);
    this.say(`Look at your piece on ${from}.`);
  }

  reveal() {
    const uci = this.puzzle.line[this.step * 2];
    this.spoiled = true;
    this.board.decorate({ best: uci });
    this.say(`The move was ${new Chess(this.chess.fen()).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san}.`);
  }

  // Board asks whether the move stands. It is played, then judged.
  tryMove({ from, to, promotion }) {
    let move;
    const before = this.chess.fen();
    try { move = this.chess.move({ from, to, promotion }); } catch { return false; }
    this.board.setInteractive(false);
    this.board.setPosition(move.after);
    this.judge(move, before, this.token);
    return true;
  }

  async isRight(move, before) {
    const want = this.puzzle.line[this.step * 2];
    if (move.lan === want || this.chess.isCheckmate()) return true;
    if (this.puzzle.kind !== 'mine') return false;
    // Another move can be just as good in a real game: ask Stockfish.
    this.say('Let me check that one...');
    const found = await this.engine.search(before, { depth: 12, movetime: 1200, searchmoves: [want] });
    const own = await this.engine.search(before, { depth: 12, movetime: 1200, searchmoves: [move.lan] });
    return winPct(found.lines[0]?.cp ?? 0) - winPct(own.lines[0]?.cp ?? -100000) <= 3;
  }

  async judge(move, before, token) {
    const right = await this.isRight(move, before);
    if (this.disposed || token !== this.token) return;
    this.sounds?.play(this.chess.isCheckmate() ? 'mate' : right ? 'move' : 'check');
    this.board.decorate({ last: move, cls: right ? 'best' : 'mistake', animateCheck: true });
    if (!right) return this.wrong(before, token);
    const reply = this.puzzle.line[this.step * 2 + 1];
    if (reply && !this.chess.isCheckmate()) {
      this.step += 1;
      this.say('Good. Now finish it.');
      setTimeout(() => {
        if (token !== this.token) return;
        const answer = this.chess.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] });
        this.board.animate(answer);
        this.board.decorate({ last: answer });
        this.board.setInteractive(this.chess.turn());
      }, 700);
      return;
    }
    if (!this.spoiled) this.score += 1;
    this.tally();
    this.say(['Purrfect.', 'Ooh. Very nice.', 'That woke me up.', 'Snack earned.'][this.score % 4]);
    const mate = this.chess.isCheckmate();
    if (this.mode === 'rush') setTimeout(() => token === this.token && this.next(), mate ? 1600 : 700);
    else this.buttons([['Next puzzle', () => this.next()]]);
  }

  wrong(before, token) {
    if (this.mode === 'rush') {
      this.strikes += 1;
      this.tally();
      this.say('Nope.');
      setTimeout(() => {
        if (token !== this.token) return;
        if (this.strikes >= 3) this.finish('Three misses.');
        else this.next();
      }, 900);
      return;
    }
    this.spoiled = true;
    this.say('Not that one. Try again.');
    setTimeout(() => {
      if (token !== this.token) return;
      this.chess = new Chess(before);
      this.board.setPosition(before);
      this.board.decorate({});
      this.board.setInteractive(this.chess.turn());
    }, 900);
  }
}
