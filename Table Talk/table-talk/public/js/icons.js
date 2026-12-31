// Pixel-art icons: move ratings, personalities and interface. Drawn from small bitmaps and
// centred mathematically, so nothing can sit off-centre.
import { CLASS } from './analysis.js';

/** Rects for a bitmap whose top-left is at (ox, oy). Runs of one colour are merged. */
function rects(rows, palette, ox = 0, oy = 0) {
  let out = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const ch = row[x];
      let n = 1;
      while (row[x + n] === ch) n++;
      if (palette[ch]) out += `<rect x="${ox + x}" y="${oy + y}" width="${n}.02" height="1.02" fill="${palette[ch]}"/>`;
      x += n;
    }
  });
  return out;
}
const width = (rows) => Math.max(...rows.map((r) => r.length));
const centred = (rows, palette, size) => rects(rows, palette, (size - width(rows)) / 2, (size - rows.length) / 2);
const svg = (size, body, attrs) => `<svg ${attrs} viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">${body}</svg>`;

/* ---------- Move ratings ---------- */
const BANG = ['XX', 'XX', 'XX', 'XX', 'XX', '..', 'XX', 'XX'];
const QUERY = ['.XXX.', 'XX.XX', '...XX', '..XX.', '.XX..', '.....', '.XX..', '.XX..'];
const join = (...glyphs) => glyphs[0].map((_, y) => glyphs.map((g) => g[y]).join('.'));
const GLYPHS = {
  brilliant: join(BANG, BANG),
  great: BANG,
  tricky: join(BANG, QUERY),
  inaccuracy: join(QUERY, BANG),
  mistake: QUERY,
  blunder: join(QUERY, QUERY),
  megablunder: join(QUERY, QUERY, QUERY),
  genius: join(BANG, QUERY, BANG),
  book: ['XXXX...XXXX', 'XXXXX.XXXXX', 'XXXXX.XXXXX', 'XXXXX.XXXXX', 'XXXXX.XXXXX', 'XXXXX.XXXXX', '.XXXX.XXXX.', '....X.X....'],
  best: ['.....X.....', '....XXX....', '....XXX....', 'XXXXXXXXXXX', '.XXXXXXXXX.', '..XXXXXXX..', '..XXXXXXX..', '.XXXX.XXXX.', '.XX.....XX.'],
  excellent: ['.....XX....', '.....XX....', '....XX.....', 'XX.XXXXXXX.', 'XX.XXXXXXXX', 'XX.XXXXXXX.', 'XX.XXXXXXX.', 'XX.XXXXXX..', 'XX..XXXXX..'],
  good: ['.........XX', '........XXX', '.......XXX.', 'XX....XXX..', 'XXX..XXX...', '.XXXXXX....', '..XXXX.....', '...XX......'],
  miss: ['XX.....XX', 'XXX...XXX', '.XXX.XXX.', '..XXXXX..', '...XXX...', '..XXXXX..', '.XXX.XXX.', 'XXX...XXX', 'XX.....XX'],
};
const DISC = 17;
const disc = Array.from({ length: DISC }, (_, y) => Array.from({ length: DISC },
  (_, x) => (Math.hypot(x - 8, y - 8) <= 8.4 ? 'o' : '.')).join(''));

export function icon(cls) {
  const c = CLASS[cls];
  // Double marks are wide: draw them a little smaller so they stay inside the disc.
  const rows = GLYPHS[cls];
  const scale = Math.min(1, 11 / width(rows));
  const glyph = `<g transform="translate(8.5 8.5) scale(${scale}) translate(${-width(rows) / 2} ${-rows.length / 2})">${rects(rows, { X: '#fff' })}</g>`;
  return svg(DISC, rects(disc, { o: c.color }) + glyph, `class="cls-icon" role="img" aria-label="${c.label}"`);
}

/* ---------- Personalities ---------- */
const INK = { g: '#b7e07a', X: '#ffffff', y: '#ffe27a', d: '#1d1a17', r: '#ff8d7a', s: '#cfe3f5' };
const MARKS = {
  // a cut gem with a glint
  brilliant: ['..XXXXXXX..', '.XssXXXXsX.', 'XssXXXXXXsX', 'XXXXXXXXXXX', '.sXXXXXXXs.', '..sXXXXXs..', '...sXXXs...', '....sXs....', '.....s.....'],
  // a fox
  tricky: ['X.........X', 'XX.......XX', 'XyX.....XyX', 'XyyXXXXXyyX', 'XXXXXXXXXXX', 'XXdXXXXXdXX', '.XXXXXXXXX.', '..XXXXXXX..', '...XXdXX...', '....XXX....'],
  // crossed swords
  aggressive: ['X.........X', 'XX.......XX', '.XX.....XX.', '..XX...XX..', '...XX.XX...', '....XXX....', '.y.XX.XX.y.', '..yX...Xy..', '.dyy...yyd.', 'dd.y...y.dd'],
  // a shield
  defensive: ['XXXXXXXXXXX', 'XssssXssssX', 'XssssXssssX', 'XXXXXXXXXXX', 'XssssXssssX', '.XsssXsssX.', '.XsssXsssX.', '..XssXssX..', '...XsXsX...', '....XXX....'],
  // a die
  chaotic: ['XXXXXXXXXX', 'XXXXXXXXXX', 'XXddXXXXXX', 'XXddXXXXXX', 'XXXXddXXXX', 'XXXXddXXXX', 'XXXXXXddXX', 'XXXXXXddXX', 'XXXXXXXXXX', 'XXXXXXXXXX'],
  // a crown
  grandmaster: ['.....y.....', 'y...yyy...y', 'yy..yyy..yy', 'yyy.yyy.yyy', 'yyyyyyyyyyy', 'yyyyyyyyyyy', '.yyyyyyyyy.', '...........', '.yyyyyyyyy.'],
  // a sprout
  rookie: ['.gg.....gg.', 'gggg...gggg', 'ggggg.ggggg', '.ggggXgggg.', '...ggXgg...', '.....X.....', '.....X.....', '..yyyXyyy..', '.yyyyyyyyy.'],
  // a money bag
  goblin: ['....yyy....', '.....y.....', '....XXX....', '...XXXXX...', '..XXXyXXX..', '.XXXyyyXXX.', '.XXXXyXXXX.', '.XXXXXXXXX.', '..XXXXXXX..'],
  // two arrows swapping
  trader: ['.......X...', '.......XX..', 'XXXXXXXXXX.', '.......XX..', '.......X...', '...y.......', '..yy.......', '.yyyyyyyyyy', '..yy.......', '...y.......'],
  // pawns marching
  stormer: ['....XX.....', '...XXXX....', '....XX.....', '...XXXX....', 'XX..XX..XX.', 'XXX.XXXXXXX', 'XX.XXXX.XX.', 'XXXXXXXXXXX'],
  // a sparkle
  diva: ['.....y.....', '.....y.....', '....yXy....', '...yXXXy...', 'yyyXXXXXyyy', '...yXXXy...', '....yXy....', '.....y.....', '.....y.....'],
  // a mirrored pair
  mimic: ['XXXX.y.ssss', 'XXXXXy.ssss', 'XddXXy.ssds', 'XXXXXy.ssss', 'XXXXXy.ssss', 'XXXX.y.ssss', '.XX..y..ss.', 'XXXX.y.ssss'],
  // a teacup
  oldtimer: ['..s..s.....', '.s..s......', '..s..s.....', 'XXXXXXXX...', 'XXXXXXXXXX.', 'XXXXXXXX.X.', 'XXXXXXXXXX.', '.XXXXXX....', 'XXXXXXXXX..'],
  // a peace sign
  hippie: ['...XXXXX...', '..X..X..X..', '.X...X...X.', 'X....X....X', 'X....X....X', 'X...XXX...X', '.X.X.X.X.X.', '..X..X..X..', '...XXXXX...'],
  // coaches: whistle, heart, mortarboard, smiling face
  coachDrill: ['.....y.....', '.....y.....', '.XXXXXXXXXX', 'XXXXXXXXXXX', 'XXddXXXXX..', 'XXddXXX....', 'XXXXXXX....', '.XXXXX.....'],
  coachKind: ['.XXX...XXX.', 'XXXXX.XXXXX', 'XXXXXXXXXXX', 'XXXXXXXXXXX', '.XXXXXXXXX.', '..XXXXXXX..', '...XXXXX...', '....XXX....', '.....X.....'],
  coachProf: ['.....X.....', '..XXXXXXX..', 'XXXXXXXXXXX', '..XXXXXXX..', '..dXXXXXd.y', '..dddddd..y', '.........yy'],
  coachPal: ['.XX.....XX.', '.XX.....XX.', '....X.X....', 'XX.XX.XX.XX', 'XX.......XX', '....XXX....', '..XXXXXXX..', '.XXXXXXXXX.', '..XX...XX..'],
  // a heart run through by a blade
  sacrificial: ['.......XX', '.XXX..XXXX.', 'XrXXXXXXXXX', 'XXXXXXXXXXX', 'XXXXXdXXXXX', '.XXXdXXXXX.', '..XXXdXXX..', '...XdXXX...', '....XXX....', '.....X.....'],
};
export const personaIcon = (id) => svg(13, centred(MARKS[id], INK, 13), 'class="persona-icon" aria-hidden="true"');

/* ---------- Interface ---------- */
const UI = {
  play: ['XX......', 'XXXX....', 'XXXXXX..', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXX..', 'XXXX....', 'XX......'],
  pause: ['XX..XX', 'XX..XX', 'XX..XX', 'XX..XX', 'XX..XX', 'XX..XX', 'XX..XX', 'XX..XX'],
  undo: ['...X......', '..XX......', '.XXXXXXX..', 'XXXXXXXXX.', '.XXX...XXX', '..XX....XX', '...X....XX', '.......XXX', '...XXXXXX.'],
  restart: ['...XXXX..X', '.XXXXXXXXX', '.XX...XXXX', 'XX...XXXXX', 'XX........', 'XX......XX', '.XX....XX.', '.XXXXXXXX.', '...XXXX...'],
  flip: ['..X.......', '.XXX...XX.', 'XXXXX..XX.', '.XX....XX.', '.XX....XX.', '.XX....XX.', '.XX..XXXXX', '.XX...XXX.', '.......X..'],
  first: ['XX....XX', 'XX...XX.', 'XX..XX..', 'XX.XX...', 'XX.XX...', 'XX..XX..', 'XX...XX.', 'XX....XX'],
  prev: ['...XX', '..XX.', '.XX..', 'XX...', 'XX...', '.XX..', '..XX.', '...XX'],
  next: ['XX...', '.XX..', '..XX.', '...XX', '...XX', '..XX.', '.XX..', 'XX...'],
  last: ['XX....XX', '.XX...XX', '..XX..XX', '...XX.XX', '...XX.XX', '..XX..XX', '.XX...XX', 'XX....XX'],
  download: ['....XX....', '....XX....', '....XX....', '.XX.XX.XX.', '..XXXXXX..', '...XXXX...', '....XX....', 'XX......XX', 'XXXXXXXXXX'],
  flag: ['XXXXXXX..', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XX..XXXXX', 'XX.......', 'XX.......', 'XX.......', 'XX.......'],
  sound: ['....XX....', '...XXX..X.', 'XXXXXX...X', 'XXXXXX.X.X', 'XXXXXX.X.X', 'XXXXXX...X', '...XXX..X.', '....XX....'],
  mute: ['....XX.....', '...XXX.....', 'XXXXXX.X..X', 'XXXXXX..XX.', 'XXXXXX..XX.', 'XXXXXX.X..X', '...XXX.....', '....XX.....'],
  home: ['....XX....', '...XXXX...', '..XXXXXX..', '.XXXXXXXX.', 'XXXXXXXXXX', '.XXXXXXXX.', '.XXX..XXX.', '.XXX..XXX.', '.XXX..XXX.'],
  chevron: ['....XX....', '...XXXX...', '..XX..XX..', '.XX....XX.', 'XX......XX'],
  brand: ['XXXXXXXXXXX', 'X.........X', 'X.XX.XX.XXX', 'X.........X', 'XXXXXXXXXXX', '...XX......', '...X.......'],
};
export const ui = (name) => svg(12, centred(UI[name], { X: 'currentColor' }, 12), 'class="ui-icon" aria-hidden="true"');
