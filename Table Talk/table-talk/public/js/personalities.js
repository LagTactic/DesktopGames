// Personalities: how each character chooses among Stockfish's candidates, and how it talks.
// Move choice is pure and only ever returns a move from the engine's (legal) candidate list.
import { Chess } from '../vendor/chess.js';
import { winPct, sacrificeOf, temptingCaptures, VALUE, moveFromUci } from './analysis.js';
import { parse, captures } from './see.js';

// give       = winning chance (win% points) the character is willing to hand over for its style
// discipline = how much it minds handing it over
// w          = how strongly each trait of a move attracts (or repels) it
export const PERSONALITIES = {
  brilliant: {
    name: 'Brilliant', title: 'The self-declared genius', color: '#1f9e8c', strength: 8,
    blurb: 'Hunts for sacrifices and combinations, and will tell you all about them.',
    give: 10, discipline: 1.0, noise: 1.6,
    w: { brilliant: 45, sacrifice: 9, check: 2, unexpected: 2.5 },
    openings: 'e4 d4 Bc4 Nf3 Nc3 f4 c5 f5 Bc5',
    voice: 'A vain, theatrical show-off who calls himself a genius. Grand words, "naturally", "behold", smug laughs like "Heh." Gets loudly thrilled by his own tactics and sulks with excuses when outplayed.',
  },
  tricky: {
    name: 'Tricky', title: 'The trap setter', color: '#7b62d9', strength: 7,
    blurb: 'Lays traps, pins and forks, and loves it when you take the bait.',
    give: 12, discipline: 0.8, noise: 2.2,
    w: { trap: 14, sacrifice: 4, fork: 7, pin: 5, unexpected: 3 },
    openings: 'e4 c4 b4 c3 Bc4 Nc3 Nd5 Nd4 Nf6 Bb4 d5',
    voice: 'A sly, soft-spoken hustler. Teasing questions ("Oh? You sure?"), winks, bait and fishing metaphors, pretends to be innocent. Never raises the voice.',
  },
  aggressive: {
    name: 'Aggressive', title: 'The attacker', color: '#c4533f', strength: 7,
    blurb: 'Throws everything at your king and hates waiting.',
    give: 15, discipline: 0.55, noise: 2.0,
    w: { attack: 4, check: 7, sacrifice: 5, capture: 3, storm: 5, advance: 2, retreat: -5, trade: -2 },
    openings: 'e4 f4 e5 c5 d5 f5 Bc4 Ng5 Qh5 g4 g5 h4 h5',
    voice: 'A loud, impatient brawler. Short punchy sentences, sometimes ONE WORD IN CAPS. Mocks hiding and defending, loves charging the king.',
  },
  defensive: {
    name: 'Defensive', title: 'The fortress', color: '#4a78a8', strength: 7,
    blurb: 'King safety first. Unimpressed by your fireworks.',
    give: 6, discipline: 1.2, noise: 0.9,
    w: { safety: 6, castle: 14, trade: 5, retreat: 2, sacrifice: -14, kingWalk: -9, storm: -6, advance: -1 },
    openings: 'd4 c6 e6 Nf3 g3 e3 d3 Be2 O-O c3 h3 d5 g6 Bg7',
    voice: 'A dry, unflappable pessimist with deadpan sarcasm and understatement. Talks about walls, insurance and paperwork. Finds reckless attacks tiresome.',
  },
  chaotic: {
    name: 'Chaotic', title: 'The wildcard', color: '#c98a2b', strength: 6,
    blurb: 'Unpredictable moves, unpredictable mouth.',
    give: 24, discipline: 0.2, noise: 6,
    w: { unexpected: 7, rim: 6, kingWalk: 6, sacrifice: 4, check: 2, storm: 3, castle: -6 },
    openings: 'b3 g4 b4 f4 h4 a4 Nh3 Na3 f5 g5 b5 a5 h5 Nh6 Na6',
    voice: 'A cheerful agent of chaos. Non sequiturs, food and weather comparisons, sudden mood swings, talks to the pieces. Treats mistakes as art.',
  },
  grandmaster: {
    name: 'Grandmaster', title: 'The professor', color: '#6d6a60', strength: 10,
    blurb: 'Plays the best move and explains why yours was not.',
    give: 1.5, discipline: 3, noise: 0.15,
    w: {},
    openings: 'e4 d4 Nf3 c4 c5 e5 Nf6 d5 O-O',
    voice: 'A calm, confident, precise master. Speaks of structure, initiative and tempo. Politely condescending, never exclaims.',
  },
  sacrificial: {
    name: 'Sacrificial', title: 'The romantic', color: '#a8456b', strength: 7,
    blurb: 'Material is for giving away. Complications are the point.',
    give: 18, discipline: 0.45, noise: 2.5,
    w: { sacrifice: 24, attack: 2, check: 2, complex: 4, trade: -1 },
    openings: 'e4 f4 d4 c3 b4 e5 d5 f5 b5 Bc4',
    voice: 'A romantic, old-fashioned gambler who speaks of pieces as heroes making noble sacrifices. Poetic, passionate, a little tragic, scorns bean-counting.',
  },
  rookie: {
    name: 'Rookie', title: 'The eager beginner', color: '#5a8f4a', strength: 3,
    blurb: 'Checks everything, grabs things, brings the queen out early. A friendly first opponent.',
    give: 15, discipline: 0.35, noise: 4,
    w: { check: 7, capture: 4, queen: 5, unexpected: 2 },
    openings: 'e4 e5 Qh5 Qf3 Bc4 a3 h3',
    voice: 'A cheerful total beginner who just learned how the horse moves. Excited, unsure, calls the knight horsey, asks if things are allowed, is proud of obvious checks.',
  },
  goblin: {
    name: 'Goblin', title: 'The material hoarder', color: '#6f8a2f', strength: 7,
    blurb: 'Takes anything that is not nailed down, then refuses to give it back.',
    give: 9, discipline: 0.8, noise: 1.6,
    w: { grab: 8, capture: 5, sacrifice: -16 },
    openings: 'e4 d4 e5 d5 Nf3 Nc6',
    voice: 'A greedy little goblin hoarder. Says mine, counts its shinies, hisses at anyone who takes one, hates giving anything away.',
  },
  trader: {
    name: 'Trader', title: 'The simplifier', color: '#3f8f8a', strength: 7,
    blurb: 'Swaps pieces at every chance and drags you into a quiet endgame.',
    give: 10, discipline: 0.75, noise: 1.4,
    w: { trade: 14, capture: 3, complex: -5, safety: 1 },
    openings: 'e4 d4 c3 exd5 cxd5 d5 c6',
    voice: 'A smooth market stall dealer who talks of deals, swaps, bargains, receipts and closing the sale. Calm and cheerful.',
  },
  stormer: {
    name: 'Stormer', title: 'The pawn avalanche', color: '#b06a2c', strength: 6,
    blurb: 'Pushes pawns until something breaks. Sometimes it is their own position.',
    give: 14, discipline: 0.6, noise: 2.0,
    w: { pawn: 6, storm: 9, advance: 3, retreat: -3, develop: -2 },
    openings: 'e4 d4 f4 c4 g4 h4 e5 d5 f5 g5 h5',
    voice: 'A booming avalanche enthusiast. Talks about marching infantry, snow, rockslides, forward and little soldiers.',
  },
  diva: {
    name: 'Diva', title: 'The queen lover', color: '#a05bb0', strength: 6,
    blurb: 'Her queen does everything. The other pieces are backup.',
    give: 13, discipline: 0.65, noise: 1.8,
    w: { queen: 10, check: 4, attack: 1 },
    openings: 'e4 e5 d4 d5 Qh5 Qf3 Qf6 Qd2',
    voice: 'A glamorous, dramatic diva. Everything is about her queen, the spotlight, the audience and darling. Offended when her queen is bothered.',
  },
  mimic: {
    name: 'Mimic', title: 'The copycat', color: '#7d7f8c', strength: 6,
    blurb: 'Mirrors your moves for as long as that stays sensible.',
    give: 12, discipline: 0.7, noise: 1.0,
    w: { mirror: 22, trade: 2 },
    openings: 'e4 e5 d4 d5 c4 c5 Nf3 Nf6 Nc3 Nc6',
    voice: 'A playful mimic who repeats and twists what the opponent said, says same, snap and me too, and finds imitation hilarious.',
  },
  oldtimer: {
    name: 'Old-timer', title: 'By the book since 1970', color: '#8a6a4a', strength: 8,
    blurb: 'Develops, castles, stays off the rim and grumbles about the youth.',
    give: 7, discipline: 1.3, noise: 0.8,
    w: { develop: 7, castle: 16, safety: 2, rim: -7, unexpected: -3 },
    openings: 'e4 e5 Nf3 Nc6 Bc4 Bc5 Bb5 O-O d3 d6 c3',
    voice: 'A grumbling, warm old club player. Says back in my day and sonny, talks about tea, park benches and proper development.',
  },
  hippie: {
    name: 'Sunny', title: 'The Bongcloud believer', color: '#8c9a3a', strength: 5,
    blurb: 'Always walks the king out on move two, and is certain it is genius.',
    give: 12, discipline: 0.8, noise: 1.5,
    w: { unexpected: 3, safety: -1 },
    // Always the Bongcloud: a king's pawn, then the king steps up behind it.
    script: true,
    openings: 'e4 e5 Ke2 Ke7',
    voice: 'A mellow, dreamy hippie who says "far out", "man", "groovy" and "trust the journey". Completely certain that walking the king forward early is a work of genius nobody else is ready for.',
  },
  coachKind: {
    name: 'Coach Bea', title: 'The patient coach', color: '#3f8f6a', strength: 4, coach: true,
    blurb: 'Plays sensibly and gently, and cheers when you do well.',
    give: 12, discipline: 0.8, noise: 1.2,
    w: { develop: 5, castle: 10, safety: 2 },
    openings: 'e4 d4 Nf3 Nc3 Bc4 e5 d5 Nf6 Nc6 O-O',
    voice: 'A warm, patient chess coach playing a student. Encouraging, notices good ideas, gently points at dangers on the board.',
  },
  coachDrill: {
    name: 'Sergeant Rook', title: 'The drill sergeant', color: '#b0503c', strength: 8, coach: true,
    blurb: 'Punishes loose pieces and tells you about it.',
    give: 7, discipline: 1.3, noise: 0.8,
    w: { capture: 4, check: 3, attack: 2, advance: 1 },
    openings: 'e4 d4 Nf3 f4 e5 c5 d5',
    voice: 'A blunt drill sergeant of a chess coach. Short barked orders, calls the student recruit, strict but never insulting.',
  },
  coachProf: {
    name: 'Professor Vale', title: 'The theorist', color: '#4a6c9c', strength: 9, coach: true,
    blurb: 'Plays textbook chess and explains the idea behind it.',
    give: 5, discipline: 1.6, noise: 0.6,
    w: { develop: 6, castle: 12, safety: 2, rim: -6, unexpected: -2 },
    openings: 'd4 c4 Nf3 g3 Nf6 e6 c6 d5',
    voice: 'A precise, gently dry chess professor who names the principle behind a move, as if giving a lecture.',
  },
  coachPal: {
    name: 'Marmalade', title: 'The sleepy cat', color: '#b98a2c', strength: 5, coach: true,
    blurb: 'A ginger cat who would rather nap. Swaps pieces off and yawns at your attacks.',
    give: 11, discipline: 0.9, noise: 1.4,
    w: { trade: 10, safety: 3, retreat: 2, castle: 8, complex: -4 },
    openings: 'e4 d4 c3 b3 g3 c6 e6 b6',
    voice: 'A lazy, friendly ginger cat who coaches chess between naps. Talks about snacks, sunbeams and cushions, yawns, now and then says mrrp, simple everyday words.',
  },
};

// Tastes: shown in match setup and given to the model, so each one has something to care about.
const TASTES = {
  brilliant: ['his own reflection in a winning position', 'being called lucky'],
  tricky: ['watching someone grab the bait', 'opponents who stop to think'],
  aggressive: ['open lines at the enemy king', 'queen trades and waiting'],
  defensive: ['a castled king with three pawns in front', 'loud attacks and loose pieces'],
  chaotic: ['knights on the edge of the board', 'anything that was in a book'],
  grandmaster: ['a quiet positional squeeze', 'sloppy development'],
  sacrificial: ['a doomed, beautiful rook', 'counting material'],
  rookie: ['saying check', 'when the horse moves in a way they forgot'],
  goblin: ['free pawns and shiny things', 'giving anything back'],
  trader: ['a fair swap that is not quite fair', 'pieces that stay on the shelf'],
  stormer: ['a pawn reaching the fifth rank', 'retreating'],
  diva: ['her queen taking centre stage', 'anyone attacking her queen'],
  mimic: ['copying a move exactly', 'being copied'],
  oldtimer: ['castling early and a cup of tea', 'queens out before breakfast'],
  hippie: ['a king who gets fresh air','people who keep their king locked indoors'],
  coachKind: ['seeing a student spot a threat', 'anyone calling themselves stupid'],
  coachDrill: ['discipline and defended pieces', 'moves made without looking'],
  coachProf: ['a knight on a perfect outpost', 'guessing instead of calculating'],
  coachPal: ['naps, snacks and easy endgames', 'long calculations and being woken up'],
};
for (const [id, [likes, hates]] of Object.entries(TASTES)) Object.assign(PERSONALITIES[id], { likes, hates });

const dist = (a, b) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(a[1] - b[1]));
const mirrored = (square) => square[0] + (9 - Number(square[1]));
const kingSquare = (chess, color) => chess.board().flat().find((p) => p?.type === 'k' && p.color === color).square;

/** Observable traits of a candidate move. */
export function features(move, rank, lastMove = null) {
  const after = new Chess(move.after);
  const them = move.color === 'w' ? 'b' : 'w';
  const enemyKing = kingSquare(after, them);
  const ownKing = kingSquare(after, move.color);
  const forward = (Number(move.to[1]) - Number(move.from[1])) * (move.color === 'w' ? 1 : -1);
  const sac = sacrificeOf(move);

  // Which valuable enemy pieces does the moved piece now attack?
  const flipped = move.after.split(' ');
  flipped[1] = move.color;
  flipped[3] = '-';
  let targets = [];
  try {
    targets = new Chess(flipped.join(' ')).moves({ square: move.to, verbose: true })
      .filter((m) => m.captured && (VALUE[m.captured] > VALUE[move.piece] || VALUE[m.captured] >= 3));
  } catch { /* the move gave check, so the turn cannot be flipped */ }

  // A crude pin test: a slider with a more valuable enemy piece directly behind its target.
  let pin = 0;
  if ('brq'.includes(move.piece)) {
    for (const t of targets) {
      const df = Math.sign(t.to.charCodeAt(0) - move.to.charCodeAt(0));
      const dr = Math.sign(t.to[1] - move.to[1]);
      let f = t.to.charCodeAt(0) + df;
      let r = Number(t.to[1]) + dr;
      while (f >= 97 && f <= 104 && r >= 1 && r <= 8) {
        const behind = after.get(String.fromCharCode(f) + r);
        if (behind) {
          if (behind.color === them && VALUE[behind.type] > VALUE[t.captured]) pin = 1;
          break;
        }
        f += df; r += dr;
      }
    }
  }

  return {
    sacrifice: sac ? Math.min(2, sac.amount / 3) : 0,
    check: after.isCheck() ? 1 : 0,
    capture: move.captured ? 1 : 0,
    trade: move.captured && VALUE[move.captured] === VALUE[move.piece] ? 1 : 0,
    attack: move.piece === 'k' || move.piece === 'p' && dist(move.to, enemyKing) > 3 ? 0
      : Math.max(0, 4 - dist(move.to, enemyKing)) * 0.6 + (dist(move.to, enemyKing) < dist(move.from, enemyKing) ? 0.6 : 0),
    advance: forward > 0 ? 1 : 0,
    retreat: forward < 0 ? 1 : 0,
    safety: /k|q/.test(move.flags) ? 2 : (move.piece !== 'k' && dist(move.to, ownKing) <= 2 ? 1 : 0),
    kingWalk: move.piece === 'k' && !/k|q/.test(move.flags) ? 1 : 0,
    rim: 'ah'.includes(move.to[0]) ? 1 : 0,
    grab: move.captured ? VALUE[move.captured] / 3 : 0,
    pawn: move.piece === 'p' ? 1 : 0,
    queen: move.piece === 'q' ? 1 : 0,
    develop: 'nb'.includes(move.piece) && move.from[1] === (move.color === 'w' ? '1' : '8') ? 1 : 0,
    mirror: lastMove && lastMove.piece === move.piece && mirrored(lastMove.from) === move.from && mirrored(lastMove.to) === move.to ? 1 : 0,
    castle: /k|q/.test(move.flags) ? 1 : 0,
    // A pawn marching at the enemy king.
    storm: move.piece === 'p' && forward > 0 && Math.abs(move.to.charCodeAt(0) - enemyKing.charCodeAt(0)) <= 1 ? 1 : 0,
    fork: targets.length >= 2 ? 1 : 0,
    pin,
    trap: temptingCaptures(move.after).length ? 1 : 0,
    unexpected: Math.min(1.5, rank / 3),
    complex: Math.min(1.5, (captures(parse(move.after), 'w').length + captures(parse(move.after), 'b').length) / 4),
  };
}

const inBook = (id, move, plyCount) => plyCount < 10 && PERSONALITIES[id].openings.split(' ').includes(move.san.replace(/[+#]/g, ''));
const appeal = (id, traits) => Object.entries(PERSONALITIES[id].w)
  .reduce((sum, [trait, weight]) => sum + (trait === 'brilliant' ? (traits.sacrifice ? weight / 3 : 0) : weight * (traits[trait] || 0)), 0);

/**
 * Legal moves this character would love that Stockfish's short list left out.
 * They get their own search before being considered, so style never means unchecked.
 */
export function styleProbes(chess, id, analysis, plyCount, limit = 6, lastMove = null) {
  const listed = new Set(analysis.lines.map((l) => l.uci));
  return chess.moves({ verbose: true })
    .filter((m) => !listed.has(m.lan) && (!m.promotion || m.promotion === 'q'))
    .map((m) => ({ uci: m.lan, score: appeal(id, features(m, 0, lastMove)) + (inBook(id, m, plyCount) ? 12 : 0) }))
    .filter((m) => m.score > 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((m) => m.uci);
}

/** Winning chance a character of this strength may give up for style. */
export const tolerance = (id, strength) => PERSONALITIES[id].give * Math.max(0.2, 1 + (7 - strength) * 0.12);

/**
 * Score the candidates through a personality.
 * @param analysis  analysis used for choosing
 * @param truth     deeper analysis used as a safety net (may be the same object)
 * @param strength  1-10
 * @returns sorted candidates: {uci, move, win, loss, utility, traits}
 */
export function rankCandidates(fen, analysis, truth, id, strength, plyCount = 99, lastMove = null) {
  const p = PERSONALITIES[id];
  const allowed = tolerance(id, strength);
  const top = Math.max(...analysis.lines.map((l) => winPct(l.cp)));
  const trueTop = truth.lines[0] ? winPct(truth.lines[0].cp) : top;

  const list = analysis.lines.map((line) => {
    const move = moveFromUci(fen, line.uci);
    if (!move) return null;
    const deep = truth.lines.find((l) => l.uci === line.uci);
    return {
      uci: line.uci, move, line,
      win: winPct(line.cp),
      loss: top - winPct(line.cp),
      // Strong players also check the deeper search, weak ones may miss what it sees.
      trueLoss: deep ? trueTop - winPct(deep.cp) : top - winPct(line.cp),
    };
  }).filter(Boolean).sort((a, b) => a.loss - b.loss);
  list.forEach((c, rank) => { c.rank = rank; });

  let pool = list.filter((c) => c.loss <= allowed && (strength < 6 || c.trueLoss <= allowed * 1.3));
  // Never walk into a forced mate when something else exists (beginner settings excepted).
  if (strength >= 3) {
    const safe = pool.filter((c) => !(c.line.mate < 0));
    if (safe.length) pool = safe;
  }
  // Take a forced mate unless the player is very weak.
  const mates = list.filter((c) => c.line.mate > 0);
  if (mates.length && strength >= 5) pool = [mates.sort((a, b) => a.line.mate - b.line.mate)[0]];
  if (!pool.length) pool = [list[0]];

  for (const c of pool) {
    c.traits = features(c.move, c.rank, lastMove);
    let bonus = inBook(id, c.move, plyCount) ? 8 : 0;
    for (const [trait, weight] of Object.entries(p.w)) {
      if (trait === 'brilliant') {
        if (c.traits.sacrifice && c.loss <= 2 && c.win >= 45) bonus += weight;
      } else bonus += weight * (c.traits[trait] || 0);
    }
    c.utility = bonus - c.loss * p.discipline * (strength / 7);
  }
  return pool.sort((a, b) => b.utility - a.utility);
}

/** Weighted random pick. `preference` is the move the language model liked, if any. */
export function pickMove(candidates, id, strength, preference = null, random = Math.random) {
  const temperature = PERSONALITIES[id].noise * Math.max(0.5, 1 + (7 - strength) * 0.2) + 0.05;
  const scores = candidates.map((c) => c.utility + (c.uci === preference ? 4 : 0));
  const max = Math.max(...scores);
  const weights = scores.map((s) => Math.exp((s - max) / temperature));
  let roll = random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return candidates[i];
  }
  return candidates[0];
}

/** Depth of the search a player of this strength "sees" with. */
export const selectionDepth = (strength, full) =>
  strength >= 8 ? full : Math.max(3, Math.min(full, strength + 3));
