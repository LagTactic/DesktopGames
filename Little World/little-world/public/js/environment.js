// Time of day, weather, sky, light and everything that drifts through the air.
import * as art from './art.js';
import { ART_W, ART_H, iso, TREE, FIRE, LAMP, POND, inIsland, N } from './world.js';

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

//                 ambient light      sky top          sky bottom
const LOOKS = {
  night:     [[114, 126, 182], [13, 16, 32], [33, 39, 66]],
  dawn:      [[205, 172, 178], [62, 64, 102], [197, 141, 132]],
  morning:   [[250, 240, 224], [104, 137, 164], [200, 204, 190]],
  day:       [[255, 255, 253], [98, 138, 172], [181, 201, 199]],
  golden:    [[255, 214, 172], [93, 100, 140], [214, 158, 122]],
  dusk:      [[188, 158, 192], [42, 40, 76], [143, 95, 116]],
};

export function season(date, latitude) {
  let m = date.getMonth();
  if (latitude < 0) m = (m + 6) % 12;
  return m <= 1 || m === 11 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
}

export class Environment {
  constructor() {
    this.weather = null;
    this.latitude = 45;
    this.override = null;          // preview: { minutes, weather }
    this.snowCover = 0;
    this.wet = 0;
    this.flash = 0;
    this.t = 0;
    this.leaves = [];
    this.flies = [];
    this.drops = [];
    this.smoke = [];
    this.ripples = [];
    this.light = art.canvas(ART_W, ART_H);
    const r = art.rng(5);
    this.stars = Array.from({ length: 150 }, () => ({ x: r(), y: r() * 0.85, p: r() * 6.3, s: r() > 0.92 ? 2 : 1 }));
    this.clouds = Array.from({ length: 11 }, (_, i) => ({ x: r(), y: 0.04 + r() * 0.5, img: this.makeCloud(i + 3), v: 0.4 + r() }));
    this.islet = this.makeIslet();
    this.shadows = Array.from({ length: 5 }, () => ({ x: r() * ART_W, y: 90 + r() * 330, rx: 50 + r() * 60, v: 0.6 + r() }));
  }

  makeCloud(seed) {
    const r = art.rng(seed * 31);
    const c = art.canvas(90, 34), p = art.pen(c.getContext('2d'));
    const blobs = Array.from({ length: 6 }, (_, i) => [16 + i * 11 + r() * 6, 20 + r() * 4, 10 + r() * 9, 5 + r() * 7]);
    for (const [x, y, rx, ry] of blobs) p.ellipse('#c4cbd6', x, y, rx, ry);
    for (const [x, y, rx, ry] of blobs) p.ellipse('#e6e9ee', x - 1, y - 2, rx * 0.85, ry * 0.75);
    return c;
  }

  makeIslet() {
    const c = art.canvas(64, 52), p = art.pen(c.getContext('2d'));
    for (let y = 0; y < 22; y++) { const w = 27 * (1 - (y / 23) ** 1.4) + Math.sin(y * 2.3) * 2; p(y < 3 ? '#4d604e' : '#4a3d45', 32 - w, 24 + y, w * 2, 1); }
    p.ellipse('#5c7358', 32, 24, 27, 4);
    p('#33413f', 18, 14, 2, 10); p.ellipse('#3b514a', 19, 14, 6, 6);
    p('#4a3d45', 40, 16, 9, 8); p('#3a2f38', 38, 14, 13, 3); p('#3a2f38', 41, 11, 7, 3);
    return c;
  }

  // ---- clock ----------------------------------------------------------------
  now() {
    const d = new Date();
    if (this.override?.minutes != null) d.setHours(0, this.override.minutes, 0, 0);
    return d;
  }

  minutesOf(hhmm, fallback) {
    if (!hhmm) return fallback;
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  }

  sun() {
    const w = this.weather;
    return { rise: this.minutesOf(w?.sunrise, 7 * 60), set: this.minutesOf(w?.sunset, 18 * 60) };
  }

  minutes() { const d = this.now(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; }

  phase() {
    const m = this.minutes(), { rise, set } = this.sun();
    if (m < rise - 45 || m > set + 45) return 'night';
    if (m < rise + 35) return 'dawn';
    if (m < 11 * 60 + 30 && m < set - 75) return 'morning';
    if (m < set - 75) return 'day';
    if (m < set) return 'golden';
    return 'dusk';
  }

  partOfDay() {
    const h = this.now().getHours(), p = this.phase();
    if (p === 'night') return h >= 21 || h < 1 ? 'late evening, dark' : h < 6 ? 'the middle of the night' : 'night';
    if (p === 'dawn') return 'dawn, the sun is coming up';
    if (h < 12) return 'morning';
    if (p === 'golden') return 'late afternoon, the sun is getting low';
    if (p === 'dusk') return 'evening, the sun has just gone';
    return h < 17 ? 'afternoon' : 'evening';
  }

  look() {
    const m = this.minutes(), { rise, set } = this.sun();
    const keys = [
      [0, 'night'], [rise - 55, 'night'], [rise, 'dawn'], [rise + 70, 'morning'], [12 * 60, 'day'],
      [set - 130, 'day'], [set - 35, 'golden'], [set + 15, 'dusk'], [set + 70, 'night'], [24 * 60, 'night'],
    ];
    let i = 1;
    while (i < keys.length - 1 && keys[i][0] < m) i++;
    const [a, A] = keys[i - 1], [b, B] = keys[i];
    const t = Math.max(0, Math.min(1, (m - a) / Math.max(1, b - a)));
    let [amb, top, bot] = [0, 1, 2].map((k) => mix(LOOKS[A][k], LOOKS[B][k], t));
    const w = this.weather;
    if (w) {
      const grey = Math.min(1, (w.cloudCover / 100) * 0.55 + (['rain', 'storm', 'snow'].includes(w.kind) ? 0.35 : w.kind === 'fog' ? 0.3 : 0));
      const lum = (c) => c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
      const dull = (c, k) => mix(c, [lum(c) * 0.96, lum(c), lum(c) * 1.06], k);
      top = dull(top, grey * 0.8); bot = dull(bot, grey * 0.8);
      amb = dull(amb, grey * 0.6).map((v) => v * (1 - grey * 0.07));
    }
    return { amb, top, bot, darkness: 1 - (amb[0] + amb[1] + amb[2]) / 765 };
  }

  get raining() { return this.weather && (this.weather.kind === 'rain' || this.weather.kind === 'storm'); }
  get snowing() { return this.weather?.kind === 'snow'; }
  get cold() { return this.weather && this.weather.feelsC < 9; }

  setWeather(w) {
    const first = !this.weather;
    this.weather = w;
    if (first && w) {
      if (w.kind === 'snow') this.snowCover = 0.8;
      if (w.kind === 'rain' || w.kind === 'storm') this.wet = 1;
    }
  }

  // ---- simulation -----------------------------------------------------------
  update(dt) {
    this.t += dt;
    const w = this.weather;
    const wind = Math.min(1, (w?.windKmh ?? 8) / 40);
    this.wind = wind;
    this.snowCover = Math.max(0, Math.min(1, this.snowCover + dt * (this.snowing ? 0.006 : -0.004 * (w && w.tempC > 1 ? 1 : 0.1))));
    this.wet = Math.max(0, Math.min(1, this.wet + dt * (this.raining ? 0.03 : -0.004)));

    // leaves drifting off the tree
    const when = season(this.now(), this.latitude);
    const rate = { autumn: 0.9, winter: 0.12, spring: 0.25, summer: 0.14 }[when] * (0.5 + wind * 2);
    if (Math.random() < rate * dt) {
      const p = iso(TREE.u, TREE.v);
      this.leaves.push({ x: p.x - 45 + Math.random() * 90, y: p.y - 75 + Math.random() * 30, ground: p.y - 12 + Math.random() * 40, p: Math.random() * 6, life: 9, season: when });
    }
    for (const l of this.leaves) {
      l.life -= dt;
      if (l.y < l.ground) { l.y += dt * 11; l.x += (Math.sin(this.t * 2 + l.p) * 9 + wind * 22) * dt; }
    }
    this.leaves = this.leaves.filter((l) => l.life > 0);

    // fireflies after dark (not in the cold), butterflies on mild days
    const phase = this.phase();
    const dry = !this.raining && !this.snowing;
    const fireflies = (phase === 'night' || phase === 'dusk') && dry && !this.cold ? 14 : 0;
    const butterflies = (phase === 'morning' || phase === 'day') && dry && !this.cold && when !== 'winter' ? 3 : 0;
    const want = fireflies || butterflies, kind = fireflies ? 'glow' : 'butterfly';
    this.flies = this.flies.filter((f) => f.kind === kind).slice(0, want);
    while (this.flies.length < want) {
      let u, v;
      do { u = Math.random() * N; v = Math.random() * N; } while (!inIsland(u, v, 1));
      const p = iso(u, v);
      this.flies.push({ kind, x: p.x, y: p.y - 14, hx: p.x, hy: p.y - 14, p: Math.random() * 6.3 });
    }
    for (const f of this.flies) {
      const s = kind === 'glow' ? 0.5 : 1.4;
      f.x = f.hx + Math.sin(this.t * 0.4 * s + f.p) * 26 + Math.sin(this.t * s + f.p * 3) * 8;
      f.y = f.hy + Math.cos(this.t * 0.55 * s + f.p) * 12 + Math.sin(this.t * 1.7 * s + f.p) * 4;
    }

    this.fireStrength = this.raining ? 0 : (this.weather?.kind === 'snow' || this.cold || phase === 'night' || phase === 'dusk' || phase === 'dawn') ? 1 : 0;
    if (this.fireStrength && Math.random() < dt * 3) {
      const p = iso(FIRE.u, FIRE.v);
      this.smoke.push({ x: p.x + Math.random() * 4 - 2, y: p.y - 14, life: 3.5 });
    }
    for (const s of this.smoke) { s.life -= dt; s.y -= dt * 9; s.x += dt * (wind * 14 + Math.sin(this.t + s.y) * 2); }
    this.smoke = this.smoke.filter((s) => s.life > 0);

    if (Math.random() < dt * (this.raining ? 7 : 0.25)) {
      const a = Math.random() * 6.3, d = Math.sqrt(Math.random()) * 0.82;
      const p = iso(POND.u + Math.cos(a) * d * POND.ru, POND.v + Math.sin(a) * d * POND.rv);
      this.ripples.push({ x: p.x, y: p.y, age: 0 });
    }
    for (const r of this.ripples) r.age += dt;
    this.ripples = this.ripples.filter((r) => r.age < 1.3);

    for (const c of this.clouds) { c.x += dt * c.v * (0.002 + wind * 0.012); if (c.x > 1.2) c.x = -0.25; }
    for (const s of this.shadows) { s.x += dt * s.v * (2 + wind * 18); if (s.x - s.rx > ART_W) s.x = -s.rx; }

    if (w?.kind === 'storm' && Math.random() < dt * 0.06) this.flash = 1;
    this.flash = Math.max(0, this.flash - dt * 4);
  }

  // ---- drawing --------------------------------------------------------------
  drawSky(ctx, vw, vh, cam) {
    const look = this.look();
    const bands = 22;
    for (let i = 0; i < bands; i++) {
      ctx.fillStyle = css(mix(look.top, look.bot, (i / (bands - 1)) ** 1.2));
      ctx.fillRect(0, Math.floor((vh * i) / bands), vw, Math.ceil(vh / bands) + 1);
    }
    const phase = this.phase(), w = this.weather;
    const clear = 1 - Math.min(1, (w?.cloudCover ?? 20) / 100);
    const px = Math.max(2, Math.round(cam.zoom * 1.6));
    const dim = ['night', 'dusk', 'dawn'].includes(phase);
    const night = dim ? Math.max(0, Math.min(1, (look.darkness - 0.2) * 3.4)) : 0;
    if (night > 0) for (const s of this.stars) {
      const a = night * (0.25 + clear * 0.75) * (0.55 + 0.45 * Math.sin(this.t * 0.8 + s.p * 3));
      ctx.fillStyle = `rgba(226,230,242,${a})`;
      ctx.fillRect(((s.x * vw - cam.x * 0.02) % vw + vw) % vw, s.y * vh, s.s * 2, s.s * 2);
    }
    // sun or moon on an arc from left to right
    const m = this.minutes(), { rise, set } = this.sun();
    const up = m >= rise && m <= set;
    const f = up ? (m - rise) / (set - rise) : ((m - set + 1440) % 1440) / (1440 - (set - rise));
    const ox = vw * (0.08 + 0.84 * f), oy = vh * (0.42 - 0.32 * Math.sin(Math.PI * f));
    ctx.globalAlpha = 0.3 + clear * 0.7;
    const disc = (color, x, y, r) => {
      ctx.fillStyle = color;
      for (let j = -r; j <= r; j++) { const half = Math.round(Math.sqrt(r * r - j * j)); ctx.fillRect(Math.round(x) - half * px, Math.round(y) + j * px, half * 2 * px, px); }
    };
    if (up) disc(phase === 'golden' || phase === 'dawn' ? '#f0c590' : '#f4ecd0', ox, oy, 8);
    else { disc('#d9dce6', ox, oy, 7); disc(css(mix(look.top, look.bot, 0.15)), ox + 4 * px, oy - 2 * px, 6); }
    ctx.globalAlpha = 1;

    // the far island he wonders about
    const k = cam.zoom * 1.5;
    const ix = vw * 0.87 - (cam.x - 720) * cam.zoom * 0.18, iy = vh * 0.24 - (cam.y - 500) * cam.zoom * 0.18 + Math.sin(this.t * 0.35) * 4;
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.82;
    ctx.drawImage(this.islet, Math.round(ix - 32 * k), Math.round(iy - 24 * k), 64 * k, 52 * k);
    ctx.globalAlpha = 1;
    if (night > 0 || this.phase() === 'golden') {
      ctx.fillStyle = `rgba(255,208,128,${0.7 + 0.3 * Math.sin(this.t * 2.3)})`;
      ctx.fillRect(Math.round(ix + 10 * k), Math.round(iy - 5 * k), Math.ceil(2 * k), Math.ceil(3 * k));
    }

    const count = Math.round(2 + ((w?.cloudCover ?? 25) / 100) * 9);
    ctx.globalAlpha = 0.85 - look.darkness * 1.0;
    for (const c of this.clouds.slice(0, count)) ctx.drawImage(c.img, Math.round(c.x * vw - cam.x * 0.08), Math.round(c.y * vh - (cam.y - 500) * 0.08), 90 * px * 1.2, 34 * px * 1.2);
    ctx.globalAlpha = 1;
  }

  /** Drawn on the flat ground, before anything that stands on it. */
  drawGroundEffects(p) {
    for (const r of this.ripples) {
      const rx = 2 + r.age * 8, a = 0.55 * (1 - r.age / 1.3);
      p(`rgba(190,218,222,${a})`, r.x - rx, r.y, 2, 1); p(`rgba(190,218,222,${a})`, r.x + rx - 2, r.y, 2, 1);
      p(`rgba(190,218,222,${a * 0.7})`, r.x - rx * 0.5, r.y - rx * 0.4, rx, 1); p(`rgba(190,218,222,${a * 0.7})`, r.x - rx * 0.5, r.y + rx * 0.4, rx, 1);
    }
    if (this.wet > 0.25) {
      for (const [u, v, s] of [[8.4, 10.8, 9], [11.8, 9.8, 7], [6.9, 6.6, 6], [15.0, 10.6, 8], [9.6, 12.6, 6]]) {
        const q = iso(u, v), a = (this.wet - 0.25) * 0.8;
        p.ellipse(`rgba(96,122,146,${a})`, q.x, q.y, s, s * 0.45);
        p(`rgba(206,222,236,${a * 0.6})`, q.x - s * 0.4, q.y - 1, s * 0.5, 1);
      }
    }
  }

  drawAir(p) {
    for (const s of this.smoke) p(`rgba(178,174,180,${Math.min(0.4, s.life / 6)})`, s.x, s.y, s.life > 2 ? 2 : 3, s.life > 2 ? 2 : 3);
    const pal = { autumn: ['#b9693f', '#c6954f'], winter: ['#8c735e', '#a08a6e'], spring: ['#c9a0a8', '#93a873'], summer: ['#78975f', '#93a873'] };
    for (const l of this.leaves) {
      const flat = Math.sin(this.t * 5 + l.p) > 0 && l.y < l.ground;
      p(pal[l.season][l.p > 3 ? 1 : 0], l.x, l.y, flat ? 3 : 2, flat ? 1 : 2);
    }
    for (const f of this.flies) {
      if (f.kind === 'glow') continue; // drawn after lighting
      const open = Math.sin(this.t * 14 + f.p) > 0;
      p(f.p > 3 ? '#e8d9a0' : '#d8d4e8', f.x - (open ? 2 : 1), f.y, open ? 2 : 1, 2);
      p(f.p > 3 ? '#e8d9a0' : '#d8d4e8', f.x + 1, f.y, open ? 2 : 1, 2);
    }
  }

  /** Multiply an ambient colour plus warm pools of light over the world. */
  applyLight(worldCtx, worldCanvas, extra = []) {
    const look = this.look();
    const c = this.light, x = c.getContext('2d');
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, ART_W, ART_H);
    x.fillStyle = css(this.flash > 0.3 ? [255, 255, 255] : look.amb);
    x.fillRect(0, 0, ART_W, ART_H);
    for (const s of this.shadows) {
      const strength = Math.min(1, (this.weather?.cloudCover ?? 25) / 70) * (1 - Math.min(1, look.darkness * 2.5));
      if (strength > 0.05) {
        for (const k of [1, 0.75]) { x.fillStyle = `rgba(70,84,120,${0.09 * strength})`; x.beginPath(); x.ellipse(s.x, s.y, s.rx * k, s.rx * k * 0.38, 0, 0, 7); x.fill(); }
      }
    }
    const glow = Math.max(0, Math.min(1, (look.darkness - 0.08) * 3));
    x.globalCompositeOperation = 'lighter';
    const pool = (px, py, r, color, a) => {
      x.save();
      x.translate(px, py);
      x.scale(1, 0.56);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, css(color, a * 0.85));
      g.addColorStop(0.35, css(color, a * 0.55));
      g.addColorStop(0.7, css(color, a * 0.18));
      g.addColorStop(1, css(color, 0));
      x.fillStyle = g;
      x.fillRect(-r, -r, r * 2, r * 2);
      x.restore();
    };
    if (glow > 0) {
      const lamp = iso(LAMP.u, LAMP.v);
      pool(lamp.x, lamp.y - 4, 82, [255, 196, 118], glow * 0.95);
      pool(lamp.x, lamp.y - 47, 20, [255, 214, 150], glow);
      const tent = iso(3.0, 9.7);
      pool(tent.x - 3, tent.y - 6, 26, [255, 180, 110], glow * 0.8);
    }
    if (this.fireStrength) {
      const f = iso(FIRE.u, FIRE.v), flick = 1 + Math.sin(this.t * 9) * 0.04 + Math.sin(this.t * 23) * 0.03;
      pool(f.x, f.y - 3, 62 * flick, [255, 148, 76], 0.25 + glow * 0.7);
    }
    for (const e of extra) pool(e.x, e.y, e.r, e.color, e.a * glow);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(worldCanvas, 0, 0, ART_W, ART_H);
    worldCtx.globalCompositeOperation = 'multiply';
    worldCtx.drawImage(c, 0, 0, worldCanvas.width, worldCanvas.height);
    worldCtx.globalCompositeOperation = 'source-over';
  }

  /** Things that give off their own light, drawn after the darkness. */
  drawGlows(p) {
    const look = this.look();
    const glow = Math.max(0, Math.min(1, (look.darkness - 0.1) * 3));
    if (glow > 0) {
      const lamp = iso(LAMP.u, LAMP.v);
      p(`rgba(255,221,150,${glow})`, lamp.x - 3, lamp.y - 50, 3, 6); p(`rgba(255,221,150,${glow})`, lamp.x + 1, lamp.y - 50, 3, 6);
      const tent = iso(3.0, 9.7);
      p(`rgba(230,160,90,${glow * 0.55})`, tent.x - 4, tent.y - 8, 3, 7);
    }
    for (const f of this.flies) {
      if (f.kind !== 'glow') continue;
      const a = 0.5 + 0.5 * Math.sin(this.t * 2.2 + f.p * 5);
      if (a < 0.15) continue;
      p(`rgba(220,235,140,${a * 0.22})`, f.x - 2, f.y - 1, 5, 3); p(`rgba(238,248,170,${a})`, f.x, f.y, 1, 1);
    }
  }

  drawWeather(ctx, vw, vh, dt, zoom) {
    const w = this.weather;
    if (!w) return;
    const px = Math.max(1, Math.round(zoom));
    const count = this.raining ? Math.round(260 * w.intensity * Math.min(2, (vw * vh) / 800000)) : this.snowing ? Math.round(220 * w.intensity) : 0;
    while (this.drops.length < count) this.drops.push({ x: Math.random() * vw, y: Math.random() * vh, v: 0.7 + Math.random() * 0.6, p: Math.random() * 6 });
    this.drops.length = count;
    for (const d of this.drops) {
      if (this.raining) {
        d.y += dt * 620 * d.v; d.x += dt * (40 + this.wind * 240) * d.v;
        ctx.fillStyle = 'rgba(184,204,228,0.42)';
        ctx.fillRect(d.x, d.y, px, px * 5);
        ctx.fillRect(d.x - px * 0.5, d.y - px * 3, px, px * 3);
      } else {
        d.y += dt * 45 * d.v; d.x += dt * (Math.sin(this.t + d.p) * 18 + this.wind * 60);
        ctx.fillStyle = 'rgba(240,244,250,0.85)';
        ctx.fillRect(d.x, d.y, px * (d.v > 1.05 ? 2 : 1), px * (d.v > 1.05 ? 2 : 1));
      }
      if (d.y > vh) { d.y = -10; d.x = Math.random() * vw; }
      if (d.x > vw) d.x -= vw; else if (d.x < 0) d.x += vw;
    }
    if (w.kind === 'fog') {
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = 'rgba(188,194,204,0.075)';
        const y = vh * (0.18 + i * 0.13) + Math.sin(this.t * 0.11 + i) * 24;
        ctx.fillRect(0, y, vw, vh * 0.17);
      }
    }
    if (this.flash > 0) { ctx.fillStyle = `rgba(232,238,255,${this.flash * 0.3})`; ctx.fillRect(0, 0, vw, vh); }
  }
}
