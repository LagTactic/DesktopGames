// Everything to do with the local Ollama runtime: health checks, starting it,
// downloading the model, and chatting. Nothing here ever leaves this computer.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

export const RECOMMENDED = 'gemma4:12b';
export const MIN_VERSION = '0.30.5';        // first release that runs gemma4:12b reliably
const DOWNLOAD_PAGE = 'https://ollama.com/download/windows';

export class OllamaError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];

/** The address must be this machine. A remote URL would send your conversations elsewhere. */
export function localBase(cfg) {
  let url;
  try { url = new URL(cfg.baseUrl || 'http://localhost:11434'); } catch {
    throw new OllamaError('not_local', `"${cfg.baseUrl}" is not a valid address. Use http://localhost:11434`);
  }
  if (!LOOPBACK.includes(url.hostname)) {
    throw new OllamaError('not_local', `ollama.baseUrl points at ${url.hostname}. Only this computer is allowed: use http://localhost:11434`);
  }
  return url.origin;
}

export const fullName = (model) => (String(model).includes(':') ? String(model) : `${model}:latest`);
export const isCloud = (name, entry) => /[:-]cloud$/i.test(name) || !!(entry?.remote_host || entry?.remote_model);

export function olderThan(version, min) {
  const n = (v) => String(v).split(/[.-]/).slice(0, 3).map((x) => parseInt(x, 10) || 0);
  const a = n(version), b = n(min);
  if (a.every((x) => x === 0)) return false;   // development build
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) < (b[i] || 0);
  return false;
}

async function request(cfg, route, { method = 'POST', body, timeout = 5000, signal } = {}) {
  const base = localBase(cfg);
  // Windows can resolve "localhost" to IPv6 first, where Ollama is not listening.
  const bases = base.includes('//localhost') ? [base, base.replace('//localhost', '//127.0.0.1')] : [base];
  const signals = [AbortSignal.timeout(timeout), signal].filter(Boolean);
  let res;
  for (let i = 0; i < bases.length; i++) {
    try {
      res = await fetch(bases[i] + route, {
        method,
        headers: body ? { 'content-type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.any(signals),
      });
      break;
    } catch (err) {
      if (signal?.aborted) throw new OllamaError('cancelled', 'Cancelled.');
      if (err.name === 'TimeoutError') throw new OllamaError('timeout', 'Ollama took too long to answer. The first reply after starting can be slow; try again.');
      if (i === bases.length - 1) throw new OllamaError('unreachable', `Ollama is not answering at ${base}.`);
    }
  }
  return res;
}

async function json(cfg, route, opts) {
  const res = await request(cfg, route, opts);
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  if (!res.ok) {
    const detail = String(data?.error || text).slice(0, 300);
    if (/memory/i.test(detail)) throw new OllamaError('out_of_memory', `Not enough memory to load the model. Close games or other GPU apps, or pick a smaller one. (${detail})`);
    if (res.status === 404) throw new OllamaError('model_missing', `The model "${cfg.model}" is not downloaded. Run: ollama pull ${cfg.model}`);
    const err = new OllamaError('api', `Ollama error ${res.status}: ${detail}`);
    err.status = res.status;
    throw err;
  }
  if (!data) throw new OllamaError('bad_response', 'Ollama sent something unreadable.');
  return data;
}

// ---- finding and starting it ---------------------------------------------------
export function findBinary(env = process.env) {
  if (env.LITTLE_WORLD_OLLAMA_BIN !== undefined) return fs.existsSync(env.LITTLE_WORLD_OLLAMA_BIN) ? env.LITTLE_WORLD_OLLAMA_BIN : null;
  const exe = process.platform === 'win32' ? 'ollama.exe' : 'ollama';
  const places = [
    ...String(env.PATH || env.Path || '').split(path.delimiter),
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs', 'Ollama'),
    env.ProgramFiles && path.join(env.ProgramFiles, 'Ollama'),
    '/usr/local/bin', '/usr/bin', '/opt/homebrew/bin', '/Applications/Ollama.app/Contents/Resources',
  ].filter(Boolean);
  for (const dir of places) {
    const file = path.join(dir, exe);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

let startedAt = 0;
export function startOllama(cfg, binary = findBinary()) {
  if (!binary || Date.now() - startedAt < 30000) return false;
  startedAt = Date.now();
  const url = new URL(localBase(cfg));
  const host = url.hostname === 'localhost' ? '127.0.0.1' : url.hostname;
  const child = spawn(binary, ['serve'], {
    detached: true, stdio: 'ignore', windowsHide: true,
    env: { ...process.env, OLLAMA_HOST: `${host}:${url.port || 11434}` },
  });
  child.on('error', () => {});
  child.unref();
  return true;
}
export const recentlyStarted = () => Date.now() - startedAt < 20000;

// ---- health ----------------------------------------------------------------------
/**
 * One answer to "can he think right now, and if not, what do I do?"
 * Used by both the app and the command-line checker.
 */
export async function diagnose(cfg, { binary = findBinary() } = {}) {
  const model = cfg.model || RECOMMENDED;
  const out = { ready: false, model, version: null, installed: [], commands: [], canDownload: false };
  const say = (state, title, detail, commands = [], extra = {}) => ({ ...out, state, title, detail, commands, ...extra });
  const pullCommand = `ollama pull ${model}`;

  try { localBase(cfg); } catch (e) { return say('not_local', 'The Ollama address is not on this computer', e.message); }

  try {
    out.version = (await json(cfg, '/api/version', { method: 'GET', timeout: 2500 })).version;
  } catch (e) {
    if (!binary) {
      return say('not_installed', 'Ollama is not installed',
        `He needs Ollama to think. Install it (from ${DOWNLOAD_PAGE}, or with the first command), then download his model.`,
        ['winget install -e --id Ollama.Ollama', pullCommand]);
    }
    return say('not_running', recentlyStarted() ? 'Starting Ollama…' : 'Ollama is installed but not running',
      'Open "Ollama" from the Start menu (it sits in the system tray), or run the command below in a terminal and leave it open.',
      ['ollama serve']);
  }

  if (olderThan(out.version, MIN_VERSION)) {
    return say('outdated', `Ollama ${out.version} is too old`,
      `Version ${MIN_VERSION} or newer is needed. Update from the tray icon ("Restart to update") or with this command, then restart Ollama.`,
      ['winget upgrade -e --id Ollama.Ollama']);
  }

  let tags;
  try { tags = (await json(cfg, '/api/tags', { method: 'GET', timeout: 5000 })).models || []; } catch (e) {
    return say('error', 'Ollama is not behaving', e.message, ['ollama list']);
  }
  out.installed = tags.filter((m) => !isCloud(m.name, m)).map((m) => m.name);
  const entry = tags.find((m) => fullName(m.name) === fullName(model));
  if (isCloud(model, entry)) {
    return say('cloud_model', `"${model}" runs in the cloud, not on your PC`,
      `Set ollama.model in config.json to a downloaded model, such as ${RECOMMENDED}.`, [`ollama pull ${RECOMMENDED}`]);
  }
  if (!entry) {
    const others = out.installed.filter((n) => !/embed|minilm|bge-/i.test(n));
    return say('model_missing', `His model is not downloaded yet`,
      `"${model}" is not on this computer. Download it once (about 8 GB for ${RECOMMENDED}; needs internet).${others.length ? ` Or set ollama.model in config.json to one you have: ${others.slice(0, 4).join(', ')}.` : ''}`,
      [pullCommand], { canDownload: true });
  }

  let gpuPercent = null;
  try {
    const running = (await json(cfg, '/api/ps', { method: 'GET', timeout: 2500 })).models || [];
    const live = running.find((m) => fullName(m.name) === fullName(model));
    if (live?.size) gpuPercent = Math.round((100 * (live.size_vram || 0)) / live.size);
  } catch { /* optional */ }
  return { ...out, ready: true, state: 'ready', title: 'Ready', detail: `${model} on Ollama ${out.version}`, gpuPercent };
}

// ---- loading, unloading, downloading --------------------------------------------
const loadOptions = (cfg) => ({ num_ctx: cfg.contextTokens || 8192 });

/** Load the model into memory ahead of the first sentence. */
export const warm = (cfg) => json(cfg, '/api/chat', {
  timeout: (cfg.timeoutSeconds || 120) * 1000,
  body: { model: cfg.model, messages: [], stream: false, keep_alive: cfg.keepAlive || '30m', options: loadOptions(cfg) },
});

/** Give the graphics memory back. */
export const unload = (cfg) => json(cfg, '/api/chat', { timeout: 3000, body: { model: cfg.model, messages: [], stream: false, keep_alive: 0 } });

export const download = { active: false, status: '', percent: 0, error: null };

/** Fetch the configured model through Ollama, keeping progress for the app to show. */
export async function startDownload(cfg) {
  if (download.active) return;
  if (isCloud(cfg.model)) throw new OllamaError('cloud_model', 'That is a cloud model.');
  Object.assign(download, { active: true, status: 'starting', percent: 0, error: null });
  try {
    const res = await request(cfg, '/api/pull', { body: { model: cfg.model, stream: true }, timeout: 6 * 3600 * 1000 });
    if (!res.ok) throw new Error(`Ollama error ${res.status}`);
    const decoder = new TextDecoder();
    const layers = new Map();
    let buffer = '', success = false;
    for await (const chunk of res.body) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines.filter(Boolean)) {
        const p = JSON.parse(line);
        if (p.error) throw new Error(p.error);
        download.status = p.status || download.status;
        if (p.status === 'success') success = true;
        if (p.digest && p.total) layers.set(p.digest, [p.completed || 0, p.total]);
        const [done, total] = [...layers.values()].reduce((s, [d, t]) => [s[0] + d, s[1] + t], [0, 0]);
        if (total) download.percent = Math.floor((100 * done) / total);
      }
    }
    if (!success) throw new Error('the download stopped early');
  } catch (err) {
    download.error = `Download failed: ${err.message}. Check your internet connection and disk space, then try again.`;
  } finally {
    download.active = false;
  }
}

// ---- talking -------------------------------------------------------------------
/** Small models do not always return clean JSON, so be forgiving. */
export function parseReply(text) {
  let t = String(text || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(t.slice(start, end + 1)); } catch { /* fall through */ }
  }
  const m = t.match(/"say"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (m) { try { return { say: JSON.parse(`"${m[1]}"`) }; } catch { return { say: m[1] }; } }
  if (start === 0 || !t) throw new OllamaError('bad_response', 'The model returned an unreadable reply.');
  return { say: t };
}

export async function chat(cfg, messages, schema, signal) {
  const body = {
    model: cfg.model,
    messages,
    stream: false,
    format: schema,
    // Thinking stays off: it is slow for small talk and can stop Ollama applying the schema.
    think: false,
    keep_alive: cfg.keepAlive || '30m',
    options: { ...loadOptions(cfg), temperature: cfg.temperature ?? 0.9, num_predict: cfg.maxReplyTokens || 400 },
  };
  const timeout = (cfg.timeoutSeconds || 120) * 1000;
  let data;
  try {
    data = await json(cfg, '/api/chat', { body, timeout, signal });
  } catch (err) {
    if (err.status !== 400 || !/think/i.test(err.message)) throw err;
    delete body.think;   // a model with no thinking switch
    data = await json(cfg, '/api/chat', { body, timeout, signal });
  }
  const seconds = (data.eval_duration || 0) / 1e9;
  return { reply: parseReply(data.message?.content), tokensPerSecond: seconds ? Math.round(data.eval_count / seconds) : null };
}
