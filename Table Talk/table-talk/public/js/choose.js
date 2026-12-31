// Gathers the candidates one character considers in a position.
import { rankCandidates, styleProbes, selectionDepth, PERSONALITIES } from './personalities.js';
import { sacrificeOf, winPct } from './analysis.js';

/** A sacrifice Stockfish would rate brilliant, for the characters who live for one. */
async function hunt(engine, chess, player, truth, { depth, movetime, plyCount, lastMove }) {
  const taste = PERSONALITIES[player.personality].w;
  if (!(taste.brilliant || taste.sacrifice >= 8) || player.strength < 5 || plyCount < 8 || !truth.lines.length) return null;
  const offers = chess.moves({ verbose: true })
    .filter((m) => !m.promotion && !m.san.includes('#') && sacrificeOf(m)).map((m) => m.lan);
  if (!offers.length) return null;
  const unseen = offers.filter((uci) => !truth.lines.some((l) => l.uci === uci)).slice(0, 10);
  const extra = unseen.length
    ? (await engine.search(chess.fen(), { depth, movetime, multipv: unseen.length, searchmoves: unseen })).lines : [];
  const lines = [...truth.lines, ...extra];
  const best = winPct(truth.lines[0].cp);
  // Same bar as the rating itself: near best, not bad afterwards, not already winning without it.
  const hit = lines.filter((l) => offers.includes(l.uci) && best - winPct(l.cp) <= 2 && winPct(l.cp) >= 45
    && winPct(lines.find((o) => o.uci !== l.uci)?.cp ?? -100000) < 90).sort((a, b) => b.cp - a.cp)[0];
  if (!hit) return null;
  return rankCandidates(chess.fen(), { ...truth, lines: [hit] }, truth, player.personality, player.strength, plyCount, lastMove);
}


/** The next move of a character's fixed opening, or null once it is played (or impossible right now). */
export function scripted(chess, id, plyCount) {
  if (!PERSONALITIES[id].script || plyCount >= 16) return null;
  const rank = chess.turn() === 'w' ? ['1', '2', '3'] : ['8', '7', '6'];
  const king = chess.get(`e${rank[0]}`);
  // The walk happens once. A king that has ever moved has lost its castling rights, even if it went home.
  const rights = chess.fen().split(' ')[2];
  if (king?.type !== 'k' || !(chess.turn() === 'w' ? /[KQ]/ : /[kq]/).test(rights)) return null;
  const legal = chess.moves({ verbose: true });
  const pawnHome = chess.get(`e${rank[1]}`)?.type === 'p';
  const wanted = pawnHome
    ? [`e${rank[1]}e${chess.turn() === 'w' ? 4 : 5}`, `e${rank[1]}e${rank[2]}`]
    : [`e${rank[0]}e${rank[1]}`];
  return wanted.find((uci) => legal.some((m) => m.lan === uci)) ?? null;
}

/** After its one walk, a scripted king stays put unless it has to move. */
export function settleKing(chess, id, ranked) {
  if (!PERSONALITIES[id].script || chess.isCheck()) return ranked;
  const others = ranked.filter((c) => c.move.piece !== 'k');
  return others.length ? others : ranked;
}

export async function candidates(engine, chess, player, truth, { depth, movetime, plyCount, lastMove }) {
  const fen = chess.fen();
  const must = scripted(chess, player.personality, plyCount);
  if (must) {
    const line = truth.lines.find((l) => l.uci === must)
      ?? (await engine.search(fen, { depth, movetime, searchmoves: [must] })).lines[0];
    return rankCandidates(fen, { ...truth, lines: [line] }, truth, player.personality, player.strength, plyCount, lastMove);
  }
  const found = await hunt(engine, chess, player, truth, { depth, movetime, plyCount, lastMove });
  if (found) return found;
  const own = selectionDepth(player.strength, depth);
  const seen = own >= depth ? truth : await engine.search(fen, { depth: own, movetime, multipv: 8 });
  const base = seen.lines.length ? seen : truth;
  const probes = styleProbes(chess, player.personality, base, plyCount, 6, lastMove);
  if (PERSONALITIES[player.personality].script && !chess.isCheck()) {
    const quiet = base.lines.filter((l) => l.uci.slice(0, 2) !== chess.board().flat().find((p) => p?.type === 'k' && p.color === chess.turn()).square);
    if (quiet.length) base.lines.splice(0, base.lines.length, ...quiet);
  }
  if (!probes.length) return settleKing(chess, player.personality, rankCandidates(fen, base, truth, player.personality, player.strength, plyCount, lastMove));
  const extra = await engine.search(fen, {
    depth: own, movetime: Math.max(250, movetime / 2), multipv: probes.length, searchmoves: probes,
  });
  const merged = { ...base, lines: [...base.lines, ...extra.lines] };
  return settleKing(chess, player.personality, rankCandidates(fen, merged, truth, player.personality, player.strength, plyCount, lastMove));
}
