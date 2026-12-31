// The match screen, used both for live games and for reviewing saved ones.
import { Board } from './board.js';
import { CLASSES, CLASS, accuracy, countClasses, material, whiteEval, moveFromUci } from './analysis.js';
import { PERSONALITIES } from './personalities.js';
import { Game, playerName, toPgn } from './game.js';
import { boardTheme, applyBoardTheme } from './themes.js';
import { pieceSvg } from './pieces.js';
import { icon, ui, personaIcon } from './icons.js';
import { face } from './faces.js';
import { TYPE_MS, Ollama } from './commentary.js';
import { COACHES, explain, needsCoaching, coachSays } from './coach.js';
import { saveGame, saveSettings } from './storage.js';
import { Chess, DEFAULT_POSITION } from '../vendor/chess.js';

const $ = (root, sel) => root.querySelector(sel);
export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function formatEval(e) {
  if (!e) return '0.0';
  if (e.mate === 0) return e.cp > 0 ? '1-0' : '0-1';
  if (e.mate !== null) return `${e.mate > 0 ? '' : '−'}M${Math.abs(e.mate)}`;
  const v = e.cp / 100;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;
}
const evalShare = (e) => (!e ? 50 : e.mate !== null ? (e.cp > 0 ? 100 : 0)
  : 50 + 50 * (2 / (1 + Math.exp(-0.0035 * e.cp)) - 1));

export function avatar(player) {
  if (player.kind === 'human') return '<span class="avatar human">You</span>';
  const p = PERSONALITIES[player.personality];
  return `<span class="avatar portrait" style="--c:${p.color}">${face(player.personality)}<i class="pbadge">${personaIcon(player.personality)}</i></span>`;
}

/**
 * @param source {game} for a live match, or {record, review(record)} for a saved one.
 */
// What the student should notice when the opponent is the one who slipped.
const replyHint = (ply) => {
  const move = ply.replyLine?.[0] ? moveFromUci(ply.after, ply.replyLine[0]) : null;
  return move ? `This was your chance: the best answer is ${move.san}.` : 'Look for a way to punish it.';
};

export class MatchView {
  constructor(root, { game = null, record = null, settings, sounds, engine, onExit, onRematch, onReview }) {
    Object.assign(this, { root, game, settings, sounds, engine, onExit, onRematch, onReview });
    this.coachNotes = new Map();
    this.data = game ?? record;
    this.live = !!game;
    this.view = this.live ? null : -1; // null = follow the latest move; -1 = start position
    this.tab = this.live ? 'moves' : 'review';
    this.statsOpen = true;
    this.thinking = null;
    this.status = {};
    this.listeners = [];
    this.render();
    if (this.live) this.listen();
    this.refresh();
    this.keys = (e) => this.key(e);
    window.addEventListener('keydown', this.keys);
  }

  get players() { return this.live ? this.game.config.players : this.data.players; }
  get plies() { return this.data.plies; }
  get index() { return this.view ?? this.plies.length - 1; }
  get startFen() { return DEFAULT_POSITION; }

  render() {
    this.root.innerHTML = `
    <div class="match">
      <section class="panel banter" aria-label="Table talk">
        <header><h2>Table talk</h2><span class="model-state"></span></header>
        <div class="chat" aria-live="polite"></div>
      </section>
      <section class="stage">
        <div class="player-bar top"></div>
        <div class="board-row">
          <div class="evalbar" ${this.settings.showEval ? '' : 'hidden'}><div class="fill"></div><span></span></div>
          <div class="board-frame"></div>
        </div>
        <div class="player-bar bottom"></div>
        <div class="controls"></div>
      </section>
      <section class="panel side">
        <nav class="tabs">
          ${this.live ? '' : '<button data-tab="review">Review</button>'}
          <button data-tab="moves">Moves</button>
          <button data-tab="stats">Statistics</button>
        </nav>
        <div class="tab-body"></div>
      </section>
      <div class="overlay" hidden></div>
    </div>`;
    const frame = $(this.root, '.board-frame');
    applyBoardTheme($(this.root, '.match'), boardTheme(this.settings));
    this.board = new Board(frame, {
      settings: this.settings,
      sounds: this.sounds,
      onMove: (move) => this.live && this.view === null && this.game.humanMove(move),
    });
    const { w, b } = this.players;
    if (w.kind === 'ai' && b.kind === 'human') this.board.flip();
    this.board.setPosition(this.fenAt(this.index));
    this.root.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => { this.tab = btn.dataset.tab; this.renderTab(); });
    });
    $(this.root, '.controls').addEventListener('click', (e) => {
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (action) this.action(action);
    });
    $(this.root, '.tab-body').addEventListener('click', (e) => {
      const ply = e.target.closest('[data-ply]');
      if (ply) return this.goTo(Number(ply.dataset.ply));
      const cls = e.target.closest('[data-class]');
      if (cls) return this.nextOfClass(cls.dataset.class, cls.dataset.color);
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (action) this.action(action);
    });
  }

  listen() {
    const on = (type, fn) => {
      this.game.addEventListener(type, fn);
      this.listeners.push([type, fn]);
    };
    on('move', (e) => {
      if (this.view === null) {
        this.board.decorate({});
        this.board.animate(e.detail.ply);
        this.decorate(true);
      }
      this.refresh(false);
    });
    on('classified', (e) => {
      if (this.view === null && e.detail.index === this.plies.length - 1) this.decorate(false);
      else if (this.view === e.detail.index) this.decorate(false);
      this.refresh(false);
      this.save();
    });
    on('rewound', () => {
      this.view = null;
      $(this.root, '.overlay').hidden = true;
      this.board.setPosition(this.fenAt(this.index));
      this.decorate(false);
      this.renderChat();
      this.refresh(false);
    });
    on('thinking', (e) => { this.thinking = e.detail; this.renderPlayers(); });
    on('state', () => this.refresh(false));
    on('analysis', () => this.renderEval());
    on('failure', (e) => this.banner(`Stockfish stopped: ${e.detail}. Press play to retry.`));
    on('gameover', (e) => { this.save(); this.showResult(e.detail); });
  }

  save() {
    if (!this.live || !this.game.plies.length) return;
    saveGame(this.game.record());
  }

  setModelStatus(color, state, detail) {
    this.status[color] = { state, detail };
    this.renderStatus();
  }

  renderStatus() {
    const el = $(this.root, '.model-state');
    const errors = Object.entries(this.status).filter(([, s]) => s.state === 'error');
    const loading = Object.values(this.status).some((s) => s.state === 'loading');
    el.textContent = loading ? 'Loading models…' : '';
    let box = $(this.root, '.banter .errors');
    if (!errors.length) { box?.remove(); this.renderTyping(); return; }
    if (!box) {
      box = document.createElement('div');
      box.className = 'errors';
      $(this.root, '.banter .chat').before(box);
    }
    box.innerHTML = errors.map(([c, s]) => `<p><b>${c === 'w' ? 'White' : 'Black'} is silent.</b> ${escapeHtml(s.detail)}</p>`).join('')
      + '<p class="hint">The chess carries on. Start Ollama or choose an installed model, then retry.</p><button class="btn small">Retry</button>';
    box.querySelector('button').onclick = () => this.game?.director.prepare();
    this.renderTyping();
  }

  renderTyping() {
    const chat = $(this.root, '.chat');
    chat.querySelectorAll('.typing').forEach((n) => n.remove());
    for (const [color, s] of Object.entries(this.status)) {
      if (s.state !== 'thinking') continue;
      const el = document.createElement('div');
      el.className = `msg ${color} typing`;
      el.innerHTML = `${avatar(this.players[color])}<div class="bubble"><i></i><i></i><i></i></div>`;
      chat.append(el);
      chat.scrollTop = chat.scrollHeight;
    }
  }

  addLine(line) {
    this.data.lines.push(line);
    this.appendMessage(line, true);
    this.renderTyping();
    this.save();
  }

  moveLabel(ply) {
    const p = this.plies[ply];
    if (!p) return '';
    return `${Math.floor(ply / 2) + 1}${p.color === 'w' ? '.' : '…'} ${p.san}`;
  }

  appendMessage({ color, text, ply, kind }, typed = false) {
    const chat = $(this.root, '.chat');
    chat.querySelector('.empty')?.remove();
    const player = this.players[color];
    const el = document.createElement('div');
    el.className = `msg ${color}`;
    const label = kind === 'plan' ? 'before moving' : this.moveLabel(ply);
    el.innerHTML = `${avatar(player)}<div class="bubble"><div class="who"><b>${escapeHtml(playerName(player))}</b><span>${escapeHtml(label)}</span></div><p></p></div>`;
    const words = el.querySelector('p');
    words.textContent = typed ? '' : text;
    el.addEventListener('click', () => this.plies[ply] && this.goTo(ply));
    chat.append(el);
    chat.scrollTop = chat.scrollHeight;
    if (typed) this.typeOut(words, text, chat); // only once it is on the page
  }

  /** Typewriter effect, so a line is visibly "being said". */
  typeOut(el, text, chat) {
    const began = performance.now();
    const step = () => {
      if (this.disposed || !el.isConnected) return;
      const n = Math.ceil((performance.now() - began) / TYPE_MS);
      el.textContent = text.slice(0, n);
      chat.scrollTop = chat.scrollHeight;
      if (n < text.length) setTimeout(step, TYPE_MS);
    };
    step();
  }

  renderChat() {
    const chat = $(this.root, '.chat');
    chat.innerHTML = '';
    const upto = this.live ? Infinity : this.index;
    const lines = this.data.lines.filter((l) => l.ply <= upto);
    if (!lines.length) {
      const silent = !['w', 'b'].some((c) => this.players[c].kind === 'ai');
      chat.innerHTML = `<p class="empty">${silent ? 'No AI players.' : this.live ? 'The players are settling in.' : 'No remarks up to this move.'}</p>`;
    }
    lines.forEach((l) => this.appendMessage(l));
  }

  fenAt(i) { return i < 0 ? this.startFen : this.plies[i]?.after ?? this.startFen; }
  evalAt(i) { return i < 0 ? this.data.startEval : this.plies[i]?.eval ?? null; }

  goTo(i) {
    const last = this.plies.length - 1;
    const target = Math.max(-1, Math.min(last, i));
    const step = target - this.index;
    this.view = this.live && target === last ? null : target;
    this.board.decorate({});
    if (step === 1) this.board.animate(this.plies[target]);
    else this.board.setPosition(this.fenAt(target));
    this.decorate(step === 1);
    if (!this.live) this.renderChat();
    this.refresh(false);
  }

  nextOfClass(cls, color) {
    const hits = this.plies.map((p, i) => ({ p, i })).filter(({ p }) => p.cls === cls && p.color === color);
    if (!hits.length) return;
    this.goTo((hits.find(({ i }) => i > this.index) ?? hits[0]).i);
  }

  decorate(animateCheck) {
    const i = this.index;
    const ply = this.plies[i];
    const showBest = !this.live && ply && ply.bestUci && ply.bestUci !== ply.lan && ply.loss > 5;
    this.board.decorate(ply ? {
      last: { from: ply.from, to: ply.to }, cls: ply.cls, animateCheck,
      best: showBest ? ply.bestUci : null,
    } : {});
  }

  refresh(redecorate = true) {
    if (redecorate) { this.decorate(false); this.renderChat(); }
    this.renderPlayers();
    this.renderEval();
    this.renderControls();
    this.renderTab();
    if (this.live) {
      const g = this.game;
      const human = !g.over && !g.isAiTurn && this.view === null;
      this.board.setInteractive(human ? g.turn : false);
    }
  }

  renderPlayers() {
    const order = this.board.flipped ? ['w', 'b'] : ['b', 'w'];
    const bars = [$(this.root, '.player-bar.top'), $(this.root, '.player-bar.bottom')];
    const fen = this.fenAt(this.index);
    const mat = material(fen);
    const taken = this.plies.slice(0, this.index + 1).filter((p) => p.captured);
    order.forEach((color, n) => {
      const player = this.players[color];
      const other = color === 'w' ? 'b' : 'w';
      const lead = mat[color] - mat[other];
      const captured = taken.filter((p) => p.color === color).map((p) => p.captured)
        .sort((a, b) => 'pnbrq'.indexOf(a) - 'pnbrq'.indexOf(b))
        .map((t) => `<span class="mini">${pieceSvg(t, other, this.settings.pieces[other].set)}</span>`).join('');
      const sub = player.kind === 'human' ? (color === 'w' ? 'White' : 'Black')
        : `${color === 'w' ? 'White' : 'Black'}, strength ${player.strength}, ${player.model || 'no model'}`;
      const turn = fen.split(' ')[1] === color;
      bars[n].classList.toggle('active', turn);
      bars[n].innerHTML = `${avatar(player)}<div class="who"><b>${escapeHtml(playerName(player))}</b><small>${escapeHtml(sub)}</small></div>
        <div class="captured">${captured}${lead > 0 ? `<em>+${lead}</em>` : ''}</div>
        ${this.thinking === color && this.view === null ? '<span class="thinking">Thinking<i></i><i></i><i></i></span>' : ''}`;
    });
  }

  renderEval() {
    const bar = $(this.root, '.evalbar');
    const e = this.evalAt(this.index) ?? this.evalAt(this.index - 1);
    const share = evalShare(e);
    bar.classList.toggle('flipped', this.board.flipped);
    bar.querySelector('.fill').style.height = `${share}%`;
    const label = bar.querySelector('span');
    label.textContent = formatEval(e).replace('+', '');
    label.className = share >= 50 ? 'white' : 'black';
  }

  renderControls() {
    const b = (action, name, label, extra = '') => `<button class="btn icon ${extra}" data-action="${action}" title="${label}" aria-label="${label}">${ui(name)}</button>`;
    const g = this.game;
    const nav = b('first', 'first', 'First move') + b('prev', 'prev', 'Previous move') + b('next', 'next', 'Next move') + b('last', 'last', 'Latest move');
    let main = '';
    if (this.live) {
      const human = !g.watching;
      main = (g.over ? '' : b('pause', g.paused ? 'play' : 'pause', g.paused ? 'Resume' : 'Pause', 'primary'))
        + b('undo', 'undo', 'Undo move') + b('restart', 'restart', 'Restart match')
        + (human && !g.over ? b('resign', 'flag', 'Resign') : '');
    } else {
      main = b('replay', this.replaying ? 'pause' : 'play', this.replaying ? 'Stop replay' : 'Replay game', 'primary');
    }
    const extras = b('flip', 'flip', 'Flip board') + b('sound', this.settings.sound ? 'sound' : 'mute', 'Sound')
      + b('pgn', 'download', 'Export PGN') + b('exit', 'home', 'Main menu');
    $(this.root, '.controls').innerHTML = `<div>${main}</div><div>${nav}</div><div>${extras}</div>`;
  }

  renderTab() {
    this.root.querySelectorAll('[data-tab]').forEach((t) => t.classList.toggle('on', t.dataset.tab === this.tab));
    const body = $(this.root, '.tab-body');
    const scroll = body.scrollTop;
    if (this.tab === 'moves') body.innerHTML = this.movesHtml() + this.detailHtml();
    else if (this.tab === 'stats') body.innerHTML = this.accuracyHtml() + this.statsHtml();
    else body.innerHTML = this.coachHtml() + this.accuracyHtml() + this.graphHtml() + this.statsHtml()
      + `<button class="btn wide" data-action="deep">${this.deepProgress ?? 'Analyse again, deeper'}</button>`;
    body.scrollTop = scroll;
    if (this.tab === 'review') this.bindCoach(body);
    if (this.tab === 'moves') {
      const on = body.querySelector('.moves .on');
      const list = body.querySelector('.moves');
      if (on && list) list.scrollTop = on.offsetTop - list.clientHeight / 2;
    }
  }

  movesHtml() {
    if (!this.plies.length) return '<p class="empty">No moves yet.</p>';
    const cell = (p, i) => (p ? `<button data-ply="${i}" class="${i === this.index ? 'on' : ''} ${p.cls ?? ''}">
      <span class="san">${escapeHtml(p.san)}</span>${p.cls ? icon(p.cls) : '<i class="pending"></i>'}</button>` : '<span></span>');
    let rows = '';
    for (let i = 0; i < this.plies.length; i += 2) {
      rows += `<div class="move-row"><span class="num">${i / 2 + 1}.</span>${cell(this.plies[i], i)}${cell(this.plies[i + 1], i + 1)}</div>`;
    }
    return `<div class="moves">${rows}</div>`;
  }

  detailHtml() {
    const p = this.plies[this.index];
    if (!p) return '<div class="detail-card"><p>Starting position.</p></div>';
    if (!p.cls) return '<div class="detail-card"><p>Stockfish is analysing this move…</p></div>';
    const c = CLASS[p.cls];
    const notes = [];
    if (p.opening) notes.push(p.opening);
    if (p.sacrifice) notes.push('Offers material');
    if (p.trap) notes.push(`Trap: ${p.trap.san} would be a serious error`);
    if (p.missedMate) notes.push('A forced mate was available');
    if (p.bestSan && p.bestUci !== p.lan && p.loss > 2) notes.push(`Stockfish preferred ${p.bestSan}`);
    return `<div class="detail-card" style="--cls:${c.color}">
      <div class="head">${icon(p.cls)}<b>${escapeHtml(p.san)} is ${p.cls === 'book' ? 'a book move' : p.cls === 'best' ? 'the best move' : c.label.toLowerCase()}</b><span class="eval">${formatEval(p.eval)}</span></div>
      ${notes.map((n) => `<p>${escapeHtml(n)}</p>`).join('')}</div>`;
  }

  accuracyHtml() {
    const acc = accuracy(this.plies);
    const box = (c) => `<div class="acc ${c}"><strong>${acc[c] == null ? '–' : acc[c].toFixed(1)}</strong><span>${escapeHtml(playerName(this.players[c]))}</span></div>`;
    return `<div class="accuracy">${box('w')}<span class="title">Accuracy</span>${box('b')}</div>`;
  }

  statsHtml() {
    const counts = countClasses(this.plies);
    const major = new Set(['brilliant', 'genius', 'great', 'best', 'mistake', 'miss', 'blunder', 'megablunder']);
    const rows = CLASSES.filter((c) => this.statsOpen || major.has(c.id)).map((c) => {
      const n = (color) => `<button class="count" data-class="${c.id}" data-color="${color}" aria-label="${c.label}, ${color === 'w' ? 'White' : 'Black'}: ${counts[c.id][color]}">${counts[c.id][color]}</button>`;
      return `<div class="stat-row" style="--cls:${c.color}"><span class="name">${c.label}</span>${n('w')}${icon(c.id)}${n('b')}</div>`;
    }).join('');
    return `<div class="stats"><div class="stat-row head"><span></span><span>White</span><span></span><span>Black</span></div>${rows}
      <button class="collapse ${this.statsOpen ? '' : 'closed'}" data-action="stats" aria-label="Show fewer or more categories">${ui('chevron')}</button></div>`;
  }

  graphHtml() {
    if (!this.plies.length) return '';
    const points = [this.data.startEval, ...this.plies.map((p) => p.eval)].map((e) => evalShare(e));
    const step = 300 / Math.max(1, points.length - 1);
    const path = points.map((v, i) => `${(i * step).toFixed(1)},${(90 - v * 0.9).toFixed(1)}`).join(' ');
    const dots = this.plies.map((p, i) => (['brilliant', 'genius', 'great', 'mistake', 'miss', 'blunder', 'megablunder', 'tricky'].includes(p.cls)
      ? `<circle cx="${(i + 1) * step}" cy="${90 - points[i + 1] * 0.9}" r="3.2" fill="${CLASS[p.cls].color}"/>` : '')).join('');
    const cursor = (this.index + 1) * step;
    const hits = points.map((_, i) => `<rect data-ply="${i - 1}" x="${i * step - step / 2}" y="0" width="${step}" height="90" fill="transparent"/>`).join('');
    return `<svg class="graph" viewBox="0 0 300 90" preserveAspectRatio="none">
      <polygon class="area" points="0,90 ${path} 300,90"/><line x1="0" x2="300" y1="45" y2="45"/>
      <line class="cursor" x1="${cursor}" x2="${cursor}" y1="0" y2="90"/>${dots}${hits}</svg>`;
  }

  /* ---------- Coach (review only) ---------- */
  // In a game with one human the coach follows that player; otherwise it covers both sides.
  get student() {
    const humans = ['w', 'b'].filter((c) => this.players[c].kind === 'human');
    return humans.length === 1 ? humans[0] : null;
  }

  mistakes() {
    return this.plies.map((p, i) => ({ p, i })).filter(({ p }) => needsCoaching(p) && (!this.student || p.color === this.student));
  }

  get coachId() {
    const rival = this.student && this.players[this.student === 'w' ? 'b' : 'w'].personality;
    const played = Object.keys(COACHES).find((key) => COACHES[key].bot === rival);
    return this.coachPick ?? played ?? (COACHES[this.settings.coach] ? this.settings.coach : 'kind');
  }

  coachHtml() {
    const id = this.coachId;
    const coach = COACHES[id];
    const picker = Object.entries(COACHES).map(([key, c]) => `<button class="coach-pick ${key === id ? 'on' : ''}" data-coach="${key}" title="${c.name}: ${c.blurb}" aria-label="${c.name}: ${c.blurb}" style="--c:${c.color}">${face(c.bot)}</button>`).join('');
    const mistakes = this.mistakes();
    const ply = this.plies[this.index];
    let body;
    if (!ply?.cls) {
      const themes = {};
      for (const { p } of mistakes) { const t = explain(p).theme; themes[t] = (themes[t] ?? 0) + 1; }
      const list = Object.entries(themes).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<li>${t}${n > 1 ? ` (${n} times)` : ''}</li>`).join('');
      body = mistakes.length
        ? `<p>${this.student ? 'You' : 'The players'} made ${mistakes.length} move${mistakes.length > 1 ? 's' : ''} worth a look:</p><ul>${list}</ul><p>Press “Next mistake” and I will go through them.</p>`
        : '<p>No inaccuracies or worse to report. Step through the moves and ask about any of them.</p>';
    } else {
      const e = explain(ply);
      const own = !this.student || ply.color === this.student;
      const note = this.coachNotes.get(`${id}:${this.index}`);
      body = `<p class="headline">${icon(ply.cls)}<b>${escapeHtml(own ? e.headline : `Your opponent: ${e.headline}`)}</b></p>
        ${needsCoaching(ply) && own ? `<p class="said">${note === undefined ? '<span class="typing"><i></i><i></i><i></i></span>' : escapeHtml(note)}</p>` : ''}
        <ul>${(own ? e.points : [replyHint(ply)]).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
        ${e.tip && own ? `<p class="tip"><b>Next time:</b> ${escapeHtml(e.tip)}</p>` : ''}`;
    }
    const nav = (dir, label) => {
      const hit = dir < 0 ? [...mistakes].reverse().find((m) => m.i < this.index) : mistakes.find((m) => m.i > this.index);
      return `<button class="btn small" ${hit ? `data-ply="${hit.i}"` : 'disabled'}>${label}</button>`;
    };
    return `<div class="coach" style="--c:${coach.color}"><header><span class="avatar portrait" style="--c:${coach.color}">${face(coach.bot)}</span><b>${coach.name}</b><span class="picks">${picker}</span></header>
      ${body}<div class="actions">${nav(-1, 'Previous mistake')}${nav(1, 'Next mistake')}</div></div>`;
  }

  bindCoach(body) {
    body.querySelectorAll('[data-coach]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        this.settings.coach = this.coachPick = b.dataset.coach;
        saveSettings(this.settings);
        this.renderTab();
      };
    });
    this.askCoach();
  }

  /** Fetch the coach's wording for the move on screen. The facts are already shown without it. */
  askCoach() {
    const ply = this.plies[this.index];
    const id = this.coachId;
    const key = `${id}:${this.index}`;
    if (key === this.coachKey) return;
    clearTimeout(this.coachTimer);
    this.coachAbort?.abort();
    this.coachKey = null;
    if (!needsCoaching(ply) || (this.student && ply.color !== this.student) || this.coachNotes.has(key)) return;
    this.coachKey = key;
    const abort = (this.coachAbort = new AbortController());
    this.coachTimer = setTimeout(async () => {
      const ollama = new Ollama(this.settings.ollamaBase);
      let note = '';
      try {
        const installed = await ollama.models();
        const model = [this.settings.coachModel, ...installed].find((m) => installed.includes(m));
        if (!model) throw new Error('no model installed');
        note = await coachSays(ollama, model, id, ply, AbortSignal.any([abort.signal, AbortSignal.timeout(90000)]));
        this.coachNotes.set(key, note || 'Here are the facts.');
      } catch (err) {
        if (abort.signal.aborted) return;
        this.coachNotes.set(key, `(My voice is unavailable: ${err.message}. The analysis below is still from Stockfish.)`);
      }
      if (this.coachKey === key) this.coachKey = null;
      if (!this.disposed && this.tab === 'review') this.renderTab();
    }, 350);
  }

  banner(text) {
    let el = $(this.root, '.banner');
    if (!el) {
      el = document.createElement('div');
      el.className = 'banner';
      $(this.root, '.stage').prepend(el);
    }
    el.textContent = text;
    setTimeout(() => el.remove(), 8000);
  }

  showResult(over) {
    if (this.view !== null) return;
    const overlay = $(this.root, '.overlay');
    const mate = over.reason === 'Checkmate';
    const winner = over.winner && this.players[over.winner];
    const acc = accuracy(this.plies);
    const delay = mate ? 3800 : 400;
    this.resultTimer = setTimeout(() => {
      if (this.game.over !== over) return;
      overlay.hidden = false;
      overlay.innerHTML = `<div class="result ${mate ? 'mate' : ''}" role="dialog" aria-label="Game over">
        <p class="eyebrow">${escapeHtml(over.reason)}</p>
        <h2>${over.winner ? `${escapeHtml(winner.kind === 'human' ? 'You win' : `${playerName(winner)} wins`)}` : 'Draw'}</h2>
        <div class="faces">${['w', 'b'].map((c) => `<div class="${over.winner && over.winner !== c ? 'lost' : ''}">
          <div class="king">${pieceSvg('k', c, this.settings.pieces[c].set)}</div>
          <b>${escapeHtml(playerName(this.players[c]))}</b><span>${acc[c] == null ? '' : `${acc[c].toFixed(1)} accuracy`}</span></div>`).join(`<strong>${over.result.replaceAll('1/2', '½')}</strong>`)}</div>
        <div class="actions"><button class="btn primary" data-r="review">Review game</button><button class="btn" data-r="restart">Rematch</button><button class="btn" data-r="close">Close</button></div></div>`;
      overlay.onclick = (e) => {
        const r = e.target.closest('[data-r]')?.dataset.r;
        if (!r) return;
        overlay.hidden = true;
        if (r === 'restart') this.onRematch();
        if (r === 'review') this.onReview(this.game.record());
      };
    }, delay);
  }

  action(name) {
    const g = this.game;
    switch (name) {
      case 'pause':
        this.view = null;
        this.board.setPosition(this.fenAt(this.index));
        this.decorate(false);
        return g.setPaused(!g.paused);
      case 'undo': return g.undo();
      case 'restart': return this.onRematch();
      case 'resign': {
        const human = g.config.players.w.kind === 'human' ? 'w' : 'b';
        if (window.confirm('Resign this game?')) g.resign(human);
        return;
      }
      case 'first': return this.goTo(-1);
      case 'prev': return this.goTo(this.index - 1);
      case 'next': return this.goTo(this.index + 1);
      case 'last': return this.goTo(this.plies.length - 1);
      case 'flip':
        this.board.flip();
        this.renderPlayers();
        return this.renderEval();
      case 'sound':
        this.settings.sound = !this.settings.sound;
        saveSettings(this.settings);
        return this.renderControls();
      case 'pgn': return downloadPgn(this.live ? g.record() : this.data);
      case 'stats':
        this.statsOpen = !this.statsOpen;
        return this.renderTab();
      case 'replay': return this.replay();
      case 'deep': return this.deepReview();
      case 'exit': return this.onExit();
    }
  }

  replay() {
    if (this.replaying) return this.stopReplay();
    if (this.index >= this.plies.length - 1) this.goTo(-1);
    this.replaying = setInterval(() => {
      if (this.index >= this.plies.length - 1) return this.stopReplay();
      this.goTo(this.index + 1);
    }, 1300);
    this.renderControls();
  }

  stopReplay() {
    clearInterval(this.replaying);
    this.replaying = null;
    this.renderControls();
  }

  /** Re-runs Stockfish over a saved game at a higher depth and updates the classifications. */
  async deepReview() {
    if (this.deepProgress) return;
    const depth = Math.min(22, this.settings.depth + 4);
    const silent = { react: () => false, rewind() {}, dispose() {} };
    const worker = new Game(this.engine, silent, {
      players: { w: { kind: 'human' }, b: { kind: 'human' } }, depth, thinkMs: Math.max(4000, this.settings.thinkMs * 2),
    });
    this.deepWorker = worker;
    const chess = new Chess();
    const total = this.plies.length;
    try {
      for (let i = 0; i < total; i++) {
        if (this.disposed) return;
        this.deepProgress = `Analysing move ${i + 1} of ${total}…`;
        if (this.tab === 'review') this.renderTab();
        const old = this.plies[i];
        const move = chess.move({ from: old.from, to: old.to, promotion: old.promotion ?? undefined });
        worker.plies[i] = { ...old, cls: null, loss: 0 };
        await worker.judge(move, worker.plies[i], i);
        if (this.disposed) return;
        Object.assign(old, worker.plies[i]);
      }
      this.data.startEval = whiteEval(this.startFen, await worker.analyse(this.startFen));
      saveGame(this.data);
    } catch (err) {
      this.banner(`Analysis stopped: ${err.message}`);
    } finally {
      this.deepProgress = null;
      if (!this.disposed) { this.decorate(false); this.refresh(false); }
    }
  }

  key(e) {
    if (e.target.matches('input, select, textarea')) return;
    if (e.key === 'ArrowLeft') this.action('prev');
    else if (e.key === 'ArrowRight') this.action('next');
    else if (e.key === 'ArrowUp') this.action('first');
    else if (e.key === 'ArrowDown') this.action('last');
    else if (e.key === ' ' && this.live && !this.game.over && !e.target.matches('button')) this.action('pause');
    else return;
    e.preventDefault();
  }

  dispose() {
    this.disposed = true;
    this.deepWorker && (this.deepWorker.disposed = true);
    clearTimeout(this.resultTimer);
    clearTimeout(this.coachTimer);
    this.coachAbort?.abort();
    clearInterval(this.replaying);
    window.removeEventListener('keydown', this.keys);
    for (const [type, fn] of this.listeners) this.game.removeEventListener(type, fn);
  }
}

export function downloadPgn(record) {
  const url = URL.createObjectURL(new Blob([toPgn(record)], { type: 'application/x-chess-pgn' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `table-talk-${record.date.slice(0, 10)}-${record.id}.pgn`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
