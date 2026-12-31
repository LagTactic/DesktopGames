# Table Talk

**Two AI characters play chess and argue about it.**

Stockfish 19 finds the moves, each character's personality picks among them, and AI models running
on your own computer do the trash talk. Watch two of them go at it, or sit down and play one yourself.

No accounts, no API keys, no `npm install`.

## Features

- **15 opponents with their own style.** Tricky sets traps, Goblin hoards material, and Sunny walks
  the king out on move two every single game.
- **4 coaches.** They go through your finished games, explain what went wrong, and can be played
  against too. One of them is a sleepy cat.
- **Unscripted talk.** Characters react to what actually happened on the board.
- **Move ratings,** from Brilliant and Accidental Genius down to Blunder and Mega Blunder.
- **Puzzles.** 50 practice positions, a three-minute Rush, and a set built from your own mistakes.
- **Your look.** 8 board themes, 8 piece sets and custom colours.
- **Match history** with replay, review and PGN export.

## Quick start

You need [Node.js](https://nodejs.org) 20 or newer, and [Ollama](https://ollama.com) for the talking.

1. Download a model:

   ```
   ollama pull gemma4:12b
   ```

2. Start the game:

   | System | Do this |
   |---|---|
   | Windows | Double-click `start.bat` |
   | Mac or Linux | Run `sh start.sh` |

3. It opens at <http://localhost:4178>. Choose **New match**, and set each AI's **Voice** to a model
   you have installed.

> **Black's default voice is `bonsai-2:27b`, which standard Ollama may not run.** If it doesn't work
> for you, set that side to `gemma4:12b` as well. Using one model for both sides also saves memory.

Without Ollama you can still play full matches. The characters just stay silent.

## Controls

| Input | Action |
|---|---|
| Drag or click a piece | Move |
| Left / Right | Step through the moves |
| Up / Down | Jump to the start / latest move |
| Space | Pause a live match |

## Something wrong?

| Problem | Try this |
|---|---|
| The characters don't talk | Open **Settings → Ollama → Test connection** and check the model is installed |
| Remarks arrive late | Use the same model for both sides, so Ollama isn't swapping between two |
| Matches are slow | Turn off **Let them finish talking before the next move** |
| Reviews seem shallow | Raise Stockfish's depth and thinking time, or press **Analyse again, deeper** in a review |
| Port 4178 is busy | Table Talk may already be running. Otherwise set the `PORT` environment variable |
| Ollama is on another port | Enter its address under **Settings → Ollama** |

## How it works

1. **Stockfish** suggests up to 8 good moves, plus a few this character especially likes.
2. **The personality** scores them for things like sacrifices, traps and safety. Its style and
   strength decide how much it will give up for a move it loves.
3. **The model** may choose among the close ones, but only from that list of legal moves.
4. **The talk** is checked before you see it. Lines that repeat, or mention squares that aren't in
   the facts, are thrown away.

Ratings are based on how much a move lowers your winning chances. Chess.com's formulas are private,
so ratings and accuracy won't match theirs exactly.

Settings and your last 60 games are stored in your browser. Clearing its site data deletes them.

## For developers

The app is plain JavaScript with no build step.

```
server.js     local web server, and the link to Ollama
public/js/    personalities.js   the characters: style, openings and voice
              commentary.js      what they say
              choose.js          how they pick a move
              engine.js          Stockfish
              analysis.js        move ratings
              coach.js           game review
              game.js            match control
public/vendor/                   Stockfish and chess.js
test/                            tests
```

Run the tests with `node --test test/*.test.js`.

To change a character, edit its entry in `public/js/personalities.js`.

## Credits and licences

- [Stockfish.js](https://github.com/nmrugg/stockfish.js): GPL-3.0 ([licence](public/vendor/STOCKFISH-GPL-3.0.txt))
- chess.js: BSD-2-Clause ([licence](public/vendor/CHESSJS-LICENSE.txt))
- VT323 font: SIL Open Font License
