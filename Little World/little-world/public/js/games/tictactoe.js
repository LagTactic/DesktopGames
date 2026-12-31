// Tic-tac-toe rules and a beatable opponent.
export const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

export function winner(b) {
  for (const l of LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { mark: b[l[0]], line: l };
  return b.every(Boolean) ? { mark: null, line: null } : null;
}

function minimax(b, me, turn) {
  const w = winner(b);
  if (w) return w.mark === null ? 0 : w.mark === me ? 1 : -1;
  const scores = [];
  for (let i = 0; i < 9; i++) {
    if (b[i]) continue;
    b[i] = turn;
    scores.push(minimax(b, me, turn === 'X' ? 'O' : 'X'));
    b[i] = '';
  }
  return turn === me ? Math.max(...scores) : Math.min(...scores);
}

export function chooseSquare(board, me, difficulty = 'gentle', random = Math.random) {
  const b = board.slice(), other = me === 'X' ? 'O' : 'X';
  const empty = b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  if (!empty.length) return -1;
  const completes = (mark) => empty.find((i) => { b[i] = mark; const w = winner(b); b[i] = ''; return w?.mark === mark; });
  const slip = { gentle: 0.45, normal: 0.18, sharp: 0 }[difficulty] ?? 0.45;
  const win = completes(me);
  if (win !== undefined) return win;
  const block = completes(other);
  if (block !== undefined && random() > slip * 0.4) return block;
  if (random() < slip) return empty[Math.floor(random() * empty.length)];
  let best = -2, pool = [];
  for (const i of empty) {
    b[i] = me;
    const s = minimax(b, me, other);
    b[i] = '';
    if (s > best) { best = s; pool = [i]; } else if (s === best) pool.push(i);
  }
  return pool[Math.floor(random() * pool.length)];
}
