// Eight original piece sets drawn as inline SVG (viewBox 0 0 100 100).
// Colours come from CSS variables: --pf fill, --ps outline, --pa detail.

export const PIECE_SETS = {
  classic: 'Classic', modern: 'Modern', minimalist: 'Minimalist', wooden: 'Wooden',
  flat: 'Flat', pixel: 'Pixel art', futuristic: 'Futuristic', tournament: 'Tournament',
};

const P = (d) => `<path d="${d}"/>`;
const C = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
const R = (x, y, w, h, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
const L = (d, w = 3) => `<path class="detail" d="${d}" stroke-width="${w}"/>`;
const D = (cx, cy, r) => `<circle class="dot" cx="${cx}" cy="${cy}" r="${r}"/>`;

const base = P('M24 91v-5c0-3 2-5 5-5h42c3 0 5 2 5 5v5z');
const horse = P('M33 81C33 68 39 60 48 52C43 55 39 55 36 60C32 64 24 63 22 57C21 52 26 46 30 40C33 33 36 28 43 23L43 11L53 20C69 23 77 39 76 56C75 68 70 72 70 81Z');

const classic = {
  p: C(50, 31, 13) + P('M36 49c0-7 28-7 28 0l-4 3c0 12 6 20 12 29H28c6-9 12-17 12-29z') + base,
  r: P('M27 19h11v8h7v-8h10v8h7v-8h11v18l-8 8H35l-8-8z') + P('M36 45h28l3 28H33z') + R(28, 73, 44, 8, 2) + base + L('M35 45h30M33 73h34'),
  n: horse + base + D(42, 34, 3) + L('M56 28c9 7 12 19 10 31M27 55l6-3'),
  b: C(50, 14, 5.5) + P('M50 19C36 30 30 45 37 57c3 6 23 6 26 0c7-12 1-27-13-38z') + R(35, 60, 30, 7, 3) + P('M40 67c-1 7-6 10-10 14h40c-4-4-9-7-10-14z') + base + L('M56 30L45 45', 4),
  q: P('M22 33l13 27l3-35l8 33l4-38l4 38l8-33l3 35l13-27l-8 40H30z') + C(22, 30, 5) + C(37, 22, 5) + C(50, 17, 5) + C(63, 22, 5) + C(78, 30, 5) + R(29, 72, 42, 9, 3) + base + L('M33 67c10-3 24-3 34 0'),
  k: P('M46 7h8v8h8v8h-8v11h-8V23h-8v-8h8z') + P('M50 36C59 27 80 30 79 47c-1 11-11 15-13 26H34c-2-11-12-15-13-26C20 30 41 27 50 36z') + R(31, 72, 38, 9, 3) + base + L('M50 40v30M33 66c11-3 23-3 34 0'),
};

const foot = R(22, 86, 56, 7, 3) + R(28, 79, 44, 7, 3);
const tournament = {
  p: C(50, 30, 11) + R(38, 40, 24, 6, 3) + P('M43 46h14c0 14 4 24 9 33H34c5-9 9-19 9-33z') + foot,
  r: P('M31 17h9v7h6v-7h8v7h6v-7h9v17H31z') + R(34, 34, 32, 7, 2) + P('M38 41h24l2 38H36z') + foot,
  n: P('M36 79c0-13 5-19 13-27c-6 2-10 2-13 6c-6 3-12-1-11-7c4-9 9-21 20-28l1-11l9 9c13 3 20 17 20 31c0 12-7 16-8 27z') + foot + D(43, 33, 2.8) + L('M59 27c7 8 9 18 6 29'),
  b: C(50, 11, 4.5) + P('M50 15c-11 9-17 23-10 34h20c7-11 1-25-10-34z') + R(36, 49, 28, 6, 3) + P('M44 55h12c0 11 4 17 9 24H35c5-7 9-13 9-24z') + foot + L('M50 25v15M44 32h12'),
  q: C(50, 10, 4.5) + P('M30 22l10 7l4-12l6 11l6-11l4 12l10-7l-7 25H37z') + R(34, 47, 32, 7, 3) + P('M41 54h18c0 11 4 18 9 25H32c5-7 9-14 9-25z') + foot,
  k: P('M47 4h6v6h7v6h-7v8h-6v-8h-7v-6h7z') + P('M33 24h34l-6 23H39z') + R(34, 47, 32, 7, 3) + P('M41 54h18c0 11 4 18 9 25H32c5-7 9-14 9-25z') + foot + L('M36 31h28'),
};

const mfoot = R(24, 82, 52, 10, 5);
const modern = {
  p: C(50, 36, 14) + P('M50 50c-12 0-16 20-18 30h36c-2-10-6-30-18-30z') + mfoot,
  r: P('M30 22q0-4 4-4h6v9h6v-9h8v9h6v-9h6q4 0 4 4v18q-6 4-6 12l2 28H34l2-28q0-8-6-12z') + mfoot,
  n: P('M32 80c0-18 8-24 16-30q-10 2-14 8q-12 4-13-8c6-14 14-28 28-33l4-9q3 6 4 10c14 4 21 18 20 34c-1 12-7 16-7 28z') + mfoot + D(45, 33, 3.5),
  b: P('M50 8C37 22 30 36 34 48c3 8 9 10 16 10s13-2 16-10c4-12-3-26-16-40z') + P('M42 60h16c1 9 5 14 9 20H33c4-6 8-11 9-20z') + mfoot + L('M58 27L47 41', 4.5),
  q: C(50, 13, 7) + P('M24 28q11 18 16 14q6-4 10-20q4 16 10 20q5 4 16-14q-2 30-12 52H36C26 58 24 46 24 28z') + mfoot + L('M37 67q13-5 26 0'),
  k: P('M45 8q5-3 10 0v9h9q3 5 0 10h-9v8H45v-8h-9q-3-5 0-10h9z') + P('M50 36c24-2 28 16 20 24q-8 8-6 20H36q2-12-6-20c-8-8-4-26 20-24z') + mfoot + L('M36 66q14-5 28 0'),
};

const bar = R(26, 82, 48, 9, 2);
const minimalist = {
  p: C(50, 52, 13) + R(34, 70, 32, 12, 2) + bar,
  r: R(32, 28, 36, 54, 2) + bar + L('M44 28v13M56 28v13', 4),
  n: P('M33 82V52l20-30h14v60z') + bar + D(56, 37, 4),
  b: P('M50 14L69 82H31z') + bar + L('M55 36L44 52', 4.5),
  q: C(50, 29, 15) + P('M38 46h24l8 36H30z') + bar + D(50, 29, 5),
  k: P('M45 9h10v11h11v10H55v11H45V30H34V20h11z') + R(33, 44, 34, 38, 2) + bar,
};

const hex = P('M24 92l4-10h44l4 10z');
const futuristic = {
  p: P('M50 18l14 14l-9 14l11 34H34l11-34l-9-14z') + hex + L('M43 32h14'),
  r: P('M29 18h12l3 8h12l3-8h12l-3 26l-6 6l4 30H34l4-30l-6-6z') + hex + L('M38 44h24M50 52v24'),
  n: P('M32 80l6-22l14-9l-18 8l-12-6l18-27l8-4V8l11 13l16 12l2 27l-10 20z') + hex + P('M41 33l10 2l-7 6z') + L('M58 30l9 16l-6 24'),
  b: P('M50 6l18 30l-9 22l9 22H32l9-22l-9-22z') + hex + L('M50 20v22M41 58h18'),
  q: P('M22 20l18 20l10-30l10 30l18-20l-9 42l-7 6l4 12H34l4-12l-7-6z') + hex + P('M50 36l7 12l-7 12l-7-12z') + L('M38 68h24'),
  k: P('M46 4h8v10h10v8H54v8h-8v-8H36v-8h10z') + P('M24 36l18-6h16l18 6l-8 28l-8 4l6 12H34l6-12l-8-4z') + hex + L('M34 44l16 10l16-10M50 54v14'),
};

// 16x16 bitmaps. A number is a centred run of that width, so pieces cannot lean to one side.
const row = (w) => (typeof w === 'string' ? w : ' '.repeat(8 - w / 2) + 'X'.repeat(w));
const PIXELS = {
  p: [0, 0, 0, 4, 6, 6, 4, 8, 4, 4, 6, 8, 10, 10],
  r: [0, 0, '  XX  XXXX  XX', '  XX  XXXX  XX', 10, 8, 6, 6, 6, 6, 8, 10, 12, 12],
  n: ['', '      X', '      XX', '     XXXXX', '    XXXXXXX', '   XX XXXXXX', '  XXXXXXXXXX', '  XXXXXXXXXX', '  XXX  XXXXX', '      XXXXX', '     XXXXX', '    XXXXXXXX', '   XXXXXXXXXX', '   XXXXXXXXXX'],
  b: [0, 2, 4, '     XXX XX', '    XXX  XXX', '    XX  XXXX', '    XXXXXXXX', 6, 4, 4, 6, 8, 10, 10],
  q: [0, 2, '  XX   XX   XX', '  XX  XXXX  XX', '   XX XXXX XX', '   XXXXXXXXXX', '   XXXXXXXXXX', 8, 6, 6, 8, 10, 10, 12],
  k: [2, 6, 2, 2, '   XXXX  XXXX', '  XXXXXXXXXXXX', '  XXXXXXXXXXXX', 10, 8, 6, 6, 8, 10, 12],
};
const BAND = { p: 11, r: 11, n: 12, b: 11, q: 11, k: 11 }; // one stripe of detail colour

function pixel(type) {
  const rows = PIXELS[type].map(row);
  const on = (x, y) => rows[y]?.[x] === 'X';
  const s = 6;
  const cell = (x, y, cls) => `<rect class="${cls}" x="${x * s + 2}" y="${y * s + 8}" width="${s + 0.15}" height="${s + 0.15}"/>`;
  let out = '';
  for (let y = -1; y <= rows.length; y++) {
    for (let x = -1; x <= 16; x++) {
      if (on(x, y)) out += cell(x, y, y === BAND[type] && on(x - 1, y) && on(x + 1, y) ? 'band' : 'px');
      else if ([-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => on(x + dx, y + dy)))) out += cell(x, y, 'edge');
    }
  }
  return out;
}

const SHAPES = { classic, tournament, modern, minimalist, futuristic, wooden: classic, flat: modern };
let uid = 0;

/** SVG markup for one piece. `color` is 'w' or 'b'; `set` a key of PIECE_SETS. */
export function pieceSvg(type, color, set = 'pixel') {
  const cls = `piece-svg set-${set} side-${color}`;
  if (set === 'pixel') return `<svg class="${cls}" viewBox="0 0 100 100" shape-rendering="crispEdges">${pixel(type)}</svg>`;
  const body = (SHAPES[set] || classic)[type];
  if (set === 'wooden') {
    const id = `grain${uid++}`;
    return `<svg class="${cls}" viewBox="0 0 100 100"><defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="100" height="100">
<rect class="wood-base" width="100" height="100"/><path class="wood-grain" d="M-5 14q30 8 55-1t55 3M-5 29q25-7 50 1t60-2M-5 43q35 9 60 0t50 4M-5 58q30-6 55 2t55-3M-5 72q25 8 55 0t55 3M-5 87q35-5 65 1t45-2"/>
</pattern></defs>
<g class="body" style="fill:url(#${id})">${body}</g></svg>`;
  }
  return `<svg class="${cls}" viewBox="0 0 100 100"><g class="body">${body}</g></svg>`;
}
