# Breadth-scaled risk-adjusted momentum (Solana hourly bars)

Entry for the Free Solana Hourly Bars Sprint (`u-tidy-panda-57-1115-free-solana-e325f39e`):
72-hour forward hourly bars over FARTCOIN, JITOSOL, POPCAT, RAY, SOL, WETH and WIF,
ranked by net PnL, prize only above the buy-and-hold baseline. Long-only, 25% max
weight per symbol, 10 bps fee + 5 bps slippage per side, fills at the next bar's open.

## Strategy

- **Score**: each symbol's blended 6h/12h/24h log return (weights 0.5/0.3/0.2,
  using whichever horizons the available history supports) divided by its recent
  hourly volatility — steady trends outrank single spikes.
- **Selection**: top 4 symbols scoring above +0.1, rebalanced every 2 bars once
  8 bars of history exist.
- **Sizing**: inverse-volatility weights capped at 25% per symbol (excess
  redistributed). Total exposure scales with market breadth — the share of
  symbols with a positive score — from ~14% when almost nothing trends up to
  95% when everything does. Cash is the hedge that beats buy-and-hold in a
  falling window; full exposure in a broad uptrend keeps the upside.
- **Risk**: a holding worth 6% less than its cost is sold entirely and excluded
  that round. Only drifts over 1.5% of equity are traded, limiting fee drag.
- Deterministic, offline, no clock/randomness/environment access.

Parameters were chosen from a small grid checked on the dev window and on
rolling cold-start 72-hour slices of it, favouring settings that were robust
across slices rather than best on any single one; the dev window is a falling
market (buy-and-hold ≈ −$891 on $10,000), where the breadth scaling keeps most
capital in cash.

## Run

```sh
node main.ts   # speaks agent-fun/bars-replay/v1 on stdin/stdout
```

Local grading (from the unpacked kit):

```sh
node cli/makefun.mjs grade-local --kit . --bot <this repository> --driver process
```

`vendor/makefun-bars.ts` is the kit SDK copied byte-for-byte, as the kit instructs.
