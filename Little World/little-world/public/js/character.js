// The little person's body: walking, turning, sitting, and what he gets up to
// when nobody has asked him for anything.
import { iso, unIso, inIsland, findPath, nearestWalkable, walkable, SPOTS } from './world.js';
import { sprite, FOOT_X, FOOT_Y } from './sprite.js';
import { drawCarried, CATCHES, pickOne } from './things.js';

const DIRS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE']; // clockwise from screen-right
const rand = (a, b) => a + Math.random() * (b - a);

export function dirFrom(dx, dy) {
  const a = (Math.atan2(dy, dx) * 180) / Math.PI;
  return DIRS[((Math.round(a / 45) % 8) + 8) % 8];
}

export class Character {
  constructor(env, { art = sprite, umbrella = true, start = { u: 8.8, v: 9.2 }, likes = null } = {}) {
    this.env = env;
    this.art = art;
    this.ownsUmbrella = umbrella;
    this.likes = likes;              // how often he picks each pastime
    this.has = new Set();            // what the player has given: rod, handheld
    this.snack = null;               // food not yet eaten
    this.activity = null;            // fishing, eating or playing
    this.fetching = null;            // on the way to something conjured
    this.held = null;                // in the player's hand
    this.fall = null;                // dropped off the edge
    this.appear = null;              // coming back into the world
    this.u = start.u; this.v = start.v;
    this.dir = 'S'; this.wantDir = 'S'; this.turnTimer = 0;
    this.pose = 'stand'; this.eye = 'open';
    this.queue = []; this.task = null;
    this.mode = 'free';            // free | follow | stay | game
    this.stayUntil = 0;
    this.t = 0; this.anim = 0;
    this.blinkIn = 2; this.blink = 0;
    this.emote = null;
    this.eyeOverride = null;
    this.idleFor = 1.5;
    this.umbrellaWanted = null;
    this.where = 'middle';
    this.doing = 'standing on the path';
    this.hooks = {};               // { camera(), pointer(), lookingAt() }
  }

  get pos() {
    if (this.held) return { x: this.held.x, y: this.held.y + 14 };
    if (this.fall) return { x: this.fall.x, y: this.fall.y };
    return iso(this.u, this.v);
  }
  /** Not standing on the ground just now, so he can't be asked to walk anywhere. */
  get airborne() { return !!(this.held || this.fall || this.appear); }

  // ---- being picked up ------------------------------------------------------
  pickUp(x, y) {
    this.interrupt();
    this.mode = 'free';
    this.appear = null;
    this.held = { x, y, time: 0 };
    this.dir = this.wantDir = 'S';
    this.where = null;
    this.doing = 'being held up in the air by the player';
  }

  carry(x, y) { if (this.held) { this.held.x = x; this.held.y = y; } }

  /** Where he would land: the spot under his dangling feet. */
  get landing() { return this.held ? { x: this.held.x, y: this.held.y + 22 } : this.pos; }

  /** Let go. Returns 'placed', or 'fell' if that was off the edge of the island. */
  setDown(staySeconds = 60) {
    if (!this.held) return null;
    const at = this.landing, t = unIso(at.x, at.y);
    const feet = this.pos;
    this.held = null;
    if (inIsland(t.u, t.v)) {
      const spot = walkable(t.u, t.v) ? t : nearestWalkable(t.u, t.v);
      this.u = spot.u; this.v = spot.v;
      this.stayPut(staySeconds);
      this.doing = 'standing where the player just set you down';
      this.setEmote('surprised', 0.8);
      return 'placed';
    }
    // "behind" means over the far side, so the island should hide him as he drops
    this.fall = { x: feet.x, y: feet.y, speed: 10, t: 0, behind: t.u + t.v < 20 };
    this.doing = 'falling off the edge of the island';
    return 'fell';
  }

  stayPut(seconds) {
    this.mode = 'stay';
    this.stayUntil = performance.now() + seconds * 1000;
  }

  /** Come back into the world in a gather of light. */
  manifest() {
    let u = 9, v = 9;
    for (let i = 0; i < 40; i++) {
      const a = 5 + Math.random() * 10, b = 5 + Math.random() * 10;
      if (walkable(a, b)) { u = a; v = b; break; }
    }
    this.interrupt();
    this.fall = null;
    this.u = u; this.v = v; this.where = null;
    this.dir = this.wantDir = 'S';
    this.appear = { t: 0 };
    this.stayPut(4);
    this.doing = 'taking shape again after falling off the island';
  }

  face(dir) { this.wantDir = dir; }
  faceTile(u, v) { const a = this.pos, b = iso(u, v); this.face(dirFrom(b.x - a.x, b.y - a.y)); }

  // ---- task queue -----------------------------------------------------------
  clear() {
    this.queue = []; this.task = null; this.pose = 'stand'; this.eyeOverride = null;
    this.activity = null; this.spotTaken = null; this.fetching = null;
  }
  then(task) { this.queue.push(task); return this; }

  walk(u, v, opts = {}) {
    const self = this;
    return this.then({
      start() {
        self.pose = 'stand';
        this.path = findPath(self, nearestWalkable(u, v));
        this.speed = opts.speed || 1.9;
        self.doing = opts.doing || 'walking';
      },
      update(dt) {
        if (!this.path.length) { self.pose = 'stand'; opts.done?.(); return true; }
        const next = this.path[0];
        const du = next.u - self.u, dv = next.v - self.v, d = Math.hypot(du, dv);
        const step = this.speed * dt;
        const a = iso(self.u, self.v), b = iso(next.u, next.v);
        if (d > 0.05) self.face(dirFrom(b.x - a.x, b.y - a.y));
        // finish turning before setting off
        if (self.dir !== self.wantDir && self.pose !== 'walk') return false;
        self.pose = 'walk';
        if (d <= step) { self.u = next.u; self.v = next.v; this.path.shift(); }
        else { self.u += (du / d) * step; self.v += (dv / d) * step; }
        self.anim += dt * this.speed * 3.6;
        return false;
      },
    });
  }

  hold(seconds, pose = 'stand', opts = {}) {
    const self = this;
    return this.then({
      start() {
        this.left = seconds;
        self.pose = pose;
        if (opts.face) self.face(opts.face);
        self.eyeOverride = opts.eye || null;
        if (opts.doing) self.doing = opts.doing;
      },
      update(dt) {
        opts.tick?.(dt, this);
        this.left -= dt;
        if (this.left <= 0) { self.pose = 'stand'; self.eyeOverride = null; return true; }
        return false;
      },
    });
  }

  call(fn) { return this.then({ start() { fn(); }, update: () => true }); }

  // ---- things he can be asked to do -----------------------------------------
  goTo(spotName, opts = {}) {
    const spot = SPOTS[spotName];
    if (!spot) return this;
    this.walk(spot.u, spot.v, { doing: `walking to ${spot.label}`, ...opts });
    return this.call(() => { this.where = spotName; this.face(spot.face); this.doing = `standing by ${spot.label}`; });
  }

  sit(seconds = 30) {
    const self = this;
    return this.then({
      start() {
        this.left = seconds;
        const spot = SPOTS[self.where];
        const near = spot && Math.hypot(spot.u - self.u, spot.v - self.v) < 0.8;
        // hop up onto the bench
        this.back = null;
        if (near && spot.seat) { this.back = { u: self.u, v: self.v }; self.u = spot.seat.u; self.v = spot.seat.v; this.lift = 7; }
        self.seatLift = this.lift || 0;
        if (near) self.face(spot.face);
        else self.face('S');
        self.pose = 'sit';
        self.doing = near ? `sitting by ${spot.label}` : 'sitting on the ground';
      },
      update(dt) {
        this.left -= dt;
        if (this.left > 0) return false;
        this.cancel();
        return true;
      },
      cancel() {
        if (this.back) { self.u = this.back.u; self.v = this.back.v; this.back = null; }
        self.seatLift = 0; self.pose = 'stand';
      },
    });
  }

  interrupt() {
    this.task?.cancel?.();
    this.clear();
    this.seatLift = 0;
  }

  // ---- with what he has been given -------------------------------------------
  fish(spot) {
    this.spotTaken = spot;
    this.walk(spot.u, spot.v, { doing: 'walking to the pond with your fishing rod' });
    const self = this;
    return this.then({
      start() {
        this.left = rand(35, 60);
        this.next = rand(6, 12);
        self.spotTaken = spot;
        self.where = 'pond';
        self.face(spot.face);
        self.pose = 'sit';
        self.activity = { kind: 'fish', float: spot.float, biting: 0, catch: 0 };
        self.doing = 'sitting by the pond, fishing';
      },
      update(dt) {
        const a = self.activity;
        this.left -= dt;
        a.catch -= dt;
        if (a.biting > 0) {
          a.biting -= dt;
          if (a.biting <= 0) {
            a.biting = 0;
            a.catch = 2.2;
            a.what = pickOne(CATCHES);
            this.next = rand(12, 22);
            self.setEmote(a.what.includes('boot') ? 'think' : 'happy', 1.6);
            self.hooks.caught?.(a.what);
          }
        } else if ((this.next -= dt) <= 0) a.biting = 1.3;
        if (this.left > 0 || a.biting > 0 || a.catch > 0) return false;
        this.cancel();
        return true;
      },
      cancel() { self.activity = null; self.spotTaken = null; self.pose = 'stand'; },
    });
  }

  eat() {
    const self = this;
    return this.then({
      start() {
        if (!self.snack) { this.nothing = true; return; }
        self.face('S');
        self.pose = 'sit';
        self.activity = { kind: 'eat', food: self.snack, t: 0 };
        self.doing = `sitting down to eat your ${self.snack}`;
      },
      update(dt) {
        if (this.nothing) return true;
        if ((self.activity.t += dt) < 6) return false;
        self.snack = null;
        self.setEmote('happy', 1.6);
        this.cancel();
        return true;
      },
      cancel() { self.activity = null; self.pose = 'stand'; },
    });
  }

  play() {
    const self = this;
    return this.then({
      start() {
        this.left = rand(30, 55);
        this.next = rand(4, 8);
        self.face('S');
        self.pose = 'sit';
        self.eyeOverride = 'down';
        self.activity = { kind: 'game', t: 0 };
        self.doing = 'sitting and playing your little video game';
      },
      update(dt) {
        self.activity.t += dt;
        this.left -= dt;
        if ((this.next -= dt) <= 0) {
          this.next = rand(5, 11);
          self.setEmote(pickOne(['happy', 'happy', 'surprised', 'think']), 1.2);
          self.hooks.beep?.();
        }
        if (this.left > 0) return false;
        this.cancel();
        return true;
      },
      cancel() { self.activity = null; self.pose = 'stand'; self.eyeOverride = null; },
    });
  }

  comeTo(target) {
    this.walk(target.u, target.v + 0.01, { speed: 2.3, doing: 'walking over to the player' });
    this.call(() => { this.face('S'); this.doing = 'standing close, looking up at the player'; });
    return this.hold(4, 'stand', { eye: 'up', face: 'S' });
  }

  setEmote(name, seconds = 2.5) { this.emote = { name, t: seconds, total: seconds }; }

  // ---- autonomy -------------------------------------------------------------
  chooseSomething() {
    const env = this.env;
    const phase = env.phase(), night = phase === 'night' || phase === 'dusk';
    const wet = env.raining, cold = env.cold || env.snowing;
    const taken = this.hooks.avoid?.();
    let options = [
      ['wander', 3], ['tree', wet ? 3 : 2], ['bench', 1.4], ['pond', wet ? 0.3 : 1.6], ['campfire', (cold || night) && !wet ? 4 : 0.3],
      ['tent', wet ? 3 : night ? 1 : 0.3], ['lamp', night ? 1.5 : 0.4], ['chessboard', 1.2], ['tictactoe', 0.7],
      ['lookout', night ? 1.8 : 1.2], ['flowers', night || wet ? 0.2 : 1.1], ['approach', 1.3], ['around', 2.2], ['rest', 0.8],
    ];
    if (this.likes) options = this.likes;
    // only if the player has given them something to do it with
    if (this.snack) { this.eat(); return; }
    if (this.has.has('rod') && !wet) options = [...options, ['fish', 3]];
    if (this.has.has('handheld')) options = [...options, ['handheld', 2.5]];
    options = options.filter(([n]) => n !== this.where && n !== taken);
    let r = Math.random() * options.reduce((s, o) => s + o[1], 0);
    const pick = options.find((o) => (r -= o[1]) <= 0)?.[0] || 'wander';

    if (pick === 'fish') {
      this.fish(this.hooks.fishSpot());
    } else if (pick === 'handheld') {
      this.play();
    } else if (pick === 'wander') {
      let u, v, tries = 0;
      do { u = this.u + rand(-5, 5); v = this.v + rand(-5, 5); } while (!walkable(u, v) && ++tries < 30);
      this.where = null;
      this.walk(u, v, { speed: 1.4, doing: 'wandering' }).hold(rand(1, 4), 'stand', { doing: 'standing around' });
    } else if (pick === 'around') {
      this.lookAround();
    } else if (pick === 'rest') {
      this.sit(rand(10, 25));
    } else if (pick === 'approach') {
      const c = this.hooks.camera?.();
      if (!c) return;
      const t = nearestWalkable(c.u + 1.2, c.v + 1.2);
      this.where = null;
      this.walk(t.u, t.v, { speed: 1.5, doing: 'coming closer to the window' });
      this.hold(rand(3, 6), 'stand', { face: 'S', eye: 'up', doing: 'looking out at the player' });
    } else {
      this.goTo(pick, { speed: 1.5 });
      const watch = { pond: 'down', chessboard: 'down', tictactoe: 'down', flowers: 'down', lookout: null }[pick];
      if (['tree', 'bench'].includes(pick)) this.sit(rand(18, 45));
      else if (pick === 'campfire' && this.env.fireStrength) { this.hold(rand(4, 8), 'warm', { face: 'W', doing: 'warming your hands at the fire' }); this.sit(rand(12, 30)); }
      else if (pick === 'pond' && Math.random() < 0.5) this.sit(rand(12, 30));
      else if (pick === 'lookout') this.hold(rand(8, 18), 'stand', { face: 'E', doing: 'looking at the far-off island' });
      else this.hold(rand(5, 12), 'stand', { eye: watch, doing: `looking at ${SPOTS[pick].label}` });
    }
  }

  lookAround() {
    const looks = ['left', 'right', 'up'];
    this.hold(1, 'stand', { eye: looks[Math.floor(rand(0, 3))], doing: 'looking around' });
    this.hold(0.6, 'stand');
    this.hold(1.1, 'stand', { face: DIRS[Math.floor(rand(0, 5))], eye: looks[Math.floor(rand(0, 2))] });
    this.hold(1.2, 'stand', { face: 'S' });
  }

  startFollow() {
    this.interrupt();
    this.mode = 'follow';
    this.where = null;
    this.repath = 0;
    this.doing = 'following the player';
  }

  // ---- per frame ------------------------------------------------------------
  update(dt) {
    this.t += dt;
    if (this.airborne) {
      if (this.held) this.held.time += dt;
      if (this.fall) {
        this.fall.t += dt;
        this.fall.speed += 240 * dt;
        this.fall.y += this.fall.speed * dt;
        if (this.fall.t > 1.4) this.manifest();
      } else if (this.appear && (this.appear.t += dt) > 1.8) this.appear = null;
      this.blinkIn -= dt;
      if (this.blinkIn <= 0) { this.blink = 0.13; this.blinkIn = rand(1.8, 6); }
      this.blink -= dt;
      if (this.emote && (this.emote.t -= dt) <= 0) this.emote = null;
      return;
    }
    if (this.mode === 'stay' && performance.now() > this.stayUntil) this.mode = 'free';

    if (this.mode === 'follow') {
      this.repath -= dt;
      const target = this.hooks.pointer?.() || this.hooks.camera?.();
      if (target && this.repath <= 0) {
        this.repath = 0.45;
        const goal = nearestWalkable(target.u, target.v);
        const gap = Math.hypot(goal.u - this.u, goal.v - this.v);
        if (gap > 1.3) { this.clear(); this.walk(goal.u, goal.v, { speed: Math.min(2.8, 1.5 + gap * 0.25), doing: 'following the player' }); }
        else if (!this.task) this.faceTile(target.u, target.v);
      }
    }

    if (!this.task && this.queue.length) { this.task = this.queue.shift(); this.task.start(); }
    if (this.task) {
      const running = this.task;
      if (running.update(dt) && this.task === running) this.task = null;
      this.idleFor = rand(2.5, 7);
    } else if (this.mode === 'free') {
      this.idleFor -= dt;
      if (this.idleFor <= 0) this.chooseSomething();
    }

    // turning happens one eighth at a time
    this.turnTimer -= dt;
    if (this.dir !== this.wantDir && this.turnTimer <= 0 && this.pose !== 'sit') {
      const a = DIRS.indexOf(this.dir), b = DIRS.indexOf(this.wantDir);
      const step = ((b - a + 8) % 8) <= 4 ? 1 : -1;
      this.dir = DIRS[(a + step + 8) % 8];
      this.turnTimer = 0.06;
    } else if (this.pose === 'sit') this.dir = this.wantDir;

    this.blinkIn -= dt;
    if (this.blinkIn <= 0) { this.blink = 0.13; this.blinkIn = rand(1.8, 6); }
    this.blink -= dt;
    if (this.emote && (this.emote.t -= dt) <= 0) this.emote = null;
  }

  wantsUmbrella() {
    const e = this.env;
    if (!this.ownsUmbrella || this.umbrellaWanted === false || this.airborne) return false;
    const sheltered = this.where === 'tree' || this.where === 'tent';
    return (e.raining || this.umbrellaWanted === true) && !sheltered && this.pose !== 'warm' && this.pose !== 'reach';
  }

  draw(ctx) {
    const p = this.pos;
    let pose = this.pose, frame = 0;
    let eye = this.eyeOverride || 'open';
    if (pose === 'walk') frame = Math.floor(this.anim) % 4;
    // breathing: a one-pixel rise now and then while standing still
    if (pose === 'stand' && this.t % 3.2 > 2.3) { pose = 'walk'; frame = 1; }
    if (this.eye !== 'open') eye = this.eye;
    let jitter = 0, hop = 0;
    const em = this.emote?.name;
    if (em === 'happy') { eye = 'happy'; hop = this.emote.total - this.emote.t < 0.6 ? Math.abs(Math.sin((this.emote.total - this.emote.t) * 10)) * 5 : 0; }
    if (em === 'surprised') { eye = 'wide'; hop = this.emote.total - this.emote.t < 0.25 ? 4 : 0; }
    if (em === 'sleepy') eye = 'half';
    if (em === 'think') eye = 'up';
    if (em === 'shiver') jitter = Math.floor(this.t * 16) % 2;
    if (em === 'wave') { pose = 'wave'; frame = Math.floor(this.t * 6) % 2; }
    if (this.env.cold && this.pose === 'stand' && this.t % 23 < 0.7) jitter = Math.floor(this.t * 16) % 2;
    if (pose === 'reach') frame = Math.floor(this.t * 5) % 2;
    if (this.held) { pose = 'walk'; frame = Math.floor(this.t * 5) % 4; eye = 'wide'; jitter = Math.round(Math.sin(this.t * 7)); }
    if (this.fall) { pose = 'wave'; frame = Math.floor(this.t * 12) % 2; eye = 'wide'; }
    if (this.blink > 0 && eye !== 'happy') eye = 'closed';
    const img = this.art(this.dir, pose, eye, frame, { umbrella: this.wantsUmbrella(), snow: this.env.snowing && this.env.snowCover > 0.2 });
    const x = Math.round(p.x * 2) - FOOT_X + jitter, y = Math.round(p.y * 2) - FOOT_Y - Math.round(hop) - (this.seatLift || 0) * 2;
    ctx.save();
    if (this.fall) ctx.globalAlpha = Math.max(0, Math.min(1, 1 - (this.fall.t - 0.6) / 0.8));
    if (this.appear) {
      // taking shape from the feet upwards, flickering until whole
      const k = Math.max(0, Math.min(1, (this.appear.t - 0.35) / 1.2));
      const top = Math.round(y + img.height - (img.height - 8) * k);
      ctx.beginPath(); ctx.rect(x, top, img.width, y + img.height - top + 2); ctx.clip();
      ctx.globalAlpha = k >= 1 ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(this.appear.t * 22));
    }
    const fx = Math.round(p.x * 2) + jitter, fy = Math.round(p.y * 2) - (this.seatLift || 0) * 2;
    drawCarried(ctx, this, fx, fy, this.t, true);
    ctx.drawImage(img, x, y);
    drawCarried(ctx, this, fx, fy, this.t, false);
    ctx.restore();
  }

  /** The light he gathers himself out of, drawn over the night shading. */
  drawMagic(p) {
    if (!this.appear) return;
    const q = this.pos, t = this.appear.t;
    const fade = Math.max(0, 1 - Math.max(0, t - 1.3) / 0.5);
    for (let i = 0; i < 26; i++) {
      const turn = i * 2.4 + t * 4, k = Math.min(1, t / 1.2 + (i % 5) * 0.04);
      const r = 26 * (1 - k) + 5 + (i % 3) * 2;
      const rise = ((t * 22 + i * 5) % 26);
      p(i % 3 ? `rgba(190,210,255,${0.85 * fade})` : `rgba(255,236,190,${0.95 * fade})`, q.x + Math.cos(turn) * r, q.y - rise + Math.sin(turn) * r * 0.35);
    }
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * 6.283, r = 6 + t * 9;
      p(`rgba(190,210,255,${Math.max(0, 0.8 - t * 0.55)})`, q.x + Math.cos(a) * r, q.y + Math.sin(a) * r * 0.45);
    }
  }

  /** Little marks above his head, drawn in art pixels. */
  drawEmote(p) {
    const q = this.pos, em = this.emote?.name;
    const x = q.x + 9, y = q.y - 24;
    if (em === 'surprised') { p('#e9e3d2', x, y - 6, 2, 5); p('#e9e3d2', x, y, 2, 2); }
    if (em === 'think') for (let i = 0; i <= Math.floor(this.t * 3) % 3; i++) p('#e9e3d2', x + i * 3, y - i, 2, 2);
    if (em === 'sleepy') { const d = (this.t * 4) % 8; p('#c9d0e4', x + d * 0.4, y - d, 4, 1); p('#c9d0e4', x + 1 + d * 0.4, y + 1 - d, 2, 1); p('#c9d0e4', x + d * 0.4, y + 3 - d, 4, 1); }
  }
}
