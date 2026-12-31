// The old wizard, traced from his reference picture. He shares the little one's
// canvas size and foot point, so the same body can wear either look.
import { W, H, FOOT_X, FOOT_Y, outline } from './sprite.js';

const OX = FOOT_X - 15;
const OY = FOOT_Y - 37;

export const WIZ = {
  h: '#39383f', d: '#1f1d23', b: '#241c20', r: '#2e2d34', f: '#000000', E: '#c9c6c2',
  W: '#9297a1', w: '#70757f', g: '#585d68', s: '#3f2f2a', S: '#30251f', t: '#372a21', n: '#8e8884',
};

// Each row is [first column, pixels]. Gaps inside a row are '.'
const HAT = [
  [7, 'hhhhhh'], [7, 'hhhhhhhh'], [6, 'rrrrhhhhhhhh'], [4, 'ddrddddrhhhhhhh'], [3, 'dddd..ddrrhhhhhh'],
  [3, 'rdd..ddrrrhhhhhhh'], [2, 'rr....dddddbbbbbbb'], [8, 'dddddbbbbbbb'], [8, 'ddddddrhhhhhhh'],
  [7, 'ddddrrhhhhhhhhhhhhh'], [7, 'dddhhhhhhhhhhhhhhrr'], [6, 'dhhhhhhhhhhhhhhd'], [5, 'hhhhhhh'], [3, 'hhhhhhh'],
  [1, 'hhhhhhhh'], [1, 'hhhhhhh'],
];                                                                     // rows 0-15

const BODY = [                                                         // rows 19-36
  [7, 'ddddg......gdd'], [7, 'rrrdd......ddd'], [6, 'rrrrrrd.....dddd'], [5, 'rrddrrddd...dddd'], [5, 'rddrddddd..ddddd'],
  [4, 'rrddhh.dddddddddd'], [4, 'rrdhhhddd.dddddddd'], [4, 'rrrhhhdddddddddddd'], [3, 'rrrhhhhdrrddddddrdr'], [3, 'rrhhhhhdrrddddddrdd'],
  [3, 'rhhhhhddrrbttttbrr'], [3, 'd..hhddrrrbttttbrh'], [8, 'ddrrrddddddrh'], [8, 'rrrrrdrrrrdrh'], [7, 'rrrrrrdrrrrdrh'],
  [7, 'rrrrrrdrrrdddh'], [6, 'rrrrrhrdddddddh'], [6, 'rrrrrrhdddddddh'],
];

const FACE = [[10, 13, 12, 4], [11, 12, 9, 1], [12, 17, 9, 1]];
const BEARD = [                                                        // rows 17-27
  [9, 'g..wwww..g'], [8, 'gggggWWwwWWg'], [8, 'gggggWWwwWWg'], [11, 'ggWwwgWWg'], [12, 'dwWWWWWd'],
  [13, 'wWWWWW'], [13, 'wWWWWw'], [13, 'gwWWWw'], [14, 'wWWW'], [14, 'wwww'], [15, 'ww'],
];

function rows(p, list, x, y) {
  list.forEach(([start, pixels], j) => {
    [...pixels].forEach((c, i) => { if (c !== '.') p(WIZ[c], x + start + i, y + j); });
  });
}

function staff(p, x, y) {
  rows(p, [[1, 'sss'], [0, 'stSss'], [0, 'sb..sss'], [0, 'ss..sss'], [1, 'ss.sss'], [2, 'sttt'], [2, 'sss'], [1, 'ss']], x + 22, y + 13);
  for (let j = 21; j < 37; j++) p(WIZ.s, x + 23, y + j);
}

function eyes(p, kind, columns, y) {
  for (const x of columns) {
    if (kind === 'closed') p(WIZ.g, x, y + 2, 2, 1);
    else if (kind === 'happy') { p(WIZ.E, x, y + 2, 1, 1); p(WIZ.E, x + 1, y + 1, 1, 1); }
    else if (kind === 'half') p(WIZ.E, x, y + 2, 2, 2);
    else if (kind === 'wide') p(WIZ.E, x, y - 1, 2, 5);
    else if (kind === 'left') p(WIZ.E, x - 1, y, 2, 4);
    else if (kind === 'right') p(WIZ.E, x + 1, y, 2, 4);
    else if (kind === 'up') p(WIZ.E, x, y - 1, 2, 3);
    else if (kind === 'down') p(WIZ.E, x, y + 1, 2, 3);
    else p(WIZ.E, x, y, 2, 4);
  }
}

/** dir: S, SE, E, NE, N (the west-facing ones are mirrored). */
function figure(ctx, dir, pose, eye, frame) {
  const p = (color, x, y, w = 1, h = 1) => { ctx.fillStyle = color; ctx.fillRect(OX + x, OY + y, w, h); };
  const walking = pose === 'walk', sitting = pose === 'sit';
  const bob = walking && frame % 2 === 1 ? -1 : 0;
  const drop = sitting ? 7 : 0;
  const y = bob + drop;
  const side = dir === 'E', back = dir === 'N' || dir === 'NE';
  const turn = dir === 'SE' ? 2 : 0;
  const lift = pose === 'wave' ? -5 - (frame % 2) : 0;

  // shoes peep out as he walks
  if (walking && frame % 2 === 0) p('#241c18', frame === 0 ? 17 : 9, 35, 4, 2);

  // robe
  const body = side ? BODY.map(([x, s]) => [x + 2, s.slice(2, -3)]) : BODY;
  if (sitting) {
    rows(p, body.slice(0, 9), 0, 19 + drop);
    p(WIZ.r, 6, 35, 17, 2); p(WIZ.h, 7, 35, 6, 1); p(WIZ.d, 13, 35, 4, 2);
  } else {
    rows(p, body, 0, 19 + bob);
  }
  if (back) { p(WIZ.r, 10, 21 + y, 10, sitting ? 7 : 12); p(WIZ.d, 14, 22 + y, 2, sitting ? 6 : 12); }

  // face and beard
  if (back) {
    p(WIZ.d, 10, 16 + y, 11, 4); p(WIZ.g, 11, 17 + y, 9, 3); p(WIZ.w, 13, 18 + y, 5, 2);
    if (dir === 'NE') { p(WIZ.w, 20, 17 + y, 3, 4); p(WIZ.g, 21, 21 + y, 2, 2); }
  } else if (side) {
    p(WIZ.f, 14, 13 + y, 10, 5);
    if (sitting) rows(p, BEARD.slice(0, 7), 5, 17 + y);
    else rows(p, BEARD, 5, 17 + y);
    p(WIZ.g, 10, 17 + y, 6, 3);
    eyes(p, eye, [20], 13 + y);
  } else {
    for (const [x, fy, w, h] of FACE) p(WIZ.f, x + turn, fy + y, w, h);
    rows(p, sitting ? BEARD.slice(0, 8) : BEARD, turn, 17 + y);
    eyes(p, eye, [13 + turn, 18 + turn], 13 + y);
  }

  // hat goes over everything on his head
  rows(p, HAT, 0, y);
  if (back) p(WIZ.h, 8, 13 + y, 14, 3);

  // staff, and the hand that holds it
  const sy = sitting ? drop : bob + lift;
  if (sitting) { staff((c, x, py, w = 1, h = 1) => { if (py < 37) p(c, x, py, w, h); }, 1, sy - 4); }
  else staff(p, 0, sy);
  if (!back) { p(WIZ.h, 20, 25 + sy, 3, 4); p(WIZ.n, 23, 26 + sy, 2, 3); }
}

const cache = new Map();

export function wizardSprite(dir, pose = 'stand', eye = 'open', frame = 0, extra = {}) {
  const flip = dir === 'W' || dir === 'SW' || dir === 'NW';
  const base = flip ? { W: 'E', SW: 'SE', NW: 'NE' }[dir] : dir;
  if (flip && eye === 'left') eye = 'right';
  else if (flip && eye === 'right') eye = 'left';
  const f = pose === 'walk' ? frame % 4 : pose === 'wave' ? frame % 2 : 0;
  const key = `${base}|${flip}|${pose}|${eye}|${f}|${!!extra.snow}`;
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  figure(ctx, base, pose, eye, f);
  if (extra.snow) {
    ctx.fillStyle = '#e8ecf2';
    const dy = pose === 'sit' ? 7 : 0;
    for (const [x, y] of [[8, 0], [11, 0], [15, 2], [3, 4], [22, 9], [25, 10], [2, 14]]) ctx.fillRect(OX + x, OY + y + dy, 2, 1);
  }
  outline(ctx);
  if (flip) {
    const m = document.createElement('canvas');
    m.width = W; m.height = H;
    const mx = m.getContext('2d');
    mx.translate(FOOT_X * 2, 0); mx.scale(-1, 1); mx.drawImage(c, 0, 0);
    c = m;
  }
  cache.set(key, c);
  return c;
}
