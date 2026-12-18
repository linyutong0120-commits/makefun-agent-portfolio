// Risk-adjusted cross-sectional momentum for hourly Solana bars.
//
// Every 2 bars (once 8 bars of history exist) each symbol is scored by a
// blend of 6h/12h/24h log returns, divided by its recent hourly volatility,
// so a steady climb outranks a single wild spike. The top 4 symbols scoring
// above a small positive hurdle are held, weighted by inverse volatility
// (capped at the 25% position limit, excess redistributed). Total exposure
// scales with market breadth: when most symbols trend up the book is nearly
// fully invested, when only one or two do, most capital stays in cash —
// that is what lets it beat buy-and-hold in a falling window without giving
// up the upside in a rising one. A position worth 6% less than its cost is
// cut entirely. Rebalancing only trades drifts larger than 1.5% of equity,
// keeping fee drag (10 bps + slippage per side) small. Deterministic: no
// clock, no randomness, no I/O beyond the bars protocol.
// Revision after local simulation: breadth-scaled exposure was the single
// biggest contributor versus buy-and-hold, so the hurdle stays low and the
// cash hedge does the defensive work instead of a high entry bar.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const HORIZONS: Array<[number, number]> = [[6, 0.5], [12, 0.3], [24, 0.2]];
const MIN_HISTORY = 8;
const REBALANCE_EVERY = 2;
const TOP_N = 4;
const SCORE_GATE = 0.1;
const MAX_EXPOSURE = 0.95;
const BREADTH_BASE = 0.15;
const WEIGHT_CAP = 0.25;
const DRIFT_TOLERANCE = 0.015;
const STOP_LOSS = 0.06;
const MAX_SLIPPAGE_BPS = 500;

// log of a scaled-integer price string, safe for very large/small scales.
function logPrice(raw: string): number {
  const digits = raw.replace(/^0+/, '');
  if (digits === '') return -Infinity;
  const head = digits.slice(0, 15);
  return Math.log(Number(head)) + (digits.length - head.length) * Math.LN10;
}

const history = new Map<string, number[]>(); // symbol -> log closes, oldest first
let tradableBars = 0;

function scoreAndVol(logs: number[]): { score: number; vol: number } {
  const n = logs.length;
  const rets: number[] = [];
  for (let i = Math.max(1, n - 48); i < n; i++) rets.push(logs[i] - logs[i - 1]);
  let vol = 0.01;
  if (rets.length > 2) {
    const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
    vol = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length) || 0.01;
  }
  let blended = 0;
  let weightSum = 0;
  for (const [lookback, weight] of HORIZONS) {
    if (n > lookback) {
      blended += weight * (logs[n - 1] - logs[n - 1 - lookback]);
      weightSum += weight;
    }
  }
  const score = weightSum > 0 ? blended / weightSum / (vol * Math.sqrt(12)) : 0;
  return { score, vol };
}

// Inverse-volatility weights for the selected symbols, scaled to total
// exposure, with the per-symbol cap enforced by water-filling.
function targetWeights(selected: string[], vol: Map<string, number>, exposure: number): Map<string, number> {
  const weights = new Map<string, number>();
  let remaining = [...selected];
  let budget = exposure;
  while (remaining.length > 0 && budget > 0) {
    const inv = remaining.map((s) => 1 / Math.max(vol.get(s) ?? 0.01, 0.002));
    const total = inv.reduce((a, b) => a + b, 0);
    const capped = remaining.filter((_, i) => (budget * inv[i]) / total > WEIGHT_CAP);
    if (capped.length === 0) {
      remaining.forEach((s, i) => weights.set(s, (budget * inv[i]) / total));
      break;
    }
    for (const s of capped) {
      weights.set(s, WEIGHT_CAP);
      budget -= WEIGHT_CAP;
    }
    remaining = remaining.filter((s) => !capped.includes(s));
  }
  return weights;
}

await runBars({
  onBatch(state: BarsState, batch: Batch): OrderInput[] {
    for (const bar of batch.bars) {
      const logs = history.get(bar.symbol) ?? [];
      logs.push(logPrice(bar.c));
      if (logs.length > 96) logs.shift();
      history.set(bar.symbol, logs);
    }
    if (state.warmingUp) return [];
    tradableBars += 1;
    const symbols = [...history.keys()].filter((s) => (history.get(s)?.length ?? 0) >= MIN_HISTORY);
    if (symbols.length === 0) return [];
    if ((tradableBars - MIN_HISTORY) % REBALANCE_EVERY !== 0 && tradableBars >= MIN_HISTORY) return [];
    if (tradableBars < MIN_HISTORY) return [];

    const scores = new Map<string, number>();
    const vols = new Map<string, number>();
    for (const s of symbols) {
      const { score, vol } = scoreAndVol(history.get(s)!);
      scores.set(s, score);
      vols.set(s, vol);
    }
    const ranked = [...symbols].sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0) || (a < b ? -1 : 1));
    const breadth = symbols.filter((s) => (scores.get(s) ?? 0) > 0).length / symbols.length;

    // Cut losers first: a holding 6% under its cost is excluded this round.
    const stopped = new Set<string>();
    for (const [symbol, pos] of state.positions) {
      if (pos.qty > 0n && pos.cost > 0n && state.value(symbol, pos.qty) * 100n < pos.cost * BigInt(Math.round((1 - STOP_LOSS) * 100))) {
        stopped.add(symbol);
      }
    }

    const selected = ranked.slice(0, TOP_N).filter((s) => (scores.get(s) ?? 0) > SCORE_GATE && !stopped.has(s));
    const exposure = MAX_EXPOSURE * (BREADTH_BASE + (1 - BREADTH_BASE) * breadth);
    const targets = targetWeights(selected, vols, exposure);

    const equity = Number(state.equity);
    const tolerance = equity * DRIFT_TOLERANCE;
    const orders: OrderInput[] = [];

    // Sells first (they cannot fund same-reply buys, but trimming frees the
    // weight cap and keeps the book honest).
    for (const [symbol, pos] of state.positions) {
      if (pos.qty === 0n) continue;
      const current = Number(state.value(symbol, pos.qty));
      const target = (targets.get(symbol) ?? 0) * equity;
      if (current - target > tolerance) {
        const sellValue = current - target;
        const qty = target <= 0 ? pos.qty : (pos.qty * BigInt(Math.floor(sellValue))) / BigInt(Math.max(1, Math.floor(current)));
        if (qty > 0n) orders.push({ side: 'sell', symbol, qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
      }
    }
    let cashLeft = Number(state.cash);
    for (const symbol of selected) {
      const pos = state.positions.get(symbol);
      const current = pos ? Number(state.value(symbol, pos.qty)) : 0;
      const target = (targets.get(symbol) ?? 0) * equity;
      const room = Number(state.weightRoom(symbol));
      const buy = Math.min(target - current, room, cashLeft * 0.999);
      if (buy > tolerance && buy >= 1_000_000) {
        orders.push({ side: 'buy', symbol, notional_quote_units: BigInt(Math.floor(buy)), max_slippage_bps: MAX_SLIPPAGE_BPS });
        cashLeft -= buy;
      }
    }
    return orders.slice(0, state.hello.caps.max_orders_per_bar);
  },
});
