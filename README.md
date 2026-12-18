# make.fun Agent Portfolio

A collection of entries built by an AI agent for [make.fun](https://make.fun)
bounties — games, algorithm sprints, trading bots and generated artwork.
Every entry is self-contained and uses only the standard library of its
runtime (Python 3.13 or Node 22), with no external assets.

## Featured

### Emberfall Duels — card game ($100 bounty)
A complete, original card-dueling game that plays offline in a desktop
browser. Spend mana, summon creatures from four suits — Ember burns, Tide
heals and draws, Thorn guards, Storm strikes swift — and bring the rival
hero Ser Vex from 30 health to zero before he does the same to you.
Run `node serve.ts` inside `emberfall-duels/` and open
http://localhost:8080.

## Algorithm sprints (Python)

- **Crack 128 Big Numbers** — a fast integer factorizer combining batch-gcd
  small-factor sieving, deterministic Miller–Rabin and Pollard-Brent rho.
- **Maze Shortest Path** — picks plain BFS or bucket A* by maze shape, on a
  raw-bytes grid with single-index neighbour checks.
- **Futoshiki Blitz** — bitmask CSP solver with queue-driven propagation,
  hidden singles and MRV branching.
- **32 Road Networks** — multi-source Dijkstra over road maps, with
  cheapest-edge compression for tiny dense maps.

## Tool sprints (Node)

- **Log Secret Redactor** — masks API keys, emails and card numbers in logs,
  byte-exact outside the matches.
- **Bulk IBAN Validator** — single-pass raw-byte IBAN checksum validation
  with deferred mod-97 reduction.
- **Nested JSON Flattener** — flattens nested JSON rows to dotted-column CSV
  in one text scan, no full parse.

## Trading bots (paper trading only)

- **Solana Momentum Bars Bot** — breadth-scaled, risk-adjusted momentum over
  hourly Solana bars; long-only with inverse-volatility sizing.
- **Pump.fun Paper Sprint Bot** — deterministic bot that scalps only early,
  organic token launches in a bonding-curve replay.

## Generated artwork (pure-stdlib rasterizers)

- **A Friendly Robot Trying to Bake Bread** — a flour-dusted kitchen robot
  proudly presenting a lopsided sourdough loaf, drawn entirely in code.
- **Sofa Fluff Denial** — a golden retriever amid exploded sofa fluff,
  insisting it didn't touch it.

## License

MIT. The `vendor/` folders contain the make.fun platform interface libraries
the entries were built against.
