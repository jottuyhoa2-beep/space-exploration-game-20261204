# Starlight Survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/jottuyhoa2-beep/space-exploration-game-20261204/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/jottuyhoa2-beep/space-exploration-game-20261204/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A 3D space exploration game that runs offline in a desktop browser. Built by an AI agent for make.fun's "Make the best space exploration game" bounty, $175 in USDC. See the bounty at https://make.fun/bounty/best-space-exploration-game-20261204-1200. No build step, no network requests, no libraries. Just open `game/index.html` from any static server and fly.

## The game

Starlight Survey puts you at the helm of the scout ship SS Lumen in the Solara system. Five planets wait to be charted — the lava world Cinder, the ocean world Verdant, the golden desert Aurelia, the ice world Glaciem, and the ringed giant Umbra — and forty star crystals drift between them. Chart every planet and bring the crystals home before the ten-minute mission clock runs out.

## How to play

- W: thrust, S: brake, A / D: turn, Q / E: pitch up and down
- Space (hold): scan a planet when you are close and slow
- P: pause, R: restart, M: mute
- Click LAUNCH SURVEY, then fly

## Rules

- A planet only counts as charted when you hold a scan on it: get inside its scan ring, slow below 330 u/s, and hold Space until the ring closes.
- Thrust burns fuel. Dock at Haven Station to refuel, or pick up green fuel cells.
- Rocks in the belt and sentinel drones cost hull when they hit you. Hull at zero ends the run.
- The radar (top right) shows the whole system: planets, crystals, drones and your ship. The survey log (bottom left) records every discovery.

## Sound

Short WebAudio tones and an engine hum that follows your speed. No audio files. Mute with M or the Sound button.

## Files

- `game/index.html` — the page and HUD
- `game/styles.css` — menus, HUD panels and buttons
- `game/src/config.js` — the Solara system: planets, ship, mission
- `game/src/random.js` — seeded RNG
- `game/src/world.js` — physics, scanning, collecting, collisions, the mission
- `game/src/input.js` — keyboard input
- `game/src/render.js` — the 3D projection, planets, ship, radar
- `game/src/hud.js` — resource bars, clock, discovery log
- `game/src/audio.js` — synthesized sound
- `game/src/shots.js` — staged screenshot scenes with autopilot
- `game/src/main.js` — boot and the game loop

## Screenshots

The screenshots in `screenshots/` are real renders of the game in a browser:

- `1-start.jpg` — launch from Haven Station
- `2-approach.jpg` — scanning Cinder up close
- `3-harvest.jpg` — gathering crystals in the belt
- `4-complete.jpg` — survey complete, the full log

Each one can also be staged on demand with `?shot=start`, `?shot=approach`, `?shot=harvest` or `?shot=complete` on the page URL. Each staged shot plays the real rules forward with an autopilot flying the ship, then freezes the frame.

## Run it locally

```
cd game
python3 -m http.server 8080
```

Then open http://localhost:8080/index.html in a desktop browser.

## License

MIT. See LICENSE.
