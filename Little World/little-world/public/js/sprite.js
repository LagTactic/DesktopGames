// The little person. The front-facing stand is a pixel-for-pixel rebuild of the
// original 28x37 reference; every other direction and pose reuses its parts.

export const COLORS = {
  hood: '#3a3742', rim: '#56545c', rimSoft: '#46434e', face: '#000000',
  eye: '#f2f2f2', shadow: '#24222c', string: '#807e86', foot: '#929292',
  hand: '#84828a', outline: '#0b0a0e',
};

export const W = 44;      // canvas size, with room for waving arms and an umbrella
export const H = 58;
export const OX = 8;      // where sprite pixel (0,0) sits on the canvas
export const OY = 18;
export const FOOT_X = OX + 14;
export const FOOT_Y = OY + 37;

const HOOD = [[6,0,16,2],[4,2,20,2],[2,4,24,5],[0,9,28,7],[2,16,24,3],[4,19,20,1]];
const HOOD_SIDE = [[7,0,14,2],[5,2,18,2],[4,4,21,5],[3,9,23,7],[4,16,21,3],[6,19,17,1]];
const FACE = [[9,7,10,2],[6,9,16,3],[4,12,20,6],[6,18,16,2]];
const FACE_SIDE = [[17,7,6,2],[15,9,10,3],[14,12,12,6],[15,18,9,2]];

function painter(ctx) {
  return (color, x, y, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(OX + x, OY + y, w, h);
  };
}

function eyes(p, kind, xs, y0) {
  for (const [x, w] of xs) {
    switch (kind) {
      case 'closed': p(COLORS.string, x, y0 + 3, w, 1); break;
      case 'happy':
        p(COLORS.eye, x, y0 + 3, 1, 1); p(COLORS.eye, x + 1, y0 + 2, Math.max(1, w - 2), 1); p(COLORS.eye, x + w - 1, y0 + 3, 1, 1); break;
      case 'wide': p(COLORS.eye, x, y0 - 1, w, 7); break;
      case 'half': p(COLORS.eye, x, y0 + 3, w, 3); break;
      case 'left': p(COLORS.eye, x - 2, y0, w, 6); break;
      case 'right': p(COLORS.eye, x + 2, y0, w, 6); break;
      case 'up': p(COLORS.eye, x, y0 - 2, w, 5); break;
      case 'down': p(COLORS.eye, x, y0 + 2, w, 5); break;
      default: p(COLORS.eye, x, y0, w, 6);
    }
  }
}

/** dir: S, SE, E, NE, N (west directions are mirrored by the caller). */
function drawFigure(ctx, dir, pose, eye, frame) {
  const p = painter(ctx);
  const walking = pose === 'walk';
  const sitting = pose === 'sit';
  const bob = walking && frame % 2 === 1 ? -1 : 0;
  const drop = sitting ? 6 : 0;
  const uy = bob + drop;               // upper body offset
  const side = dir === 'E';
  const back = dir === 'N' || dir === 'NE';

  // ---- feet ----
  if (side) {
    if (sitting) {
      p(COLORS.hood, 14, 31, 11, 4);
      p(COLORS.foot, 24, 31, 4, 5);
    } else if (walking && frame % 2 === 0) {
      const a = frame === 0 ? 1 : -1;
      p(COLORS.foot, 12 + 6 * a, 34, 5, 3);
      p(a > 0 ? '#6f6f72' : COLORS.foot, 12 - 5 * a, 33, 5, 3);
      p(COLORS.shadow, 11, 32, 8, 1);
    } else {
      p('#6f6f72', 10, walking ? 32 : 34, 5, 3);
      p(COLORS.foot, 15, 34, 5, 3);
    }
  } else if (sitting) {
    p(COLORS.hood, 5, 31, 7, 3); p(COLORS.hood, 16, 31, 7, 3);
    p(COLORS.foot, 4, 33, 7, 4); p(COLORS.foot, 17, 33, 7, 4);
  } else {
    const liftL = walking && frame === 0 ? -2 : 0;
    const liftR = walking && frame === 2 ? -2 : 0;
    const c = back ? '#727276' : COLORS.foot;
    p(c, 6, 34 + liftL, 5, 3);
    p(c, 17, 34 + liftR, 5, 3);
  }

  // ---- torso and arms ----
  const swing = walking ? [-1, 0, 1, 0][frame] : 0;
  if (side) {
    p(COLORS.hood, 9, 20 + uy, 11, sitting ? 7 : 12);
    p(COLORS.shadow, 10, 20 + uy, 9, 2);
    if (dir === 'E') p(COLORS.string, 17, 22 + uy, 2, 5);
    const ax = 11 + (walking ? [3, 0, -3, 0][frame] : 0);
    if (pose === 'warm' || pose === 'reach') {
      p(COLORS.rimSoft, 14, 22 + uy, 10, 4); p(COLORS.hand, 24, 22 + uy, 3, 3);
    } else if (pose === 'wave') {
      p(COLORS.rimSoft, 13, 17 + uy, 4, 8); p(COLORS.hand, 13 + (frame % 2 ? 2 : 0), 14 + uy, 4, 3);
    } else {
      p(COLORS.shadow, ax - 1, 23 + uy, 6, sitting ? 4 : 7);
      p(COLORS.rimSoft, ax, 23 + uy, 4, sitting ? 4 : 6);
      p(COLORS.hand, ax, sitting ? 27 + uy : 29 + uy, 4, 2);
    }
  } else {
    p(COLORS.hood, 6, 20 + uy, 16, sitting ? 7 : 12);
    p(COLORS.hood, 4, 20 + uy, 20, 2);
    p(COLORS.hood, 2, 22 + uy, 24, 2);
    const raised = pose === 'wave';
    const forward = pose === 'warm' || pose === 'reach';
    const armL = swing, armR = -swing;
    if (forward && !back) {
      p(COLORS.hood, 2, 22 + uy, 4, 4); p(COLORS.hood, 22, 22 + uy, 4, 4);
      const reach = pose === 'reach' && frame % 2 ? 2 : 0;
      p(COLORS.rimSoft, 4, 24 + uy, 6, 4); p(COLORS.rimSoft, 18, 24 + uy + reach, 6, 4);
      p(COLORS.hand, 9, 25 + uy, 3, 3); p(COLORS.hand, 16, 25 + uy + reach, 3, 3);
    } else {
      // left arm
      p(COLORS.hood, 0, 24 + uy + armL, 4, sitting ? 3 : 5);
      p(COLORS.rim, 0, (sitting ? 27 : 29) + uy + armL, 2, 2);
      p(COLORS.hand, 2, (sitting ? 27 : 29) + uy + armL, 2, 2);
      // right arm
      if (raised) {
        const lean = frame % 2;
        p(COLORS.hood, 24, 17 + uy, 4, 7); p(COLORS.hood, 25 + lean, 13 + uy, 4, 5);
        p(COLORS.hand, 25 + lean, 10 + uy, 4, 3);
      } else {
        p(COLORS.hood, 24, 24 + uy + armR, 4, sitting ? 3 : 5);
        p(COLORS.rim, 26, (sitting ? 27 : 29) + uy + armR, 2, 2);
        p(COLORS.hand, 24, (sitting ? 27 : 29) + uy + armR, 2, 2);
      }
    }
    if (!back) {
      const sx = dir === 'SE' ? 2 : 0;
      p(COLORS.rimSoft, 6 + sx, 20 + uy, 2, 2); p(COLORS.rimSoft, 20 + sx, 20 + uy, 2, 2);
      p(COLORS.shadow, 8 + sx, 20 + uy, 12, 2);
      const len = sitting ? 4 : 5;
      p(COLORS.shadow, 8 + sx, 22 + uy, 2, len); p(COLORS.shadow, 18 + sx, 22 + uy, 2, len);
      p(COLORS.string, 10 + sx, 22 + uy, 2, len); p(COLORS.string, 16 + sx, 22 + uy, 2, len);
      if (!sitting) { p(COLORS.rim, 10 + sx, 27 + uy, 2, 2); p(COLORS.rim, 16 + sx, 27 + uy, 2, 2); }
    } else {
      p(COLORS.shadow, 8, 20 + uy, 12, 2);
      if (!sitting) p(COLORS.shadow, 9, 27 + uy, 10, 1);
    }
  }

  // ---- head ----
  const hood = side ? HOOD_SIDE : HOOD;
  for (const [x, y, w, h] of hood) p(COLORS.hood, x, y + uy, w, h);

  if (dir === 'S') {
    for (const [x, y, w, h] of FACE) p(COLORS.face, x, y + uy, w, h);
    const rim = [[8,5,12,2],[6,7,3,2],[19,7,3,2],[4,9,2,3],[22,9,2,3],[2,12,2,6],[24,12,2,6],[4,18,2,2],[22,18,2,2]];
    for (const [x, y, w, h] of rim) p(COLORS.rim, x, y + uy, w, h);
    eyes(p, eye, [[8, 3], [17, 3]], 12 + uy);
  } else if (dir === 'SE') {
    const face = [[13,7,9,2],[10,9,15,3],[8,12,19,6],[10,18,15,2]];
    for (const [x, y, w, h] of face) p(COLORS.face, x, y + uy, w, h);
    const rim = [[12,5,11,2],[10,7,3,2],[22,7,3,2],[8,9,2,3],[25,9,2,3],[6,12,2,6],[26,12,1,6],[8,18,2,2],[25,18,2,2]];
    for (const [x, y, w, h] of rim) p(COLORS.rim, x, y + uy, w, h);
    eyes(p, eye, [[12, 3], [21, 3]], 12 + uy);
  } else if (dir === 'E') {
    for (const [x, y, w, h] of FACE_SIDE) p(COLORS.face, x, y + uy, w, h);
    const rim = [[16,5,7,2],[14,7,3,2],[13,9,2,3],[12,12,2,6],[13,18,2,2]];
    for (const [x, y, w, h] of rim) p(COLORS.rim, x, y + uy, w, h);
    eyes(p, eye, [[20, 3]], 12 + uy);
  } else if (dir === 'NE') {
    p(COLORS.face, 24, 10 + uy, 3, 9);
    p(COLORS.rim, 22, 9 + uy, 2, 3); p(COLORS.rim, 22, 12 + uy, 2, 7);
    if (eye !== 'closed') p(COLORS.eye, 25, 12 + uy, 1, 5);
    p(COLORS.shadow, 11, 3 + uy, 2, 15);
  } else {
    p(COLORS.shadow, 13, 2 + uy, 2, 14);
    p(COLORS.rimSoft, 6, 19 + uy, 16, 1);
  }
}

export function outline(ctx) {
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const solid = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) solid[i] = d[i * 4 + 3] > 200 ? 1 : 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (solid[i]) continue;
      if ((x > 0 && solid[i - 1]) || (x < W - 1 && solid[i + 1]) || (y > 0 && solid[i - W]) || (y < H - 1 && solid[i + W])) {
        d[i * 4] = 11; d[i * 4 + 1] = 10; d[i * 4 + 2] = 14; d[i * 4 + 3] = 215;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function umbrella(ctx) {
  const p = painter(ctx);
  p('#6e3f42', 6, -12, 20, 2); p('#80494b', 2, -10, 28, 3); p('#8f5453', 0, -7, 32, 3);
  p('#6e3f42', 0, -4, 3, 2); p('#6e3f42', 9, -4, 4, 1); p('#6e3f42', 19, -4, 4, 1); p('#6e3f42', 29, -4, 3, 2);
  p('#a2665f', 14, -13, 4, 1); p('#a2665f', 8, -10, 4, 2);
  p('#9a8a72', 27, -4, 1, 30); p('#9a8a72', 25, 26, 3, 1);
}

const cache = new Map();

export function sprite(dir, pose = 'stand', eye = 'open', frame = 0, extra = {}) {
  const flip = dir === 'W' || dir === 'SW' || dir === 'NW';
  const base = flip ? { W: 'E', SW: 'SE', NW: 'NE' }[dir] : dir;
  if (flip && eye === 'left') eye = 'right';
  else if (flip && eye === 'right') eye = 'left';
  const f = pose === 'walk' ? frame % 4 : pose === 'wave' || pose === 'reach' ? frame % 2 : 0;
  const key = `${base}|${flip}|${pose}|${eye}|${f}|${!!extra.umbrella}|${!!extra.snow}`;
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  drawFigure(ctx, base, pose, eye, f);
  if (extra.snow) {
    const p = painter(ctx);
    const dy = pose === 'sit' ? 6 : 0;
    for (const [x, y] of [[8,0],[9,0],[13,0],[17,0],[18,0],[5,2],[21,2],[22,2],[3,4]]) p('#e8ecf2', x, y + dy, 2, 1);
  }
  if (extra.umbrella) umbrella(ctx);
  outline(ctx);
  if (flip) {
    const m = document.createElement('canvas');
    m.width = W; m.height = H;
    const mx = m.getContext('2d');
    // mirror around the foot column, not the canvas centre
    mx.translate(FOOT_X * 2, 0); mx.scale(-1, 1); mx.drawImage(c, 0, 0);
    c = m;
  }
  cache.set(key, c);
  return c;
}
