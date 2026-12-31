// Ties the world together: camera, input, the frame loop, weather, and the
// bridge between what he says he'll do and what his body does.
import * as world from './world.js';
import * as art from './art.js';
import { Environment, season } from './environment.js';
import { Character } from './character.js';
import { Boards } from './games/boards.js';
import { Brain } from './brain.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';
import { wizardSprite } from './wizard.js';
import { playFarewell } from './farewell.js';
import { Things, KINDS, iconFor } from './things.js';

const { iso, unIso, SPOTS, LANDMARKS, CHESS, TTT, N, walkable, nearestWalkable } = world;
const WW = world.ART_W * 2, WH = world.ART_H * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const screen = document.getElementById('screen');
const sctx = screen.getContext('2d');
const buffer = art.canvas(WW, WH);
const bctx = buffer.getContext('2d');

const env = new Environment();
const actor = new Character(env);
// the old wizard keeps to quieter pastimes
const wizard = new Character(env, {
  art: wizardSprite, umbrella: false, start: { u: 11.4, v: 9.4 },
  likes: [['wander', 2.5], ['tree', 2], ['bench', 1.4], ['campfire', 2], ['lamp', 1], ['lookout', 2.2], ['pond', 1.2], ['flowers', 0.8], ['around', 2], ['rest', 1], ['approach', 0.5]],
});
const sound = new Sound();

// Preview a time or sky without waiting for it: ?at=22:30&sky=snow&temp=-2
const params = new URLSearchParams(location.search);
if (params.has('at')) { const [h, m] = params.get('at').split(':').map(Number); env.override = { minutes: h * 60 + (m || 0) }; }

let config = { weather: {}, character: {}, games: {}, memory: {}, ai: {} };
let place = null;
let weatherState = 'unknown';
let weatherAt = 0;
const PLACE_KEY = 'little-world.place';
const stored = () => { try { return JSON.parse(localStorage.getItem(PLACE_KEY)); } catch { return null; } };
const storePlace = (p) => { try { localStorage.setItem(PLACE_KEY, JSON.stringify(p)); } catch { /* ignore */ } };

// ---- scenery ----------------------------------------------------------------
let scenery = null;
function buildScenery() {
  const s = season(env.now(), env.latitude);
  if (scenery?.season === s) return;
  scenery = { season: s, ...world.paintGround(s), props: world.buildProps(s), tufts: world.buildTufts(s), tree: art.bigTree(s) };
}

// ---- camera -----------------------------------------------------------------
const cam = { x: 720, y: 500, zoom: 1 };
const goal = { x: 720, y: 500, zoom: 1 };
let vw = 0, vh = 0, dpr = 1, savedView = null;
const fitZoom = () => Math.min(vw / 1300, vh / 780);
const homeView = () => ({ x: 720, y: 505, zoom: clamp(fitZoom() * 1.08, 0.55, 5) });

function resize() {
  const first = !vw;
  vw = window.innerWidth; vh = window.innerHeight; dpr = window.devicePixelRatio || 1;
  screen.width = Math.round(vw * dpr); screen.height = Math.round(vh * dpr);
  if (first) { Object.assign(goal, homeView()); Object.assign(cam, goal); }
}
window.addEventListener('resize', resize);
resize();

function limit() {
  goal.zoom = clamp(goal.zoom, Math.max(0.4, fitZoom() * 0.75), 6);
  goal.x = clamp(goal.x, 180, WW - 180);
  goal.y = clamp(goal.y, 180, WH - 120);
}
// the island floats, so clicks and bubbles have to float with it
const bobbing = () => Math.sin(env.t * 0.45) * 2.5 * cam.zoom;
const toArt = (sx, sy) => ({ x: ((sx - vw / 2) / cam.zoom + cam.x) / 2, y: ((sy - bobbing() - vh / 2) / cam.zoom + cam.y) / 2 });
const toScreen = (ax, ay) => ({ x: (ax * 2 - cam.x) * cam.zoom + vw / 2, y: (ay * 2 - cam.y) * cam.zoom + vh / 2 + bobbing() });

function zoomAt(factor, sx = vw / 2, sy = vh / 2) {
  const before = { x: (sx - vw / 2) / goal.zoom + goal.x, y: (sy - vh / 2) / goal.zoom + goal.y };
  goal.zoom *= factor;
  limit();
  goal.x = before.x - (sx - vw / 2) / goal.zoom;
  goal.y = before.y - (sy - vh / 2) / goal.zoom;
  limit();
}

// ---- the player -------------------------------------------------------------
const mouse = { x: 0, y: 0, inside: false, movedAt: 0, down: null };
let lastInput = Date.now();
let pointed = null;       // { name, u, v, at }
let marker = null;        // ring where the player clicked
let pokes = [];
const keys = new Set();

const pointerTile = (maxAge = 30000) => {
  if (!mouse.inside || Date.now() - mouse.movedAt > maxAge) return pointed && Date.now() - pointed.at < maxAge ? pointed : null;
  const a = toArt(mouse.x, mouse.y), t = unIso(a.x, a.y);
  return world.inIsland(t.u, t.v) ? t : null;
};
const cameraTile = () => { const t = unIso(cam.x / 2, cam.y / 2); return { u: clamp(t.u, 1.5, N - 1.5), v: clamp(t.v, 1.5, N - 1.5) }; };
const hooksFor = (body, other) => ({
  camera: cameraTile, pointer: () => pointerTile(12000), avoid: () => other.where,
  fishSpot: () => things.fishSpot(body),
  caught: (what) => mindOf(body).notice('caught', `You were fishing and pulled up ${what}.`, { gap: 30 }),
  beep: () => sound.play('beep'),
});
actor.hooks = hooksFor(actor, wizard);
wizard.hooks = hooksFor(wizard, actor);
const mindOf = (body) => (body === actor ? brain : sage);

// what the player has conjured
const things = new Things({
  bodies: { him: actor, wizard },
  hooks: {
    busy: (body) => body === actor && !!boards.active,
    given: (key, sentence) => (key === 'him' ? brain : sage).notice('given', sentence, { important: true }),
    sound: (name) => sound.play(name),
    note: (text) => ui.note(text, 3),
  },
});

function landmarkAt(x, y) {
  let best = null, bd = 1;
  for (const [name, u, v, r] of LANDMARKS) {
    const p = iso(u, v);
    const d = Math.hypot(x - p.x, (y - p.y + r * 0.3) * 1.3) / r;
    if (d < bd) { bd = d; best = name; }
  }
  return best;
}
const nearestSpot = (u, v, within = 2.6) => {
  let best = null, bd = within;
  for (const s of Object.values(SPOTS)) { const d = Math.hypot(s.u - u, s.v - v); if (d < bd) { bd = d; best = s.label; } }
  return best;
};

// ---- interface, mind, games ---------------------------------------------------
const ui = new UI({
  onSend: (text, to) => {
    if (text.startsWith('/')) return command(text);
    const [mind, other] = to === 'wizard' ? [sage, brain] : [brain, sage];
    other.background?.abort();
    if (to === 'wizard') attend();
    return mind.talk(text);
  },
  onBye: () => sayGoodbye(),
  onGame: (what) => {
    if (what === 'leave') boards.leave();
    else if (boards.active) boards.start(boards.active, { fresh: true });
  },
});

let lastGameRemark = 0;
const boards = new Boards(actor, {
  started: (detail) => brain.notice('game_started', detail, { important: true }),
  move: (detail, notable, who) => {
    if (Date.now() - lastGameRemark < 14000) return;
    if (Math.random() > (notable ? 0.85 : who === 'him' ? 0.3 : 0.12)) return;
    lastGameRemark = Date.now();
    brain.notice('game_move', detail, { important: true });
  },
  over: (detail) => { brain.note('world', detail); brain.notice('game_over', detail, { important: true }); },
  changed: () => { updateGameLine(); frameGame(); },
  promote: () => ui.promote(),
  sound: (n) => sound.play(n),
});

function updateGameLine() {
  if (!boards.active) return ui.game(null);
  const chessing = boards.active === 'chess';
  const g = chessing ? boards.chess : boards.ttt;
  const turn = !boards.ready ? 'he is on his way' : g.over ? g.over : boards.yourTurn || (chessing ? g.s.turn === g.player : g.turn === g.player) ? 'your move' : 'his move';
  ui.game({ text: `${chessing ? 'chess' : 'tic-tac-toe'} · ${turn}`, over: !!g.over });
}

let framed = null;
function frameGame() {
  if (boards.active === framed) return;
  if (boards.active) {
    if (!framed) savedView = { ...goal };
    const c = boards.active === 'chess' ? iso(CHESS.u + 3.2, CHESS.v + 3.0) : iso(TTT.u + 1.4, TTT.v + 1.2);
    goal.x = c.x * 2; goal.y = c.y * 2 - 6;
    goal.zoom = boards.active === 'chess' ? Math.min(vw / 520, vh / 340) : Math.min(vw / 420, vh / 290);
  } else if (savedView) Object.assign(goal, savedView);
  framed = boards.active;
  limit();
}

const brain = new Brain({ ui, world: () => describeWorld(actor), perform, fallback: (t) => fallback(t, actor), inGame: () => !!boards.active, trouble: () => watchMind() });

// the wizard has his own memory and his own bubble, and only speaks when you deal with him
const wizardVoice = {
  say: (t) => { ui.say(t, 'wizard'); wizard.stayPut(Math.max(12, t.length * 0.1)); },
  thinking: (on) => ui.thinking(on, 'wizard'),
  log: (who, t) => ui.log(who === 'you' ? 'wizard' : who, t),
  note: (t, seconds) => ui.note(t.replace(/^He can't find his words/, "The wizard can't find his words"), seconds),
  get typing() { return ui.typing; },
};
const sage = new Brain({
  who: 'wizard', ui: wizardVoice, world: () => describeWorld(wizard),
  perform: (a) => perform(a, wizard), fallback: (t) => fallback(t, wizard), inGame: () => false, trouble: () => watchMind(),
});

/** Someone wants a word with the wizard: he stops and turns to listen. */
function attend() {
  if (wizard.airborne) return;
  wizard.interrupt();
  wizard.stayPut(30);
  wizard.hold(20, 'stand', { face: 'S', eye: 'up', doing: 'listening to the player' });
}

// ---- what he is told about his situation ------------------------------------
const fahrenheit = () => config.weather.units === 'fahrenheit' || (config.weather.units !== 'celsius' && /-US$/i.test(navigator.language));
const degrees = (c) => (fahrenheit() ? `${Math.round((c * 9) / 5 + 32)}°F` : `${Math.round(c)}°C`);

function describeWorld(body = actor) {
  const now = env.now(), w = env.weather;
  const idle = Math.round((Date.now() - lastInput) / 1000);
  let activity = idle > 300 ? `away or busy for ${Math.round(idle / 60)} minutes` : idle > 60 ? 'quiet for a minute or so' : 'watching';
  const onHim = toScreen(body.pos.x, body.pos.y);
  if (cam.zoom > homeView().zoom * 1.6 && Math.hypot(onHim.x - vw / 2, onHim.y - vh / 2) < vh * 0.3) activity += ', zoomed in close on you';
  if (pointed && Date.now() - pointed.at < 60000) activity += `, recently clicked on ${pointed.name}`;
  const p = pointerTile(20000);
  let feel = '';
  if (w) feel = w.feelsC < 3 ? 'cold' : w.feelsC < 12 ? 'chilly' : w.feelsC > 30 ? 'hot' : w.feelsC > 23 ? 'warm' : 'mild';
  return {
    time: now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
    phase: env.partOfDay(),
    date: now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }),
    season: season(now, env.latitude),
    weather: w ? `${degrees(w.tempC)} (feels like ${degrees(w.feelsC)}, ${feel}), ${w.description}, wind ${Math.round(w.windKmh)} km/h${place?.name ? `, where the player is (${place.name})` : ''}. Your island has the same weather.` : null,
    forecast: w?.precipChance != null ? `${w.precipChance}% chance of rain or snow in the next few hours; ${w.nextKinds?.join(', ')}` : null,
    doing: `${body.doing}${body.wantsUmbrella() ? ', holding an umbrella' : ''}`,
    near: nearestSpot(body.u, body.v),
    things: things.describe(body),
    others: body === actor
      ? `an old wizard who also lives here, ${wizard.doing}, near ${nearestSpot(wizard.u, wizard.v) || 'open grass'}`
      : `the small hooded one, ${actor.doing}, near ${nearestSpot(actor.u, actor.v) || 'open grass'}`,
    pointer: p ? `near ${nearestSpot(p.u, p.v, 3) || 'open grass'}` : null,
    playerActivity: activity,
    game: boards.describe(),
  };
}

// ---- doing what he says he'll do ----------------------------------------------
function perform(actions, body = actor) {
  const his = body === actor;          // only the little one plays the board games
  // in mid-air there's nothing to walk on
  if (body.airborne) actions = actions.filter((a) => ['emote', 'set_city', 'remember'].includes(a.type));
  // already at the board: don't let "go to the chessboard" end the game he is in
  if (his && boards.active) {
    const board = boards.active === 'chess' ? 'chessboard' : 'tictactoe';
    actions = actions.filter((a) => !((a.type === 'go' || a.type === 'sit') && [board, ''].includes(String(a.target || '').toLowerCase())));
  }
  // no rod, no fishing
  actions = actions.filter((a) => !(a.type === 'fish' && !body.has.has('rod')) && !(a.type === 'play_handheld' && !body.has.has('handheld')));
  const moving = actions.some((a) => ['go', 'sit', 'stand', 'follow', 'stop', 'fish', 'play_handheld'].includes(a.type));
  if (moving) {
    if (his && boards.active) boards.leave();
    body.interrupt();
    body.mode = 'free';
  }
  let went = null;
  for (const { type, target = '' } of actions) {
    const t = target.toLowerCase().trim();
    if (type === 'go') {
      went = t;
      if (SPOTS[t]) { body.goTo(t); body.hold(14, 'stand', { doing: `standing by ${SPOTS[t].label}` }); }
      else if (t === 'player') body.comeTo(pointerTile(20000) || cameraTile());
      else if (t === 'pointer') {
        const p = pointerTile(90000) || cameraTile();
        const near = nearestWalkable(p.u + 0.5, p.v + 0.5);
        body.walk(near.u, near.v).call(() => body.faceTile(p.u, p.v)).hold(8, 'stand', { eye: 'down', doing: 'looking at what the player is pointing at' });
      } else {
        let u, v, i = 0;
        do { u = 2 + Math.random() * 16; v = 2 + Math.random() * 16; } while (!walkable(u, v) && ++i < 40);
        body.walk(u, v).hold(4);
      }
    } else if (type === 'fish') {
      body.fish(things.fishSpot(body));
      break;                             // he's settled there; anything after would wait for ages
    } else if (type === 'play_handheld') {
      body.play();
      break;
    } else if (type === 'sit') {
      if (SPOTS[t] && went !== t) body.goTo(t);
      body.sit(75);
    } else if (type === 'follow') {
      body.startFollow();
    } else if (type === 'stop') {
      body.mode = 'stay';
      body.stayUntil = performance.now() + 90000;
      body.doing = 'staying put because the player asked';
    } else if (type === 'stand') {
      body.hold(6, 'stand', { face: 'S' });
    } else if (type === 'wave') {
      if (his && boards.active) body.setEmote('wave', 1.6);
      else { body.hold(1.8, 'wave', { face: 'S' }); }
    } else if (type === 'look') {
      if (his && boards.active) continue;
      if (t === 'sky') body.hold(4, 'stand', { eye: 'up' });
      else if (t === 'player') body.hold(3, 'stand', { face: 'S', eye: 'up' });
      else {
        const p = t === 'pointer' ? pointerTile(90000) : SPOTS[t];
        if (p) body.call(() => body.faceTile(p.u, p.v)).hold(4, 'stand');
      }
    } else if (type === 'emote') {
      body.setEmote(t || 'happy', 2.5);
    } else if (type === 'play_chess' && his) {
      boards.start('chess', { black: t === 'black', fresh: t === 'new' });
    } else if (type === 'play_tictactoe' && his) {
      boards.start('ttt', { fresh: t === 'new' });
    } else if (type === 'end_game' && his) {
      boards.end();
    } else if (type === 'umbrella') {
      body.umbrellaWanted = !/away|close|down|off/.test(t);
    } else if (type === 'set_city' && target) {
      setCity(target).catch((e) => ui.note(e.message));
    }
  }
}

// Only used when the model can't be reached: plain gestures still work, silently.
function fallback(text, body = actor) {
  const t = text.toLowerCase();
  const rules = [
    [/\bfish/, [{ type: 'fish' }]],
    [/video ?game|pocket game|handheld/, [{ type: 'play_handheld' }]],
    [/chess/, [{ type: 'play_chess' }]],
    [/tic.?tac|noughts|play with me/, [{ type: 'play_tictactoe' }]],
    [/follow/, [{ type: 'follow' }]],
    [/come.*look|look at this/, [{ type: 'go', target: 'pointer' }]],
    [/come|over here/, [{ type: 'go', target: 'player' }]],
    [/\b(stop|stay|wait)\b/, [{ type: 'stop' }]],
    [/sit.*(tree|bench|pond|fire)/, [{ type: 'sit', target: /tree/.test(t) ? 'tree' : /bench/.test(t) ? 'bench' : /pond/.test(t) ? 'pond' : 'campfire' }]],
    [/\bsit\b/, [{ type: 'sit' }]],
  ];
  const hit = rules.find(([re]) => re.test(t));
  if (hit) perform(hit[1], body);
  return !!hit;
}

function command(text) {
  const [name, ...rest] = text.slice(1).split(' ');
  const arg = rest.join(' ').trim();
  if (name === 'city' && arg) setCity(arg).catch((e) => ui.note(e.message));
  else if (name === 'forget') { brain.forget(); sage.forget(); ui.clearLog(); ui.note('They have forgotten what you told them.'); }
  else if (name === 'bye' || name === 'quit') sayGoodbye();
  else if (name === 'weather') askWhere();
  else if (name === 'setup') { setupHidden = false; watchMind(true); }
  else ui.toggle('help');
}

// ---- weather ----------------------------------------------------------------
async function refreshWeather() {
  if (params.has('sky')) return;
  if (!place) return;
  try {
    const res = await fetch(`/api/weather?lat=${place.latitude}&lon=${place.longitude}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    const before = env.weather;
    env.latitude = place.latitude;
    env.setWeather(data);
    weatherState = 'ok';
    weatherAt = Date.now();
    if (before && (before.kind !== data.kind || Math.abs(before.tempC - data.tempC) >= 6)) {
      brain.notice('weather_changed', `it was ${before.description}, ${degrees(before.tempC)}; now ${data.description}, ${degrees(data.tempC)}`, { gap: 30 });
    }
  } catch (err) {
    // no internet is fine: say so once, and keep the last sky for a while
    if (weatherState !== 'error') ui.note(err.message || 'The weather could not be reached.');
    weatherState = 'error';
    if (env.weather && Date.now() - weatherAt > 45 * 60000) env.setWeather(null);
  }
}

async function setPlace(p) {
  place = p;
  storePlace(p);
  await refreshWeather();
}

const geolocate = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) return reject(new Error('unavailable'));
  navigator.geolocation.getCurrentPosition(
    (g) => resolve({ latitude: Math.round(g.coords.latitude * 100) / 100, longitude: Math.round(g.coords.longitude * 100) / 100, source: 'device' }),
    reject, { timeout: 15000, maximumAge: 600000 });
});

async function setCity(name) {
  const res = await fetch(`/api/geocode?name=${encodeURIComponent(name)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  await setPlace({ ...data, source: 'typed' });
  ui.note(`Weather now follows ${data.name}.`);
}

function askWhere() {
  ui.askLocation({
    geo: async () => setPlace(await geolocate()),
    city: setCity,
    skip: () => { storePlace({ skipped: true }); weatherState = 'skipped'; },
  });
}

async function startWeather() {
  if (params.has('sky')) {
    const kind = params.get('sky');
    const temp = Number(params.get('temp') ?? (kind === 'snow' ? -3 : 16));
    const desc = { clear: 'clear', cloudy: 'overcast', rain: 'rain', storm: 'thunderstorm', snow: 'snow', fog: 'foggy' }[kind] || kind;
    env.setWeather({ kind, description: desc, tempC: temp, feelsC: temp, intensity: 0.65, cloudCover: kind === 'clear' ? 8 : 90, windKmh: 12, preview: true });
    return;
  }
  if (config.weather.location) { await setPlace({ ...config.weather.location, source: 'config' }); return; }
  const saved = stored();
  if (saved?.latitude != null) {
    await setPlace(saved);
    // if they shared their device location before, follow them when they travel
    if (saved.source === 'device') {
      const perm = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null);
      if (perm?.state === 'granted') await setPlace(await geolocate());
    }
    return;
  }
  if (saved?.skipped) { weatherState = 'skipped'; return; }
  setTimeout(askWhere, 1800);
}

// ---- input ------------------------------------------------------------------
const touched = () => { lastInput = Date.now(); sound.start(); };

/** Which of them is under this point, front one first. */
function whoAt(a) {
  return [actor, wizard].filter((c) => {
    const p = c.pos;
    return !c.airborne && Math.abs(a.x - p.x) <= 9 && a.y <= p.y + 2 && a.y >= p.y - 21;
  }).sort((m, n) => n.pos.y - m.pos.y)[0] || null;
}

let carried = null;
let heldPet = null;

// ---- conjuring ----------------------------------------------------------------
let offering = null;       // { kind, from } while something is on the pointer
const tray = document.getElementById('tray');
const giveButton = document.getElementById('give');

function showTray(on = !tray.classList.contains('on')) {
  tray.classList.toggle('on', on);
  if (on) ui.hideAll();
  else offer(null);
}
function offer(kind, from = null) {
  offering = kind ? { kind, from } : null;
  screen.classList.toggle('offering', !!kind);
  for (const b of tray.querySelectorAll('[data-kind]')) b.classList.toggle('chosen', b.dataset.kind === kind);
}
/** Put the offered thing down at this point on the screen. */
function release(x, y) {
  const a = toArt(x, y);
  if (things.place(offering.kind, a, whoAt(a))) offer(null);
}

for (const [i, { id, label }] of KINDS.entries()) {
  const button = document.createElement('button');
  button.dataset.kind = id;
  button.title = `${label} (${i + 1})`;
  const icon = iconFor(id);
  const face = art.canvas(24, 20);
  face.getContext('2d').drawImage(icon, Math.round((24 - icon.width) / 2), Math.round((20 - icon.height) / 2));
  const name = document.createElement('span');
  name.textContent = label;
  button.append(face, name);
  button.addEventListener('pointerdown', (e) => { if (e.button === 0) { touched(); offer(id, { x: e.clientX, y: e.clientY }); } });
  button.addEventListener('click', (e) => { if (!e.detail) offer(id); });   // chosen with the keyboard
  document.getElementById('tray-items').append(button);
}
giveButton.addEventListener('click', () => { touched(); showTray(); giveButton.blur(); });
document.getElementById('take-back').addEventListener('click', () => { offer(null); things.takeAll(); });
// dragging straight out of the tray works too
window.addEventListener('pointerup', (e) => {
  const from = offering?.from;
  if (!from) return;
  offering.from = null;
  if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 8 && document.elementFromPoint(e.clientX, e.clientY) === screen) release(e.clientX, e.clientY);
});
window.addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });

/** The thing on the pointer, and a ring around whoever would receive it. */
function drawOffer(p) {
  if (!offering) return;
  const a = toArt(mouse.x, mouse.y);
  const who = whoAt(a);
  if (who) {
    const q = who.pos;
    for (let i = 0; i < 24; i++) p('rgba(255,236,190,0.9)', q.x + Math.cos((i / 24) * 6.283 + env.t) * 11, q.y + Math.sin((i / 24) * 6.283 + env.t) * 5);
  }
  const icon = iconFor(offering.kind);
  bctx.setTransform(1, 0, 0, 1, 0, 0);
  bctx.drawImage(icon, Math.round(a.x * 2 - icon.width / 2), Math.round(a.y * 2 - icon.height / 2));
  bctx.setTransform(2, 0, 0, 2, 0, 0);
}
screen.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (offering) return offer(null);
  things.dismiss(toArt(e.clientX, e.clientY));
});
const carrySeconds = () => config.character.carrySeconds ?? 60;

function pickUp(who, a) {
  carried = who;
  if (who === actor && boards.active) boards.leave();
  who.pickUp(a.x, a.y);
  screen.classList.add('carrying');
  sound.play('lift');
  (who === actor ? brain : sage).notice('picked_up', '', { gap: 20 });
}

function putDown() {
  if (heldPet) {
    const pet = heldPet;
    heldPet = null;
    screen.classList.remove('carrying');
    if (mouse.down?.pet === pet) mouse.down = null;
    if (things.pets.includes(pet)) things.drop(pet, whoAt({ x: pet.held.x, y: pet.held.y + 6 }));
    return;
  }
  const who = carried;
  if (!who) return;
  carried = null;
  screen.classList.remove('carrying');
  if (mouse.down?.who === who) mouse.down = null;
  const how = who.setDown(carrySeconds());
  if (how === 'placed') sound.play('move');
  if (how === 'fell') {
    // he has something to say once he has put himself back together
    setTimeout(() => (who === actor ? brain : sage).notice('fell', '', { important: true }), 3300);
  }
}

screen.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || leaving) return;
  touched();
  ui.hideAll();
  if (offering) return release(e.clientX, e.clientY);
  const a0 = toArt(e.clientX, e.clientY);
  const pet = things.petAt(a0);
  const who = pet ? null : whoAt(a0);
  mouse.down = { x: e.clientX, y: e.clientY, gx: goal.x, gy: goal.y, dragged: false, who, pet };
  screen.setPointerCapture(e.pointerId);
});
screen.addEventListener('pointermove', (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.inside = true; mouse.movedAt = Date.now();
  const d = mouse.down;
  if (!d) return;
  const a = toArt(e.clientX, e.clientY);
  if (!d.dragged && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) {
    d.dragged = true;
    if (d.who) pickUp(d.who, a);
    else if (d.pet) { heldPet = d.pet; heldPet.held = { x: a.x, y: a.y }; heldPet.path = []; screen.classList.add('carrying'); things.hooks.sound(heldPet.kind); }
    else screen.classList.add('dragging');
  }
  if (!d.dragged) return;
  if (d.who) d.who.carry(a.x, a.y);
  else if (d.pet) { if (d.pet.held) d.pet.held = { x: a.x, y: a.y }; }
  else { goal.x = d.gx - (e.clientX - d.x) / cam.zoom; goal.y = d.gy - (e.clientY - d.y) / cam.zoom; limit(); }
});
screen.addEventListener('pointerleave', () => { mouse.inside = false; });
const drop = () => { putDown(); mouse.down = null; screen.classList.remove('dragging'); };
screen.addEventListener('pointercancel', drop);
screen.addEventListener('lostpointercapture', drop);
window.addEventListener('blur', drop);
screen.addEventListener('pointerup', (e) => {
  const d = mouse.down;
  if (carried || heldPet) putDown();
  mouse.down = null;
  screen.classList.remove('dragging');
  if (d && !d.dragged && e.button === 0) {
    if (d.pet) things.stroke(d.pet);
    else click(toArt(e.clientX, e.clientY));
  }
});
screen.addEventListener('dblclick', (e) => {
  const a = toArt(e.clientX, e.clientY), t = unIso(a.x, a.y);
  if (boards.active || actor.airborne || whoAt(a) || things.petAt(a) || !world.inIsland(t.u, t.v)) return;
  actor.interrupt(); actor.mode = 'free';
  actor.comeTo(nearestWalkable(t.u, t.v));
});
screen.addEventListener('wheel', (e) => { e.preventDefault(); touched(); zoomAt(Math.exp(-e.deltaY * 0.0014), e.clientX, e.clientY); }, { passive: false });

function click(a) {
  const who = whoAt(a);
  if (who === actor) return poke();
  if (boards.active && boards.click(a.x, a.y)) return updateGameLine();
  if (who === wizard) {
    attend();
    sound.play('lift');
    return ui.open('wizard');
  }
  if (!actor.airborne && boards.click(a.x, a.y)) return updateGameLine();
  const t = unIso(a.x, a.y);
  const name = landmarkAt(a.x, a.y);
  if (!name && !world.inIsland(t.u, t.v)) return;
  marker = { x: a.x, y: a.y, age: 0 };
  pointed = { name: name || nearestSpot(t.u, t.v, 3) || 'a patch of grass', u: t.u, v: t.v, at: Date.now() };
  if (boards.active || actor.airborne) return;
  if (name === 'the chessboard') return boards.start('chess');
  if (name === 'the tic-tac-toe patch') return boards.start('ttt');
  if (!actor.task || actor.mode === 'free') {
    if (actor.pose !== 'sit') { actor.faceTile(t.u, t.v); }
    if (name && Math.random() < 0.45) brain.notice('pointed', name, { gap: 25 });
  }
}

function poke() {
  const now = Date.now();
  pokes = [...pokes.filter((t) => now - t < 60000), now];
  actor.setEmote('surprised', 0.9);
  if (actor.pose !== 'sit' && !boards.active) actor.face('S');
  sound.play('lift');
  brain.notice('poked', pokes.length > 1 ? `That is ${pokes.length} times in the last minute.` : '', { gap: 12 });
}

// ---- leaving ----------------------------------------------------------------
let leaving = false;

async function sayGoodbye() {
  if (leaving) return;
  leaving = true;
  drop();
  ui.close();
  showTray(false);
  things.save();
  clearTimeout(watching);
  for (const mind of [brain, sage]) { mind.background?.abort(); mind.remember(); }
  if (sound.ctx) sound.master.gain.linearRampToValueAtTime(0, sound.ctx.currentTime + 3);
  // they turn and wave while the bar comes down
  for (const c of [actor, wizard]) {
    if (c.airborne) continue;
    c.interrupt();
    c.stayPut(60);
    c.hold(20, 'wave', { face: 'S', eye: 'happy', doing: 'waving goodbye' });
  }
  const canvas = document.getElementById('farewell');
  await playFarewell(canvas);
  await fetch('/api/quit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(() => {});
  window.close();
  // a browser may refuse to close a window it did not open itself
  setTimeout(() => {
    const c = canvas.getContext('2d');
    c.fillStyle = 'rgba(236,230,216,0.55)';
    c.font = '13px ui-monospace, "Cascadia Mono", Consolas, monospace';
    c.textAlign = 'center';
    c.fillText('you can close this window now', window.innerWidth / 2, window.innerHeight - 40);
  }, 700);
}

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey || leaving) return;
  touched();
  const k = e.key.toLowerCase();
  if (k === 'enter') { if (e.target.tagName === 'BUTTON') return; e.preventDefault(); ui.open(); }
  else if (k === 'escape') { ui.close(); ui.hideAll(); showTray(false); }
  else if (k === 'g' && !e.repeat) showTray();
  else if (tray.classList.contains('on') && KINDS[Number(k) - 1]) offer(KINDS[Number(k) - 1].id);
  else if (k === '+' || k === '=') zoomAt(1.25);
  else if (k === '-') zoomAt(0.8);
  else if (k === '0') Object.assign(goal, homeView());
  else if (k === 'f') { const p = actor.pos; goal.x = p.x * 2; goal.y = p.y * 2 - 20; goal.zoom = Math.max(goal.zoom, homeView().zoom * 1.9); limit(); }
  else if (k === 'm') ui.note(sound.toggle() ? 'Sound off' : 'Sound on', 2);
  else if (k === 'l') ui.toggle('log');
  else if (k === 'q' && !e.repeat) sayGoodbye();
  else if (k === 'h' || k === '?') ui.toggle('help');
  else keys.add(k);
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

let hiddenAt = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); drop(); brain.remember(); sage.remember(); return; }
  refreshWeather();
  if (hiddenAt && Date.now() - hiddenAt > 4 * 60000) brain.notice('returned', `They were gone about ${Math.round((Date.now() - hiddenAt) / 60000)} minutes.`, { gap: 20 });
  hiddenAt = null;
});
window.addEventListener('pagehide', () => { brain.remember(); sage.remember(); });

// ---- frame ------------------------------------------------------------------
let last = performance.now(), slow = 0, phaseWas = null;

function update(dt) {
  const pan = (520 * dt) / cam.zoom;
  if (keys.has('a') || keys.has('arrowleft')) goal.x -= pan;
  if (keys.has('d') || keys.has('arrowright')) goal.x += pan;
  if (keys.has('w') || keys.has('arrowup')) goal.y -= pan;
  if (keys.has('s') || keys.has('arrowdown')) goal.y += pan;
  if (keys.size) limit();
  const k = 1 - Math.exp(-dt * 8);
  cam.x += (goal.x - cam.x) * k; cam.y += (goal.y - cam.y) * k; cam.zoom += (goal.zoom - cam.zoom) * k;

  env.update(dt);
  actor.update(dt);
  wizard.update(dt);
  things.update(dt);
  if (carried?.held && carried.held.time >= carrySeconds()) {
    ui.note(`${carried === actor ? 'He' : 'The wizard'} has wriggled free.`, 3);
    putDown();
  }
  boards.update(dt);
  sound.update(dt, env);
  if (marker && (marker.age += dt) > 0.7) marker = null;

  if ((slow += dt) > 1 && !leaving) {
    slow = 0;
    buildScenery();
    updateGameLine();
    brain.update((Date.now() - lastInput) / 1000, !!boards.active);
    const phase = env.phase();
    if (phaseWas && phase !== phaseWas && ['golden', 'night', 'dawn', 'morning'].includes(phase)) brain.notice('time_changed', env.partOfDay(), { gap: 60 });
    phaseWas = phase;
    const w = env.weather;
    const bits = [env.now().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase()];
    if (w) bits.push(`${degrees(w.tempC)}, ${w.description}${w.preview ? ' (preview)' : ''}`);
    else if (weatherState === 'skipped') bits.push('weather off  ( /weather )');
    else if (weatherState === 'error') bits.push('weather unavailable');
    if (!brain.ready) bits.push('mind asleep  ( /setup )');
    ui.status(bits.join('  ·  '));
  }
}

const artSpace = () => bctx.setTransform(2, 0, 0, 2, 0, 0);
const worldSpace = () => bctx.setTransform(1, 0, 0, 1, 0, 0);

function drawWorld() {
  const t = env.t, me = actor.pos, p = art.pen(bctx);
  worldSpace();
  bctx.imageSmoothingEnabled = false;
  bctx.clearRect(0, 0, WW, WH);
  // falling off the far side: drawn first, so the island passes in front of him
  for (const c of [actor, wizard]) if (c.fall?.behind) { worldSpace(); c.draw(bctx); }
  artSpace();
  bctx.drawImage(scenery.ground, 0, 0);
  if (env.snowCover > 0.01) { bctx.globalAlpha = env.snowCover; bctx.drawImage(scenery.snow, 0, 0); bctx.globalAlpha = 1; }
  env.drawGroundEffects(p);
  boards.drawMarks(p, mouse.inside ? toArt(mouse.x, mouse.y) : null, t);
  for (const f of scenery.props) if (f.flat) bctx.drawImage(f.img, f.x - f.ax, f.y - f.ay);
  if (marker) {
    const r = 3 + marker.age * 14, a = 0.8 * (1 - marker.age / 0.7);
    for (let i = 0; i < 14; i++) p(`rgba(244,234,206,${a})`, marker.x + Math.cos((i / 14) * 6.283) * r, marker.y + Math.sin((i / 14) * 6.283) * r * 0.5);
  }
  // soft contact shadows
  const shade = (x, y, rx) => p.ellipse('rgba(18,16,30,0.24)', x, y, rx, rx * 0.4);
  for (const f of scenery.props) if (!f.flat) shade(f.x + 2, f.y, f.img.width * 0.34);
  const tree = iso(world.TREE.u, world.TREE.v);
  p.ellipse('rgba(18,22,30,0.2)', tree.x + 6, tree.y + 2, 44, 20);
  for (const c of [actor, wizard]) {
    const at = c.held ? c.landing : c.pos;
    if (!c.seatLift && !c.fall) shade(at.x, at.y, c.held ? 6 : 7);
  }
  things.shadows(shade);

  const list = [];
  for (const f of scenery.props) if (!f.flat) list.push({ y: f.y, draw: () => { artSpace(); bctx.drawImage(f.img, Math.round(f.x - f.ax), Math.round(f.y - f.ay)); } });
  const sway = 0.5 + (env.wind || 0) * 1.6;
  for (const g of scenery.tufts) list.push({ y: g.y, draw: () => {
    artSpace();
    const dx = Math.round(Math.sin(t * (1.3 + sway) + g.phase + g.x * 0.04) * sway);
    bctx.drawImage(g.img, 0, 0, 12, 5, g.x - g.ax + dx, g.y - g.ay, 12, 5);
    bctx.drawImage(g.img, 0, 5, 12, 5, g.x - g.ax, g.y - g.ay + 5, 12, 5);
  } });
  for (const d of [...boards.drawables(), ...things.drawables()]) list.push({ y: d.y, draw: () => { worldSpace(); d.draw(bctx); } });
  for (const c of [actor, wizard]) {
    // the one in your hand is in front of everything; one falling past the far side is not listed
    if (c.fall?.behind) continue;
    list.push({ y: c.held || c.fall ? 1e6 : c.pos.y + (c.seatLift ? 8 : 0), draw: () => { worldSpace(); c.draw(bctx); } });
  }
  const tr = scenery.tree;
  list.push({ y: tree.y, draw: () => {
    artSpace();
    bctx.drawImage(tr.trunk, Math.round(tree.x - tr.ax), Math.round(tree.y - tr.ay));
    // thin the leaves if he walks behind them
    const hidden = [actor, wizard].some(({ pos: q }) => q.y < tree.y && q.y > tree.y - 92 && Math.abs(q.x - tree.x) < 48);
    bctx.globalAlpha = hidden ? 0.5 : 1;
    bctx.drawImage(tr.canopy, Math.round(tree.x - tr.ax + Math.sin(t * 0.9) * sway * 0.8), Math.round(tree.y - tr.ay));
    bctx.globalAlpha = 1;
  } });
  list.sort((a, b) => a.y - b.y);
  for (const d of list) d.draw();

  artSpace();
  env.drawAir(p);
  worldSpace();
  const lit = [actor, wizard].filter((c) => !c.fall).map((c) => ({ x: c.pos.x, y: c.pos.y - (c.pose === 'sit' ? 8 : 11), r: 13, color: [180, 190, 220], a: 0.6 }));
  // the little screen lights their faces
  for (const c of [actor, wizard]) if (c.activity?.kind === 'game') lit.push({ x: c.pos.x, y: c.pos.y - 6, r: 16, color: [160, 220, 180], a: 0.7 });
  for (const pet of things.pets) lit.push({ x: pet.pos.x, y: pet.pos.y - 4, r: 8, color: [190, 180, 200], a: 0.45 });
  env.applyLight(bctx, buffer, lit);
  artSpace();
  const fire = iso(world.FIRE.u, world.FIRE.v);
  // the flame sits behind him when he is in front of it
  if (!(me.y > fire.y && Math.abs(me.x - fire.x) < 9 && me.y - fire.y < 18)) art.flame(bctx, fire.x, fire.y - 2, t, env.fireStrength);
  env.drawGlows(p);
  for (const c of [actor, wizard]) { c.drawEmote(p); c.drawMagic(p); }
  things.drawMarks(p, t);
  drawOffer(p);
  worldSpace();
}

function render(dt) {
  sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  sctx.imageSmoothingEnabled = false;
  env.drawSky(sctx, vw, vh, cam);
  drawWorld();
  const snap = (v) => Math.round(v * dpr) / dpr;
  const bob = bobbing();
  sctx.drawImage(buffer, snap(vw / 2 - cam.x * cam.zoom), snap(vh / 2 - cam.y * cam.zoom + bob), WW * cam.zoom, WH * cam.zoom);
  env.drawWeather(sctx, vw, vh, dt, cam.zoom);
  const head = (c, up) => toScreen(c.pos.x, c.pos.y - up);
  ui.update(dt, { him: head(actor, actor.wantsUmbrella() ? 27 : 21), wizard: head(wizard, 23) }, () => sound.play('blip'));
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  update(dt);
  render(dt);
  requestAnimationFrame(frame);
}

// ---- start ------------------------------------------------------------------
async function status() {
  const res = await fetch('/api/status');
  config = await res.json();
  brain.configure(config);
  sage.configure(config);
  things.restore(config.memory?.rememberBetweenVisits !== false);
  boards.difficulty = config.games?.chessDifficulty || 'gentle';
  return config;
}

// ---- is his mind there? -------------------------------------------------------
let watching = null, greeted = false, setupHidden = false, wasMissing = false;

/** Keep checking until Ollama and the model are there, explaining what is missing. */
async function watchMind(show = false) {
  clearTimeout(watching);
  let ai;
  try { ai = (await status()).ai; } catch {
    ui.note('The little server has stopped. Start it again with start.bat (or: npm start).', 10);
    watching = setTimeout(watchMind, 5000);
    return;
  }
  if (ai.ready) {
    ui.setup(null);
    if (wasMissing) ui.note('He found his voice.');
    wasMissing = false;
    if (show) ui.note(`${ai.detail}${ai.gpuPercent != null ? `, ${ai.gpuPercent}% on the graphics card` : ''}`, 8);
    if (!greeted) greetWhenReady();
    return;
  }
  if (!wasMissing) setupHidden = false;
  wasMissing = true;
  // "hide" sticks until something changes or you type /setup
  if (show || !setupHidden) {
    ui.setup(ai, {
      download: async () => {
        await fetch('/api/setup/download', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(() => {});
        watchMind();
      },
      check: () => { ui.note('Checking…', 2); watchMind(); },
    });
    setupHidden = !ui.setupOpen;
  }
  watching = setTimeout(async () => { setupHidden = !ui.setupOpen; watchMind(); }, ai.download?.active ? 1000 : 5000);
}

function greetWhenReady() {
  greeted = true;
  // wait briefly for the weather so his first words can be about the real sky
  const started = Date.now();
  const wait = setInterval(() => {
    if (env.weather || weatherState !== 'unknown' || Date.now() - started > 14000) { clearInterval(wait); greet(); }
  }, 500);
}

async function greet() {
  const since = brain.lastSeen ? (Date.now() - brain.lastSeen) / 60000 : null;
  const detail = since === null ? 'You have not met this player before, as far as you remember.'
    : since < 10 ? 'You saw them only a few minutes ago.'
      : since < 1440 ? `You last saw them about ${since < 90 ? `${Math.round(since)} minutes` : `${Math.round(since / 60)} hours`} ago.`
        : `You have not seen them in ${Math.round(since / 1440)} day(s).`;
  brain.remember();
  await brain.notice('arrived', detail, { important: true });
}

async function main() {
  buildScenery();
  requestAnimationFrame(frame);
  try { await status(); } catch { /* watchMind says so */ }
  if (config.configError) ui.note(config.configError, 12);
  startWeather().catch(() => {});
  watchMind();
  setInterval(refreshWeather, Math.max(5, config.weather.refreshMinutes || 10) * 60000);
}

// handy for testing and tinkering from the browser console
window.world = { things, actor, wizard, sage, sayGoodbye, boards, brain, env, cam, goal, toScreen, iso, perform };
main();
