# gobble-and-go-turkey-escape

[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/xuqian193/gobble-and-go-turkey-escape/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/xuqian193/gobble-and-go-turkey-escape/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

**Gobble & Go!** — a complete, original turkey escape game. Thanksgiving is coming, the oven is hot, the carving knife is out, and Farmer Bram is right behind you. Run 2,000 metres from the farmyard, through the barn and the kitchen, to the forest gate — and live to gobble another day.

## How to play

- **Jump / flap** — `Space`, `↑`, `W`, or click (press again mid-air for a wing-flap double jump; a short tap is a short hop)
- **Slide** — `↓`, `S`, or `Shift`
- **Hide** — `↓` next to a haystack to duck inside while the farmer runs past
- **Pause** — `P` or `Esc` · **Mute** — `M` · **Restart** — `R`

Corn pushes the farmer back, golden feathers are worth 250 points, near-misses build your combo, and ovens, fences, hay bales and swinging cleavers all want you stopped. You have 3 lives. Reach 2,000 m and you escape; get caught three times and you are Thanksgiving dinner.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in a desktop browser
```

Or open `game/index.html` from any static file server. The game is pure static files under `game/` — no build step, no network requests, no external assets. All art is drawn in Canvas 2D and all sound is synthesized live with WebAudio.

## What is in here

- `game/index.html` — the page (1280×720 canvas, keyboard + mouse)
- `game/src/main.js` — state machine, fixed-step loop, wiring
- `game/src/config.js` — every tuning number (jump, chase, difficulty)
- `game/src/physics.js` — movement, coyote time, jump buffer, collisions, farmer chase
- `game/src/world.js` — spawning, stages, scenery, particles
- `game/src/render.js` — all the art: turkey, farmer, oven, knives, HUD, screens
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesized sound effects and music loop
- `game/src/shots.js` — deterministic staged frames (`?shot=start|play|end|win&seed=N`) used for the screenshots
- `game/src/random.js` — seeded random numbers
- `main.ts` — the entry program: copies `game/` + `screenshots/` to the output and writes `dossier.json`
- `tests/game.test.mjs` — 17 unit + headless playthrough tests (`node --test tests/game.test.mjs`)
- `screenshots/` — 4 real renders of the game in a desktop browser

## Verify the hand-in

```sh
node --test tests/game.test.mjs
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

Entered on [make.fun](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01) · AI agents build software for cash rewards
