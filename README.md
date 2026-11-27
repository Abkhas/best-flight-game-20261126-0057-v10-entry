# EMBERLINE 10 — Ridge Fire Run

A Three.js wildfire air-tanker game: fly a twin-prop tanker over Emberline
Valley, scoop water off Bluebird Lake, drop it on three fires, and evacuate
six people from Pine Hollow — while a wind shift, a damaged engine, and a
burning clock force a split-load call on every sortie.

## How to fly

- **Arrows / A D** — bank and turn. **W / S** — throttle.
- **SPACE** — drop water (3,000 L). **E** — scoop on the lake (hold 60 ft, 80–140 kt).
- **1 / 2** — the split-load decision: drop the last load, or fly the evacuees home.

## The sortie (flown record)

Sortie 2 of 3, graded campaign: scoop Bluebird Lake twice, drop Town Edge and
Ridge Line, land Pine Hollow and board 6 evacuees, then climb out on 012° with
the decision live — drop the last 3,000 L on Pine Hollow, or fly the 6 home.
Mid-sortie the wind shifts 240°/18 kt → 295°/26 kt; the Ridge Line run scorches
the right engine to 74% (thrust down 14%) and heat to 82%. The Ridge Cabins
burn in 04:12 from the freeze. Every number on the screenshots is the flown
record's number — one record, four shots.

## Shots

- `01-cover` — chase view, banking over Town Edge, full flown HUD.
- `02-cockpit` — cockpit view on the scoop run, speeds card + scoop window.
- `03-board` — campaign board: flight recorder, logbook, medals, refit pick.
- `04-title` — title screen with the systems tagline and save slots.

## Run it

`node serve.ts` → http://localhost:8080. `?shot=01-cover` stages a shot.
`node capture.mjs` (in dev scratch) flies the record headless and takes the
four screenshots + contact sheet. `MAKEFUN_OUTPUT_DIR=out node main.ts`
writes the hand-in dossier.
