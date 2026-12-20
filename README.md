# Tidewater Mail — Seaplane Runs over Gullmarsh

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/nyaa-desu/makefun-flight-game-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/nyaa-desu/makefun-flight-game-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**A complete golden-hour floatplane game in the browser: 4 missions (8-ring harbour run, 5 island mail drops, graded lighthouse landing, free flight), a hand-drawn archipelago of 15 islands with 66 cottages, 340 trees, sailing boats, 40 buoys, 4 windmills and 1 striped lighthouse, stall/gust/fuel/hull flight model, lit instrument panel with ALT/SPD/HDG/V-S gauges, compass tape and minimap, chase + cockpit cameras, and fully synthesised engine/wind/chime audio — no libraries, no assets, no network.**

Wren Halloway flies *Little Gull*, a red-and-cream floatplane, carrying the
letters, parcels and gossip of the Gullmarsh islands. Splash down anywhere
calm, take off again, thread the harbour rings at sunset, parachute mail
onto island pads, and grease her onto the buoy lane off Kittiwake Light.

## Missions

1. **Harbour Ring Run** — thread all 8 named harbour rings in order
   (Harbour Mouth → Tern Bar → Kittiwake Light → Gullmarsh Head →
   Saltmarsh Holm → Seal Skerry → Windmill Isle → Mudlark Bank) against
   the clock; the next ring pulses gold with a light beacon.
2. **Island Mail Drops** — drop parachute crates (Space) onto 5 island
   pads; crates drift with the wind, so lead the pad. Closer = more points.
3. **Lighthouse Landing** — land on the dredged, buoy-lined water lane off
   Kittiwake Light and taxi to a stop; graded 0–100 on sink rate, touchdown
   speed, alignment and centreline.
4. **Free Flight** — no clock, no cargo. Gullmarsh at golden hour is yours.

## Flying her

- **Arrow keys / A, D** — pitch and roll (stick back = nose up)
- **W / S** (or Shift / Ctrl) — throttle up / down
- **Mouse move** — steer; **mouse wheel** — throttle; **click / Space** — drop mail
- **C** — chase / cockpit camera · **P** — pause · **R** — restart · **M** — mute
- **1–4 + Enter** on the mission board to choose and fly

The model has teeth: below ~47 kt the wing mushes and then stalls (nose
drops, airframe buffets), gusts shove her sideways, fuel burns, hard
splashdowns bend the hull, and floats on dry land are never graceful.
Gentle water arrivals are landings — full throttle and back-stick and she
is up and away again. The panel shows airspeed, altitude, attitude,
heading, vertical speed, throttle, fuel, hull, wind and a Gullmarsh
minimap with your objective; a guidance arrow and compass tape keep the
next ring, pad or lane in reach.

## The world

Everything is drawn from data by a hand-written pseudo-3D canvas renderer:
a projected heightfield of 15 named islands (Harbour Isle, Kittiwake Rock,
Saltmarsh Holm, Windmill Isle, Gullmarsh Head…), tidal channels and
sandbars, a harbour town with lit windows and a church spire, pine and
birch woods, sailing smacks and moored hulls, red/green channel buoys,
turning windmills, wheeling gulls, drifting golden-hour clouds, and the
rotating beam of Kittiwake Light. Sound is synthesised live with WebAudio:
radial-engine putter, wind over the wings, splashes, thuds and post-office
chimes. There are no image or audio files and no external requests.

## Run it

Play in a desktop browser from the static files:

```sh
node serve.ts          # then open http://localhost:8080
```

or open `game/index.html` through any static file server. Headless
self-test: open `game/index.html?autotest` — it flies the real simulation
with scripted inputs (climb, turn, stall, ring capture, mail drop, graded
landing, splashdown, water take-off) and reports PASS/FAIL in the page.
Deterministic screenshot poses: `?shot=cover|rings|mail|landing|title`.

Hand in the dossier (Node 22, standard library only):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored `vendor/makefun-game.ts`.

## Layout

- `game/index.html` — the page; `game/src/` — `config.js` (archipelago and
  mission data), `world.js` (seeded cottages/trees/boats/buoys),
  `sim.js` (flight model and mission logic), `render.js` (pseudo-3D
  renderer and the floatplane), `hud.js` (instrument panel, mission
  board), `input.js` (keyboard + mouse), `main.js` (game loop, screenshot
  poses, autotest), `audio.js` (synthesised sound)
- `main.ts` — dossier builder · `serve.ts` — local static server
- `screenshots/` — four real renders of the game (cover, ring run, mail
  drop, landing approach), listed in `shots.json`

MIT licensed. An original game: its own idea, art, sounds and names.
