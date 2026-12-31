// All sound is synthesised: wind, rain, crickets, birds, fire, footsteps of pieces.
export class Sound {
  constructor() {
    this.ctx = null;
    let muted = false;
    try { muted = localStorage.getItem('little-world.muted') === '1'; } catch { /* ignore */ }
    this.muted = muted;
    this.next = { bird: 6, cricket: 1, crackle: 0 };
  }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = noise;
    const bed = (type, freq, q) => {
      const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master); src.start();
      return { f, g };
    };
    this.wind = bed('lowpass', 320, 0.7);
    this.rain = bed('highpass', 1800, 0.4);
  }

  toggle() {
    this.muted = !this.muted;
    try { localStorage.setItem('little-world.muted', this.muted ? '1' : '0'); } catch { /* ignore */ }
    if (this.ctx) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, vol, type = 'sine', slide = 0, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }

  play(name) {
    if (name === 'blip') this.tone(330 + Math.random() * 60, 0.05, 0.05, 'triangle');
    if (name === 'place') this.tone(150, 0.09, 0.16, 'triangle', -60);
    if (name === 'capture') { this.tone(130, 0.11, 0.18, 'triangle', -50); this.tone(95, 0.13, 0.14, 'triangle', -30, 0.07); }
    if (name === 'lift') this.tone(520, 0.05, 0.05, 'sine', 90);
    if (name === 'spawn') [520, 660, 880].forEach((f, i) => this.tone(f, 0.12, 0.05, 'sine', 40, i * 0.07));
    if (name === 'beep') { this.tone(880, 0.05, 0.025, 'square'); this.tone(1175, 0.07, 0.025, 'square', 0, 0.07); }
    if (name === 'dog') { this.tone(260, 0.07, 0.09, 'square', -90); this.tone(300, 0.08, 0.09, 'square', -110, 0.13); }
    if (name === 'cat') this.tone(620, 0.32, 0.05, 'triangle', -240);
  }

  update(dt, env) {
    if (!this.ctx) return;
    const wind = env.wind ?? 0.2;
    const smooth = (param, v) => param.setTargetAtTime(v, this.ctx.currentTime, 0.8);
    smooth(this.wind.g.gain, 0.025 + wind * 0.09 + Math.sin(env.t * 0.37) * 0.012);
    smooth(this.wind.f.frequency, 260 + wind * 500 + Math.sin(env.t * 0.21) * 90);
    smooth(this.rain.g.gain, env.raining ? 0.02 + env.weather.intensity * 0.05 : 0);
    const phase = env.phase(), dry = !env.raining && !env.snowing;
    this.next.bird -= dt; this.next.cricket -= dt; this.next.crackle -= dt;
    if (this.next.bird <= 0) {
      this.next.bird = 5 + Math.random() * 14;
      if (dry && (phase === 'dawn' || phase === 'morning' || phase === 'day') && !env.cold) {
        const f = 2200 + Math.random() * 900;
        for (let i = 0; i < 2 + Math.random() * 3; i++) this.tone(f + Math.random() * 300, 0.07, 0.018, 'sine', 500, i * 0.11);
      }
    }
    if (this.next.cricket <= 0) {
      this.next.cricket = 0.9 + Math.random() * 0.8;
      if (dry && phase === 'night' && !env.cold) for (let i = 0; i < 3; i++) this.tone(4300, 0.03, 0.008, 'sine', 0, i * 0.055);
    }
    if (this.next.crackle <= 0) {
      this.next.crackle = 0.12 + Math.random() * 0.5;
      if (env.fireStrength) this.tone(900 + Math.random() * 1800, 0.015, 0.012, 'square');
    }
  }
}
