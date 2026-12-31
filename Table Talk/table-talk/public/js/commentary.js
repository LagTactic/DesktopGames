// The talking side. Language models only receive facts derived from the board and Stockfish,
// and can only ever "choose" from a list of legal candidate moves.
// There are no canned lines: if a model is unavailable, that player stays silent.
import { PERSONALITIES } from './personalities.js';
import { PIECE_NAME, CLASS, material } from './analysis.js';

export class Ollama {
  constructor(base = '') { this.base = base; }

  async request(path, body, signal) {
    let res;
    try {
      res = await fetch(`api/ollama/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Table-Talk': '1',
          ...(this.base ? { 'X-Ollama-Base': this.base } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal,
      });
    } catch (err) {
      if (err.name === 'AbortError' || err.name === 'TimeoutError') throw err;
      throw new Error('The Table Talk server is not reachable');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) throw new Error(data.error || `Ollama returned ${res.status}`);
    return data;
  }

  async models() {
    return (await this.request('tags')).models?.map((m) => m.name) ?? [];
  }

  /** Loads a model into memory without generating anything. */
  load(model) {
    return this.request('chat', { model, messages: [], stream: false, keep_alive: '20m' });
  }

  async chat(model, messages, { format, signal, maxTokens = 220, temperature = 0.9 } = {}) {
    const body = {
      model, messages, stream: false, keep_alive: '20m', think: false,
      options: { temperature, num_predict: maxTokens, repeat_penalty: 1.15, num_ctx: 4096 },
      ...(format ? { format } : {}),
    };
    let data;
    try {
      data = await this.request('chat', body, signal);
    } catch (err) {
      if (!/think/i.test(err.message)) throw err;
      delete body.think;
      body.options.num_predict = maxTokens + 600; // room for hidden reasoning
      data = await this.request('chat', body, signal);
    }
    return data.message?.content ?? '';
  }
}

export function cleanLine(text) {
  let s = String(text).replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').trim();
  s = s.split('\n').map((l) => l.trim()).filter(Boolean)[0] ?? '';
  s = s.replace(/^\**[A-Z][\w ]{0,24}\**:\s*/, '').replace(/^["“'*]+|["”'*]+$/g, '').replace(/\*[^*]{0,60}\*/g, '').trim();
  // Keep whole sentences only; a trailing half-sentence is dropped.
  const sentences = s.match(/[^.!?…]+[.!?…]+["”']?|[^.!?…]+$/g) ?? [];
  if (sentences.length > 1 && !/[.!?…]["”']?$/.test(sentences.at(-1).trim())) sentences.pop();
  let out = '';
  for (const part of sentences.slice(0, 3)) {
    if (out && out.length + part.length > 260) break;
    out += part;
  }
  out = out.trim();
  return out.length > 320 ? `${out.slice(0, 317).replace(/\s+\S*$/, '')}…` : out;
}

/** Time for a line to type out and be read. */
export const TYPE_MS = 28;
export const speakingTime = (line) => Math.min(9000, line.length * TYPE_MS + 1400);

const words = (s) => new Set(s.toLowerCase().replace(/[^a-z ]/g, '').split(/\s+/).filter((w) => w.length > 2));
export function tooSimilar(line, previous) {
  const a = words(line);
  const opening = line.toLowerCase().split(/\s+/).slice(0, 4).join(' ');
  return previous.some((p) => {
    const b = words(p);
    const shared = [...a].filter((w) => b.has(w)).length;
    return shared / Math.max(1, Math.min(a.size, b.size)) > 0.7
      || (opening.split(' ').length === 4 && p.toLowerCase().startsWith(opening));
  });
}

/** A line that names a square nobody mentioned is making the board up. */
export function inventsSquares(line, facts) {
  const named = line.toLowerCase().match(/\b[a-h][1-8]\b/g) ?? [];
  return named.some((sq) => !facts.toLowerCase().includes(sq));
}

const colorName = (c) => (c === 'w' ? 'White' : 'Black');

export function evalWords(evaluation, me) {
  const cp = me === 'w' ? evaluation.cp : -evaluation.cp;
  if (evaluation.mate !== null && evaluation.mate !== 0) return cp > 0 ? 'you have a forced mate' : 'your opponent has a forced mate';
  if (cp > 500) return 'you are completely winning';
  if (cp > 200) return 'you are clearly better';
  if (cp > 60) return 'you are slightly better';
  if (cp > -60) return 'the position is balanced';
  if (cp > -200) return 'you are slightly worse';
  if (cp > -500) return 'you are clearly worse';
  return 'you are completely lost';
}

/** Plain-English account of a ply, seen by `me`. */
export function describePly(ply, me) {
  const mine = ply.color === me;
  const who = mine ? 'You' : 'Your opponent';
  const owner = mine ? 'their own' : 'your';
  let s = `${who} played ${ply.san}: the ${PIECE_NAME[ply.piece]} went from ${ply.from} to ${ply.to}`;
  if (ply.captured) s += `, capturing ${mine ? "the opponent's" : 'your'} ${PIECE_NAME[ply.captured]}`;
  if (ply.flags.includes('k') || ply.flags.includes('q')) s = `${who} castled ${ply.flags.includes('k') ? 'kingside' : 'queenside'}`;
  if (ply.promotion) s += `, promoting to a ${PIECE_NAME[ply.promotion]}`;
  if (ply.san.includes('#')) s += `. It is CHECKMATE; ${mine ? 'you won' : 'you lost'}`;
  else if (ply.san.includes('+')) s += `. It gives check to ${mine ? "the opponent's" : 'your'} king`;
  s += '.';
  if (ply.cls) s += ` The engine rates this move: ${CLASS[ply.cls].label}.`;
  if (ply.sacrifice) s += ` It offers ${owner} ${PIECE_NAME[ply.sacrifice.piece]} as a sacrifice on ${ply.sacrifice.square}.`;
  if (ply.trap) s += ` It sets a trap: taking with ${ply.trap.san} would be a serious error.`;
  if (ply.opening) s += ` Opening: ${ply.opening}.`;
  if (ply.missedMate) s += ` A forced mate was missed.`;
  if (ply.bestSan && ['mistake', 'blunder', 'megablunder', 'miss'].includes(ply.cls)) s += ` The better move was ${ply.bestSan}.`;
  return s;
}

/** How much a ply deserves a remark (0-10). */
export function importance(ply) {
  if (ply.san.includes('#')) return 10;
  const byClass = { megablunder: 11, genius: 10, brilliant: 10, blunder: 9, miss: 7, mistake: 7, tricky: 6, great: 6, inaccuracy: 3 };
  let score = byClass[ply.cls] ?? 0;
  if (ply.sacrifice) score = Math.max(score, 7);
  if (ply.piece === 'k' && ['e1e2', 'e8e7'].includes(ply.from + ply.to)) score = Math.max(score, 8); // the Bongcloud
  if (ply.promotion) score = Math.max(score, 8);
  if (ply.san.includes('+')) score = Math.max(score, 5);
  if (ply.captured) score = Math.max(score, ply.captured === 'p' ? 2 : 4);
  if (ply.flags.includes('k') || ply.flags.includes('q')) score = Math.max(score, 3);
  return score;
}

const THRESHOLD = { quiet: 7, normal: 4, chatty: 2 };
const QUIET_GAP = { quiet: 12, normal: 3, chatty: 2 };

export class Director {
  /** players: {w:{kind, model, personality}, b:{…}} */
  constructor({ players, chattiness = 'normal', base = '', onLine, onStatus }) {
    this.players = players;
    this.chattiness = chattiness;
    this.ollama = new Ollama(base);
    this.speakingUntil = 0;
    this.loading = null;
    this.onLine = (line) => {
      this.speakingUntil = Math.max(Date.now(), this.speakingUntil) + speakingTime(line.text);
      onLine(line);
    };
    this.onStatus = onStatus;
    this.history = { w: [], b: [] };
    this.spoken = [];
    this.jobs = [];
    this.busy = false;
    this.lastSpokeAt = { w: -99, b: -99 };
    this.epoch = 0;
    this.status = {};
    this.abort = new AbortController();
    this.idleWaiters = [];
  }

  speaks(color) { return this.players[color].kind === 'ai' && this.players[color].model; }

  setStatus(color, state, detail = '') {
    this.status[color] = { state, detail };
    this.onStatus?.(color, state, detail);
  }

  /** Check availability and warm the models up, one after the other. */
  prepare() {
    this.loading = this.load();
    return this.loading;
  }

  async load() {
    let installed;
    try {
      installed = await this.ollama.models();
    } catch (err) {
      for (const c of ['w', 'b']) if (this.speaks(c)) this.setStatus(c, 'error', err.message);
      return;
    }
    for (const c of ['w', 'b']) {
      if (!this.speaks(c)) continue;
      const model = this.players[c].model;
      if (!installed.includes(model) && !installed.includes(`${model}:latest`)) {
        this.setStatus(c, 'error', `Model "${model}" is not installed in Ollama`);
        continue;
      }
      this.setStatus(c, 'loading');
      try {
        await this.ollama.load(model);
        this.setStatus(c, 'ready');
      } catch (err) {
        this.setStatus(c, 'error', err.message);
      }
    }
  }

  system(color) {
    const me = this.players[color];
    const them = this.players[color === 'w' ? 'b' : 'w'];
    const p = PERSONALITIES[me.personality];
    const rival = them.kind === 'ai'
      ? `an AI rival whose style is "${PERSONALITIES[them.personality].name}"`
      : 'a human player';
    return `You are "${p.name}", a chess player with ${colorName(color)} pieces, in a live match against ${rival}.
Your character: ${p.voice}
You love ${p.likes}. You cannot stand ${p.hates}. Let that show now and then.
You are talking across the board to your opponent.
Rules: reply with ONE or TWO short spoken sentences, at most 25 words in total. Stay in character.
Only mention pieces, squares and events given in the facts. Never invent a move or a threat.
No narration, no stage directions, no quotation marks, no emojis. Never repeat an earlier line.`;
  }

  messages(color, prompt) {
    return [{ role: 'system', content: this.system(color) }, ...this.history[color].slice(-10), { role: 'user', content: prompt }];
  }

  /**
   * Ask the model which candidate it likes (and what it says about it). The answer is constrained
   * to the legal candidates given. Resolves to null on timeout or error.
   */
  async preference(color, candidates, evaluation, timeoutMs) {
    if (!this.speaks(color)) return null;
    if (this.busy) await this.idle(timeoutMs / 2); // let the current remark finish first
    if (this.status[color]?.state !== 'ready' || this.busy) return null;
    const list = candidates.map((c) => {
      const t = c.traits;
      const tags = [t.check && 'check', t.capture && 'capture', t.sacrifice && 'sacrifice', t.fork && 'fork',
        t.pin && 'pin', t.trap && 'sets bait', t.safety && 'protects king', t.attack > 1 && 'attacks king',
        t.unexpected >= 1 && 'surprising'].filter(Boolean).join(', ') || 'quiet';
      return `${c.move.san} (${PIECE_NAME[c.move.piece]} ${c.move.from} to ${c.move.to}; ${tags})`;
    });
    const sans = candidates.map((c) => c.move.san);
    const prompt = `It is your turn; ${evalWords(evaluation, color)}. These moves are all sound:\n- ${list.join('\n- ')}
Pick the one that best suits your character and announce your intention in "say" without giving away any trap.
Answer as JSON: {"move": "...", "say": "..."}`;
    this.busy = true;
    this.setStatus(color, 'thinking');
    try {
      const raw = await this.ollama.chat(this.players[color].model, this.messages(color, prompt), {
        format: {
          type: 'object',
          properties: { move: { type: 'string', enum: sans }, say: { type: 'string' } },
          required: ['move', 'say'],
        },
        signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), this.abort.signal]),
        maxTokens: 240,
      });
      const json = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
      const chosen = candidates.find((c) => c.move.san === json.move);
      this.setStatus(color, 'ready');
      if (!chosen) return null;
      const say = cleanLine(json.say ?? '');
      return { uci: chosen.uci, say: say && !inventsSquares(say, prompt) && !tooSimilar(say, this.spoken.slice(-12)) ? say : '', prompt };
    } catch (err) {
      const timedOut = err.name === 'TimeoutError';
      // A garbled answer just means "no preference"; only real failures are reported.
      const harmless = timedOut || err.name === 'AbortError' || err.name === 'SyntaxError';
      this.setStatus(color, harmless ? 'ready' : 'error', harmless ? '' : err.message);
      return null;
    } finally {
      this.busy = false;
      this.pump();
    }
  }

  /** Publish an announcement produced by preference(). */
  announce(color, say, ply, prompt) {
    if (!say || ply - this.lastSpokeAt[color] < (this.chattiness === 'chatty' ? 1 : 3)) return;
    this.record(color, prompt, say, ply);
    this.onLine({ color, text: say, ply, kind: 'plan' });
  }

  record(color, prompt, line, ply) {
    this.history[color].push({ role: 'user', content: prompt.slice(0, 500), ply }, { role: 'assistant', content: line, ply });
    this.history[color] = this.history[color].slice(-12);
    this.spoken.push(line);
    this.lastSpokeAt[color] = ply;
  }

  lastLine(color) {
    return [...this.history[color]].reverse().find((m) => m.role === 'assistant')?.content;
  }

  /** Called after each classified ply. Decides who, if anyone, comments. */
  react(ply, index, evaluation) {
    const score = importance(ply);
    const mover = ply.color;
    const other = mover === 'w' ? 'b' : 'w';
    const threshold = THRESHOLD[this.chattiness];
    const speakers = [];
    if (index <= 1) speakers.push(mover); // opening greetings
    else if (score >= 10) speakers.push(mover, other);
    else if (score >= threshold) {
      const reactionFirst = ['blunder', 'megablunder', 'mistake', 'miss'].includes(ply.cls);
      speakers.push(reactionFirst || (score < 7 && index % 2) ? other : mover);
      if (score >= 7) speakers.push(speakers[0] === mover ? other : mover);
    } else if (index - Math.max(this.lastSpokeAt.w, this.lastSpokeAt.b) >= QUIET_GAP[this.chattiness]) {
      speakers.push(other);
    }

    const queued = speakers.filter((c) => this.speaks(c));
    queued.forEach((color, n) => {
      this.jobs.push({
        color, index, score: score - n * 0.1, epoch: this.epoch,
        build: () => {
          const rivalLine = this.lastLine(color === 'w' ? 'b' : 'w');
          const mat = material(ply.after);
          const diff = color === 'w' ? mat.w - mat.b : mat.b - mat.w;
          return `FACTS (move ${Math.floor(index / 2) + 1}): ${describePly(ply, color)}
Now ${evalWords(evaluation, color)}. Material: ${diff === 0 ? 'level' : `you are ${Math.abs(diff)} points ${diff > 0 ? 'ahead' : 'behind'}`}.
${rivalLine ? `Your opponent last said: "${rivalLine}"` : ''}
${index <= 1 ? 'The game has just begun; greet or needle your opponent.' : ''}
Say your line.`;
        },
      });
    });
    this.pump();
    return queued.length > 0 && score >= 6;
  }

  async pump() {
    if (this.busy) return;
    // Drop small talk that has fallen behind the board.
    const newest = Math.max(0, ...this.jobs.map((j) => j.index));
    this.jobs = this.jobs.filter((j) => j.epoch === this.epoch && (j.score >= 7 || newest - j.index < 2)).slice(-4);
    const job = this.jobs.shift();
    if (!job) { this.idleWaiters.splice(0).forEach((f) => f()); return; }
    const { color } = job;
    if (this.status[color]?.state === 'error' && this.status[color].detail.includes('not installed')) return this.pump();
    this.busy = true;
    this.setStatus(color, 'thinking');
    try {
      const prompt = job.build();
      for (let attempt = 0; attempt < 2; attempt++) {
        const raw = await this.ollama.chat(this.players[color].model, this.messages(color, prompt), {
          signal: AbortSignal.any([AbortSignal.timeout(90000), this.abort.signal]),
          temperature: 0.9 + attempt * 0.25,
        });
        const line = cleanLine(raw);
        if (job.epoch !== this.epoch) break;
        if (line && !tooSimilar(line, this.spoken.slice(-14)) && !inventsSquares(line, prompt)) {
          this.record(color, prompt, line, job.index);
          this.onLine({ color, text: line, ply: job.index, kind: 'react' });
          break;
        }
      }
      this.setStatus(color, 'ready');
    } catch (err) {
      if (err.name !== 'AbortError') {
        this.setStatus(color, 'error', err.name === 'TimeoutError' ? 'The model took too long to answer' : err.message);
      }
    } finally {
      this.busy = false;
      this.pump();
    }
  }

  /** Resolves when nothing is being said, or after `ms`. */
  idle(ms) {
    if (!this.busy && !this.jobs.length) return Promise.resolve();
    return new Promise((resolve) => { this.idleWaiters.push(resolve); setTimeout(resolve, ms); });
  }

  /** Resolves once models are loaded, every queued remark has arrived and been read. */
  async settle(limit = 90000) {
    const until = Date.now() + limit;
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    if (this.loading) await Promise.race([this.loading, pause(limit)]);
    while (!this.abort.signal.aborted && Date.now() < until) {
      if (this.busy || this.jobs.length) await this.idle(1000);
      else if (Date.now() < this.speakingUntil) await pause(Math.min(250, this.speakingUntil - Date.now()));
      else return;
    }
  }

  /** Forget everything said about plies from `length` onwards (undo). */
  rewind(length) {
    this.epoch++;
    this.jobs = [];
    this.speakingUntil = 0;
    for (const c of ['w', 'b']) {
      this.history[c] = this.history[c].filter((m) => m.ply < length);
      this.lastSpokeAt[c] = Math.min(this.lastSpokeAt[c], length - 1);
    }
  }

  dispose() {
    this.epoch++;
    this.jobs = [];
    this.abort.abort();
  }
}
