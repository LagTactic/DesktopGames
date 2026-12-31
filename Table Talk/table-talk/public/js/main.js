// App shell: menu, setup, history, customisation and settings.
import { Engine } from './engine.js';
import { Game, playerName } from './game.js';
import { Director, Ollama } from './commentary.js';
import { PERSONALITIES } from './personalities.js';
import { MatchView, avatar, escapeHtml, downloadPgn } from './match-view.js';
import { Board } from './board.js';
import { Sounds } from './sound.js';
import { ui, personaIcon } from './icons.js';
import { face } from './faces.js';
import { PuzzleView } from './puzzle-view.js';
import { PIECE_SETS, pieceSvg } from './pieces.js';
import { THEMES, BOARD_FIELDS, PIECE_COLORS, WOOD_COLORS, boardTheme, applyBoardTheme, applyPieceColors } from './themes.js';
import { accuracy } from './analysis.js';
import { loadSettings, saveSettings, loadHistory, deleteGame, DEFAULT_SETTINGS } from './storage.js';

const settings = loadSettings();
const sounds = new Sounds(settings);
const app = document.getElementById('app');
let engine = null;
let match = null; // {game, view|null, root}
let current = null; // active MatchView
let screenId = 0;

const save = () => saveSettings(settings);
const applyUiTheme = () => { document.documentElement.dataset.theme = settings.uiTheme; };
const getEngine = () => (engine ??= new Engine());

async function installedModels() {
  try {
    return { models: await new Ollama(settings.ollamaBase).models(), error: null };
  } catch (err) {
    return { models: [], error: err.message };
  }
}

function screen(name, html) {
  screenId++;
  current?.dispose();
  current = null;
  if (match && name !== 'match') {
    match.game.setPaused(true);
    match.view = null;
  }
  document.querySelectorAll('[data-nav]').forEach((b) => b.classList.toggle('on', b.dataset.nav === name));
  app.className = `screen-${name}`;
  app.innerHTML = html;
  app.scrollTop = 0;
  window.scrollTo(0, 0);
  return app;
}

/* ---------- Home ---------- */
function home() {
  const { w, b } = settings.setup;
  const side = (p) => `<div class="face">${avatar(p)}<b>${escapeHtml(playerName(p))}</b><small>${p.kind === 'human' ? 'Human' : escapeHtml(p.model)}</small></div>`;
  const root = screen('home', `
    <div class="home">
      <div class="intro">
        <h1>Two minds.<br>One board.<br>No filter.</h1>
        <p>Stockfish plays the chess. Two local models do the talking.</p>
        <div class="actions">
          ${match && !match.game.over ? '<button class="btn primary big" data-go="resume">Resume match</button>' : ''}
          <button class="btn big ${match && !match.game.over ? '' : 'primary'}" data-go="watch">Watch two AIs</button>
          <button class="btn big" data-go="play">Play against an AI</button>
          <button class="btn big" data-go="puzzles">Puzzles</button>
        </div>
        <div class="matchup card"><h3>Last line-up</h3><div class="versus">${side(w)}<span>vs</span>${side(b)}</div>
          <button class="btn wide" data-go="start">Start this match</button></div>
        <p class="ollama-state" role="status">Checking Ollama…</p>
      </div>
      <div class="hero"></div>
    </div>`);
  const hero = root.querySelector('.hero');
  applyBoardTheme(hero, boardTheme(settings));
  const board = new Board(hero, { settings });
  board.setPosition('r1bq1rk1/pp2bppp/2n2n2/3p4/3N4/2N3P1/PP2PPBP/R1BQ1RK1 w - - 0 10');
  board.decorate({ last: { from: 'c6', to: 'e5' } });
  board.setPosition('r1bq1rk1/pp2bppp/5n2/3pn3/3N4/2N3P1/PP2PPBP/R1BQ1RK1 w - - 0 11');
  root.querySelectorAll('[data-go]').forEach((btn) => btn.addEventListener('click', () => {
    const go = btn.dataset.go;
    if (go === 'resume') return openMatch();
    if (go === 'start') return startMatch();
    if (go === 'puzzles') return puzzles();
    settings.setup.mode = go;
    setup();
  }));
  const id = screenId;
  installedModels().then(({ models, error }) => {
    if (id !== screenId) return;
    const el = root.querySelector('.ollama-state');
    const missing = [w, b].filter((p) => p.kind === 'ai' && !models.includes(p.model) && !models.includes(`${p.model}:latest`));
    el.textContent = error ? `${error}. Matches still play, but the AIs stay silent.`
      : missing.length ? `Not installed in Ollama: ${missing.map((p) => p.model).join(', ')}. Pick another model in match setup.`
        : 'Ollama is connected and both models are installed.';
    el.classList.toggle('bad', !!(error || missing.length));
  });
}

/* ---------- New game ---------- */
function setup() {
  const s = settings.setup;
  const playing = s.mode === 'play';
  let youAre = s.w.kind === 'human' ? 'w' : s.b.kind === 'human' ? 'b' : 'w';
  if (playing) {
    s[youAre].kind = 'human';
    s[youAre === 'w' ? 'b' : 'w'].kind = 'ai';
  } else s.w.kind = s.b.kind = 'ai';
  for (const c of ['w', 'b']) {
    s[c].personality ??= c === 'w' ? 'brilliant' : 'tricky';
    s[c].strength ??= PERSONALITIES[s[c].personality].strength;
    s[c].model ??= c === 'w' ? 'gemma4:12b' : 'bonsai-2:27b';
  }

  const sideCard = (c) => {
    const p = s[c];
    const title = c === 'w' ? 'White' : 'Black';
    if (p.kind === 'human') {
      return `<section class="card side-card"><h2>${title}</h2><div class="you"><div class="king">${pieceSvg('k', c, settings.pieces[c].set)}</div><p>That is you. Drag or click pieces to move.</p></div></section>`;
    }
    const options = (coaches) => Object.entries(PERSONALITIES).filter(([, q]) => !!q.coach === coaches).map(([id, q]) => `
      <button class="persona ${p.personality === id ? 'on' : ''}" data-side="${c}" data-persona="${id}" style="--c:${q.color}" aria-pressed="${p.personality === id}">
        <span class="avatar portrait" style="--c:${q.color}">${face(id)}<i class="pbadge">${personaIcon(id)}</i></span><span><b>${q.name}</b><small>${q.title}</small></span></button>`).join('');
    return `<section class="card side-card"><h2>${title}</h2><div class="personas">${options(false)}</div>
      <h3 class="group">Coaches</h3><div class="personas">${options(true)}</div>
      <p class="blurb">${PERSONALITIES[p.personality].blurb}</p>
      <p class="tastes"><b>Loves</b> ${PERSONALITIES[p.personality].likes}.<br><b>Hates</b> ${PERSONALITIES[p.personality].hates}.</p>
      <label class="field">Playing strength <output>${p.strength}</output>
        <input type="range" min="1" max="10" value="${p.strength}" data-side="${c}" data-key="strength"></label>
      <label class="field">Voice (Ollama model)<select data-side="${c}" data-key="model"><option>${escapeHtml(p.model)}</option></select></label></section>`;
  };

  const root = screen('setup', `
    <div class="page">
      <h1>New match</h1>
      <div class="segmented" role="group" aria-label="Mode">
        <button data-mode="watch" class="${playing ? '' : 'on'}">Watch AI against AI</button>
        <button data-mode="play" class="${playing ? 'on' : ''}">Play against an AI</button>
      </div>
      ${playing ? `<div class="segmented" role="group" aria-label="Your colour">
        <button data-you="w" class="${youAre === 'w' ? 'on' : ''}">I play White</button>
        <button data-you="b" class="${youAre === 'b' ? 'on' : ''}">I play Black</button></div>` : ''}
      <div class="sides">${sideCard('w')}${sideCard('b')}</div>
      <section class="card options">${matchOptions()}</section>
      <div class="actions"><button class="btn primary big" data-go="start">Start match</button>
        ${playing ? '' : '<button class="btn big" data-go="swap">Swap colours</button>'}</div>
    </div>`);

  const redo = () => { const y = window.scrollY; save(); setup(); window.scrollTo(0, y); };
  root.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { s.mode = b.dataset.mode; redo(); }; });
  root.querySelectorAll('[data-you]').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.you === youAre) return;
      [s.w, s.b] = [s.b, s.w];
      redo();
    };
  });
  root.querySelectorAll('[data-persona]').forEach((b) => {
    b.onclick = () => {
      const side = s[b.dataset.side];
      side.personality = b.dataset.persona;
      side.strength = PERSONALITIES[side.personality].strength;
      redo();
    };
  });
  root.querySelectorAll('[data-side][data-key]').forEach((input) => {
    input.oninput = () => {
      s[input.dataset.side][input.dataset.key] = input.type === 'range' ? Number(input.value) : input.value;
      const out = input.parentElement.querySelector('output');
      if (out) out.textContent = input.value;
      save();
    };
  });
  bindOptions(root);
  root.querySelector('[data-go="start"]').onclick = startMatch;
  root.querySelector('[data-go="swap"]')?.addEventListener('click', () => { [s.w, s.b] = [s.b, s.w]; redo(); });

  const id = screenId;
  installedModels().then(({ models }) => {
    if (id !== screenId) return;
    root.querySelectorAll('select[data-key="model"]').forEach((select) => {
      const chosen = s[select.dataset.side].model;
      const has = models.includes(chosen) || models.includes(`${chosen}:latest`);
      const list = [...new Set([chosen, ...models])];
      select.innerHTML = list.map((m) => `<option value="${escapeHtml(m)}" ${m === chosen ? 'selected' : ''}>${escapeHtml(m)}${m === chosen && !has ? ' (not installed)' : ''}</option>`).join('');
    });
  });
}

/* ---------- Shared option controls ---------- */
const range = (key, label, min, max, step, unit) => `<label class="field">${label} <output data-unit="${unit}">${show(settings[key], unit)}</output>
  <input type="range" min="${min}" max="${max}" step="${step}" value="${settings[key]}" data-setting="${key}"></label>`;
const show = (v, unit) => (unit === 's' ? `${(v / 1000).toFixed(1)} s` : unit === 'x' ? (v === 0 ? 'Off' : `${v}×`) : v);
const toggle = (key, label) => `<label class="toggle"><input type="checkbox" data-setting="${key}" ${settings[key] ? 'checked' : ''}> ${label}</label>`;
const matchOptions = () => `
  ${range('thinkMs', 'Stockfish thinking time', 500, 10000, 500, 's')}
  ${range('depth', 'Stockfish depth (analysis strength)', 8, 20, 1, '')}
  ${range('moveDelay', 'Minimum time per move', 500, 8000, 250, 's')}
  <label class="field">How much they talk<select data-setting="chattiness">
    ${[['quiet', 'Only the big moments'], ['normal', 'Normal'], ['chatty', 'Chatty']].map(([v, l]) => `<option value="${v}" ${settings.chattiness === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  ${toggle('modelPicks', 'Let each model choose among Stockfish’s sound moves')}
  ${toggle('waitForTalk', 'Let them finish talking before the next move')}`;

function bindOptions(root) {
  root.querySelectorAll('[data-setting]').forEach((input) => {
    input.addEventListener('input', () => {
      const key = input.dataset.setting;
      settings[key] = input.type === 'checkbox' ? input.checked : input.type === 'range' ? Number(input.value) : input.value;
      const out = input.parentElement.querySelector('output');
      if (out) out.textContent = show(settings[key], out.dataset.unit);
      save();
    });
  });
}

/* ---------- Match ---------- */
function startMatch() {
  save();
  if (match) match.game.dispose();
  match = null;
  const players = structuredClone({ w: settings.setup.w, b: settings.setup.b });
  let view = null;
  let game = null;
  const director = new Director({
    players,
    chattiness: settings.chattiness,
    base: settings.ollamaBase,
    onLine: (line) => (view && !view.disposed ? view.addLine(line) : game.lines.push(line)),
    onStatus: (color, state, detail) => {
      match.status[color] = { state, detail };
      if (view && !view.disposed) view.setModelStatus(color, state, detail);
    },
  });
  game = new Game(getEngine(), director, {
    players, depth: settings.depth, thinkMs: settings.thinkMs, moveDelay: settings.moveDelay,
    modelPicks: settings.modelPicks, pickTimeout: settings.pickTimeout, waitForTalk: settings.waitForTalk,
  });
  match = { game, status: {}, setView: (v) => { view = v; } };
  const opened = openMatch();
  director.prepare();
  opened.then(() => match?.game === game && game.start());
}

async function openMatch() {
  if (!match) return setup();
  const root = screen('match', '');
  const id = screenId;
  const view = new MatchView(root, {
    game: match.game, settings, sounds, engine,
    onExit: home,
    onRematch: startMatch,
    onReview: (record) => openReview(record),
  });
  current = view;
  match.setView(view);
  for (const [c, s] of Object.entries(match.status)) view.setModelStatus(c, s.state, s.detail);
  try {
    await engine.ready;
  } catch (err) {
    if (id === screenId) view.banner(`Stockfish could not start: ${err.message}`);
    throw err;
  }
}

function openReview(record, replay = false) {
  const root = screen('match', '');
  current = new MatchView(root, {
    record: structuredClone(record), settings, sounds, engine: getEngine(),
    onExit: history,
    onRematch: startMatch,
  });
  if (replay) current.replay();
}

/* ---------- History ---------- */
function history() {
  const games = loadHistory();
  const root = screen('history', `<div class="page"><h1>Match history</h1>
    ${games.length ? '<div class="games"></div>' : '<p class="empty">Finished and unfinished matches appear here.</p>'}</div>`);
  const list = root.querySelector('.games');
  for (const g of games) {
    const acc = accuracy(g.plies);
    const who = (c) => `<span class="face">${avatar(g.players[c])}<span><b>${escapeHtml(playerName(g.players[c]))}</b><small>${acc[c] == null ? '' : `${acc[c].toFixed(1)} accuracy`}</small></span></span>`;
    const row = document.createElement('article');
    row.className = 'card game-row';
    row.innerHTML = `${who('w')}<strong>${escapeHtml(g.result.replaceAll('1/2', '½'))}</strong>${who('b')}
      <span class="meta">${escapeHtml(g.reason)}<small>${new Date(g.date).toLocaleString()} · ${Math.ceil(g.plies.length / 2)} moves</small></span>
      <span class="actions"><button class="btn" data-a="review">Review</button><button class="btn" data-a="replay">Replay</button><button class="btn" data-a="pgn">PGN</button><button class="btn" data-a="delete">Delete</button></span>`;
    row.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'review') openReview(g);
      if (a === 'replay') openReview(g, true);
      if (a === 'pgn') downloadPgn(g);
      if (a === 'delete' && window.confirm('Delete this game from history?')) { deleteGame(g.id); history(); }
    });
    list.append(row);
  }
}

/* ---------- Board and pieces ---------- */
function customize() {
  const miniBoard = (theme) => `<span class="swatch" style="--l:${theme.light};--d:${theme.dark};--b:${theme.border}"></span>`;
  const themeButtons = [...Object.entries(THEMES), ['custom', { ...settings.custom, name: 'Your own' }]]
    .map(([id, th]) => `<button class="theme ${settings.theme === id ? 'on' : ''}" data-theme-id="${id}" aria-pressed="${settings.theme === id}">${miniBoard(th)}<span>${th.name}</span></button>`).join('');
  const fields = BOARD_FIELDS.map(([key, label]) => `<label class="colour"><input type="color" data-field="${key}" value="${boardTheme(settings)[key]}"><span>${label}</span></label>`).join('');
  const pieceCard = (c) => {
    const own = settings.pieces[c];
    const palette = own.set === 'wooden' ? WOOD_COLORS[c] : PIECE_COLORS[c];
    const sets = Object.entries(PIECE_SETS).map(([id, name]) => `
      <button class="set ${own.set === id ? 'on' : ''}" data-side="${c}" data-set="${id}" aria-pressed="${own.set === id}">
        <span class="preview">${['k', 'n', 'p'].map((p) => pieceSvg(p, c, id)).join('')}</span><span>${name}</span></button>`).join('');
    return `<section class="card"><h2>${c === 'w' ? 'White' : 'Black'} pieces</h2><div class="sets">${sets}</div>
      <div class="colours"><label class="colour"><input type="color" data-side="${c}" data-colour="fill" value="${own.fill || palette.fill}"><span>Body</span></label>
      <label class="colour"><input type="color" data-side="${c}" data-colour="line" value="${own.line || palette.line}"><span>Outline</span></label>
      <button class="btn small" data-side="${c}" data-reset>Set colours back</button></div>
      <div class="full-set">${['k', 'q', 'r', 'b', 'n', 'p'].map((p) => pieceSvg(p, c, own.set)).join('')}</div></section>`;
  };

  const root = screen('customize', `<div class="page"><h1>Board and pieces</h1>
    <div class="custom-grid">
      <div>
        <section class="card"><h2>Board theme</h2><div class="themes">${themeButtons}</div></section>
        <section class="card"><h2>Custom colours</h2><p class="hint">Changing any colour switches to your own theme.</p><div class="colours">${fields}</div></section>
      </div>
      <div class="live"><div class="live-board"></div></div>
    </div>
    <div class="sides">${pieceCard('w')}${pieceCard('b')}</div></div>`);

  const live = root.querySelector('.live-board');
  applyPieceColors(root, settings);
  applyBoardTheme(live, boardTheme(settings));
  // A position that shows every highlight: a check, a last move, and a selected piece.
  const board = new Board(live, { settings });
  board.setPosition('rnbqk2r/pppp1ppp/5n2/4p3/1bBPP3/8/PPP2PPP/RNBQK1NR w KQkq - 1 4');
  const preview = () => {
    board.decorate({ last: { from: 'f8', to: 'b4' } });
    board.select('c2');
  };
  preview();

  const redo = () => { const y = window.scrollY; save(); customize(); window.scrollTo(0, y); };
  root.querySelectorAll('[data-theme-id]').forEach((b) => { b.onclick = () => { settings.theme = b.dataset.themeId; redo(); }; });
  root.querySelectorAll('[data-field]').forEach((input) => {
    input.addEventListener('input', () => {
      if (settings.theme !== 'custom') {
        const from = boardTheme(settings);
        settings.custom = Object.fromEntries(BOARD_FIELDS.map(([k]) => [k, from[k]]));
        settings.theme = 'custom';
      }
      settings.custom[input.dataset.field] = input.value;
      applyBoardTheme(live, boardTheme(settings));
      save();
    });
    input.addEventListener('change', redo);
  });
  root.querySelectorAll('[data-set]').forEach((b) => {
    b.onclick = () => { settings.pieces[b.dataset.side] = { set: b.dataset.set, fill: null, line: null }; redo(); };
  });
  root.querySelectorAll('[data-colour]').forEach((input) => {
    input.addEventListener('input', () => {
      settings.pieces[input.dataset.side][input.dataset.colour] = input.value;
      applyPieceColors(root, settings);
      board.restyle();
      preview();
      save();
    });
  });
  root.querySelectorAll('[data-reset]').forEach((b) => {
    b.onclick = () => { Object.assign(settings.pieces[b.dataset.side], { fill: null, line: null }); redo(); };
  });
}

/* ---------- Settings ---------- */
function settingsScreen() {
  const root = screen('settings', `<div class="page narrow"><h1>Settings</h1>
    <section class="card"><h2>Appearance and sound</h2>
      <div class="segmented"><button data-ui="dark" class="${settings.uiTheme === 'dark' ? 'on' : ''}">Dark</button><button data-ui="light" class="${settings.uiTheme === 'light' ? 'on' : ''}">Light</button></div>
      ${range('animation', 'Animation length', 0, 2, 0.25, 'x')}
      ${toggle('sound', 'Board sounds')}${toggle('showEval', 'Show evaluation bar')}</section>
    <section class="card"><h2>Matches</h2><p class="hint">Applies from the next match.</p>${matchOptions()}
      ${range('pickTimeout', 'Longest wait for a model to choose a move', 2000, 30000, 1000, 's')}</section>
    <section class="card"><h2>Ollama</h2>
      <label class="field">Address (leave empty for this computer’s default, port 11434)
        <input type="url" data-setting="ollamaBase" placeholder="http://127.0.0.1:11434" value="${escapeHtml(settings.ollamaBase)}"></label>
      <label class="field">Coach voice model (used in game review)<input type="text" data-setting="coachModel" value="${escapeHtml(settings.coachModel)}"></label>
      <div class="actions"><button class="btn" data-test>Test connection</button></div><p class="test" role="status"></p></section>
    <div class="actions"><button class="btn" data-defaults>Restore default settings</button></div></div>`);
  bindOptions(root);
  root.querySelectorAll('[data-ui]').forEach((b) => {
    b.onclick = () => { settings.uiTheme = b.dataset.ui; save(); applyUiTheme(); settingsScreen(); };
  });
  root.querySelector('[data-test]').onclick = async () => {
    const out = root.querySelector('.test');
    out.textContent = 'Checking…';
    const { models, error } = await installedModels();
    out.textContent = error ?? (models.length ? `Connected. Installed: ${models.join(', ')}` : 'Connected, but no models are installed.');
  };
  root.querySelector('[data-defaults]').onclick = () => {
    if (!window.confirm('Restore all settings to their defaults? Match history is kept.')) return;
    Object.assign(settings, structuredClone(DEFAULT_SETTINGS));
    save();
    applyUiTheme();
    settingsScreen();
  };
}

document.querySelector('[data-brand]').innerHTML = ui('brand');
const puzzles = () => {
  const root = screen('puzzles', '');
  current = new PuzzleView(root, { settings, sounds, engine: getEngine() });
};
const routes = { home, setup, puzzles, history, customize, settings: settingsScreen };
document.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => routes[b.dataset.nav]()));
applyUiTheme();
home();
