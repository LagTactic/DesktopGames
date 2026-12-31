// Low-resolution pixel portraits, one per character, drawn as rectangles on a 16x16 grid.
const C = {
  k: '#231c1a', w: '#fdf8ee', s: '#f0c29a', t: '#c98d63', d: '#8d5a3c', p: '#e58a8a', r: '#c8433a', o: '#e8913c', O: '#b9641f',
  y: '#f4cf4e', g: '#7fb04a', G: '#4f7a2c', b: '#4f86c6', B: '#2f527e', v: '#9b5bb5', V: '#673a80', a: '#a8adb5', A: '#6d727c', n: '#6b4428', c: '#3fb8a8',
};
const r = (c, x, y, w = 1, h = 1) => [[c, x, y, w, h]];
// The same shape on both sides of the face.
const m = (c, x, y, w = 1, h = 1) => [[c, x, y, w, h], [c, 16 - x - w, y, w, h]];
const head = (skin) => [...r(skin, 4, 4, 8, 10), ...r(skin, 3, 5, 10, 7), ...r(skin, 5, 14, 6, 1)];
const eyes = (c = C.k, y = 8) => m(c, 5, y, 1, 2);
const smile = [...r(C.k, 6, 12, 4), ...m(C.k, 5, 11)];
const flat = r(C.k, 6, 12, 4);
const shirt = (c) => r(c, 3, 15, 10, 1);
const glasses = (c) => [...m(c, 4, 7, 3), ...m(c, 4, 8), ...m(c, 4, 9), ...r(c, 7, 7, 2)];

const FACES = {
  brilliant: [head(C.s), r(C.k, 3, 2, 10, 3), r(C.k, 9, 1, 4), r(C.a, 10, 3, 2), eyes(), r(C.y, 9, 7, 3), r(C.y, 9, 10, 3), r(C.y, 9, 8, 1, 2), r(C.y, 11, 8, 1, 2), r(C.y, 12, 10, 1, 4), r(C.k, 7, 12, 3), r(C.k, 10, 11), m(C.k, 5, 6, 2), shirt(C.c)],
  tricky: [m(C.o, 2, 1, 3, 5), m(C.k, 3, 2, 1, 3), r(C.o, 3, 4, 10, 8), r(C.o, 5, 12, 6, 2), m(C.w, 3, 10, 3, 3), r(C.w, 6, 11, 4, 3), m(C.k, 4, 7, 3), m(C.y, 5, 8, 2), m(C.k, 6, 8), r(C.k, 7, 11, 2), r(C.k, 8, 13, 3), r(C.k, 11, 12), shirt(C.v)],
  aggressive: [head(C.t), r(C.k, 3, 2, 10, 3), m(C.k, 2, 3, 1, 4), r(C.r, 3, 5, 10, 2), r(C.r, 13, 6, 2), r(C.r, 14, 7, 1, 2), m(C.k, 4, 7), m(C.k, 5, 8, 2), eyes(C.k, 9), r(C.k, 5, 11, 6, 3), r(C.w, 6, 12, 4), shirt(C.r)],
  defensive: [head(C.s), r(C.a, 3, 2, 10, 5), r(C.a, 5, 1, 6), m(C.a, 2, 5, 2, 9), r(C.A, 3, 6, 10), r(C.A, 7, 6, 2, 4), r(C.b, 7, 0, 2, 3), eyes(), flat, shirt(C.A), r(C.b, 6, 15, 4)],
  chaotic: [head(C.s), r(C.v, 3, 3, 5, 3), r(C.o, 8, 3, 5, 3), r(C.v, 1, 2, 3, 2), r(C.o, 12, 2, 3, 2), r(C.y, 0, 4, 2, 2), r(C.y, 14, 4, 2, 2), r(C.w, 4, 7, 3, 3), r(C.k, 5, 8), r(C.k, 10, 8, 2, 2), r(C.r, 7, 10, 2), r(C.k, 5, 12, 6), r(C.p, 8, 13, 2), r(C.k, 11, 11), shirt(C.y)],
  grandmaster: [head(C.s), r(C.a, 3, 3, 10, 2), m(C.w, 2, 4, 2, 6), r(C.w, 4, 2, 8), eyes(), glasses(C.A), r(C.w, 4, 11, 8, 4), r(C.w, 6, 15, 4), r(C.k, 7, 12, 2), shirt(C.k), r(C.w, 6, 15, 4)],
  sacrificial: [m(C.n, 2, 3, 2, 12), head(C.s), r(C.n, 3, 2, 10, 3), r(C.n, 3, 5, 3, 2), r(C.r, 11, 2, 3, 3), r(C.p, 12, 3), r(C.G, 10, 5, 2), eyes(), m(C.k, 4, 7, 3), m(C.p, 4, 10, 2), r(C.r, 6, 12, 4), r(C.r, 7, 13, 2), shirt(C.r)],
  rookie: [head(C.s), r(C.g, 3, 2, 10, 4), r(C.g, 5, 1, 6), r(C.G, 11, 5, 4), r(C.n, 3, 6, 2, 2), m(C.w, 4, 8, 3, 3), m(C.k, 5, 9, 2, 2), m(C.p, 3, 11, 2), r(C.d, 4, 12), r(C.d, 11, 12), r(C.k, 6, 12, 4, 2), r(C.w, 7, 12, 2), shirt(C.b)],
  goblin: [m(C.g, 0, 5, 3, 2), m(C.g, 1, 7, 3, 2), head(C.g), r(C.G, 5, 3, 6), m(C.G, 4, 7, 3), m(C.y, 4, 8, 3, 2), m(C.k, 5, 8, 1, 2), r(C.G, 7, 9, 2, 2), r(C.k, 4, 11, 8, 2), m(C.w, 5, 11), r(C.y, 9, 12), shirt(C.n)],
  trader: [head(C.t), r(C.c, 3, 2, 10, 3), r(C.c, 2, 4, 12), r(C.k, 3, 5, 1, 3), eyes(), m(C.k, 4, 7, 3), r(C.n, 5, 11, 6), m(C.n, 4, 10), r(C.k, 7, 13, 3), r(C.y, 12, 11, 1, 2), shirt(C.n), r(C.y, 7, 15, 2)],
  stormer: [head(C.s), r(C.n, 2, 1, 12, 5), m(C.n, 2, 6, 2, 5), r(C.w, 3, 5, 10), r(C.r, 7, 2, 2, 2), m(C.k, 5, 7, 2), eyes(C.k, 8), m(C.p, 4, 10, 2), r(C.k, 5, 11, 6, 3), r(C.r, 6, 13, 4), shirt(C.o)],
  diva: [m(C.v, 1, 3, 3, 10), r(C.v, 3, 0, 10, 4), r(C.V, 5, 1, 3), head(C.s), r(C.v, 3, 3, 10, 2), r(C.v, 9, 5, 4), m(C.V, 4, 7, 3), eyes(C.k, 8), m(C.k, 4, 8), r(C.r, 6, 12, 4), r(C.r, 7, 13, 2), m(C.y, 2, 10, 1, 3), shirt(C.V)],
  mimic: [head(C.w), r(C.a, 8, 4, 4, 10), r(C.a, 8, 5, 5, 7), r(C.a, 8, 14, 3), r(C.A, 3, 3, 10, 2), r(C.k, 8, 4, 1, 11), eyes(), r(C.k, 5, 12, 3), r(C.k, 8, 11, 3), shirt(C.k)],
  oldtimer: [head(C.s), m(C.w, 2, 6, 2, 4), r(C.w, 7, 3, 2), eyes(C.k, 8), glasses(C.n), m(C.w, 4, 6, 3), r(C.w, 4, 11, 8, 2), m(C.w, 3, 12, 2), r(C.k, 7, 13, 2), shirt(C.n)],
  coachKind: [r(C.n, 5, 0, 6, 3), r(C.n, 3, 2, 10, 4), m(C.n, 2, 4, 2, 7), head(C.t), r(C.n, 3, 3, 10, 2), r(C.n, 3, 5, 3), eyes(), m(C.p, 4, 10, 2), smile, r(C.w, 7, 12, 2), shirt(C.G)],
  coachDrill: [head(C.d), r(C.G, 4, 0, 8, 5), r(C.G, 1, 4, 14, 2), r(C.y, 7, 2, 2), r(C.k, 3, 6, 10), m(C.k, 4, 7, 3), eyes(C.w), r(C.k, 5, 11, 6), m(C.k, 5, 12), r(C.d, 4, 14, 8), shirt(C.r)],
  coachProf: [head(C.s), r(C.k, 4, 1, 8, 3), r(C.k, 1, 2, 14), r(C.y, 13, 3, 1, 4), m(C.a, 3, 5, 1, 4), eyes(), glasses(C.B), r(C.n, 6, 12, 4), r(C.a, 6, 14, 4), shirt(C.B)],
  // long hair, flowered headband, rose-tinted glasses, beard
  hippie: [m(C.O, 1, 4, 3, 11), r(C.O, 3, 2, 10, 4), head(C.s), r(C.O, 3, 3, 10, 2), m(C.O, 3, 5, 1, 6), r(C.r, 3, 5, 10, 1), m(C.y, 5, 5), r(C.g, 7, 5, 2), r(C.w, 11, 3, 3, 3), r(C.y, 12, 4),
    m(C.V, 4, 7, 3, 3), m(C.p, 5, 8), r(C.V, 7, 8, 2), m(C.O, 4, 11, 1, 3), r(C.O, 5, 13, 6, 2), r(C.O, 5, 11, 6), r(C.k, 6, 12, 4), m(C.k, 5, 11), shirt(C.c), r(C.y, 5, 15), r(C.v, 10, 15)],
  // A sleepy ginger tabby: heavy lids, one snaggle tooth.
  coachPal: [m(C.o, 2, 2, 4, 4), m(C.p, 3, 3, 2, 2), r(C.o, 2, 5, 12, 8), r(C.o, 3, 13, 10, 2), r(C.O, 7, 4, 2, 3), m(C.O, 5, 5, 1, 2), m(C.O, 2, 9, 2), m(C.O, 2, 11, 2), r(C.w, 5, 11, 6, 4), m(C.k, 4, 8, 3), m(C.y, 4, 9, 3), m(C.k, 5, 9), r(C.p, 7, 11, 2), r(C.k, 6, 13, 4), r(C.w, 9, 14), shirt(C.b)],
};

export const face = (id) => `<svg class="face" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${(FACES[id] ?? []).flat()
  .map(([fill, x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`).join('')}</svg>`;
export const hasFace = (id) => id in FACES;
