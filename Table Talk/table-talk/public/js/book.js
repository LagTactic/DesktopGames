// A compact opening book: mainstream theory lines. A move is "Book" while it stays on one of them.
import { Chess } from '../vendor/chess.js';

const LINES = `
Ruy Lopez: e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7
Ruy Lopez, Berlin Defence: e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8
Ruy Lopez, Exchange: e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4
Italian Game: e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6
Italian Game, Centre Attack: e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5
Evans Gambit: e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O
Two Knights Defence: e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6
Two Knights, Fried Liver: e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+
Scotch Game: e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4
Scotch Game: e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7
Four Knights Game: e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 d6 Bg5
Petrov Defence: e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6 O-O Be7 c4
Philidor Defence: e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3 Be7 Be2 O-O
King's Gambit Accepted: e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5 Nf6 d4 d6
King's Gambit Declined: e4 e5 f4 Bc5 Nf3 d6 Nc3 Nf6 Bc4 Nc6
Vienna Game: e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O
Vienna Game: e4 e5 Nc3 Nc6 Bc4 Nf6 d3 Na5
Bishop's Opening: e4 e5 Bc4 Nf6 d3 c6 Nf3 d5 Bb3
Center Game: e4 e5 d4 exd4 Qxd4 Nc6 Qe3 Nf6
Danish Gambit: e4 e5 d4 exd4 c3 dxc3 Bc4 cxb2 Bxb2 d5
Sicilian, Najdorf: e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7 O-O-O Nbd7
Sicilian, Najdorf, English Attack: e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O
Sicilian, Dragon: e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O
Sicilian, Classical: e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5 e6 Qd2 a6 O-O-O
Sicilian, Sveshnikov: e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5
Sicilian, Accelerated Dragon: e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6 Bc4 O-O
Sicilian, Taimanov: e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6 Bd3 Nf6
Sicilian, Kan: e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Bd3 Nf6 O-O Qc7
Sicilian, Rossolimo: e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7 Re1 e5 Bxc6 dxc6
Sicilian, Moscow: e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7 c4 Nc6 Nc3
Sicilian, Alapin: e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3 Bg4 Be2 e6
Sicilian, Closed: e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6 Be3 e6 Qd2
Sicilian, Smith-Morra: e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6 Bc4 e6
French, Winawer: e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4
French, Classical: e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7 f4
French, Tarrasch: e4 e6 d4 d5 Nd2 c5 exd5 exd5 Ngf3 Nc6 Bb5 Bd6
French, Advance: e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 c4
French, Exchange: e4 e6 d4 d5 exd5 exd5 Bd3 Nc6 c3 Bd6
Caro-Kann, Classical: e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3
Caro-Kann, Advance: e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3
Caro-Kann, Exchange: e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4
Caro-Kann, Panov: e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7
Scandinavian Defence: e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5
Scandinavian, Modern: e4 d5 exd5 Nf6 d4 Nxd5 Nf3 g6 Be2 Bg7
Pirc Defence: e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O Bd3 Na6
Modern Defence: e4 g6 d4 Bg7 Nc3 d6 Be3 a6 Qd2 b5
Alekhine Defence: e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6 O-O
Queen's Gambit Declined: d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6
Queen's Gambit Declined, Exchange: d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 e3 Be7 Bd3
Queen's Gambit Accepted: d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6
Slav Defence: d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O
Semi-Slav, Meran: d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5
Tarrasch Defence: d4 d5 c4 e6 Nc3 c5 cxd5 exd5 Nf3 Nc6 g3 Nf6 Bg2 Be7 O-O O-O
Albin Countergambit: d4 d5 c4 e5 dxe5 d4 Nf3 Nc6 g3
London System: d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3
London System: d4 Nf6 Nf3 e6 Bf4 c5 e3 b6
Colle System: d4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c3 Nc6 Nbd2 Bd6 O-O O-O
Trompowsky Attack: d4 Nf6 Bg5 Ne4 Bf4 c5 f3 Qa5+
King's Indian, Classical: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7
King's Indian, Saemisch: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5
Grunfeld Defence: d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Bc4 c5 Ne2
Nimzo-Indian: d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O
Nimzo-Indian, Classical: d4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 b6
Queen's Indian: d4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3 Bb4+ Bd2 Be7 Bg2
Bogo-Indian: d4 Nf6 c4 e6 Nf3 Bb4+ Bd2 Qe7 g3 Nc6
Catalan Opening: d4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2 a6
Benoni Defence: d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 Nf3 Bg7
Benko Gambit: d4 Nf6 c4 c5 d5 b5 cxb5 a6 bxa6 g6 Nc3 Bxa6
Budapest Gambit: d4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+
Dutch Defence: d4 f5 g3 Nf6 Bg2 e6 Nf3 Be7 O-O O-O c4 d6
English Opening: c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7
English, Symmetrical: c4 c5 Nf3 Nf6 Nc3 Nc6 g3 g6 Bg2 Bg7 O-O O-O
English, Anglo-Indian: c4 Nf6 Nc3 e6 e4 d5 e5 d4
Reti Opening: Nf3 d5 c4 e6 g3 Nf6 Bg2 Be7 O-O O-O b3
Reti Opening: Nf3 d5 g3 Nf6 Bg2 c6 O-O Bf5 d3
King's Indian Attack: Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6 e4
Bird Opening: f4 d5 Nf3 Nf6 e3 g6 Be2 Bg7 O-O
Larsen Opening: b3 e5 Bb2 Nc6 e3 d5 Bb5 Bd6
Queen's Pawn Game: d4 d5 Nf3 Nf6 c4
Queen's Pawn Game: d4 e6 c4 f5
`;

const key = (fen) => fen.split(' ').slice(0, 3).join(' ');
let table = null;

function build() {
  table = new Map();
  for (const line of LINES.trim().split('\n')) {
    const [name, moves] = line.split(': ');
    const chess = new Chess();
    for (const san of moves.split(' ')) {
      chess.move(san);
      // The first (shortest path) name wins, so shared early moves stay general.
      if (!table.has(key(chess.fen()))) table.set(key(chess.fen()), name);
    }
  }
}

/** Name of the opening if this position is in the book, otherwise null. */
export function bookName(fen) {
  if (!table) build();
  return table.get(key(fen)) || null;
}

export function bookMoves(chess) {
  if (!table) build();
  return chess.moves({ verbose: true }).filter((m) => table.has(key(m.after)));
}
