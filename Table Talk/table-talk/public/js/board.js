// 2D board rendering and animation. Knows how to draw positions and moves, nothing about engines.
import { Chess } from '../vendor/chess.js';
import { pieceSvg } from './pieces.js';
import { applyPieceColors } from './themes.js';
import { CLASS } from './analysis.js';
import { icon } from './icons.js';

const FILES = 'abcdefgh';
const h = (cls, html = '') => {
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = html;
  return el;
};

// The sweat drop, one rectangle per pixel.
const SWEAT = `<svg viewBox="0 0 7 10" shape-rendering="crispEdges">${['...o...', '...o...', '..obo..', '..obo..', '.obbbo.', 'obwbbbo', 'obwbbbo', 'obbwbbo', '.obbbo.', '..ooo..']
  .flatMap((row, y) => [...row].map((c, x) => (c === '.' ? '' : `<rect x="${x}" y="${y}" width="1" height="1" fill="${{ o: '#1d5f94', b: '#a9dcff', w: '#ffffff' }[c]}"/>`))).join('')}</svg>`;

const CROWN = `<svg viewBox="0 0 11 8" shape-rendering="crispEdges">${['y....y....y', 'yy..yyy..yy', 'yyy.yyy.yyy', 'yyyyyyyyyyy', 'yyryyryyryy', 'yyyyyyyyyyy', 'ooooooooooo']
  .flatMap((row, y) => [...row].map((c, x) => (c === '.' ? '' : `<rect x="${x}" y="${y}" width="1" height="1" fill="${{ y: '#f4cf4e', r: '#d8433a', o: '#b9801f' }[c]}"/>`))).join('')}</svg>`;
const CONFETTI = ['#f4cf4e', '#e45fb0', '#3fb8a8', '#7fb04a', '#4f86c6', '#fdf8ee'];

export class Board {
  constructor(root, { settings, onMove = null, sounds = null }) {
    this.settings = settings;
    this.onMove = onMove;
    this.sounds = sounds;
    this.flipped = false;
    this.pieces = new Map(); // square -> element
    this.fen = null;
    this.selected = null;
    this.interactive = false;
    this.el = h('board');
    this.squares = h('layer squares');
    this.marks = h('layer marks');
    this.men = h('layer men');
    this.fx = h('layer fx');
    this.el.append(this.squares, this.marks, this.men, this.fx);
    this.el.style.setProperty('--speed', settings.animation);
    root.append(this.el);
    applyPieceColors(this.el, settings);
    this.drawSquares();
    this.el.addEventListener('pointerdown', (e) => this.pointerDown(e));
    this.el.addEventListener('pointermove', (e) => this.hover(e));
    this.el.addEventListener('pointerleave', () => this.hover(null));
  }

  xy(square) {
    const f = FILES.indexOf(square[0]);
    const r = Number(square[1]) - 1;
    return this.flipped ? [7 - f, r] : [f, 7 - r];
  }

  place(el, square) {
    const [x, y] = this.xy(square);
    el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
  }

  drawSquares() {
    this.squares.innerHTML = '';
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const file = FILES[this.flipped ? 7 - x : x];
        const rank = this.flipped ? y + 1 : 8 - y;
        const sq = h(`sq ${(x + y) % 2 ? 'dark' : 'light'}`);
        if (x === 0) sq.append(h('coord rank', String(rank)));
        if (y === 7) sq.append(h('coord file', file));
        this.squares.append(sq);
      }
    }
  }

  flip() {
    this.flipped = !this.flipped;
    this.drawSquares();
    for (const [square, el] of this.pieces) this.place(el, square);
    this.clearSelection();
    this.decorate(this.decoration);
  }

  restyle() {
    applyPieceColors(this.el, this.settings);
    for (const el of this.pieces.values()) this.draw(el, el.dataset.type, el.dataset.color);
  }

  draw(el, type, color) {
    el.dataset.type = type;
    el.dataset.color = color;
    el.querySelector('.lift').innerHTML = pieceSvg(type, color, this.settings.pieces[color].set);
  }

  create(type, color, square) {
    const el = h('man', '<div class="act"><div class="lift"></div></div>');
    this.draw(el, type, color);
    this.place(el, square);
    this.men.append(el);
    return el;
  }

  /** Show a position. Pieces that moved slide there, so jumping through history stays smooth. */
  setPosition(fen) {
    this.fen = fen;
    this.clearSelection();
    const wanted = new Chess(fen).board().flat().filter(Boolean);
    const free = new Map(this.pieces);
    const next = new Map();
    const missing = [];
    for (const p of wanted) {
      const el = free.get(p.square);
      if (el && el.dataset.type === p.type && el.dataset.color === p.color) {
        next.set(p.square, el);
        free.delete(p.square);
      } else missing.push(p);
    }
    for (const p of missing) {
      let best = null;
      for (const [sq, el] of free) {
        if (el.dataset.type !== p.type || el.dataset.color !== p.color) continue;
        const d = Math.hypot(sq.charCodeAt(0) - p.square.charCodeAt(0), sq[1] - p.square[1]);
        if (!best || d < best.d) best = { sq, el, d };
      }
      if (best) {
        free.delete(best.sq);
        this.place(best.el, p.square);
        next.set(p.square, best.el);
      } else {
        const el = this.create(p.type, p.color, p.square);
        el.classList.add('appear');
        next.set(p.square, el);
      }
    }
    for (const el of free.values()) el.remove();
    this.pieces = next;
  }

  /** Animate one legal move from the current position. */
  animate(ply) {
    if (this.fen?.split(' ')[0] !== ply.before.split(' ')[0]) this.setPosition(ply.before);
    this.clearSelection();
    const mover = this.pieces.get(ply.from);
    const capturedAt = ply.flags.includes('e') ? ply.to[0] + ply.from[1] : ply.to;
    const victim = ply.captured ? this.pieces.get(capturedAt) : null;
    const slide = 260 * this.settings.animation;

    if (victim) {
      this.pieces.delete(capturedAt);
      victim.classList.add('captured');
      setTimeout(() => { this.burst(capturedAt, ply.flags.includes('e') ? 'passant' : ''); victim.remove(); }, slide * 0.7);
    }
    this.pieces.delete(ply.from);
    this.pieces.set(ply.to, mover);
    mover.classList.add('moving');
    this.place(mover, ply.to);
    setTimeout(() => {
      mover.classList.remove('moving');
      mover.classList.add('landed');
      setTimeout(() => mover.classList.remove('landed'), 250);
      if (ply.promotion) this.promote(mover, ply);
    }, slide);

    const castle = ply.flags.includes('k') ? ['h', 'f'] : ply.flags.includes('q') ? ['a', 'd'] : null;
    if (castle) {
      const rank = ply.from[1];
      const rook = this.pieces.get(castle[0] + rank);
      if (rook) {
        this.pieces.delete(castle[0] + rank);
        this.pieces.set(castle[1] + rank, rook);
        rook.classList.add('moving');
        this.place(rook, castle[1] + rank);
        setTimeout(() => rook.classList.remove('moving'), slide);
      }
    }
    this.fen = ply.after;
    const kind = ply.san.includes('#') ? 'mate' : ply.san.includes('+') ? 'check' : castle ? 'castle'
      : ply.promotion ? 'promote' : ply.captured ? 'capture' : 'move';
    setTimeout(() => this.sounds?.play(kind), slide * 0.75);
  }

  promote(el, ply) {
    const ring = h('promo-ring');
    this.place(ring, ply.to);
    this.fx.append(ring);
    setTimeout(() => ring.remove(), 900);
    el.classList.add('promoting');
    setTimeout(() => this.draw(el, ply.promotion, ply.color), 250);
    setTimeout(() => el.classList.remove('promoting'), 700);
  }

  burst(square, extra) {
    const b = h(`burst ${extra}`, '<i></i>'.repeat(8));
    this.place(b, square);
    this.fx.append(b);
    setTimeout(() => b.remove(), 600);
  }

  /**
   * Highlights for the position on screen.
   * {last:{from,to}, cls, best:uci, animateCheck}
   */
  decorate(decoration = {}) {
    this.decoration = decoration;
    this.marks.innerHTML = '';
    this.fx.querySelectorAll('.badge, .sweat, .arrow, .mate-fx').forEach((n) => n.remove());
    for (const el of this.pieces.values()) el.classList.remove('in-check', 'mated', 'hero');
    this.el.classList.remove('is-mate');
    const { last, cls, best } = decoration;
    if (last) {
      for (const sq of [last.from, last.to]) {
        const m = h('mark last');
        if (cls) { m.classList.add('classed'); m.style.setProperty('--cls', CLASS[cls].color); }
        this.place(m, sq);
        this.marks.append(m);
      }
      if (cls) {
        const badge = h('badge', icon(cls));
        this.place(badge, last.to);
        this.fx.append(badge);
      }
    }
    if (best) this.arrow(best.slice(0, 2), best.slice(2, 4));
    if (!this.fen) return;
    const chess = new Chess(this.fen);
    if (!chess.isCheck()) return;
    const [square, king] = [...this.pieces].find(([, el]) => el.dataset.type === 'k' && el.dataset.color === chess.turn());
    const mate = chess.isCheckmate();
    const ring = h(`mark check${mate ? ' mate' : ''}`);
    this.place(ring, square);
    this.marks.append(ring);
    // Let the attacking piece arrive before the king reacts.
    const delay = decoration.animateCheck ? 280 * this.settings.animation : 0;
    setTimeout(() => {
      if (this.decoration !== decoration || !king.isConnected) return;
      king.classList.add(mate ? 'mated' : 'in-check');
      if (mate) {
        this.el.classList.add('is-mate');
        if (decoration.animateCheck) this.celebrate(square, chess.turn() === 'w' ? 'b' : 'w', decoration.last?.to);
      } else {
        const sweat = h('sweat', SWEAT);
        this.place(sweat, square);
        this.fx.append(sweat);
      }
    }, delay);
  }

  /** Checkmate: the finisher hops, the king bursts, the winner is crowned, confetti falls. */
  celebrate(loserSquare, winner, finisher) {
    this.pieces.get(finisher)?.classList.add('hero');
    const flash = h('mate-fx mate-flash');
    const word = h('mate-fx mate-word', [...'CHECKMATE'].map((c, i) => `<b style="--i:${i}">${c}</b>`).join(''));
    const blast = h('mate-fx mate-blast', Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2;
      const far = 9 + (i % 4) * 5;
      return `<i style="--x:${(Math.cos(a) * far).toFixed(1)}cqw;--y:${(Math.sin(a) * far).toFixed(1)}cqw;--c:${CONFETTI[i % CONFETTI.length]}"></i>`;
    }).join(''));
    const [x, y] = this.xy(loserSquare);
    blast.style.left = `${x * 12.5 + 6.25}%`;
    blast.style.top = `${y * 12.5 + 6.25}%`;
    const confetti = h('mate-fx mate-confetti', Array.from({ length: 48 }, (_, i) =>
      `<i style="left:${(i * 37) % 100}%;--c:${CONFETTI[i % CONFETTI.length]};--d:${((i * 13) % 17) / 14}s;--w:${((i % 5) - 2) * 3}cqw"></i>`).join(''));
    this.fx.append(flash, blast, confetti, word);
    const king = [...this.pieces].find(([, el]) => el.dataset.type === 'k' && el.dataset.color === winner);
    if (king) {
      const crown = h('mate-fx mate-crown', CROWN);
      const [cx, cy] = this.xy(king[0]);
      crown.style.left = `${cx * 12.5}%`;
      crown.style.top = `${cy * 12.5}%`;
      this.fx.append(crown);
    }
  }

  arrow(from, to) {
    const center = (sq) => { const [x, y] = this.xy(sq); return [x * 100 + 50, y * 100 + 50]; };
    const [x1, y1] = center(from);
    const [x2, y2] = center(to);
    const a = Math.atan2(y2 - y1, x2 - x1);
    const tip = [x2 - Math.cos(a) * 8, y2 - Math.sin(a) * 8];
    const neck = [tip[0] - Math.cos(a) * 36, tip[1] - Math.sin(a) * 36];
    const side = [Math.cos(a + Math.PI / 2) * 24, Math.sin(a + Math.PI / 2) * 24];
    const el = h('arrow', `<svg viewBox="0 0 800 800"><path d="M${x1 + Math.cos(a) * 30} ${y1 + Math.sin(a) * 30}L${neck[0]} ${neck[1]}" /><polygon points="${tip} ${neck[0] + side[0]},${neck[1] + side[1]} ${neck[0] - side[0]},${neck[1] - side[1]}"/></svg>`);
    this.fx.append(el);
  }

  setInteractive(color) {
    this.interactive = color; // 'w', 'b' or false
    this.el.classList.toggle('interactive', !!color);
    if (!color) this.clearSelection();
  }

  clearSelection() {
    this.selected = null;
    this.marks.querySelectorAll('.select, .legal').forEach((n) => n.remove());
  }

  squareAt(e) {
    const r = this.men.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * 8);
    const y = Math.floor(((e.clientY - r.top) / r.height) * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    return FILES[this.flipped ? 7 - x : x] + (this.flipped ? y + 1 : 8 - y);
  }

  hover(e) {
    const sq = e && this.squareAt(e);
    for (const [square, el] of this.pieces) el.classList.toggle('hover', square === sq && el.dataset.color === this.interactive);
  }

  select(square) {
    this.clearSelection();
    this.selected = square;
    this.targets = new Chess(this.fen).moves({ square, verbose: true });
    const sel = h('mark select');
    this.place(sel, square);
    this.marks.append(sel);
    for (const m of this.targets) {
      const dot = h(`mark legal${m.captured ? ' take' : ''}`);
      this.place(dot, m.to);
      this.marks.append(dot);
    }
  }

  pointerDown(e) {
    if (!this.interactive || e.button !== 0) return;
    const square = this.squareAt(e);
    if (!square) return;
    const piece = this.pieces.get(square);
    if (this.selected && this.targets.some((m) => m.to === square)) return this.tryMove(this.selected, square);
    if (!piece || piece.dataset.color !== this.interactive) return this.clearSelection();
    this.select(square);

    // Drag and drop on top of click-to-move.
    const rect = this.men.getBoundingClientRect();
    const size = rect.width / 8;
    let dragging = false;
    const move = (ev) => {
      if (!dragging && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) return;
      dragging = true;
      piece.classList.add('dragging');
      piece.style.transform = `translate(${ev.clientX - rect.left - size / 2}px, ${ev.clientY - rect.top - size / 2}px)`;
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (!dragging) return;
      piece.classList.remove('dragging');
      const target = this.squareAt(ev);
      if (target && this.selected === square && this.targets.some((m) => m.to === target)) this.tryMove(square, target);
      else this.place(piece, square);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  async tryMove(from, to) {
    const promotions = this.targets.filter((m) => m.to === to && m.promotion);
    let promotion;
    if (promotions.length) {
      promotion = await this.choosePromotion(to, this.interactive);
      if (!promotion) return this.setPosition(this.fen);
    }
    this.clearSelection();
    const piece = this.pieces.get(from);
    if (!this.onMove?.({ from, to, promotion })) this.place(piece, from);
  }

  choosePromotion(square, color) {
    return new Promise((resolve) => {
      const veil = h('promo-veil');
      const box = h('promo-box');
      const [x, y] = this.xy(square);
      box.style.left = `${x * 12.5}%`;
      box.style[y < 4 ? 'top' : 'bottom'] = '0';
      const done = (value) => { veil.remove(); resolve(value); };
      for (const type of ['q', 'n', 'r', 'b']) {
        const b = document.createElement('button');
        b.innerHTML = pieceSvg(type, color, this.settings.pieces[color].set);
        b.setAttribute('aria-label', `Promote to ${type}`);
        b.addEventListener('pointerdown', (e) => { e.stopPropagation(); done(type); });
        box.append(b);
      }
      veil.addEventListener('pointerdown', (e) => { e.stopPropagation(); done(null); });
      veil.append(box);
      this.el.append(veil);
    });
  }
}
