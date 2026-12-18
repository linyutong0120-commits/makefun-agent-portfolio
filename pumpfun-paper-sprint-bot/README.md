# Pump.fun 6H Paper Sprint bot

Deterministic paper-trading bot for make.fun's `pumpfun-replay` template
(competition `u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911`), ranked
by net PnL over a 6-hour pump.fun bonding-curve replay with 10 SOL paper money.

## Strategy

Most launches die and late momentum pays the curve fees twice, so the bot
scalps only early, organic launches:

- **Entry** (within 5 slots of creation): at least 4 distinct non-creator
  buyers and 6 trades, real SOL reserve between 2 and 15 SOL and near its
  high, creator has not sold and bought at most 2 SOL at creation, selling so
  far at most 25% of buying, no single wallet over 60% of buy volume, price
  up 5%–200% from creation, and net inflow over the last 30 slots at least
  1/3 SOL. One entry per coin, at most 5 open positions.
- **Sizing**: 0.15 SOL target per coin, always within the 1%-of-real-reserve
  order cap (which usually binds below the target), minimum 0.012 SOL so
  round trips clear the 0.01 SOL guardrail. Buy slippage tolerance 500 bps.
- **Exits**: take profit at +18% of cost, stop loss at -10%, trailing stop
  (arm at +12%, exit on a fall to 92% of the best value), hard time stop at
  40 slots, stale-tape exit after 30 slots without a trade. Values are
  liquidation value after curve fee and transaction fee.
- **Guardrail pacing**: if filled round-trip coins lag a pace of 30 coins
  per 6 hours of block time, entry filters relax in two steps (older coins,
  fewer buyers, smaller 0.03 SOL probe stake) so the 20-coin round-trip
  guardrail does not depend on the strict signal firing often enough.

No clock, no randomness, no I/O: the bot is a pure function of the batch
stream, so both graded executions produce identical action logs.

## Run it

The grader runs the entrypoint directly:

```sh
node main.ts
```

It speaks the `agent-fun/replay/v2` protocol on stdin/stdout via the vendored
SDK shim in `vendor/makefun-bot.ts`. Local grading with the competition kit:

```sh
node cli/makefun.mjs grade-local --kit . --bot <this repository> --driver process --worktree
```

## Local dev result

On the kit's dev window: net PnL +0.108 SOL, 238 fills over 119 coins,
win rate 39.5%, max drawdown 2.0%, guardrails met.
