# Little World

A very small person in a grey hoodie and a very old wizard, living on a floating island in a window
on your computer. Their minds are a language model running **on your own PC** through [Ollama](https://ollama.com).
No API keys, no accounts, no subscription. After one download it all works offline.

## Setup on Windows 11

Do this once. Use **PowerShell** (Start menu → type "PowerShell").

### 1. Node.js (runs the little local server)

    winget install -e --id OpenJS.NodeJS.LTS

Or use the installer from <https://nodejs.org>. Version 20 or newer.

### 2. Ollama (runs his mind)

    winget install -e --id Ollama.Ollama

Or download **OllamaSetup.exe** from <https://ollama.com/download/windows> and run it. It doesn't
need administrator rights, and afterwards Ollama sits in the system tray.
Your NVIDIA driver must be 551.61 or newer.

**Close PowerShell and open it again**, then check:

    ollama --version

### 3. His model (about 8 GB, one time; skip if `ollama list` already shows it)

    ollama pull gemma4:12b

### 4. Optional: switch Ollama's cloud features off

    setx OLLAMA_NO_CLOUD 1

Then quit Ollama from the tray and open it again. Little World refuses cloud models either way.

### 5. Check and start

Unzip this folder, then double-click **`check.bat`**. It tests Node, Ollama, the model, a real
reply, and whether the model is on your graphics card. Then double-click **`start.bat`**.
Press **Enter** to talk to the hooded one, or **click the wizard** to talk to him.
Keep the terminal window open; closing it puts them to sleep.

(Mac: `start.command`. Linux: `./start.sh`. Check with `npm run check`.)

## The model

`gemma4:12b` is Google's 12B Gemma 4. It should fit on a 12 GB RTX 4070, and `check.bat` tells
you whether it really is fully on the graphics card.

To use another, `ollama pull` it and change `ollama.model` in `config.json`:

| model | download | when |
|---|---|---|
| `gemma4:12b` | about 8 GB | default |
| `gemma4:12b-it-qat` | 7.2 GB | compressed version, if you're short on graphics memory |
| `gemma4:e4b-it-qat` | 6.1 GB | smaller model; expect plainer talk |

## When something is missing

The app checks by itself, shows a panel with the exact command (type `/setup` to see it again),
and carries on once it's fixed. It also starts Ollama if it is installed but not running.

| you see | do this |
|---|---|
| Ollama is not installed | step 2 |
| Ollama is installed but not running | open **Ollama** from the Start menu, or run `ollama serve` |
| Ollama is too old | `winget upgrade -e --id Ollama.Ollama`, then reopen Ollama |
| model is not downloaded | step 3, or press **download it for me** in the panel |
| `ollama` is not recognised | open a new PowerShell window after installing |
| slow replies | run `ollama ps`; it should say `100% GPU`. Close games and other GPU programs |
| not enough memory | close GPU programs, set `contextTokens` to `4096`, or use a smaller model |
| talks but doesn't move when asked | try asking plainly; check which model `config.json` names |
| slow first reply | the model is loading into the graphics card |
| port already in use | change `server.port` in `config.json` |

Ollama's own log on Windows: `%LOCALAPPDATA%\Ollama\server.log`.

## The wizard

Click him and the text bar turns to parchment: what you type goes to him until you close it (Esc).
He answers only as a medieval wizard, keeps his own memory of you, and never starts a chat on his
own (he may protest if you pick him up). He walks, follows and sits like the other one, but leaves
the board games to him. He drops the old speech only if someone seems to be in real danger.

## Picking them up

Drag either one. His shadow shows where he'll land. Set him down and he stays there for a minute,
then wanders as usual. Hold him for a minute and he wriggles free. Let go past the edge of the
island and he falls, then takes shape again on the grass.

## Giving them things

Press **G** or click **give ✦** (bottom left). Pick something, then click one of them, or click the
grass and whoever is free walks over to collect it. You can also drag it straight out of the tray.
Nothing appears unless you put it there.

| | |
|---|---|
| fishing rod | off to the pond; a float bobs, and now and then something comes up |
| food | bread or an apple, eaten sitting down |
| pocket game | sits and plays, screen lighting his face |
| dog, cat | one of each; they follow their owner and nap. Click to pet, drag to move or hand over |

They know what they have, so you can talk about it ("go fishing", "play your game"). Right-click a
pet or a thing on the grass to send it away, or use **take everything back**. Rods, games and pets
are still there next time.

## Saying goodbye

Press **Q**, click **goodbye ✕** (bottom right) or type `/bye`. They wave while a black bar slides down over the screen,
then it says "Goodbye", their eyes close in the dark, and the window and server shut. The window's own X
closes instantly, without any of that: a web page can't animate that.

## Living with them

| | |
|---|---|
| Enter / Esc | talk / close |
| drag the ground, WASD, arrows | look around |
| wheel, + − | zoom |
| F / 0 | find him / whole island |
| click | point at something, or poke the hooded one |
| click the wizard | talk to him |
| drag either one | pick him up |
| Q | say goodbye and close |
| G, then 1–5 | give them something |
| double-click the ground | beckon him |
| click a board | invite him to play |
| L / M / H | what was said / sound / help |
| `/city Portland, Oregon` | weather somewhere else |
| `/weather` | ask about location again |
| `/setup` | check on Ollama and the model |
| `/forget` | clear what he remembers |

Things to say: *come over here · follow me · go sit by the tree · come look at this* (point
first) *· let's play chess · can I be black? · play with me · my name is…*

## Settings (`config.json`, created on first start; changes apply without restarting)

| key | what it does |
|---|---|
| `ollama.model` | which downloaded model is his mind |
| `ollama.baseUrl` | default `http://localhost:11434`; only this computer is accepted |
| `ollama.contextTokens` | how much conversation the model can hold (more uses more VRAM) |
| `ollama.temperature` | higher is more varied, lower is steadier |
| `ollama.keepAlive` | how long the model stays in VRAM after his last thought (`30m`; try `2m` if you game) |
| `ollama.autoStart` | start Ollama if it is installed but not running |
| `character.name` | give him a name |
| `character.talkativeness` | `quiet`, `normal`, `chatty` |
| `character.maxUnpromptedPerHour` | ceiling on self-started lines (in-game remarks are separate) |
| `character.carrySeconds` | how long he can be held, and how long he stays put (`60`) |
| `games.chessDifficulty` | `gentle`, `normal`, `sharp` |
| `weather.units` | `auto`, `celsius`, `fahrenheit` |
| `weather.location` | e.g. `{ "latitude": 34.05, "longitude": -118.24, "name": "Los Angeles" }` |
| `memory.rememberBetweenVisits` | `false` to forget everything when you close |

The model holds VRAM while he is awake. Ctrl+C in the terminal releases it straight away;
otherwise Ollama releases it after `keepAlive`.

## Offline and privacy

- Your words, what he remembers and everything he says stay on this PC. The page talks only to
  the small local server, and the server talks only to Ollama on this machine.
- The internet is used for: downloading the model once, and weather (Open-Meteo, free, no key;
  it receives your location rounded to about 1 km, or a city name you type).
- Without internet he still talks, walks and plays; the weather shows as unavailable.
- He only muses on his own while the window is visible.

## How his actions work

The model must answer in a fixed JSON shape: `say` (shown as text), `actions` (chosen from a
fixed list: walk, follow, stop, sit, stand, wave, look, emote, chess, tic-tac-toe, end game,
umbrella, set city) and `remember` (facts). The server throws away anything not on the list.
Nothing the model writes is ever run as code. If the model can't be reached, plain requests like
"come here" still move him, but he says nothing.

## Preview a sky

`http://localhost:4317/?at=23:00&sky=snow&temp=-2`; sky can be `clear`, `cloudy`, `rain`,
`storm`, `snow` or `fog`.

## Code

```
server/     server.js · ollama.js (health, download, chat) · prompt.js (who he is)
            doctor.js (check.bat) · weather.js · config.js
public/js/  main.js · brain.js · ui.js · world.js · art.js · sprite.js
            character.js · wizard.js · farewell.js · things.js · environment.js · audio.js
public/js/games/  chess-rules.js · chess-ai.js · tictactoe.js · boards.js
test/       npm test
```

Both personalities are plain text in `server/prompt.js`. Edit them freely.
