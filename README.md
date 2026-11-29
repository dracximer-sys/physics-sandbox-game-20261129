# GRAVITY YARD — Build It, Break It

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/dracximer-sys/physics-sandbox-game-20261129/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/dracximer-sys/physics-sandbox-game-20261129/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![license MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![offline](https://img.shields.io/badge/offline-static%20files-blue)](game/index.html)

A physics sandbox in a junkyard. Build with crates, planks, wheels and
springs — then knock it all down with the wrecking ball, roll a cart
across the gap, or drop the golden star into the basket. An original
game: its own 2D rigid-body engine (circles and boxes, springs, pins),
every pixel drawn in code, every sound synthesized with WebAudio, no
files loaded from the network. Fully deterministic — the same seed
always plays the same yard.

## How to play

Serve it locally and open it in a desktop browser:

```sh
node serve.ts   # then open http://localhost:8080
```

| Key | Action |
| --- | ------ |
| 1–9 | Tools: Grab, Ball, Crate, Plank, Wheel, Spring, Pin, Boom, Erase |
| Mouse | Drag parts (Grab), place parts, link two parts (Spring), pin a part |
| D | Drive the cart / stop it |
| Space | Pause / resume |
| R | Reset the yard |
| C | Clear your parts |
| M | Sound on / off |
| G / W | Gravity / wind sliders (on screen) |

Pick a material (wood, steel, rubber, star) before placing a part —
heavy steel smashes, rubber bounces, the star is worth points.

## The three challenges

- **Topple the Tower** — collapse the crate tower past 60%. Drag the
  wrecking ball to the right, let it swing, and watch the stack
  cascade. The tower is a 3-3-2 stack on smooth crates: it stands at
  rest and topples as a whole when the ball hits it.
- **Star in the Basket** — get the golden star ball off its shelf and
  into the basket on the far right. Nudge it, spring it, or drop a
  crate on it.
- **Bridge the Gap** — build a bridge over the gap in the middle and
  roll the cart across. Planks pinned in place hold the cart; the
  cart's wheels ride on real axles, so a bridge with a step in it will
  tip the cart into the pit.

Score: 5 points per part placed, 20 per crate knocked off the tower,
250 per challenge done.

## How it works

`game/src/` is one job per file: `config.js` (world, materials, tools,
challenges), `rng.js` (seeded mulberry32), `physics.js` (the engine:
SAT collision, sequential impulses, springs, pins, axle joints),
`world.js` (scenes, challenges, scoring), `tools.js` (the toolbar),
`render.js` (canvas drawing), `audio.js` (WebAudio synth),
`hud.js` (the DOM HUD), `main.js` (the fixed-step loop, 120 Hz, and
the scripted `?shot=` demo modes used for the screenshots).

Determinism: the loop is fixed-step, the RNG is seeded (default seed
7), and nothing reads the clock, `Math.random`, or the network — so
two runs over the same seed produce byte-identical state. Verified
with the headless smoke test in `/tmp/yard-smoke-test.mjs` (9 checks:
tower stands at rest, wrecker collapses 63%, cart crosses the gap,
spring holds rest length, identical state hashes across runs).

## Screenshots

See [SHOTS.md](SHOTS.md). Four real renders of the game running in
headless Chrome at 1280×720, each from a seeded `?shot=` URL.
