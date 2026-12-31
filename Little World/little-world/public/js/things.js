// Things the player can conjure and give away: a fishing rod, food, a pocket
// game, a dog and a cat. Nothing here ever appears unless the player asks.
import { iso, unIso, inIsland, walkable, nearestWalkable, findPath } from './world.js';
import { canvas, pen, outline } from './art.js';

export const KINDS = [
  { id: 'rod', label: 'fishing rod', a: 'a fishing rod' },
  { id: 'food', label: 'food', a: 'something to eat' },
  { id: 'handheld', label: 'pocket game', a: 'a little portable video game' },
  { id: 'dog', label: 'dog', a: 'a little dog' },
  { id: 'cat', label: 'cat', a: 'a little cat' },
];
const FOODS = { bread: 'a small warm loaf of bread', apple: 'a red apple' };
const PETS = ['dog', 'cat'];
const CATCHES = ['a small silver fish', 'a small silver fish', 'a fat orange fish', 'a very small fish', 'an old boot'];

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// ---- pictures -----------------------------------------------------------------
const INK = {
  a: '#b08a5e', b: '#7d5c3f', c: '#d9bd93', k: '#17141a',                     // dog
  A: '#6e6a78', B: '#4d4a57', C: '#a9a5b0', e: '#e9e6c8',                     // cat
  t: '#8a6a44', h: '#4d3a2a', l: '#cfd4dc', r: '#b9564c', w: '#e8e2d2',       // rod, apple
  o: '#c08a4e', O: '#946334', L: '#e3bb7c', g: '#8c9a6a',                     // bread, leaf
  m: '#8d87a0', s: '#2b2933', S: '#9fc4a8',                                   // pocket game
};

const ART = {
  rod: [
    '..............tt', '.............tt.', '............tt.l', '...........tt..l', '..........tt...l',
    '.........tt....l', '........tt.....l', '.......tt......l', '......tt.......l', '.....tt........l',
    '....ttm.......rr', '...ttmm.......ww', '..hh............', '.hh.............', 'hh..............',
  ],
  bread: ['....OOOOOOOO....', '..OOooooooooOO..', '.OooLooLooLoooO.', '.OooooooooooooO.', '.OooooooooooooO.', '..OOOOOOOOOOOO..'],
  apple: ['......h...', '.....h.gg.', '..rrrhrr..', '.rrrrrrrr.', 'rwrrrrrrrr', 'rwrrrrrrrr', 'rrrrrrrrrr', '.rrrrrrrr.', '..rr..rr..'],
  handheld: [
    'mmmmmmmmmm', 'mssssssssm', 'msSSSSSSsm', 'msSSSSSSsm', 'msSSSSSSsm', 'mssssssssm',
    'mmmmmmmmmm', 'mmsmmmmmmm', 'msssmmmrmm', 'mmsmmmrmmm', 'mmmmmmmmmm',
  ],
  dog: {
    stand: [
      '............bb.....', '...........baaaa...', '...........baakaa..', '...........baaaacck', '............aaacccc',
      'a...........aaa....', 'aa.........aaaa....', '.aaaaaaaaaaaaaa....', '..aaaabbaaaaaac....', '..aaaabbbaaaaac....',
      '..aaaaaaaaaaacc....', '..aa.aa....aa.aa...', '..aa.aa....aa.aa...', '..cc.cc....cc.cc...',
    ],
    step: [
      '............bb.....', '...........baaaa...', '...........baakaa..', 'a..........baaaacck', 'aa..........aaacccc',
      '.a..........aaa....', '.a.........aaaa....', '.aaaaaaaaaaaaaa....', '..aaaabbaaaaaac....', '..aaaabbbaaaaac....',
      '..aaaaaaaaaaacc....', '...aaa......aaa....', '...aaa......aaa....', '...ccc......ccc....',
    ],
    sit: [
      '........bb.....', '.......baaaa...', '.......baakaa..', '.......baaaacck', '........aaacccc',
      '........aaa....', '.......aaacc...', '.....aaaaacc...', '....aaaaaacc...', '...aabbaaaac...',
      '...abbbbaaaa...', 'a..abbbaa.aa...', 'aa.aaaaaa.aa...', '.aaaaaacccccc..',
    ],
    sleep: [
      '....aaaaaaa........', '..aaaabbaaaaabb....', '.aaaabbbaaaabaaaa..', '.aaaaaaaaaaabaabbaa',
      'aaaaaaaaaaaaaaaacck', '.aaaaacccaaccccccc.',
    ],
  },
  cat: {
    stand: [
      '.............A...A.', '.A...........AA.AA.', 'A............AAAAA.', 'A............AeAeA.', 'A............AAAAA.',
      '.A............CCC..', '..AAAAAAAAAAAAAA...', '..ABAABAABAAAAA....', '..AAAAAAAAAAAAC....', '..AAAAAAAAAAAAC....',
      '..AA.AA....AA.AA...', '..CC.CC....CC.CC...',
    ],
    step: [
      '.............A...A.', 'AA...........AA.AA.', '..A..........AAAAA.', '..A..........AeAeA.', '..A..........AAAAA.',
      '...A..........CCC..', '...AAAAAAAAAAAAA...', '..ABAABAABAAAAA....', '..AAAAAAAAAAAAC....', '..AAAAAAAAAAAAC....',
      '...AAA......AAA....', '...CCC......CCC....',
    ],
    sit: [
      '......A...A...', '......AA.AA...', '......AAAAA...', '......AeAeA...', '......AAAAA...',
      '.......CCC....', '......AAACC...', '.....AAAACC...', '....ABAAACC...', '....AAAAAAC...',
      '...ABAAA.AA...', '.A.AAAAA.AA...', '.A.AAAAA.AA...', '..AAAAAACCCC..',
    ],
    sleep: [
      '............A...A..', '.....AAAAA..AA.AA..', '...AAABAABAAAAAAA..', '..AAAAAAAAAABBABBA.',
      '.AABAAAAAAAAAAAAAA.', '.AAAAAAAAAAAACCCC..', '..AAAAAAAAAAAA.....',
    ],
  },
};

const cache = new Map();
/** A list of pixel rows as an outlined canvas, mirrored if asked. */
function picture(key, rows, flip = false) {
  const id = `${key}|${flip}`;
  let c = cache.get(id);
  if (c) return c;
  const w = Math.max(...rows.map((r) => r.length));
  c = canvas(w + 2, rows.length + 2);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    ctx.fillStyle = INK[ch];
    ctx.fillRect(1 + (flip ? w - 1 - x : x), 1 + y, 1, 1);
  }));
  outline(c);
  cache.set(id, c);
  return c;
}

export function iconFor(kind) {
  if (kind === 'food') return picture('bread', ART.bread);
  if (PETS.includes(kind)) return picture(`${kind}-sit`, ART[kind].sit);
  return picture(kind, ART[kind]);
}

// ---- what they are doing with it ------------------------------------------------
/** Drawn over (or behind) a character, in buffer pixels. fx, fy is their footing. */
export function drawCarried(ctx, c, fx, fy, t, behind) {
  const p = pen(ctx);
  const a = c.activity;
  const back = c.dir === 'N' || c.dir === 'NE' || c.dir === 'NW';
  if (c.has.has('rod') && a?.kind !== 'fish' && !c.held && !c.fall && behind !== back) {
    const sit = c.pose === 'sit' ? 6 : 0;
    p.line(INK.t, fx - 12, fy - 6 + sit / 2, fx + 14, fy - 34 + sit, 2);
  }
  if (behind || !a) return;
  if (a.kind === 'fish') {
    const side = c.dir === 'SW' || c.dir === 'W' || c.dir === 'NW' ? -1 : 1;
    const hand = { x: fx + side * 5, y: fy - 9 };
    const tip = { x: fx + side * 26, y: fy - 30 + (a.biting ? 4 : 0) };
    const f = iso(...a.float);
    const float = { x: f.x * 2, y: f.y * 2 + Math.round(Math.sin(t * 2.2)) + (a.biting ? 2 + Math.round(Math.sin(t * 22) * 2) : 0) };
    p.line(INK.t, hand.x, hand.y, tip.x, tip.y, 2);
    p.line('rgba(220,226,236,0.7)', tip.x, tip.y, float.x, float.y);
    p(INK.r, float.x - 1, float.y - 2, 4, 2); p(INK.w, float.x - 1, float.y, 4, 2);
    const ring = 4 + ((t * (a.biting ? 14 : 4)) % 8);
    for (let i = 0; i < 12; i++) p(`rgba(210,226,240,${0.55 - ring / 26})`, float.x + Math.cos((i / 12) * 6.283) * ring, float.y + 2 + Math.sin((i / 12) * 6.283) * ring * 0.4);
    if (a.catch > 0) {
      // up out of the water and over to the one holding the rod
      const k = Math.min(1, (2.2 - a.catch) / 0.8);
      const x = float.x + (fx + side * 17 - float.x) * k;
      const y = float.y + (fy - 3 - float.y) * k - Math.sin(k * Math.PI) * 30;
      if (a.what.includes('boot')) { p('#5d4a3a', x - 3, y - 7, 6, 8); p('#5d4a3a', x - 3, y, 11, 4); }
      else {
        const body = a.what.includes('orange') ? '#d08a48' : '#c3ccd8';
        const small = a.what.includes('very');
        p.ellipse(body, x, y, small ? 3 : 6, small ? 2 : 3);
        p(body, x - (small ? 5 : 9), y - 2, 3, 5);
        p(INK.k, x + (small ? 1 : 3), y - 1);
      }
    }
  } else if (a.kind === 'eat') {
    const left = 1 - Math.min(0.75, Math.floor(a.t / 1.5) * 0.25);
    const img = picture(a.food, ART[a.food]);
    const w = Math.max(3, Math.round(img.width * left));
    const bite = a.t % 1.5 < 0.35 ? 3 : 0;
    ctx.drawImage(img, 0, 0, w, img.height, fx - Math.round(img.width / 2), fy - 13 - bite, w, img.height);
    if (bite) { p(INK.L, fx + 7, fy - 6); p(INK.L, fx - 8, fy - 3); }
  } else if (a.kind === 'game') {
    const img = picture('handheld', ART.handheld);
    const x = fx - 6 + (a.t % 2 < 0.2 ? 1 : 0), y = fy - 16;
    ctx.drawImage(img, x, y);
    const colour = ['#9fc4a8', '#c4d79a', '#9fb4d8', '#d8b49f'][Math.floor(a.t * 3) % 4];
    p(colour, x + 3, y + 3, 6, 3);
    p(INK.k, x + 3 + (Math.floor(a.t * 5) % 5), y + 4, 2, 1);
  }
}

// ---- pets ---------------------------------------------------------------------
class Pet {
  constructor(kind, u, v, owner = null) {
    Object.assign(this, { kind, u, v, owner });
    this.path = [];
    this.pose = 'sit';
    this.flip = false;
    this.think = rand(1, 3);
    this.repath = 0;
    this.anim = 0;
    this.age = 0;
    this.hearts = 0;
    this.held = null;
  }

  get pos() { return this.held ? { x: this.held.x, y: this.held.y + 6 } : iso(this.u, this.v); }

  go(u, v, speed) {
    this.path = findPath(this, nearestWalkable(u, v));
    this.speed = speed;
  }

  update(dt, master) {
    this.age += dt;
    this.hearts -= dt;
    if (this.held) return;
    this.think -= dt;
    this.repath -= dt;
    const dog = this.kind === 'dog';
    if (master && !master.airborne) {
      // the dog trots at one heel, the cat keeps to the other
      const at = dog ? { u: master.u - 0.9, v: master.v + 0.7 } : { u: master.u + 0.9, v: master.v - 0.5 };
      const gap = Math.hypot(at.u - this.u, at.v - this.v);
      if (gap > (master.pose === 'walk' ? 0.7 : 2) && this.repath <= 0) {
        this.repath = 0.5;
        this.go(at.u, at.v, Math.min(3.4, (dog ? 1.7 : 1.4) + gap * 0.4));
      }
    }
    if (this.path.length) {
      const next = this.path[0];
      const du = next.u - this.u, dv = next.v - this.v, d = Math.hypot(du, dv);
      const step = this.speed * dt;
      const dx = (du - dv);
      if (Math.abs(dx) > 0.02) this.flip = dx < 0;
      this.pose = 'walk';
      this.anim += dt * this.speed * 4;
      if (d <= step) { this.u = next.u; this.v = next.v; this.path.shift(); }
      else { this.u += (du / d) * step; this.v += (dv / d) * step; }
      if (!this.path.length) { this.pose = 'sit'; this.think = rand(2, 5); }
      return;
    }
    if (this.think > 0) return;
    this.think = rand(4, 11);
    if (!this.owner) { this.pose = 'sit'; return; }
    const restful = master && master.pose === 'sit';
    const r = Math.random();
    if (r < (restful ? 0.65 : dog ? 0.1 : 0.3)) { this.pose = 'sleep'; this.think = rand(12, 30); }
    else if (r < (dog ? 0.6 : 0.85)) this.pose = Math.random() < 0.6 ? 'sit' : 'stand';
    else if (master && !master.airborne) this.go(master.u + rand(-1.8, 1.8), master.v + rand(-1.8, 1.8), dog ? 2 : 1.3);
  }

  draw(ctx) {
    const pose = this.pose === 'walk' ? (Math.floor(this.anim) % 2 ? 'step' : 'stand') : this.pose;
    const img = picture(`${this.kind}-${pose}`, ART[this.kind][pose], this.flip);
    const p = this.pos;
    ctx.drawImage(img, Math.round(p.x * 2 - img.width / 2), Math.round(p.y * 2 - img.height + 1));
  }
}

// ---- everything conjured so far --------------------------------------------------
const FISHING = [
  { u: 10.9, v: 13.6, face: 'SE', float: [12.3, 14.0] },
  { u: 13.8, v: 11.6, face: 'SW', float: [13.7, 13.1] },
];
const STORE = 'little-world.things';

export class Things {
  constructor({ bodies, hooks }) {
    this.bodies = bodies;            // { him, wizard }
    this.hooks = hooks;              // { busy(body), given(key, sentence), sound(name), note(text) }
    this.pets = [];
    this.loose = [];                 // lying on the grass, waiting to be picked up
    this.puffs = [];
    this.persist = true;
  }

  keyOf(body) { return body === this.bodies.him ? 'him' : 'wizard'; }
  petsOf(body) { return this.pets.filter((p) => p.owner === this.keyOf(body)); }

  fishSpot(body) {
    const other = body === this.bodies.him ? this.bodies.wizard : this.bodies.him;
    return other.spotTaken === FISHING[0] ? FISHING[1] : FISHING[0];
  }

  /** What one of them has, in words the model can use. */
  describe(body) {
    const mine = [];
    if (body.has.has('rod')) mine.push('a fishing rod');
    if (body.has.has('handheld')) mine.push('a little portable video game');
    if (body.snack) mine.push(`${FOODS[body.snack]} (not eaten yet)`);
    for (const pet of this.petsOf(body)) mine.push(`a little ${pet.kind} that goes where you go`);
    return mine.length ? mine.join(', ') : 'nothing but what you stand in';
  }

  // ---- conjuring and giving ---------------------------------------------------
  puff(x, y) { this.puffs.push({ x, y, t: 0 }); }

  /** The player let go of a conjured thing: onto someone, or onto the ground. */
  place(kind, at, someone) {
    const tile = unIso(at.x, at.y);
    if (!someone && !inIsland(tile.u, tile.v)) return false;
    const spot = someone ? { u: someone.u + 0.8, v: someone.v + 0.8 } : tile;
    const ground = nearestWalkable(spot.u, spot.v);
    const where = someone ? { x: someone.pos.x, y: someone.pos.y - 10 } : iso(ground.u, ground.v);

    if (PETS.includes(kind)) {
      let pet = this.pets.find((p) => p.kind === kind);
      if (!pet) this.pets.push((pet = new Pet(kind, ground.u, ground.v)));
      else Object.assign(pet, { u: ground.u, v: ground.v, path: [], owner: null, age: 0 });
      this.puff(pet.pos.x, pet.pos.y - 4);
      if (someone) this.adopt(someone, pet);
    } else {
      const item = { kind, u: ground.u, v: ground.v, age: 0, wait: 0.7 };
      if (kind === 'food') item.food = pick(Object.keys(FOODS));
      if (someone && !this.canTake(someone, item)) { this.hooks.note(`${someone === this.bodies.him ? 'He' : 'The wizard'} already has one.`); return false; }
      if (!someone && !Object.values(this.bodies).some((b) => this.canTake(b, item))) { this.hooks.note('They both have one already.'); return false; }
      this.puff(where.x, where.y);
      if (someone) this.take(someone, item);
      else {
        this.loose.push(item);
        if (this.loose.length > 6) this.loose.shift();
      }
    }
    this.hooks.sound('spawn');
    return true;
  }

  canTake(body, item) { return item.kind === 'food' ? !body.snack : !body.has.has(item.kind); }

  take(body, item) {
    const free = !this.hooks.busy(body);
    if (free) { body.interrupt(); body.mode = 'free'; }
    let what = KINDS.find((k) => k.id === item.kind).a;
    if (item.kind === 'food') { body.snack = item.food; what = FOODS[item.food]; }
    else body.has.add(item.kind);
    body.setEmote('happy', 1.8);
    if (free) {
      body.hold(1.2, 'stand', { face: 'S', eye: 'up', doing: `looking at ${what}` });
      if (item.kind === 'food') body.eat();
      else if (item.kind === 'rod') body.fish(this.fishSpot(body));
      else body.play();
    }
    this.save();
    const doing = !free ? '' : item.kind === 'food' ? ' You are about to eat it.' : item.kind === 'rod' ? ' You are off to the pond with it.' : ' You are sitting down to play it.';
    this.hooks.given(this.keyOf(body), `The player made ${what} appear out of nowhere and gave it to you.${doing}`);
  }

  adopt(body, pet) {
    pet.owner = this.keyOf(body);
    pet.hearts = 1.6;
    pet.pose = 'sit';
    body.setEmote('happy', 1.8);
    if (!this.hooks.busy(body)) {
      body.interrupt(); body.mode = 'free';
      body.faceTile(pet.u, pet.v);
      body.hold(3, 'stand', { eye: 'down', doing: `meeting your new ${pet.kind}` });
    }
    this.hooks.sound(pet.kind);
    this.save();
    this.hooks.given(this.keyOf(body), `The player made a little ${pet.kind} appear out of nowhere and gave it to you. It is yours now and follows you.`);
  }

  // ---- handling them ----------------------------------------------------------
  petAt(a) {
    return this.pets.filter((pet) => {
      const p = pet.pos;
      return Math.abs(a.x - p.x) <= 6 && a.y <= p.y + 2 && a.y >= p.y - 9;
    }).sort((m, n) => n.pos.y - m.pos.y)[0] || null;
  }

  stroke(pet) {
    pet.hearts = 1.6;
    pet.think = 3;
    pet.pose = 'sit';
    pet.path = [];
    pet.repath = 2;
    this.hooks.sound(pet.kind);
  }

  drop(pet, someone) {
    const at = pet.pos;
    pet.held = null;
    pet.path = [];
    if (someone) {
      pet.u = nearestWalkable(someone.u + 0.8, someone.v + 0.8).u;
      pet.v = nearestWalkable(someone.u + 0.8, someone.v + 0.8).v;
      if (pet.owner !== this.keyOf(someone)) this.adopt(someone, pet);
      return;
    }
    const tile = unIso(at.x, at.y);
    let spot = inIsland(tile.u, tile.v) ? nearestWalkable(tile.u, tile.v) : null;
    // off the edge: it turns up again somewhere safe
    for (let i = 0; !spot && i < 40; i++) {
      const u = rand(5, 15), v = rand(5, 15);
      if (walkable(u, v)) spot = { u, v };
    }
    pet.u = spot?.u ?? 9; pet.v = spot?.v ?? 9;
    pet.pose = 'sit'; pet.think = 3; pet.repath = 2;
    this.puff(pet.pos.x, pet.pos.y - 4);
  }

  /** Make a pet or a thing on the ground vanish. */
  dismiss(a) {
    const pet = this.petAt(a);
    const item = !pet && this.loose.find((i) => { const p = iso(i.u, i.v); return Math.hypot(a.x - p.x, a.y - p.y + 3) < 7; });
    if (!pet && !item) return false;
    if (pet) this.pets.splice(this.pets.indexOf(pet), 1);
    else this.loose.splice(this.loose.indexOf(item), 1);
    const p = pet ? pet.pos : iso(item.u, item.v);
    this.puff(p.x, p.y - 4);
    this.save();
    return true;
  }

  takeAll() {
    for (const pet of this.pets) this.puff(pet.pos.x, pet.pos.y - 4);
    for (const i of this.loose) this.puff(iso(i.u, i.v).x, iso(i.u, i.v).y - 4);
    this.pets = []; this.loose = [];
    for (const body of Object.values(this.bodies)) {
      if (body.activity) body.interrupt();
      body.has.clear();
      body.snack = null;
    }
    this.save();
  }

  // ---- keeping them between visits ---------------------------------------------
  save() {
    if (!this.persist) return;
    const has = Object.fromEntries(Object.entries(this.bodies).map(([k, b]) => [k, [...b.has]]));
    try { localStorage.setItem(STORE, JSON.stringify({ has, pets: this.pets.map(({ kind, owner }) => ({ kind, owner })) })); } catch { /* private mode */ }
  }

  restore(remember) {
    if (this.restored) return;       // only when the window opens
    this.restored = true;
    this.persist = remember;
    try {
      if (!remember) return localStorage.removeItem(STORE);
      const m = JSON.parse(localStorage.getItem(STORE)) || {};
      for (const [key, body] of Object.entries(this.bodies)) {
        for (const id of m.has?.[key] || []) if (id === 'rod' || id === 'handheld') body.has.add(id);
      }
      for (const { kind, owner } of m.pets || []) {
        if (!PETS.includes(kind) || this.pets.some((p) => p.kind === kind)) continue;
        const master = this.bodies[owner];
        const near = nearestWalkable((master?.u ?? 9) - 0.9, (master?.v ?? 9) + 0.7);
        this.pets.push(new Pet(kind, near.u, near.v, master ? owner : null));
      }
    } catch { /* nothing saved */ }
  }

  // ---- per frame ----------------------------------------------------------------
  /** Whoever is nearest and at leisure goes to collect what is lying about. */
  send(thing, willing, then) {
    const free = willing.filter((b) => !b.airborne && !b.fetching && !this.hooks.busy(b));
    const body = free.sort((m, n) => Math.hypot(m.u - thing.u, m.v - thing.v) - Math.hypot(n.u - thing.u, n.v - thing.v))[0];
    if (!body) return;
    body.interrupt();
    body.mode = 'free';
    body.where = null;
    thing.claimed = body;
    body.walk(thing.u + 0.35, thing.v + 0.35, { doing: 'going to see what has appeared' });
    body.call(() => body.faceTile(thing.u, thing.v)).hold(0.5, 'stand', { eye: 'down' }).call(() => { body.fetching = null; thing.claimed = null; then(body); });
    body.fetching = thing;
  }

  update(dt) {
    for (const item of [...this.loose]) {
      item.age += dt;
      if (item.claimed && item.claimed.fetching !== item) { item.claimed = null; item.wait = item.age + 5; }   // called away
      if (item.claimed || item.age < item.wait) continue;
      this.send(item, Object.values(this.bodies).filter((b) => this.canTake(b, item)), (body) => {
        const i = this.loose.indexOf(item);
        if (i < 0 || !this.canTake(body, item)) return;
        this.loose.splice(i, 1);
        this.take(body, item);
      });
    }
    for (const pet of this.pets) {
      pet.update(dt, this.bodies[pet.owner]);
      if (pet.owner || pet.held) continue;
      if (pet.claimed && pet.claimed.fetching !== pet) { pet.claimed = null; pet.wait = pet.age + 5; }
      if (pet.claimed || pet.age < (pet.wait ?? 0.7)) continue;
      // whoever has fewer animals gets first claim
      const fewest = Math.min(...Object.values(this.bodies).map((b) => this.petsOf(b).length));
      this.send(pet, Object.values(this.bodies).filter((b) => this.petsOf(b).length === fewest), (body) => {
        if (this.pets.includes(pet) && !pet.owner) this.adopt(body, pet);
      });
    }
    this.puffs = this.puffs.filter((p) => (p.t += dt) < 0.8);
  }

  drawables() {
    const list = this.loose.map((item) => {
      const p = iso(item.u, item.v);
      const img = item.kind === 'food' ? picture(item.food, ART[item.food]) : picture(item.kind, ART[item.kind]);
      return { y: p.y, draw: (ctx) => ctx.drawImage(img, Math.round(p.x * 2 - img.width / 2), Math.round(p.y * 2 - img.height + 3)) };
    });
    for (const pet of this.pets) list.push({ y: pet.held ? 1e6 : pet.pos.y, draw: (ctx) => pet.draw(ctx) });
    return list;
  }

  shadows(shade) {
    for (const pet of this.pets) if (!pet.held) shade(pet.pos.x, pet.pos.y, 5);
    for (const i of this.loose) shade(iso(i.u, i.v).x, iso(i.u, i.v).y, 4);
  }

  /** Sparkles, hearts and snores, drawn over the night shading (art pixels). */
  drawMarks(p, t) {
    for (const f of this.puffs) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 6.283 + f.t * 3, r = 3 + f.t * 16;
        p(i % 2 ? `rgba(255,236,190,${1 - f.t / 0.8})` : `rgba(190,210,255,${1 - f.t / 0.8})`, f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.6 - f.t * 6);
      }
    }
    for (const pet of this.pets) {
      const q = pet.pos;
      if (pet.hearts > 0) {
        const y = q.y - 13 - (1.6 - pet.hearts) * 5;
        p('#d9848a', q.x - 2, y, 2, 2); p('#d9848a', q.x + 1, y, 2, 2); p('#d9848a', q.x - 2, y + 1, 5, 2); p('#d9848a', q.x - 1, y + 3, 3, 1); p('#d9848a', q.x, y + 4, 1, 1);
      } else if (pet.pose === 'sleep') {
        const d = (t * 3) % 6;
        p('#c9d0e4', q.x + 5 + d * 0.5, q.y - 9 - d, 3, 1); p('#c9d0e4', q.x + 6 + d * 0.5, q.y - 8 - d, 1, 1); p('#c9d0e4', q.x + 5 + d * 0.5, q.y - 7 - d, 3, 1);
      }
    }
  }
}

export { CATCHES, pick as pickOne };
