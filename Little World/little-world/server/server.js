import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, loadConfig, configError } from './config.js';
import { OllamaError, chat, diagnose, download, startDownload, startOllama, warm, unload } from './ollama.js';
import { buildMessages, sanitizeReply, schemaFor, characterOf } from './prompt.js';
import { getWeather, geocode } from './weather.js';

const PUBLIC = path.join(ROOT, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

// Only answer requests addressed to this machine, and only POSTs from our own page.
// This stops other websites from using your model or reading anything through your browser.
function isLocal(req) {
  const host = String(req.headers.host || '').replace(/:\d+$/, '');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) return false;
  const origin = req.headers.origin;
  if (origin && origin !== `http://${req.headers.host}`) return false;
  if (req.headers['sec-fetch-site'] === 'cross-site') return false;
  return true;
}

let warmed = '';
/** Look at Ollama, nudge it awake if we can, and load the model ahead of time. */
async function check(config) {
  let ai = await diagnose(config.ollama);
  if (ai.state === 'not_running' && config.ollama.autoStart !== false && startOllama(config.ollama)) {
    console.log('  Starting Ollama...');
    ai = await diagnose(config.ollama);
  }
  if (ai.ready && warmed !== ai.model) {
    warmed = ai.model;
    warm(config.ollama).then(
      () => console.log(`  Mind: ${config.ollama.model} is loaded.`),
      (e) => { warmed = ''; console.warn(`[model] ${e.message}`); });
  }
  if (!ai.ready) warmed = '';
  return ai;
}

async function api(req, res, url, onQuit) {
  const config = loadConfig();

  if (url.pathname === '/api/status') {
    const ai = await check(config);
    return send(res, 200, {
      ai: { ...ai, download: { ...download } }, configError,
      weather: config.weather, character: config.character, games: config.games, memory: config.memory,
    });
  }

  const isJsonPost = req.method === 'POST' && String(req.headers['content-type']).startsWith('application/json');

  if (url.pathname === '/api/setup/download') {
    if (!isJsonPost) return send(res, 415, { error: 'json post only' });
    // only ever the model named in your config, never one chosen by the page
    startDownload(config.ollama).catch((e) => { download.error = e.message; });
    return send(res, 202, { started: true });
  }

  if (url.pathname === '/api/quit') {
    if (!isJsonPost) return send(res, 415, { error: 'json post only' });
    send(res, 200, { bye: true });
    if (onQuit) setTimeout(onQuit, 200);
    return;
  }

  if (url.pathname === '/api/character') {
    if (!isJsonPost) return send(res, 415, { error: 'json post only' });
    let payload;
    try { payload = await readBody(req); } catch { return send(res, 400, { error: 'bad request' }); }
    // if the page gives up (you started talking), stop generating
    const abort = new AbortController();
    res.on('close', () => { if (!res.writableEnded) abort.abort(); });
    try {
      const who = characterOf(payload);
      const { reply } = await chat(config.ollama, buildMessages(config, payload), schemaFor(who), abort.signal);
      return send(res, 200, sanitizeReply(reply, who));
    } catch (err) {
      if (err.code === 'cancelled') return;
      const known = err instanceof OllamaError;
      console.warn(`[model] ${err.message}`);
      return send(res, 502, { error: known ? err.message : 'Something went wrong talking to the model.', code: known ? err.code : 'error' });
    }
  }

  if (url.pathname === '/api/weather') {
    const raw = [url.searchParams.get('lat'), url.searchParams.get('lon')];
    const [lat, lon] = raw.map(Number);
    if (raw.some((v) => v === null || v === '') || !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return send(res, 400, { error: 'bad coordinates' });
    try { return send(res, 200, await getWeather(lat, lon)); } catch (err) {
      console.warn(`[weather] ${err.message}`);
      return send(res, 502, { error: 'The weather service could not be reached.' });
    }
  }

  if (url.pathname === '/api/geocode') {
    const name = (url.searchParams.get('name') || '').slice(0, 80).trim();
    if (!name) return send(res, 400, { error: 'name required' });
    try {
      const hit = await geocode(name);
      return hit ? send(res, 200, hit) : send(res, 404, { error: `I couldn't find "${name}".` });
    } catch {
      return send(res, 502, { error: 'The place lookup could not be reached.' });
    }
  }

  return send(res, 404, { error: 'not found' });
}

export function createServer({ onQuit } = {}) {
  return http.createServer(async (req, res) => {
    if (!isLocal(req)) return send(res, 403, { error: 'local requests only' });
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) return await api(req, res, url, onQuit);
      const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).slice(1);
      const file = path.resolve(PUBLIC, rel);
      if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: 'forbidden' });
      const data = await fs.promises.readFile(file);
      res.writeHead(200, {
        'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
        'cache-control': 'no-store',
        'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
        'x-content-type-options': 'nosniff',
      });
      res.end(data);
    } catch (err) {
      if (!res.headersSent) send(res, err.code === 'ENOENT' || err.code === 'EISDIR' ? 404 : 500, { error: 'not found' });
    }
  });
}

/** Open as a chromeless "app window" where possible, so it feels like a desktop program. */
function openWindow(url) {
  const run = (cmd, args) => {
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
    child.on('error', () => console.log(`Open ${url} in your browser.`));
    child.unref();
  };
  const args = [`--app=${url}`, '--window-size=1280,820'];
  if (process.platform === 'win32') {
    const roots = [process.env['ProgramFiles'], process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
    const apps = ['Google\\Chrome\\Application\\chrome.exe', 'Microsoft\\Edge\\Application\\msedge.exe'];
    for (const app of apps) for (const root of roots) {
      const exe = path.join(root, app);
      if (fs.existsSync(exe)) return run(exe, args);
    }
    return run('cmd', ['/c', 'start', '', url]);
  }
  if (process.platform === 'darwin') {
    const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    return fs.existsSync(chrome) ? run(chrome, args) : run('open', [url]);
  }
  return run('xdg-open', [url]);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'server', 'server.js');
if (isMain) {
  const config = loadConfig();
  const port = Number(process.env.PORT || config.server.port || 4317);
  const url = `http://localhost:${port}`;
  // leaving, by Ctrl+C or the goodbye button: free the graphics memory for your other programs
  let leaving = false;
  const leave = async () => {
    if (leaving) return;
    leaving = true;
    await unload(loadConfig().ollama).catch(() => {});
    process.exit(0);
  };
  const server = createServer({ onQuit: leave });
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`Already running at ${url} - opening it.`);
      if (process.argv.includes('--open')) openWindow(url);
      setTimeout(() => process.exit(0), 500);
    } else throw err;
  });
  server.listen(port, '127.0.0.1', async () => {
    console.log(`\n  Little World is awake at ${url}`);
    const ai = await check(config);
    console.log(ai.ready ? `  Mind: ${ai.model} (Ollama ${ai.version})` : `  Mind: not ready - ${ai.title}. ${ai.detail}`);
    console.log('  Keep this terminal open. Press Ctrl+C (or close it) to put him to sleep.\n');
    if (process.argv.includes('--open')) openWindow(url);
  });
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(signal, leave);
}
