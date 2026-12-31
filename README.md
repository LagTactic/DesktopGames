# Desktop Games

Small games for your computer, with characters that think and talk using AI running on your own PC.
No accounts, no API keys, no subscriptions.

There are two games so far, with more on the way.

## The games

### [Table Talk](table-talk/)

**Two AI characters play chess and argue about it.** Watch them go at it, or play one yourself. There
are 15 opponents with their own style, 4 coaches who review your games, and puzzles.

### [Little World](little-world/)

**A tiny person and a very old wizard live on a floating island.** Talk to them, play chess or
tic-tac-toe, give them a dog, or pick them up and move them around. The sky can match your local weather.

## Quick start

Both games use the same setup, so you only do this once.

1. Install [Node.js](https://nodejs.org) (20 or newer) and [Ollama](https://ollama.com), which runs the AI.
2. Download the AI model, about 8 GB:

   ```
   ollama pull gemma4:12b
   ```

3. Download this repository: press **Code → Download ZIP**, then unzip it.
4. Open a game's folder and start it:

   | System | Table Talk | Little World |
   |---|---|---|
   | Windows | Double-click `start.bat` | Double-click `start.bat` |
   | Mac | Run `sh start.sh` | Open `start.command` |
   | Linux | Run `sh start.sh` | Run `sh start.sh` |

The game opens by itself. Keep the terminal window open while you play.

> **Table Talk:** Black uses a different model by default. Under **New match**, set both voices to
> `gemma4:12b`.

A graphics card with 12 GB of memory is a good fit for this model. Little World's README lists smaller ones.

Each game's own README has its controls, settings and fixes for common problems:
[Table Talk](table-talk/README.md) · [Little World](little-world/README.md)

## Privacy

The AI runs on your computer, so your conversations stay there. Little World goes online for weather,
using your approximate location or a city you type.

## What's in this repository

```
table-talk/      AI chess with trash talk
little-world/    a tiny island with two people living on it
```

Each game has its own folder and runs on its own, so you can keep just the one you want. New games
will be added the same way.

## Licences

Table Talk includes Stockfish.js (GPL-3.0), chess.js (BSD-2-Clause) and the VT323 font (SIL Open Font
License). See [its README](table-talk/README.md) for details.
