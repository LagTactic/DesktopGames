# Little World

**A tiny person and a very old wizard live on a floating island in a window on your computer.**

Talk to them, play chess, give them a dog, or just leave them to wander. Their minds are an AI model
running on your own PC through [Ollama](https://ollama.com), so there are no accounts, API keys or
subscriptions.

## What you can do

- **Talk** to the one in the grey hoodie, or to the wizard, who only speaks like a medieval wizard.
  They remember you between visits.
- **Play** chess or tic-tac-toe on the island.
- **Give them things:** a fishing rod, food, a pocket game, a dog or a cat.
- **Pick them up** and put them somewhere else. Drop one off the edge and he reappears on the grass.
- **Share your sky.** The island can match your local weather.

## Quick start (Windows)

You need about 8 GB of free disk space for the model. A graphics card with 12 GB of memory is a good fit.

1. Open PowerShell and install [Node.js](https://nodejs.org) (20 or newer) and [Ollama](https://ollama.com):

   ```
   winget install -e --id OpenJS.NodeJS.LTS
   winget install -e --id Ollama.Ollama
   ```

2. **Close PowerShell and open it again,** then download the model:

   ```
   ollama pull gemma4:12b
   ```

3. Double-click `check.bat` to test that everything is ready.
4. Double-click `start.bat` to play. Keep the terminal window open, because closing it puts them to sleep.

**Mac:** open `start.command`. **Linux:** run `sh start.sh`. On either, `npm run check` tests the setup.

## Controls

Press **H** in the game to see these.

| Input | Action |
|---|---|
| Enter / Esc | Talk to the hooded one / close |
| Click the wizard | Talk to him |
| Drag either one | Pick him up |
| Double-click the ground | Call the hooded one over |
| Click a board | Invite him to play |
| G, then 1–5 | Give them something |
| Click / right-click a pet | Pet it / send it away |
| Drag the ground, WASD, arrows | Look around |
| Wheel, + and − | Zoom |
| F / 0 | Find him / see the whole island |
| L / M | What was said / sound |
| Q | Say goodbye and close |

**Things to say:** "come over here", "follow me", "go sit by the tree", "let's play chess",
"can I be black?", "my name is…"

**Commands** (type these where you talk):

| Command | Action |
|---|---|
| `/city Portland, Oregon` | Use the weather from another place |
| `/weather` | Ask about your location again |
| `/setup` | Check Ollama and the model |
| `/forget` | Clear what they remember |

## Something wrong?

The game checks its own setup and shows you what to fix. Type `/setup` to see that again.

| Problem | Try this |
|---|---|
| `ollama` is not recognised | Open a new PowerShell window |
| Ollama is not running | Open it from the Start menu |
| Ollama is too old | `winget upgrade -e --id Ollama.Ollama`, then reopen it |
| The model is missing | Press **download it for me** in the game |
| The first reply is slow | Normal: the model is still loading |
| Every reply is slow | Run `ollama ps`. It should say `100% GPU`. If not, close other games |
| Not enough memory | Set `contextTokens` to `4096`, or use a smaller model (below) |
| The port is in use | Change `server.port` in `config.json` |

## Settings

Edit `config.json`, which is created the first time you start. Most changes apply without
restarting; a new port needs a restart.

| Setting | What it does |
|---|---|
| `character.name` | Gives him a name |
| `character.talkativeness` | `quiet`, `normal` or `chatty` |
| `character.maxUnpromptedPerHour` | Limits how often he speaks first |
| `character.carrySeconds` | How long you can hold him, and how long he then stays put |
| `games.chessDifficulty` | `gentle`, `normal` or `sharp` |
| `weather.units` | `auto`, `celsius` or `fahrenheit` |
| `weather.location` | For example `{ "latitude": 34.05, "longitude": -118.24, "name": "Los Angeles" }` |
| `memory.rememberBetweenVisits` | `false` makes them forget everything when you close |

<details>
<summary><b>Model settings</b></summary>

| Setting | What it does |
|---|---|
| `ollama.model` | Which model is used |
| `ollama.contextTokens` | How much conversation it can hold. More uses more graphics memory |
| `ollama.temperature` | Higher is more varied, lower is steadier |
| `ollama.keepAlive` | How long the model stays loaded after the last reply. Try `2m` if you play other games |
| `ollama.autoStart` | Starts Ollama for you if it isn't running |
| `ollama.baseUrl` | Ollama's address. Only this computer is allowed |

To change model, download it with `ollama pull`, then set `ollama.model`:

| Model | Download | Good for |
|---|---|---|
| `gemma4:12b` | About 8 GB | The default |
| `gemma4:12b-it-qat` | 7.2 GB | Less graphics memory |
| `gemma4:e4b-it-qat` | 6.1 GB | Smaller PCs, with plainer talk |

</details>

## Privacy

What you say and what they remember **stays on your PC**. The game goes online only for weather, from
[Open-Meteo](https://open-meteo.com), which gets your location rounded to about 1 km or the city you
type. Downloading the model also needs the internet. After that, everything except weather works offline.

## For developers

```
server/            prompt.js (their personalities), ollama.js, weather.js, config.js
public/js/         the island, characters, items, sound and interface
public/js/games/   chess and tic-tac-toe
test/              run with: npm test
```

- **Change who they are:** both personalities are plain text in `server/prompt.js`.
- **How they act:** the model can only pick from a fixed list of actions, such as walk, sit, wave or
  play chess. The server ignores anything else, and nothing the model writes is run as code.
- **Preview a sky:** `http://localhost:4317/?at=23:00&sky=snow&temp=-2`. The sky can be `clear`,
  `cloudy`, `rain`, `storm`, `snow` or `fog`.
