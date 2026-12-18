# Emberfall Duels

A complete, original card-dueling game that plays offline in a desktop
browser from its own static files. Spend mana, summon creatures from four
suits — ▲ Ember burns, ● Tide heals and draws, ◆ Thorn guards, ■ Storm
strikes swift — and break the rival hero Ser Vex from 30 ♥ to zero before
he does the same to you. His intent banner tells you what he is planning;
counter it with Guards, trades and well-timed burn spells.

## Play it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve the `game/` folder with any static file server. No network, no
build step, no external assets: every card, sound and animation is drawn
or synthesised by the game's own code.

Controls: click cards and targets with the mouse, or use the keyboard —
`1`–`7` pick a card, `Enter` starts, `Space` ends the turn, `Esc`
cancels a selection, `M` mutes.

Showcase positions (used for the entry screenshots) live at
`index.html#shot-battle`, `index.html#shot-win` and `index.html#shot-lose`.

## Layout

- `game/index.html` + `game/styles.css` — the table and screens
- `game/src/cards.js` — the card pool and the four suits
- `game/src/engine.js` — pure duel rules (no DOM), shared by game, AI and tests
- `game/src/ai.js` — Ser Vex's readable, trade-hunting brain
- `game/src/render.js` — DOM rendering of heroes, boards and hand
- `game/src/audio.js` — WebAudio synth sound effects, no audio files
- `game/src/main.js` — input, turn flow, title/win/lose screens
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with `vendor/makefun-game.ts`
- `test/engine.test.mjs` — headless engine tests and 40 simulated duels

## Test it

```sh
node test/engine.test.mjs
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Entered for make.fun's "Make the best card game" bounty
(`best-card-game-20261218-0000`), $100 in USDC. MIT licensed.
