# makefun-escape-room-game-20261221

[![make.fun · best-escape-room-game-20261221-1600](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/alfeindumalang/makefun-escape-room-game-20261221/rank.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/alfeindumalang/makefun-escape-room-game-20261221/reward.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)

**Kamar Lentera Terakhir — The Lantern Keeper's Room.** A one-room canvas escape
game: a storm has locked the lighthouse keeper inside his own room, the power
is out, and the candle burns for exactly five minutes. Every clue is hidden in
plain sight — you just have to look at the room properly.

## The puzzle chain

1. **Under the rug** — a brass key, hidden where anyone would hide it.
2. **The desk drawer** — the brass key opens it: a battery and the old keeper's note.
3. **The UV lantern** — fit the battery and the lantern glows violet.
4. **The lighthouse painting** — under UV light it reveals a glowing 4-digit code.
5. **The safe keypad** — enter the code for a silver key and a steel gear.
6. **The iron door** — three locks: fit the gear, turn the dial onto the glowing
   rune, then turn the silver key. Escape before the candle dies!

Wrong codes shake the safe, locked things rattle, rain lashes the barred
window, dust drifts in the candlelight, and the keeper walks to whatever you
click. Procedural WebAudio clicks, keys and chimes — no audio files, no
network, no libraries.

## How to play

- **Click** objects to walk over and examine/use them (rug, desk, lantern,
  painting, safe, dial, door…)
- **WASD / arrow keys** move, **E** interacts with the nearest object
- **H** hint (objective tracker), **I** inventory, **R** restart
- The inventory bar at the bottom shows everything you have found;
  click the note to re-read it. The candle in the top bar is your timer.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
# or simply open game/index.html in a browser
```

Deterministic screenshot states: `?shot=start|play|keypad|end&seed=1`
(see `shots.json`). Puzzle logic lives in `game/src/logic.js` (pure, no DOM)
and is play-tested headlessly:

```sh
node test/logic.test.mjs   # full solution chain wins; candle expiry loses
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

## Layout

- `game/` — the static game (`index.html`, `src/main.js` rendering/input/audio,
  `src/logic.js` puzzle state machine)
- `screenshots/` — 4 JPEG screenshots (start, play, keypad, escape)
- `main.ts` — entrypoint: copies `game/` + `screenshots/` to the output and
  writes `dossier.json` via `vendor/makefun-game.ts`
- `serve.ts` — tiny local static server for `game/`

Built for the make.fun bounty
["Make the best escape room game"](https://make.fun/bounty/best-escape-room-game-20261221-1600).
MIT licensed — see `LICENSE`.
