// Short synthesised board sounds (no audio files).
export class Sounds {
  constructor(settings) { this.settings = settings; }

  knock(at, freq, gain, length = 0.07) {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const volume = ctx.createGain();
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 2.5;
    volume.gain.value = gain;
    source.connect(filter).connect(volume).connect(ctx.destination);
    source.start(ctx.currentTime + at);
  }

  tone(at, freq, length, gain = 0.08) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const volume = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    volume.gain.setValueAtTime(gain, ctx.currentTime + at);
    volume.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + length);
    osc.connect(volume).connect(ctx.destination);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + length);
  }

  play(kind) {
    if (!this.settings.sound) return;
    this.ctx ??= new AudioContext();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (kind === 'move') this.knock(0, 900, 0.9);
    else if (kind === 'capture') { this.knock(0, 1500, 1.3); this.knock(0.05, 600, 0.9); }
    else if (kind === 'castle') { this.knock(0, 900, 0.9); this.knock(0.11, 750, 0.9); }
    else if (kind === 'check') { this.knock(0, 1000, 1); this.tone(0.03, 660, 0.25); }
    else if (kind === 'promote') { [523, 659, 784].forEach((f, i) => this.tone(i * 0.08, f, 0.3)); }
    else if (kind === 'mate') { this.knock(0, 500, 1.4, 0.2); [392, 311, 262, 196].forEach((f, i) => this.tone(0.15 + i * 0.18, f, 0.6, 0.11)); }
  }
}
