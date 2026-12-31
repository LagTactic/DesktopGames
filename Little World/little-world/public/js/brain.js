// Everything that involves the language model: what he remembers, when he gets
// to think, and what happens with what he says.
const load = (key) => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
const save = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ } };

// On his own initiative he may potter about, but not start or end games, or
// change settings: those wait for the player.
const HIS_OWN = ['go', 'sit', 'stand', 'wave', 'look', 'emote', 'umbrella', 'fish', 'play_handheld'];
// reacting to these mustn't walk him away from what he is in the middle of
const REACT_ONLY = ['given', 'caught'];
const IN_GAME = ['wave', 'emote', 'umbrella'];

const PACE = { quiet: [150, 330], normal: [90, 210], chatty: [45, 120] };

export class Brain {
  constructor({ ui, world, perform, fallback, inGame, trouble, who = 'him' }) {
    Object.assign(this, { ui, world, perform, fallback, inGame, trouble, who });
    this.store = who === 'him' ? 'little-world.memory' : `little-world.memory.${who}`;
    this.background = null;          // abort handle for an unprompted thought
    const m = load(this.store);
    this.persist = true;
    this.facts = Array.isArray(m.facts) ? m.facts : [];
    this.lastSeen = m.lastSeen || null;
    this.history = [];
    this.ready = false;
    this.busy = false;
    this.queue = [];
    this.spoken = [];                // times of unprompted lines, for the hourly cap
    this.lastLine = 0;
    this.pace = 'quiet';
    this.cap = 14;
    this.playerSpoke = 0;
    this.failures = 0;
    this.scheduleThought();
  }

  configure(cfg) {
    this.pace = PACE[cfg.character?.talkativeness] ? cfg.character.talkativeness : 'quiet';
    this.cap = cfg.character?.maxUnpromptedPerHour ?? 14;
    this.persist = cfg.memory?.rememberBetweenVisits !== false;
    if (!this.persist) { this.facts = []; this.lastSeen = null; save(this.store, {}); }
    this.ready = !!cfg.ai?.ready;
  }

  remember() { if (this.persist) save(this.store, { facts: this.facts, lastSeen: Date.now() }); }
  forget() { this.facts = []; this.history = []; this.lastSeen = null; save(this.store, {}); }

  note(who, text, actions) {
    this.history.push({ who, text, actions, at: Date.now() });
    if (this.history.length > 40) this.history.shift();
    if (who !== 'world' && text) this.ui.log(who, text);
  }

  scheduleThought(soon) {
    const [a, b] = PACE[this.pace];
    this.nextThought = Date.now() + (soon || a + Math.random() * (b - a)) * 1000;
  }

  async ask(event, signal) {
    const res = await fetch('/api/character', {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ character: this.who, event, world: this.world(), facts: this.facts, history: this.history.slice(-24).map(({ who, text, actions }) => ({ who, text, actions })) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'The local server did not answer.'), { code: data.code });
    return data;
  }

  apply(data, { unprompted = false } = {}) {
    this.ready = true;
    this.failures = 0;
    for (const fact of data.remember || []) if (!this.facts.includes(fact)) this.facts.push(fact);
    if (this.facts.length > 60) this.facts.splice(0, this.facts.length - 60);
    this.remember();
    if (data.say || data.actions?.length) this.note('you', data.say || '', data.actions);
    if (data.say) {
      this.ui.say(data.say);
      this.lastLine = Date.now();
      if (unprompted) this.spoken.push(Date.now());
    }
    if (data.actions?.length) this.perform(data.actions);
  }

  /** The player typed something. */
  async talk(text) {
    this.playerSpoke = Date.now();
    this.scheduleThought();
    this.background?.abort();         // what you say matters more than his musing
    if (this.busy) { this.queue.push(text); this.ui.log('player', text); return; }
    this.note('player', text);
    await this.respond(text);
  }

  async respond(text) {
    this.busy = true;
    this.ui.thinking(true);
    // Leave the line out of history while asking; it is sent as the event.
    const last = this.history.pop();
    let data, error;
    try {
      const pending = this.ask({ type: 'player_said', text });
      this.history.push(last);
      data = await pending;
    } catch (e) { error = e; }
    this.ui.thinking(false);
    this.busy = false;
    if (data) {
      this.apply(data);
      if (!data.say && !data.actions?.length) this.ui.say('…');
    } else {
      this.failures++;
      const did = this.fallback(text);
      this.ui.note(`He can't find his words right now. ${error.message}${did ? ' (He still understood the gesture.)' : ''}`, 7);
      this.lostModel(error);
    }
    if (this.queue.length) {
      const next = this.queue.shift();
      this.history.push({ who: 'player', text: next, at: Date.now() });
      await this.respond(next);
    }
  }

  /** Something happened that he might want to say something about. */
  async notice(type, detail, { important = false, gap = 40 } = {}) {
    if (!this.ready || this.busy || document.hidden || this.ui.typing) return false;
    if (this.failures >= 3 && !important) return false;
    const now = Date.now();
    this.spoken = this.spoken.filter((t) => now - t < 3600000);
    if (!important && (this.spoken.length >= this.cap || now - this.lastLine < gap * 1000)) return false;
    this.busy = true;
    const asked = now;
    const background = new AbortController();
    this.background = background;
    try {
      const data = await this.ask({ type, detail }, background.signal);
      if (this.playerSpoke > asked) return false;  // the moment passed
      if (type !== 'game_move' && type !== 'idle_thought') this.note('world', detail);
      const allowed = this.inGame() || REACT_ONLY.includes(type) ? IN_GAME : HIS_OWN;
      data.actions = (data.actions || []).filter((a) => allowed.includes(a.type));
      this.apply(data, { unprompted: true });
      return true;
    } catch (e) {
      if (background.signal.aborted) return false;
      this.failures++;
      if (this.failures === 1) this.ui.note(`He can't find his words right now. ${e.message}`, 6);
      this.lostModel(e);
      return false;
    } finally {
      this.background = null;
      this.busy = false;
      if (this.queue.length) {
        const next = this.queue.shift();
        this.history.push({ who: 'player', text: next, at: Date.now() });
        this.respond(next);
      }
    }
  }

  /** Ollama stopped, or the model went away: find out which and say how to fix it. */
  lostModel(error) {
    if (!['unreachable', 'model_missing', 'out_of_memory', 'cloud_model'].includes(error.code)) return;
    this.ready = false;
    this.trouble?.();
  }

  update(idleSeconds, inGame) {
    if (Date.now() < this.nextThought) return;
    this.scheduleThought();
    if (inGame) return;
    const quietFor = this.playerSpoke ? Math.round((Date.now() - this.playerSpoke) / 60000) : null;
    const detail = `${quietFor > 1 ? `The player has not said anything for about ${quietFor} minutes.` : ''} ${idleSeconds > 240 ? 'They have not touched anything for a while; they may be busy.' : ''}`;
    this.notice('idle_thought', detail.trim(), { gap: 60 });
  }
}
