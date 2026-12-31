// Hand-built pixel art for everything on the island. Each prop is drawn once
// into its own small canvas, in "art pixels" (the world shows them at 2x).

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function pen(ctx) {
  const p = (color, x, y, w = 1, h = 1) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  p.ellipse = (color, cx, cy, rx, ry) => {
    ctx.fillStyle = color;
    for (let y = -Math.floor(ry); y <= ry; y++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
      if (half > 0) ctx.fillRect(Math.round(cx) - half, Math.round(cy) + y, half * 2, 1);
    }
  };
  p.line = (color, x0, y0, x1, y1, t = 1) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) p(color, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, t, t);
  };
  return p;
}

export function outline(c, color = [18, 16, 22, 150]) {
  const ctx = c.getContext('2d');
  const { width: w, height: h } = c;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const solid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) solid[i] = d[i * 4 + 3] > 200 ? 1 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (solid[i]) continue;
    if ((x && solid[i - 1]) || (x < w - 1 && solid[i + 1]) || (y && solid[i - w]) || (y < h - 1 && solid[i + w])) d.set(color, i * 4);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// A clump of foliage: overlapping blobs shaded from the upper left.
function foliage(p, blobs, palette, seed) {
  const r = rng(seed);
  for (const [x, y, rx, ry] of blobs) p.ellipse(palette[0], x + 1, y + 2, rx, ry);
  for (const [x, y, rx, ry] of blobs) p.ellipse(palette[1], x, y, rx, ry);
  for (const [x, y, rx, ry] of blobs) p.ellipse(palette[2], x - rx * 0.18, y - ry * 0.25, rx * 0.68, ry * 0.62);
  for (const [x, y, rx, ry] of blobs) {
    const n = Math.round(rx * ry * 0.22);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      const px = x + Math.cos(a) * d * rx, py = y + Math.sin(a) * d * ry;
      const lit = (px - x) / rx + (py - y) / ry < -0.35;
      p(lit ? palette[3] : r() < 0.5 ? palette[0] : palette[2], px, py, 2, 1);
    }
  }
}

export const LEAVES = {
  spring: ['#44593f', '#587350', '#6f8a5c', '#93a873'],
  summer: ['#32503f', '#44684a', '#587d51', '#78975f'],
  autumn: ['#6b3f36', '#8a5540', '#a8713f', '#c6954f'],
  winter: ['#3d4a42', '#53604e', '#687259', '#858a68'],
};

export function bigTree(season) {
  const trunk = canvas(104, 112), canopy = canvas(104, 112);
  const t = pen(trunk.getContext('2d'));
  // trunk and roots, base at (52, 104)
  t('#4a3830', 46, 62, 12, 40); t('#5d463a', 46, 62, 5, 40); t('#3a2c28', 55, 62, 3, 40);
  t('#4a3830', 42, 98, 5, 5); t('#4a3830', 57, 99, 7, 5); t('#5d463a', 39, 102, 7, 3); t('#3a2c28', 62, 102, 6, 3);
  t.line('#4a3830', 48, 68, 32, 50, 4); t.line('#4a3830', 54, 66, 74, 46, 4); t.line('#4a3830', 51, 64, 50, 36, 5);
  t.line('#5d463a', 49, 68, 33, 50, 1);
  t('#32261f', 49, 80, 2, 6); t('#32261f', 52, 91, 1, 5);
  if (season === 'winter') {
    for (const [a, b, c, d] of [[32,50,20,40],[32,50,30,34],[74,46,88,38],[74,46,76,30],[50,36,40,20],[50,36,62,22],[50,36,52,14],[24,43,14,44],[82,42,92,46]]) t.line('#4a3830', a, b, c, d, 2);
  }
  outline(trunk);
  const c = pen(canopy.getContext('2d'));
  const blobs = season === 'winter'
    ? [[25,49,19,12],[79,47,18,12],[52,30,24,15],[35,36,16,11],[71,33,16,11],[52,50,18,10],[52,19,15,9],[16,39,9,6],[90,38,9,6]]
    : [[26,50,22,15],[78,48,21,15],[52,30,28,19],[36,36,20,14],[70,32,19,14],[52,52,24,14],[52,18,18,11]];
  foliage(c, blobs, LEAVES[season], 7);
  if (season === 'winter') {
    // gaps where the cold has thinned it
    const g = canopy.getContext('2d');
    const r = rng(41);
    for (let i = 0; i < 70; i++) g.clearRect(16 + r() * 72, 20 + r() * 42, 1 + r() * 2, 1 + r() * 2);
  }
  outline(canopy, [26, 30, 28, 110]);
  return { trunk, canopy, ax: 52, ay: 103 };
}

export function pine(season, seed) {
  const c = canvas(34, 50), p = pen(c.getContext('2d'));
  const pal = season === 'winter' ? ['#2b3d3b', '#38504a', '#48635a'] : ['#2a423a', '#38574a', '#4b6e57'];
  p('#4a3830', 15, 40, 4, 8);
  [[8, 8], [16, 11], [25, 14], [34, 16]].forEach(([y, hw]) => {
    for (let i = 0; i < 12; i++) {
      const w = Math.round((hw * (i + 2)) / 13);
      p(pal[1], 17 - w, y - 6 + i, w * 2, 1);
      p(pal[2], 17 - w, y - 6 + i, Math.max(1, w - 2), 1);
    }
    p(pal[0], 17 - hw, y + 5, hw * 2, 2);
    if (season === 'winter') { p('#dfe5ec', 17 - hw + 2, y + 3, 5, 1); p('#dfe5ec', 19, y + 1, 4, 1); }
  });
  const r = rng(seed);
  for (let i = 0; i < 26; i++) p(pal[0], 8 + r() * 18, 10 + r() * 28, 2, 1);
  return { img: outline(c), ax: 17, ay: 47 };
}

export function bush(season, seed) {
  const c = canvas(28, 20), p = pen(c.getContext('2d'));
  foliage(p, [[9, 12, 8, 6], [18, 11, 8, 7], [14, 9, 7, 6]], LEAVES[season], seed);
  const r = rng(seed + 1);
  if (season !== 'winter') for (let i = 0; i < 5; i++) p('#b76b6a', 6 + r() * 16, 6 + r() * 9, 2, 2);
  return { img: outline(c), ax: 14, ay: 17 };
}

export function rock(seed, big) {
  const c = canvas(30, 22), p = pen(c.getContext('2d'));
  const s = big ? 1 : 0.65;
  p.ellipse('#55545b', 15, 14, 12 * s, 7 * s);
  p.ellipse('#706f76', 14, 12, 11 * s, 6 * s);
  p.ellipse('#8b8a8e', 12, 10, 6 * s, 3 * s);
  const r = rng(seed);
  for (let i = 0; i < 6; i++) p('#5f5e65', 8 + r() * 13, 9 + r() * 8, 2, 1);
  p('#65785a', 15 - 6 * s, 14 - 4 * s, 4, 2); p('#788a63', 15 - 4 * s, 14 - 5 * s, 3, 1);
  return { img: outline(c), ax: 15, ay: 14 + Math.round(6 * s) };
}

export function bench() {
  const c = canvas(46, 36), p = pen(c.getContext('2d'));
  // runs down-right along the u axis
  for (let i = 0; i < 30; i++) {
    const x = 7 + i, y = 6 + i / 2;
    p('#8a6a4c', x, y, 1, 3); p('#6c503c', x, y + 3, 1, 1);
    p('#7b5d44', x, y + 6, 1, 3); p('#5b4334', x, y + 9, 1, 1);
    p('#9a7854', x - 3, y + 11, 1, 3); p('#6c503c', x - 3, y + 14, 1, 2);
  }
  for (const [x, y] of [[5, 17], [33, 31]]) p('#3f302a', x, y, 3, 5);
  p('#3f302a', 7, 7, 2, 17); p('#3f302a', 35, 21, 2, 13);
  return { img: outline(c), ax: 20, ay: 29 };
}

export function tent() {
  const c = canvas(58, 46), p = pen(c.getContext('2d'));
  for (let y = 0; y < 34; y++) {
    const left = 20 - y * 0.5, mid = 20 + y * 0.32, right = 30 + y * 0.72;
    p('#8d735a', left, 6 + y, mid - left, 1);
    p('#6f5a4a', mid, 6 + y + (y > 24 ? 0 : 0), right - mid, 1);
  }
  for (let y = 10; y < 34; y++) {
    const w = (y - 10) * 0.42;
    p('#29222a', 20 + (y * 0.32 - 3) - w, 6 + y, w * 2 + 2, 1);
  }
  p.line('#a88c6c', 20, 6, 3, 39, 1); p.line('#a88c6c', 20, 6, 31, 39, 1);
  p.line('#57453c', 20, 6, 30, 6, 2); p.line('#57453c', 30, 7, 54, 39, 1);
  p('#57453c', 19, 2, 2, 6); p('#b0786a', 21, 2, 6, 3);
  return { img: outline(c), ax: 27, ay: 36, door: { x: 24, y: 32 } };
}

export function campfire() {
  const c = canvas(30, 20), p = pen(c.getContext('2d'));
  p.ellipse('#2e2724', 15, 12, 11, 5);
  for (const [x, y] of [[3,11],[7,7],[13,5],[20,6],[25,10],[22,15],[15,16],[8,15]]) { p('#77747a', x, y, 4, 3); p('#98949a', x, y, 3, 1); p('#57545a', x, y + 2, 4, 1); }
  p.line('#5d4334', 9, 13, 20, 9, 2); p.line('#4a352a', 9, 9, 20, 13, 2);
  return { img: outline(c), ax: 15, ay: 14 };
}

export function flame(ctx, x, y, t, strength) {
  const p = pen(ctx);
  if (strength <= 0) return;
  const flick = (n) => Math.sin(t * 11 + n * 2.1) + Math.sin(t * 17 + n);
  const h = 9 * strength;
  for (let i = -3; i <= 3; i += 2) {
    const hh = Math.max(2, h - Math.abs(i) * 1.6 + flick(i));
    p('#b9583a', x + i - 1, y - hh, 3, hh);
    p('#e0924a', x + i, y - hh * 0.7, 2, hh * 0.7);
  }
  p('#f3d488', x - 1, y - h * 0.4, 3, h * 0.4);
  if (Math.sin(t * 5.3) > 0.4) p('#f0b060', x + Math.sin(t * 3) * 4, y - h - 4 - ((t * 9) % 5), 1, 1);
}

export function lampPost() {
  const c = canvas(20, 58), p = pen(c.getContext('2d'));
  p('#3b3a42', 9, 14, 3, 40); p('#56545e', 9, 14, 1, 40);
  p('#3b3a42', 6, 52, 9, 3); p('#2d2c33', 5, 55, 11, 2);
  p('#3b3a42', 5, 3, 11, 2); p('#2d2c33', 7, 1, 7, 2); p('#3b3a42', 5, 13, 11, 2);
  p('#b9b49c', 6, 5, 9, 8); p('#3b3a42', 10, 5, 1, 8); p('#3b3a42', 6, 5, 1, 8); p('#3b3a42', 14, 5, 1, 8);
  return { img: outline(c), ax: 10, ay: 56, glass: { x: 10, y: 9 } };
}

export function lookoutPost() {
  const c = canvas(40, 34), p = pen(c.getContext('2d'));
  for (const [x, y] of [[4, 8], [18, 15], [32, 22]]) { p('#6c503c', x, y, 3, 11); p('#8a6a4c', x, y, 1, 11); p('#8a6a4c', x, y - 1, 3, 1); }
  p.line('#7b5d44', 5, 11, 33, 25, 2); p.line('#5b4334', 5, 15, 33, 29, 1);
  return { img: outline(c), ax: 19, ay: 26 };
}

export function log() {
  const c = canvas(40, 26), p = pen(c.getContext('2d'));
  for (let i = 0; i < 26; i++) { const x = 6 + i, y = 5 + i / 2; p('#6b4f3d', x, y, 1, 8); p('#836249', x, y, 1, 2); p('#4f3a2f', x, y + 6, 1, 2); }
  p.ellipse('#a5845f', 33, 22, 3, 4); p.ellipse('#7a5c43', 33, 22, 1, 2);
  p('#65785a', 13, 8, 6, 2); p('#65785a', 22, 13, 4, 2);
  return { img: outline(c), ax: 20, ay: 20 };
}

export function mushrooms() {
  const c = canvas(18, 14), p = pen(c.getContext('2d'));
  for (const [x, y, s] of [[5, 8, 3], [11, 10, 2], [13, 6, 2]]) {
    p('#d9ccb4', x - 1, y, 2, 3); p('#9c5a50', x - s, y - 2, s * 2, 2); p('#9c5a50', x - s + 1, y - 3, s * 2 - 2, 1); p('#e8ddc8', x - 1, y - 2, 1, 1);
  }
  return { img: outline(c), ax: 9, ay: 12 };
}

export function flowerPatch(season, seed) {
  const c = canvas(26, 18), p = pen(c.getContext('2d'));
  const r = rng(seed);
  const petals = season === 'winter' ? ['#cfd3dc', '#a9a6bd'] : ['#d9c9a0', '#c48a8a', '#9d96bd', '#e3ddd2'];
  for (let i = 0; i < 11; i++) {
    const x = 3 + Math.floor(r() * 20), y = 5 + Math.floor(r() * 9);
    p('#4d6a46', x, y, 1, 4);
    const col = petals[Math.floor(r() * petals.length)];
    p(col, x - 1, y, 3, 1); p(col, x, y - 1, 1, 3); p('#e6c065', x, y, 1, 1);
  }
  return { img: c, ax: 13, ay: 15 };
}

export function tuft(season, seed) {
  const c = canvas(12, 10), p = pen(c.getContext('2d'));
  const r = rng(seed);
  const pal = { spring: ['#5f7f4e', '#87a266'], summer: ['#557546', '#7d9a5a'], autumn: ['#7a7448', '#a09458'], winter: ['#6c735f', '#8d917a'] }[season];
  for (let i = 0; i < 5; i++) {
    const x = 2 + i * 2, h = 3 + Math.floor(r() * 5);
    p(pal[i % 2], x, 9 - h, 1, h);
    p(pal[1], x + (i < 2 ? -1 : i > 2 ? 1 : 0), 9 - h - 1, 1, 1);
  }
  return { img: c, ax: 6, ay: 9 };
}

// ---- chess pieces (9 wide) -------------------------------------------------
const PIECES = {
  p: ['...###...', '..#####..', '..#####..', '...###...', '..#####..', '...###...', '..#####..', '.#######.', '#########'],
  n: ['...#.#...', '..#####..', '.#######.', '###e####.', '########.', '##.#####.', '...####..', '..####...', '..#####..', '.#######.', '.#######.', '#########'],
  b: ['....#....', '...###...', '..##e##..', '..#ee##..', '..#####..', '...###...', '..#####..', '...###...', '...###...', '..#####..', '.#######.', '#########'],
  r: ['##.###.##', '##.###.##', '#########', '.#######.', '..#####..', '..#####..', '..#####..', '..#####..', '..#####..', '.#######.', '.#######.', '#########'],
  q: ['....#....', '#..###..#', '##.###.##', '#########', '.#######.', '..#####..', '...###...', '..#####..', '...###...', '...###...', '..#####..', '.#######.', '.#######.', '#########'],
  k: ['....#....', '..#####..', '....#....', '...###...', '.#######.', '#########', '.#######.', '..#####..', '...###...', '..#####..', '...###...', '..#####..', '.#######.', '.#######.', '#########'],
};
const pieceCache = new Map();
export function pieceSprite(type, color) {
  const key = color + type;
  if (pieceCache.has(key)) return pieceCache.get(key);
  const rows = PIECES[type];
  const c = canvas(11, rows.length + 2), p = pen(c.getContext('2d'));
  const pal = color === 'w' ? ['#e6dcc4', '#f7f0dc', '#b4a78e', '#6d6354'] : ['#54333c', '#7a4c54', '#38212a', '#c7a0a0'];
  rows.forEach((row, y) => {
    for (let x = 0; x < 9; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const left = x === 0 || row[x - 1] === '.';
      const right = x === 8 || row[x + 1] === '.';
      p(ch === 'e' ? pal[3] : right || (x > 5) ? pal[2] : left || x === 3 ? pal[1] : pal[0], x + 1, y + 1);
    }
  });
  outline(c, color === 'w' ? [40, 32, 30, 230] : [14, 8, 12, 240]);
  pieceCache.set(key, c);
  return c;
}
