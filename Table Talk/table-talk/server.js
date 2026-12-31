// Table Talk - tiny local server with no dependencies.
// Serves the app and forwards model requests to Ollama (avoids browser CORS setup).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.env.PORT || 4178);
const DEFAULT_OLLAMA = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm', '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8',
};
// Cross-origin isolation lets Stockfish use several threads.
const SECURITY = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cache-Control': 'no-cache',
};
const LOCAL = new Set(['127.0.0.1', 'localhost', '[::1]']);

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { ...SECURITY, 'Content-Type': type });
  res.end(body);
}
const fail = (res, status, error) => send(res, status, JSON.stringify({ error }));

// Only this machine's Ollama (or the one set in OLLAMA_URL) may be contacted.
function ollamaBase(header) {
  const url = new URL(header || DEFAULT_OLLAMA);
  if (url.origin !== new URL(DEFAULT_OLLAMA).origin && !LOCAL.has(url.hostname)) {
    throw new Error('Ollama address must be on this computer (or set OLLAMA_URL).');
  }
  return url.origin;
}

async function proxy(req, res, apiPath) {
  // The custom header cannot be sent cross-site without a CORS preflight, which we never allow.
  if (req.headers['x-table-talk'] !== '1') return fail(res, 403, 'Forbidden');
  if (!['tags', 'chat'].includes(apiPath)) return fail(res, 404, 'Unknown API path');
  const abort = new AbortController();
  res.on('close', () => abort.abort());
  const timer = setTimeout(() => abort.abort(), 180000);
  try {
    const base = ollamaBase(req.headers['x-ollama-base']);
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > 1e6) return fail(res, 413, 'Request too large');
      chunks.push(c);
    }
    const upstream = await fetch(`${base}/api/${apiPath}`, {
      method: req.method,
      headers: { 'Content-Type': 'application/json' },
      body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
      signal: abort.signal,
    });
    send(res, upstream.status, Buffer.from(await upstream.arrayBuffer()));
  } catch (err) {
    if (!res.writableEnded) {
      const reason = err.message === 'fetch failed' ? 'Could not reach Ollama. Is it running?' : err.message;
      fail(res, 502, reason);
    }
  } finally {
    clearTimeout(timer);
  }
}

const server = http.createServer(async (req, res) => {
  const host = (req.headers.host || '').replace(/:\d+$/, '');
  if (!LOCAL.has(host)) return fail(res, 403, 'Open this app through localhost.');
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname.startsWith('/api/ollama/')) return await proxy(req, res, pathname.slice(12));
    const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
    const file = path.resolve(ROOT, rel);
    if (!file.startsWith(ROOT + path.sep)) return fail(res, 403, 'Forbidden');
    send(res, 200, await readFile(file), TYPES[path.extname(file)] || 'application/octet-stream');
  } catch {
    fail(res, 404, 'Not found');
  }
});

server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE'
    ? `Port ${PORT} is busy. Is Table Talk already running? Otherwise set PORT to another number.`
    : err.message);
  process.exit(1);
});

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://localhost:${PORT}`;
  console.log(`Table Talk is running at ${url}\nPress Ctrl+C to stop.`);
  if (process.argv.includes('--open')) {
    const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
      : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
    spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  }
});
