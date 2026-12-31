// Each personality moves in the same positions with real Stockfish; prints how their choices differ.
// Usage: node test/personality-report.mjs <path to stockfish-19-lite-single.js from the npm "stockfish" package>
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import { Chess } from '../public/vendor/chess.js';
import { Engine } from '../public/js/engine.js';
import { candidates } from '../public/js/choose.js';
import { PERSONALITIES, pickMove, features } from '../public/js/personalities.js';
import { winPct } from '../public/js/analysis.js';

const script = process.argv[2];
globalThis.Worker = class {
  constructor() {
    this.p = spawn(process.execPath, [script]);
    readline.createInterface({ input: this.p.stdout }).on('line', (data) => this.onmessage?.({ data }));
  }
  postMessage(m) { this.p.stdin.write(`${m}\n`); }
  terminate() { this.p.kill(); }
};

let seed = 7;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const engine = new Engine();
const positions = [];
const lasts = [];
for (let g = 0; positions.length < 24; g++) {
  const c = new Chess();
  const stop = 12 + (g % 9) * 3;
  for (let i = 0; i < stop && !c.isGameOver(); i++) {
    const top = (await engine.search(c.fen(), { depth: 6, movetime: 200, multipv: 4 })).lines;
    const ok = top.filter((l) => winPct(top[0].cp) - winPct(l.cp) < 8);
    const u = ok[Math.floor(random() * ok.length)].uci;
    c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  }
  if (!c.isGameOver()) { positions.push(c.fen()); lasts.push(c.history({ verbose: true }).at(-1)); }
}
const truths = [];
for (const fen of positions) truths.push(await engine.search(fen, { depth: 11, movetime: 1500, multipv: 8 }));

const rows = [];
for (const [id, p] of Object.entries(PERSONALITIES)) {
  const t = { grabs: 0, pawn: 0, queen: 0, develop: 0, mirror: 0, same: 0, loss: 0, check: 0, capture: 0, sacrifice: 0, safety: 0, rim: 0, forward: 0 };
  for (let i = 0; i < positions.length; i++) {
    const player = { personality: id, strength: p.strength };
    const ranked = await candidates(engine, new Chess(positions[i]), player, truths[i], { depth: 11, movetime: 1000, plyCount: 20, lastMove: lasts[i] });
    const pick = pickMove(ranked, id, p.strength, null, random);
    const last = lasts[i];
    const f = features(pick.move, pick.rank, last);
    for (const k of ['pawn', 'queen', 'develop', 'mirror']) t[k] += f[k] > 0;
    t.grabs += f.grab > 0;
    const ref = await engine.search(positions[i], { depth: 11, movetime: 800, searchmoves: [pick.uci] });
    t.same += pick.uci === truths[i].lines[0].uci;
    t.loss += Math.max(0, winPct(truths[i].lines[0].cp) - winPct(ref.lines[0].cp));
    for (const k of ['check', 'capture', 'safety', 'rim']) t[k] += f[k] > 0;
    t.sacrifice += f.sacrifice > 0;
    t.forward += f.advance;
  }
  const n = positions.length;
  rows.push({ personality: id, 'engine top %': Math.round((100 * t.same) / n), 'avg win% given up': +(t.loss / n).toFixed(1),
    checks: t.check, captures: t.capture, sacrifices: t.sacrifice, grabs: t.grabs, pawn: t.pawn, queen: t.queen, develop: t.develop, mirror: t.mirror, 'near own king': t.safety, 'edge moves': t.rim, forward: t.forward });
}
console.table(rows);
engine.worker.terminate();
