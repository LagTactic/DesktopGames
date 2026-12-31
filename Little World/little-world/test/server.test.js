import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fakeOllama } from './fake-model.js';
import { createServer } from '../server/server.js';
import { parseReply, diagnose, localBase, olderThan, startDownload, download } from '../server/ollama.js';
import { sanitizeReply, buildMessages, schemaFor } from '../server/prompt.js';
import { normalize } from '../server/weather.js';

const log = [];
const state = {};
const model = fakeOllama(log, state);
const original = structuredClone(state);
let quits = 0;
const app = createServer({ onQuit: () => quits++ });
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lw-')), 'config.json');
let modelUrl, appUrl, cfg;
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));
const configure = (ollama = {}) => {
  cfg = { baseUrl: modelUrl, model: 'gemma4:12b', autoStart: false, ...ollama };
  fs.writeFileSync(tmp, JSON.stringify({ ollama: cfg }));
};
const post = (route, body, headers = {}) => fetch(appUrl + route, {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
});
const talk = (text, history = []) => post('/api/character', {
  event: { type: 'player_said', text }, world: { weather: '4°C, rain' }, facts: ['likes tea'], history,
});

before(async () => {
  process.env.LITTLE_WORLD_CONFIG = tmp;
  process.env.LITTLE_WORLD_OLLAMA_BIN = '';
  modelUrl = await listen(model);
  appUrl = await listen(app);
});
beforeEach(() => { Object.assign(state, structuredClone(original)); configure(); log.length = 0; });
after(() => { model.close(); app.close(); });

test('a sentence goes to /api/chat as a real conversation, with structured output', async () => {
  const res = await talk('go sit by the tree', [
    { who: 'player', text: 'hello' },
    { who: 'you', text: 'Oh. Hi.', actions: [{ type: 'wave', target: '' }] },
  ]);
  const data = await res.json();
  assert.equal(res.status, 200, JSON.stringify(data));
  assert.deepEqual(data.actions.map((a) => a.type), ['go', 'sit']);
  const sent = log.find((l) => l.url === '/api/chat');
  assert.equal(sent.body.model, 'gemma4:12b');
  assert.equal(sent.body.stream, false);
  assert.equal(sent.body.think, false);
  assert.equal(sent.body.options.num_ctx, 8192);
  assert.deepEqual(sent.body.format.required, ['say', 'actions', 'remember']);
  assert.deepEqual(sent.body.messages.map((m) => m.role), ['system', 'user', 'assistant', 'user']);
  assert.equal(JSON.parse(sent.body.messages[2].content).say, 'Oh. Hi.');
  assert.match(sent.body.messages.at(-1).content, /likes tea/);
  assert.match(sent.body.messages.at(-1).content, /4°C, rain/);
  assert.equal(sent.headers.authorization, undefined);
});

test('turns always alternate, whatever order things happened in', () => {
  const roles = buildMessages({}, {
    history: [{ who: 'you', text: 'Rain.' }, { who: 'you', text: 'Still rain.' }, { who: 'world', text: 'rain stopped' }, { who: 'player', text: 'hi' }],
    event: { type: 'player_said', text: 'you ok?' },
  }).map((m) => m.role);
  assert.deepEqual(roles, ['system', 'user', 'assistant', 'user', 'assistant', 'user']);
});

test('each thing that can be missing is named, with the fix', async () => {
  const gone = { ...cfg, baseUrl: 'http://127.0.0.1:1' };
  let ai = await diagnose(gone, { binary: null });
  assert.equal(ai.state, 'not_installed');
  assert.deepEqual(ai.commands, ['winget install -e --id Ollama.Ollama', 'ollama pull gemma4:12b']);
  assert.equal((await diagnose(gone, { binary: '/x/ollama' })).state, 'not_running');

  state.version = '0.20.0';
  assert.equal((await diagnose(cfg)).state, 'outdated');
  state.version = '0.40.26';

  state.models = [{ name: 'llama3.2:latest' }];
  ai = await diagnose(cfg);
  assert.equal(ai.state, 'model_missing');
  assert.equal(ai.canDownload, true);
  assert.match(ai.detail, /llama3\.2/);
  assert.deepEqual(ai.commands, ['ollama pull gemma4:12b']);

  state.models = [{ name: 'gemma4:12b' }];
  state.running = [{ name: 'gemma4:12b', size: 100, size_vram: 60 }];
  ai = await diagnose(cfg);
  assert.equal(ai.ready, true);
  assert.equal(ai.gpuPercent, 60);
});

test('cloud models and other computers are refused', async () => {
  state.models = [{ name: 'gemma4:31b-cloud' }, { name: 'sneaky:latest', remote_host: 'https://ollama.com' }];
  for (const name of ['gemma4:31b-cloud', 'sneaky']) assert.equal((await diagnose({ ...cfg, model: name })).state, 'cloud_model', name);
  assert.throws(() => localBase({ baseUrl: 'http://192.168.1.5:11434' }), { code: 'not_local' });
  assert.throws(() => localBase({ baseUrl: 'https://ollama.com' }), { code: 'not_local' });
  assert.equal(localBase({}), 'http://localhost:11434');
  configure({ baseUrl: 'https://ollama.com' });
  const res = await talk('hi');
  assert.equal((await res.json()).code, 'not_local');
});

test('problems while talking are readable', async () => {
  configure({ baseUrl: 'http://127.0.0.1:1' });
  let res = await talk('hi');
  assert.equal(res.status, 502);
  assert.equal((await res.json()).code, 'unreachable');
  configure({ model: 'nope:1b' });
  res = await talk('hi');
  const body = await res.json();
  assert.equal(body.code, 'model_missing');
  assert.match(body.error, /ollama pull nope:1b/);
});

test('the model can be downloaded from the app, with progress and errors', async () => {
  configure({ model: 'gemma4:e4b' });
  assert.equal((await post('/api/setup/download', { model: 'something-else' })).status, 202);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(log.find((l) => l.url === '/api/pull').body.model, 'gemma4:e4b');   // only the configured one
  assert.equal(download.percent, 100);
  assert.equal(download.error, null);
  assert.equal((await diagnose(cfg)).ready, true);
  state.pullFails = true;
  await startDownload(cfg);
  assert.match(download.error, /no space left/);
});

test('status reports the mind, and the model is loaded ahead of time', async () => {
  const status = await (await fetch(`${appUrl}/api/status`)).json();
  assert.equal(status.ai.ready, true);
  assert.equal(status.ai.model, 'gemma4:12b');
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(log.some((l) => l.url === '/api/chat' && l.body.messages.length === 0));
});

test('other websites cannot use the server', async () => {
  assert.equal((await post('/api/character', {}, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/api/setup/download', {}, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await fetch(`${appUrl}/api/setup/download`)).status, 415);
  const status = await new Promise((resolve) => http.get(`${appUrl}/api/status`, { headers: { host: 'evil.example' } }, (r) => { r.resume(); resolve(r.statusCode); }));
  assert.equal(status, 403);
  for (const p of ['/config.json', '/../config.json', '/%2e%2e/config.json', '/..%2fconfig.json']) {
    assert.notEqual((await fetch(appUrl + p)).status, 200, p);
  }
});

test('model output is never trusted', () => {
  assert.equal(parseReply('<think>hm</think>```json\n{"say":"hi"}\n```').say, 'hi');
  assert.equal(parseReply('just words').say, 'just words');
  assert.equal(parseReply('{"say": "cut off", "actions": [').say, 'cut off');
  const r = sanitizeReply({
    say: '*waves* "Oh."',
    actions: [{ type: 'format_disk' }, 'wave', { type: 'go', target: 'C:\\Windows' }, { type: 'go', target: 'Pond' },
      { type: 'set_city', target: 'http://evil/?q=1' }, { type: 'set_city', target: 'Saint-Étienne' }],
    remember: [3, 'x'],
  });
  assert.deepEqual(r.actions, [{ type: 'wave', target: '' }, { type: 'go', target: 'pond' }, { type: 'set_city', target: 'Saint-Étienne' }]);
  assert.doesNotMatch(r.say, /\*/);
  assert.deepEqual(r.remember, ['x']);
  assert.match(buildMessages({}, { event: { type: 'nonsense' } }).at(-1).content, /Weather: unknown/);
  assert.equal(olderThan('0.9.0', '0.30.5'), true);
  assert.equal(olderThan('0.40.26', '0.30.5'), false);
  assert.equal(olderThan('0.0.0', '0.30.5'), false);
});

test('weather is normalised', () => {
  const w = normalize({ utc_offset_seconds: 0, current: { temperature_2m: 3, apparent_temperature: 0, weather_code: 63, cloud_cover: 100, wind_speed_10m: 20, is_day: 0 },
    daily: { sunrise: ['2026-12-27T07:21'], sunset: ['2026-12-27T16:31'] },
    hourly: { time: ['2026-12-27T17:00', '2026-12-27T18:00'], precipitation_probability: [40, 90], weather_code: [61, 63] } }, Date.parse('2026-12-27T17:15:00Z'));
  assert.equal(w.kind, 'rain');
  assert.equal(w.sunset, '16:31');
  assert.equal(w.precipChance, 90);
});

test('the wizard is someone else: his own voice, and no board games', async () => {
  const res = await post('/api/character', { character: 'wizard', event: { type: 'player_said', text: "let's play chess" }, history: [] });
  assert.deepEqual((await res.json()).actions, []);
  const { body } = log.find((l) => l.url === '/api/chat');
  assert.match(body.messages[0].content, /medieval wizard/);
  assert.ok(!body.format.properties.actions.items.properties.type.enum.includes('play_chess'));
  assert.ok(schemaFor('him').properties.actions.items.properties.type.enum.includes('play_chess'));
  assert.doesNotMatch(buildMessages({}, { event: { type: 'poked' } })[0].content, /medieval wizard/);
});

test('saying goodbye stops the server, but only from the game itself', async () => {
  assert.equal((await post('/api/quit', {}, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await fetch(`${appUrl}/api/quit`)).status, 415);
  assert.equal(quits, 0);
  assert.equal((await post('/api/quit', {})).status, 200);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(quits, 1);
});

test('they are told what they have been given, and can use it', async () => {
  const given = { character: 'wizard', event: { type: 'given', detail: 'The player gave you a fishing rod.' }, world: { things: 'a fishing rod' }, history: [] };
  const text = buildMessages({}, given).at(-1).content;
  assert.match(text, /Your things: a fishing rod/);
  assert.match(text, /gave you a fishing rod/);
  for (const who of ['him', 'wizard']) {
    const actions = sanitizeReply({ say: '', actions: [{ type: 'fish', target: 'x' }, { type: 'play_handheld', target: '' }] }, who).actions;
    assert.deepEqual(actions.map((a) => a.type), ['fish', 'play_handheld']);
  }
});
