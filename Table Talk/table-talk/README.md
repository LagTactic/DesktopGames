# Table Talk

Two AI characters play chess and argue about it. Stockfish 19 does the chess, chess.js enforces the
rules, and your local Ollama models do the talking.

## Run it

1. Install [Node.js](https://nodejs.org) 20 or newer, and [Ollama](https://ollama.com).
2. Check your models with `ollama list`. The defaults are `gemma4:12b` and `bonsai-2:27b`.
3. Double-click `start.bat` (Windows), or run `node server.js --open`.
4. The app opens at http://localhost:4178. No `npm install` is needed.

### About Bonsai
Bonsai 2's ternary weight files are not supported by stock Ollama; they need a compatible runtime
(such as the xOllama fork or PrismML's llama.cpp fork). If `bonsai-2:27b` does not already run for
you, choose another installed model in match setup. An Ollama-compatible server on another local
port can be entered under Settings, Ollama.

## How it works
- **Moves.** Stockfish lists up to 8 candidates, plus it checks moves this character especially likes
  and its favourite openings. The personality scores them (sacrifice, attack, safety, traps,
  surprise) inside a tolerance set by its character and strength. The model may then express a
  preference among the close ones. It can only answer with a move from that legal list.
- **Ratings.** Based on the drop in winning chances: Best, Excellent (≤2 points), Good (≤5),
  Inaccuracy (≤10), Mistake (≤20), Blunder (>20). Brilliant is a sound sacrifice; Great is the only
  good move; Miss is a wasted opponent error; Tricky is a sound move where a tempting capture is a
  serious mistake; Book comes from a built-in opening list.
  Chess.com's own formulas are private, so labels and accuracy will not match theirs exactly.
- **Talk.** Each side keeps its own history and is told what actually happened. Lines that repeat,
  or name squares not in the facts, are thrown away. There are no canned lines.

## Puzzles
Practice (50 positions checked by Stockfish), a three-minute Rush with three misses allowed, and
"My mistakes", built from the games you lost moves in.

Two extra labels: "Mega blunder" (a catastrophic one) and "Accidental genius" (a great move from a weak
bot, or right after a slip).

## Coach
The coaches (including Marmalade, a sleepy cat) can also be picked as opponents in match setup.
Open a game in review (History, or "Review game" when a match ends). Pick one of four coaches. For each
inaccuracy or worse you get what went wrong, the better move with Stockfish's line, and a habit to
practise. Those facts are computed from the engine; your local model only rewords them in the coach's voice.
Games saved before this version need "Analyse again, deeper" for the full explanation.

## Tips
- Two large models may not fit in memory together. Ollama then swaps them and remarks arrive late.
  Raise "Longest wait for a model to choose a move", or give both sides the same model.
- For stronger or more accurate analysis, raise depth and thinking time, or use
  "Analyse again, deeper" in a game review.
- With "Let them finish talking" on, a move waits until the remarks have typed out. Slow models make
  slow matches; switch it off in match setup for faster play.
- Settings and history are stored in your browser.

## Keys
Left/right: step through moves. Up/down: start/latest. Space: pause.

## Files
`public/js/`: `engine.js` (Stockfish), `analysis.js` and `see.js` (ratings), `personalities.js` (15 bots and 4 playable coaches), `faces.js`, `coach.js`,
`commentary.js` (Ollama), `game.js` (match control), `board.js` (animation), `match-view.js`, `main.js`.
Tests: `node --test test/logic.test.js`.

## Licences
Stockfish.js is GPL-3.0 (see `public/vendor/STOCKFISH-GPL-3.0.txt`; source:
https://github.com/nmrugg/stockfish.js). chess.js is BSD-2-Clause. The VT323 font is
under the SIL Open Font License.
