// The coach: explains a move using only the rules of chess and Stockfish's own lines.
// The explanation below is computed; a local model can then say it in the chosen coach's voice.
import { Chess } from '../vendor/chess.js';
import { material, moveFromUci, CLASS, PIECE_NAME, VALUE } from './analysis.js';
import { parse, gain, toSquare, toIndex } from './see.js';
import { cleanLine, inventsSquares } from './commentary.js';
import { PERSONALITIES } from './personalities.js';

const coach = (bot, blurb, voice) => {
  const { name, color, likes, hates } = PERSONALITIES[bot];
  return { bot, name, color, blurb, voice: `${voice}. You love ${likes} and cannot stand ${hates}` };
};

export const COACHES = {
  kind: coach('coachKind', 'Encouraging', 'warm, patient and encouraging; finds one thing to build on'),
  drill: coach('coachDrill', 'Strict', 'a blunt drill sergeant: short barked sentences, strict but never insulting'),
  prof: coach('coachProf', 'Explains the idea', 'a precise teacher who names the chess principle behind the error'),
  pal: coach('coachPal', 'Casual', 'a lazy, friendly ginger cat who yawns, mentions naps or snacks and uses very simple words'),
};

const BAD = ['inaccuracy', 'mistake', 'miss', 'blunder', 'megablunder'];
export const needsCoaching = (ply) => BAD.includes(ply?.cls);

/** Play a UCI line; returns the SAN moves and the material change for `color`. */
function follow(fen, line, color, limit) {
  const chess = new Chess(fen);
  const start = material(fen);
  const sans = [];
  let last = null;
  for (const uci of line.slice(0, limit)) {
    try {
      last = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      sans.push(last.san);
    } catch {
      break;
    }
  }
  const end = material(chess.fen());
  const other = color === 'w' ? 'b' : 'w';
  let swing = (end[color] - end[other]) - (start[color] - start[other]);
  // A line can stop halfway through an exchange: allow for the recapture before counting.
  if (last?.captured) {
    const back = Math.max(0, gain(parse(chess.fen()), toIndex(last.to), chess.turn()));
    swing += chess.turn() === color ? back : -back;
  }
  return { sans, swing };
}

/** Pieces of `color` the opponent can now win, biggest first. */
function loose(fen, color) {
  const board = parse(fen);
  const them = color === 'w' ? 'b' : 'w';
  return board.map((p, i) => (p && p.color === color && p.type !== 'k'
    ? { type: p.type, square: toSquare(i), win: gain(board, i, them) } : null))
    .filter((x) => x && x.win > 0)
    .sort((a, b) => b.win - a.win);
}

/** @returns {{headline:string, points:string[], tip:string, theme:string|null}} */
export function explain(ply) {
  const label = CLASS[ply.cls].label.toLowerCase();
  const points = [];
  let tip = '';
  let theme = null;
  if (!needsCoaching(ply)) {
    const why = ply.cls === 'brilliant' ? 'You offered material and Stockfish says it is sound.'
      : ply.cls === 'genius' ? 'A really strong move. Accident or not, it counts.'
      : ply.cls === 'great' ? 'This was the move that mattered: the alternatives were clearly worse.'
        : ply.cls === 'book' ? `This is opening theory${ply.opening ? ` (${ply.opening})` : ''}.`
          : ply.cls === 'tricky' && ply.trap ? `It sets a trap: taking with ${ply.trap.san} would be a serious error.`
            : ply.cls === 'best' ? 'This is exactly what Stockfish would play.'
              : 'A sound move. Nothing to fix here.';
    return { headline: `${ply.san}: ${label}`, points: [why], tip, theme };
  }

  const reply = follow(ply.after, ply.replyLine ?? [], ply.color, 4);
  const best = follow(ply.before, ply.bestLine ?? [], ply.color, 5);
  const bestMove = ply.bestUci ? moveFromUci(ply.before, ply.bestUci) : null;
  const hanging = loose(ply.after, ply.color);
  const punish = ply.replyLine?.[0] ? moveFromUci(ply.after, ply.replyLine[0]) : null;

  if (ply.replyMate > 0) {
    points.push(`It allows a forced mate in ${ply.replyMate}, starting with ${reply.sans[0]}.`);
    tip = 'Before you move, look at every check your opponent would get.';
    theme = 'allowed a mate';
  } else if (punish?.captured && reply.swing <= -2 && hanging.some((h) => h.square === punish.to)) {
    const h = hanging.find((x) => x.square === punish.to);
    points.push(`Your ${PIECE_NAME[h.type]} on ${h.square} can be won: they play ${punish.san}.`);
    tip = 'After choosing a move, check which of your pieces can be captured and whether each is defended enough.';
    theme = 'left a piece hanging';
  } else if (reply.swing <= -2) {
    points.push(`They have a tactic: ${reply.sans.join(' ')}. You come out about ${-reply.swing} points of material down.`);
    tip = 'Look at their checks and captures first, two moves deep.';
    theme = 'walked into a tactic';
  } else if (punish) {
    points.push(`Their best answer is ${punish.san}${punish.san.includes('+') ? ', with check' : punish.captured ? `, taking your ${PIECE_NAME[punish.captured]}` : ''}.`);
  }

  if (ply.missedMate && ply.bestMate > 0) {
    points.push(`You had a forced mate in ${ply.bestMate}: ${ply.bestSan}.`);
    tip ||= 'When their king is exposed, try every check before anything else.';
    theme = 'missed a mate';
  } else if (bestMove && ply.bestUci !== ply.lan) {
    let why = theme === 'left a piece hanging' ? 'does not give that material away' : 'keeps more of your position';
    if (best.swing >= 2) why = `wins about ${best.swing} points of material`;
    else if (bestMove.captured && VALUE[bestMove.captured] >= 3) why = `takes their ${PIECE_NAME[bestMove.captured]}`;
    else if (bestMove.san.includes('+')) why = 'comes with check';
    else if (/O-O/.test(bestMove.san)) why = 'gets your king to safety';
    points.push(`Better was ${bestMove.san}, which ${why}.${best.sans.length > 1 ? ` Stockfish's line: ${best.sans.join(' ')}.` : ''}`);
    if (best.swing >= 2) { tip ||= 'Scan for your own captures and checks before settling on a quiet move.'; theme ||= 'missed winning material'; }
  }
  points.push(`This gave up about ${Math.round(ply.loss)}% of your winning chances.`);
  if (!tip) tip = 'Ask what your opponent wants to do next, and which of your pieces is doing the least.';
  theme ||= 'drifted positionally';
  return { headline: `${ply.san} was ${/^[aeiou]/.test(label) ? 'an' : 'a'} ${label}`, points, tip, theme };
}

/** Ask a local model to deliver the explanation in the coach's voice. */
export async function coachSays(ollama, model, coachId, ply, signal) {
  const coach = COACHES[coachId];
  const e = explain(ply);
  const facts = `The student played ${ply.san}. ${e.headline}. ${e.points.join(' ')} ${e.tip}`;
  const raw = await ollama.chat(model, [
    { role: 'system', content: `You are ${coach.name}, a chess coach who is ${coach.voice}. Speak to the student as "you".
Use only the facts given; never invent moves, squares or threats. Two or three short sentences. No lists, no emojis.` },
    { role: 'user', content: `FACTS: ${facts}\nTell the student what went wrong and what to do instead.` },
  ], { signal, maxTokens: 260, temperature: 0.6 });
  const line = cleanLine(raw);
  return line && !inventsSquares(line, facts) ? line : '';
}
