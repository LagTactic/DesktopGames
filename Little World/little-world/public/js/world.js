// The island: layout, ground painting, walkability and pathfinding.
import * as art from './art.js';

export const N = 20;                 // tiles per side
export const HW = 16, HH = 8;        // half tile size in art px
export const AOX = 360, AOY = 104;   // screen position of tile (0,0) in art px
export const ART_W = 720, ART_H = 480;
export const S = 2;                  // art px -> world buffer px

/** tile coords -> art px */
export const iso = (u, v) => ({ x: AOX + (u - v) * HW, y: AOY + (u + v) * HH });
/** art px -> tile coords */
export const unIso = (x, y) => {
  const a = (x - AOX) / HW, b = (y - AOY) / HH;
  return { u: (a + b) / 2, v: (b - a) / 2 };
};

export const CHESS = { u: 10.3, v: 3.1, size: 0.78 };   // 8x8
export const TTT = { u: 3.4, v: 13.2, size: 1.05 };     // 3x3
export const POND = { u: 13.8, v: 14.2, ru: 2.4, rv: 2.0 };
export const TREE = { u: 4.4, v: 4.4 };
export const FIRE = { u: 5.4, v: 10.2 };
export const LAMP = { u: 9.2, v: 10.2 };

export function inIsland(u, v, margin = 0) {
  const x = (u - 10) / (10 - margin), y = (v - 10) / (10 - margin);
  const wobble = 0.09 * Math.sin(u * 1.7 + v * 0.6) + 0.07 * Math.sin(v * 2.3 - u * 1.1);
  return x ** 6 + y ** 6 <= 1 + wobble;
}

// Where he stands to do things. face = direction he looks once there.
export const SPOTS = {
  tree: { u: 5.9, v: 5.7, face: 'S', label: 'the old tree' },
  bench: { u: 7.3, v: 4.0, face: 'SW', label: 'the bench', seat: { u: 7.2, v: 3.45 } },
  pond: { u: 10.9, v: 13.6, face: 'E', label: 'the pond' },
  campfire: { u: 6.8, v: 10.3, face: 'W', label: 'the campfire' },
  tent: { u: 4.4, v: 9.0, face: 'SE', label: 'the tent' },
  lamp: { u: 9.9, v: 10.9, face: 'NW', label: 'the lamp post' },
  chessboard: { u: 13.4, v: 2.3, face: 'SW', label: 'the chessboard' },
  tictactoe: { u: 5.0, v: 12.4, face: 'SW', label: 'the tic-tac-toe patch' },
  lookout: { u: 17.9, v: 11.2, face: 'E', label: 'the lookout' },
  flowers: { u: 8.2, v: 15.4, face: 'SW', label: 'the flowers' },
  rocks: { u: 16.6, v: 10.0, face: 'NE', label: 'the rocks' },
  middle: { u: 8.6, v: 9.0, face: 'S', label: 'the middle of the path' },
};

// Things you can point at (art-px radius around a point).
export const LANDMARKS = [
  ['the old tree', TREE.u, TREE.v, 40], ['the bench', 7.2, 3.3, 22], ['the tent', 3.0, 9.6, 30],
  ['the campfire', FIRE.u, FIRE.v, 16], ['the lamp post', LAMP.u, LAMP.v, 18], ['the pond', POND.u, POND.v, 45],
  ['the chessboard', CHESS.u + 3.1, CHESS.v + 3.1, 70], ['the tic-tac-toe patch', TTT.u + 1.6, TTT.v + 1.6, 34],
  ['the lookout', 18.6, 11.2, 24], ['the flowers', 8.0, 16.2, 24], ['the rocks', 17.4, 9.6, 20],
];

const PATHS = [
  [[9.2, 9.4], [7.4, 7.0], [6.4, 5.8]], [[9.2, 9.4], [11.5, 9.9], [13.6, 10.3], [17.6, 11.2]],
  [[9.2, 9.4], [8.4, 11.6], [6.2, 12.4], [5.0, 13.0]], [[9.2, 9.4], [9.9, 12.0], [11.0, 13.4]],
  [[9.2, 9.4], [6.6, 10.6]], [[9.2, 9.4], [10.6, 7.0], [10.6, 3.0], [13.4, 2.3]],
];

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
export function pathDist(u, v) {
  let best = 99;
  for (const line of PATHS) for (let i = 1; i < line.length; i++) best = Math.min(best, segDist(u, v, ...line[i - 1], ...line[i]));
  return best;
}
export const pondDist = (u, v) => Math.hypot((u - POND.u) / POND.ru, (v - POND.v) / POND.rv) + 0.05 * Math.sin(u * 4 + v * 3);

const GRASS = {
  spring: ['#668250', '#6f8b55', '#78945a', '#86a062'],
  summer: ['#5c784b', '#64804e', '#6d8853', '#7b945a'],
  autumn: ['#73754a', '#7d7d4d', '#878450', '#978f58'],
  winter: ['#5f6e55', '#67765b', '#707e61', '#7f8c6d'],
};
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
};

/** Paint grass, paths, water, boards and the earthen cliff. Returns ground + snow layers. */
export function paintGround(season) {
  const ground = art.canvas(ART_W, ART_H), snow = art.canvas(ART_W, ART_H);
  const gctx = ground.getContext('2d'), sctx = snow.getContext('2d');
  const img = gctx.createImageData(ART_W, ART_H), simg = sctx.createImageData(ART_W, ART_H);
  const G = GRASS[season].map(rgb);
  const put = (data, x, y, c, a = 255) => { const i = (y * ART_W + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = a; };
  const lowest = new Int16Array(ART_W).fill(-1);

  for (let y = 0; y < ART_H; y++) {
    for (let x = 0; x < ART_W; x++) {
      const { u, v } = unIso(x + 0.5, y + 0.5);
      if (!inIsland(u, v)) continue;
      lowest[x] = y;
      const n = noise(u * 1.3, v * 1.3) * 0.7 + noise(u * 4, v * 4) * 0.3;
      const h = hash(x, y);
      let c = G[n < 0.36 ? 0 : n < 0.52 ? 1 : n < 0.68 ? 2 : 3];
      if (h > 0.965) c = G[3]; else if (h < 0.035) c = G[0];
      let snowy = 235;

      const pd = pathDist(u, v) + (noise(u * 3, v * 3) - 0.5) * 0.35;
      if (pd < 0.45) {
        c = h > 0.9 ? [150, 128, 101] : h < 0.08 ? [112, 94, 78] : [134, 113, 90];
        if (pd > 0.36) c = [113, 103, 74];
        snowy = 170;
      }
      const w = pondDist(u, v);
      if (w < 1.18) { c = h > 0.85 ? [150, 138, 112] : [128, 118, 98]; }
      if (w < 1) { c = w > 0.82 ? [88, 126, 132] : w > 0.55 ? [66, 103, 118] : [54, 87, 108]; if (h > 0.985) c = [96, 136, 144]; snowy = 0; }

      // chessboard: a stone board sunk into the grass
      const cu = (u - CHESS.u) / CHESS.size, cv = (v - CHESS.v) / CHESS.size;
      if (cu > -0.45 && cv > -0.45 && cu < 8.45 && cv < 8.45) {
        if (cu >= 0 && cv >= 0 && cu < 8 && cv < 8) {
          const dark = (Math.floor(cu) + Math.floor(cv)) % 2 === 1;
          c = dark ? (h > 0.93 ? [98, 100, 102] : [88, 91, 95]) : (h > 0.93 ? [174, 170, 154] : [187, 182, 165]);
          snowy = 90;
        } else {
          c = cu > 8.25 || cv > 8.25 ? [74, 68, 66] : h > 0.9 ? [132, 122, 108] : [118, 108, 96];
          snowy = 180;
        }
      }
      // tic-tac-toe: bare earth with scratched lines
      const tu = (u - TTT.u) / TTT.size, tv = (v - TTT.v) / TTT.size;
      if (tu > -0.3 && tv > -0.3 && tu < 3.3 && tv < 3.3) {
        c = h > 0.9 ? [148, 122, 94] : [136, 111, 86];
        const near = (t) => Math.abs(t - 1) < 0.06 || Math.abs(t - 2) < 0.06;
        if ((near(tu) && tv > 0.08 && tv < 2.92) || (near(tv) && tu > 0.08 && tu < 2.92)) c = [84, 66, 52];
        if (tu < -0.18 || tv < -0.18 || tu > 3.18 || tv > 3.18) c = [108, 96, 70];
        snowy = 110;
      }
      put(img.data, x, y, c);
      if (snowy) put(simg.data, x, y, h > 0.9 ? [236, 240, 246] : h < 0.1 ? [198, 206, 220] : [218, 224, 234], Math.max(0, snowy - (n > 0.62 ? 60 : 0)));
    }
  }

  // cliff under the front edge
  for (let x = 0; x < ART_W; x++) {
    const top = lowest[x];
    if (top < 0) continue;
    const edge = Math.min(1, Math.min(x - (AOX - N * HW), AOX + N * HW - x) / 90);
    const depth = Math.round(6 + Math.max(0, edge) * (22 + noise(x / 23, 3) * 26 + noise(x / 7, 9) * 9));
    for (let d = 1; d <= depth && top + d < ART_H; d++) {
      const t = d / depth;
      const h = hash(x, top + d);
      let c = d <= 3 ? G[0] : t < 0.35 ? [111, 82, 64] : t < 0.7 ? [89, 66, 58] : [66, 52, 53];
      if (d > 3 && h > 0.95) c = [130, 112, 100];
      if (d > 3 && noise(x / 6, (top + d) / 3) > 0.72) c = c.map((k) => k - 12);
      if (x > AOX) c = c.map((k) => Math.round(k * 0.86));
      if (d === depth) c = [44, 36, 40];
      put(img.data, x, top + d, c);
    }
    if (hash(x, 5) > 0.72) for (let d = 3; d < 4 + hash(x, 6) * 4; d++) put(img.data, x, top + d, G[0]);
  }
  gctx.putImageData(img, 0, 0);
  sctx.putImageData(simg, 0, 0);
  return { ground, snow };
}

// ---- props ------------------------------------------------------------------
export function buildProps(season) {
  const props = [];
  const add = (sprite, u, v, extra = {}) => { const p = iso(u, v); props.push({ ...sprite, x: p.x, y: p.y, u, v, ...extra }); };
  add(art.bench(), 7.2, 3.3);
  add(art.tent(), 3.0, 9.7, { kind: 'tent' });
  add(art.campfire(), FIRE.u, FIRE.v, { kind: 'fire' });
  add(art.lampPost(), LAMP.u, LAMP.v, { kind: 'lamp' });
  add(art.lookoutPost(), 18.7, 11.2);
  add(art.log(), 11.0, 17.0);
  add(art.mushrooms(), 3.2, 6.0);
  add(art.mushrooms(), 16.2, 17.0);
  for (const [u, v, s] of [[2.2, 2.0, 1], [8.0, 1.4, 2], [1.4, 6.6, 3], [17.8, 16.0, 4], [1.6, 17.0, 5]]) add(art.pine(season, s), u, v);
  for (const [u, v, s] of [[6.6, 1.8, 11], [1.8, 12.4, 12], [18.2, 13.4, 13], [10.2, 18.3, 14], [2.2, 4.2, 15]]) add(art.bush(season, s), u, v);
  for (const [u, v, big] of [[17.4, 9.6, true], [18.0, 8.7, false], [8.2, 17.6, false], [1.2, 14.4, true], [16.6, 1.6, true], [11.4, 15.9, false], [16.3, 13.2, false]]) add(art.rock(Math.round(u * 7), big), u, v);
  for (const [u, v, s] of [[7.6, 16.4, 21], [8.9, 16.2, 22], [7.9, 14.6, 23], [2.0, 11.4, 24], [17.0, 12.8, 25], [6.8, 7.9, 26]]) add(art.flowerPatch(season, s), u, v, { flat: true });
  return props;
}

export function buildTufts(season) {
  const r = art.rng(99);
  const variants = [1, 2, 3, 4].map((s) => art.tuft(season, s));
  const out = [];
  while (out.length < 230) {
    const u = r() * N, v = r() * N;
    if (!inIsland(u, v, 0.3) || pathDist(u, v) < 0.6 || pondDist(u, v) < 1.12) continue;
    if (u > CHESS.u - 0.6 && u < CHESS.u + 6.9 && v > CHESS.v - 0.6 && v < CHESS.v + 6.9) continue;
    if (u > TTT.u - 0.5 && u < TTT.u + 3.7 && v > TTT.v - 0.5 && v < TTT.v + 3.7) continue;
    const p = iso(u, v);
    out.push({ ...variants[out.length % 4], x: Math.round(p.x), y: Math.round(p.y), phase: r() * 6.3 });
  }
  return out;
}

// ---- walking ----------------------------------------------------------------
const CELL = 0.4, G = Math.round(N / CELL);
const OBSTACLES = [
  { u: TREE.u, v: TREE.v, r: 0.8 }, { u: 3.0, v: 9.6, r: 1.15 }, { u: FIRE.u, v: FIRE.v, r: 0.55 },
  { u: LAMP.u, v: LAMP.v, r: 0.35 }, { u: 6.8, v: 3.15, r: 0.45 }, { u: 7.6, v: 3.45, r: 0.45 },
  { u: 11.0, v: 17.0, r: 0.8 }, { u: 2.2, v: 2.0, r: 0.6 }, { u: 8.0, v: 1.4, r: 0.6 }, { u: 1.4, v: 6.6, r: 0.6 },
  { u: 17.8, v: 16.0, r: 0.6 }, { u: 1.6, v: 17.0, r: 0.6 }, { u: 17.4, v: 9.6, r: 0.55 }, { u: 1.2, v: 14.4, r: 0.55 },
  { u: 16.6, v: 1.6, r: 0.55 }, { u: 6.6, v: 1.8, r: 0.5 }, { u: 1.8, v: 12.4, r: 0.5 }, { u: 18.2, v: 13.4, r: 0.5 },
  { u: 10.2, v: 18.3, r: 0.5 }, { u: 2.2, v: 4.2, r: 0.5 }, { u: 18.7, v: 11.2, r: 0.35 },
];

export function walkable(u, v) {
  if (!inIsland(u, v, 0.55)) return false;
  if (pondDist(u, v) < 1.12) return false;
  if (u > CHESS.u - 0.45 && u < CHESS.u + 8 * CHESS.size + 0.45 && v > CHESS.v - 0.45 && v < CHESS.v + 8 * CHESS.size + 0.45) return false;
  if (u > TTT.u - 0.15 && u < TTT.u + 3 * TTT.size + 0.15 && v > TTT.v - 0.15 && v < TTT.v + 3 * TTT.size + 0.15) return false;
  return !OBSTACLES.some((o) => Math.hypot(u - o.u, v - o.v) < o.r);
}

let grid = null;
const cellOk = (i, j) => {
  if (!grid) {
    grid = new Uint8Array(G * G);
    for (let b = 0; b < G; b++) for (let a = 0; a < G; a++) grid[b * G + a] = walkable((a + 0.5) * CELL, (b + 0.5) * CELL) ? 1 : 0;
  }
  return i >= 0 && j >= 0 && i < G && j < G && grid[j * G + i] === 1;
};

function nearestCell(u, v) {
  const ci = Math.floor(u / CELL), cj = Math.floor(v / CELL);
  let best = null, bd = Infinity;
  for (let r = 0; r < G && !best; r++) {
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (!cellOk(i, j)) continue;
      const d = Math.hypot((i + 0.5) * CELL - u, (j + 0.5) * CELL - v);
      if (d < bd) { bd = d; best = [i, j]; }
    }
  }
  return best;
}
export function nearestWalkable(u, v) {
  if (walkable(u, v)) return { u, v };
  const c = nearestCell(u, v);
  return { u: (c[0] + 0.5) * CELL, v: (c[1] + 0.5) * CELL };
}

function clearLine(a, b) {
  const n = Math.ceil(Math.hypot(b.u - a.u, b.v - a.v) / 0.15);
  for (let i = 1; i < n; i++) {
    const u = a.u + ((b.u - a.u) * i) / n, v = a.v + ((b.v - a.v) * i) / n;
    if (!cellOk(Math.floor(u / CELL), Math.floor(v / CELL))) return false;
  }
  return true;
}

/** A* over a fine grid, then straightened. Returns a list of waypoints. */
export function findPath(from, to) {
  const start = nearestCell(from.u, from.v), goal = nearestCell(to.u, to.v);
  const end = walkable(to.u, to.v) ? { u: to.u, v: to.v } : { u: (goal[0] + 0.5) * CELL, v: (goal[1] + 0.5) * CELL };
  if (clearLine(from, end)) return [end];
  const id = (i, j) => j * G + i;
  const open = [[0, start[0], start[1]]];
  const cost = new Map([[id(...start), 0]]), came = new Map();
  while (open.length) {
    let k = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i;
    const [, x, y] = open.splice(k, 1)[0];
    if (x === goal[0] && y === goal[1]) break;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (!cellOk(nx, ny) || (dx && dy && (!cellOk(x + dx, y) || !cellOk(x, y + dy)))) continue;
      const g = cost.get(id(x, y)) + (dx && dy ? 1.414 : 1);
      if (g < (cost.get(id(nx, ny)) ?? Infinity)) {
        cost.set(id(nx, ny), g);
        came.set(id(nx, ny), id(x, y));
        open.push([g + Math.hypot(goal[0] - nx, goal[1] - ny), nx, ny]);
      }
    }
  }
  const cells = [];
  let at = id(...goal);
  if (!came.has(at) && at !== id(...start)) return [];
  while (at !== undefined) { cells.unshift({ u: ((at % G) + 0.5) * CELL, v: (Math.floor(at / G) + 0.5) * CELL }); at = came.get(at); }
  cells[cells.length - 1] = end;
  const out = [];
  let anchor = from;
  for (let i = 1; i < cells.length; i++) {
    if (!clearLine(anchor, cells[i])) { anchor = cells[i - 1]; out.push(anchor); }
  }
  out.push(end);
  return out;
}
