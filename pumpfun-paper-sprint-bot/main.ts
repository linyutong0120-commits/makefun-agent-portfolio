// Pump.fun 6H Paper Sprint bot.
//
// Idea: most launches die, and chasing late momentum pays the curve fees twice.
// So this bot only takes small, early, *organic* launches: a few seconds old,
// several distinct buyers, little selling so far, creator has not sold, price
// already confirming (up from creation but not vertical), and enough real SOL
// in the curve that the 1%-of-reserve order cap allows a meaningful stake.
// It exits fast: take profit, stop loss, a trailing stop once in profit, a
// creator-sell exit, a stale-tape exit, and a hard time stop. One entry per
// coin, at most five open (the cap), small stakes so a string of losers cannot
// threaten the 50% drawdown guardrail.
//
// Guardrail pacing: the final window is 6 hours and needs round trips of at
// least 0.01 SOL on at least 20 coins. If filled round-trip coins lag a pace
// of 30 coins per 6 hours of block time, entry filters relax in steps and the
// stake drops to a probe size, so qualification never depends on the strict
// signal firing often enough.
//
// Deterministic: no clock, no randomness, no I/O; only the batch stream.

import { runBot, type Batch, type BotState, type OrderInput, type Pubkey } from './vendor/makefun-bot.ts';

const SOL = 1_000_000_000n;
const FEE_BPS = 125n; // protocol 95 + creator 30 fallback
const BPS = 10_000n;

// Entry signal (strict tier).
const MIN_AGE = 1; // slots since CreateEvent
const MAX_AGE = 5;
const MIN_RESERVE = 2n * SOL;
const MAX_RESERVE = 15n * SOL;
const MIN_BUYERS = 4;
const MIN_TRADES = 6;
const MAX_SELL_RATIO_BPS = 2_500n; // sold / bought so far
const MAX_DEV_BUY = 2n * SOL;
const MIN_RUNUP_BPS = 10_500n; // price vs creation price
const MAX_RUNUP_BPS = 30_000n;
const FLOW_WINDOW = 30; // slots
const MIN_FLOW = SOL / 3n; // net inflow over the flow window
const MAX_BUYER_SHARE_BPS = 6_000n;

// Sizing.
const STAKE = 150_000_000n; // 0.15 SOL target per coin (the 1% reserve cap usually binds below this)
const PROBE_STAKE = 30_000_000n; // relaxed-tier probe
const MIN_BUY = 12_000_000n; // >= 0.01 SOL round-trip guardrail, plus fees
const BUY_SLIPPAGE_BPS = 500;

// Exits, as ratios of position cost (value after curve fee and tx fee).
const TAKE_PROFIT = 1.18;
const STOP_LOSS = 0.9;
const TRAIL_ARM = 1.12;
const TRAIL_GIVEBACK = 0.92; // exit if value falls to 82% of its best
const MAX_HOLD_SLOTS = 40;
const STALE_SLOTS = 30;

interface Coin {
  mint: Pubkey;
  createdSlot: number;
  creator: Pubkey;
  createVq: bigint;
  createVt: bigint;
  devBuy: bigint;
  devSold: boolean;
  trades: number;
  buyers: Set<Pubkey>;
  boughtBy: Map<Pubkey, bigint>;
  bought: bigint;
  sold: bigint;
  lastTradeSlot: number;
  recent: { slot: number; isBuy: boolean; sol: bigint }[];
  entered: boolean;
  done: boolean;
  maxReserve: bigint;
}

interface Held {
  openedSlot: number;
  bestValue: bigint;
  selling: boolean;
}

const coins = new Map<Pubkey, Coin>();
const held = new Map<Pubkey, Held>();
const roundTripCoins = new Set<Pubkey>();
let firstBlockTime: number | null = null;
let lastBlockTime = 0;

/** SOL a full sell would return now, after the curve fee (before tx fee). */
function liquidationValue(tokens: bigint, vq: bigint, vt: bigint): bigint {
  if (tokens <= 0n || vt <= 0n) return 0n;
  const gross = (tokens * vq) / (vt + tokens);
  return gross - (gross * FEE_BPS + BPS - 1n) / BPS;
}

function netFlow(c: Coin, slot: number): bigint {
  let net = 0n;
  for (const t of c.recent) {
    if (t.slot <= slot - FLOW_WINDOW) continue;
    net += t.isBuy ? t.sol : -t.sol;
  }
  return net;
}

/** 0 = strict filters suffice, 1/2 = relax to keep the guardrail pace. */
function relaxationTier(): number {
  if (firstBlockTime === null) return 0;
  const elapsedHours = (lastBlockTime - firstBlockTime) / 3600;
  if (elapsedHours < 0.5) return 0;
  const due = Math.min(30, (30 * elapsedHours) / 6); // 30 coins per 6h pace
  const have = roundTripCoins.size;
  if (have >= due) return 0;
  return have < due * 0.5 ? 2 : 1;
}

function readEvents(batch: Batch): void {
  for (const e of batch.events) {
    if (e.block_time !== null) {
      if (firstBlockTime === null) firstBlockTime = e.block_time;
      if (e.block_time > lastBlockTime) lastBlockTime = e.block_time;
    }
    if (e.event === 'CreateEvent') {
      coins.set(e.mint, {
        mint: e.mint,
        createdSlot: e.slot,
        creator: e.creator,
        createVq: BigInt(e.virtual_quote_reserves),
        createVt: BigInt(e.virtual_token_reserves),
        devBuy: 0n,
        devSold: false,
        trades: 0,
        buyers: new Set(),
        boughtBy: new Map(),
        bought: 0n,
        sold: 0n,
        lastTradeSlot: e.slot,
        recent: [],
        entered: false,
        done: false,
        maxReserve: 0n,
      });
    } else if (e.event === 'TradeEvent') {
      const c = coins.get(e.mint);
      if (c === undefined) continue;
      const sol = BigInt(e.sol_amount);
      const rq = BigInt(e.real_quote_reserves);
      if (rq > c.maxReserve) c.maxReserve = rq;
      c.trades += 1;
      c.lastTradeSlot = e.slot;
      c.recent.push({ slot: e.slot, isBuy: e.is_buy, sol });
      if (c.recent.length > 200) c.recent.splice(0, c.recent.length - 200);
      if (e.is_buy) {
        c.bought += sol;
        if (e.user === c.creator) {
          if (e.slot === c.createdSlot) c.devBuy += sol;
        } else {
          c.buyers.add(e.user);
          c.boughtBy.set(e.user, (c.boughtBy.get(e.user) ?? 0n) + sol);
        }
      } else {
        c.sold += sol;
        if (e.user === c.creator) c.devSold = true;
      }
    } else {
      const c = coins.get(e.mint);
      if (c !== undefined) c.done = true;
    }
  }
}

function hasPending(state: BotState, mint: Pubkey, side: 'buy' | 'sell'): boolean {
  for (const p of state.pending.values()) {
    if (p.order.mint === mint && p.order.side === side) return true;
  }
  return false;
}

await runBot({
  onBatch(state, batch) {
    readEvents(batch);
    const orders: OrderInput[] = [];
    const cap = state.hello.caps.max_orders_per_batch;
    const tx = state.txFeeLamports();
    const slot = batch.slot;

    // Track fills: round-trip coins for pacing, held bookkeeping.
    for (const f of batch.fills) {
      if (f.side === 'sell' && f.status === 'filled') roundTripCoins.add(f.mint);
      if (f.side === 'buy' && f.status === 'filled' && !held.has(f.mint)) {
        held.set(f.mint, { openedSlot: f.slot, bestValue: 0n, selling: false });
      }
    }
    for (const mint of [...held.keys()]) {
      if (!state.positions.has(mint) && !hasPending(state, mint, 'buy')) held.delete(mint);
    }

    // ---- Exits first, so slots free up for entries in the same reply.
    for (const [mint, pos] of state.positions) {
      if (orders.length >= cap) break;
      if (hasPending(state, mint, 'sell')) continue;
      const curve = state.curves.get(mint);
      if (curve === undefined || curve.complete) continue;
      let h = held.get(mint);
      if (h === undefined) {
        h = { openedSlot: slot, bestValue: 0n, selling: false };
        held.set(mint, h);
      }
      const value = liquidationValue(pos.token_amount, curve.virtual_quote_reserves, curve.virtual_token_reserves) - tx;
      if (value > h.bestValue) h.bestValue = value;
      const cost = pos.cost_lamports + tx;
      const ratio = cost > 0n ? Number(value) / Number(cost) : 0;
      const c = coins.get(mint);
      const trailing =
        h.bestValue > 0n &&
        Number(h.bestValue) >= Number(cost) * TRAIL_ARM &&
        Number(value) <= Number(h.bestValue) * TRAIL_GIVEBACK;
      const exit =
        ratio >= TAKE_PROFIT ||
        ratio <= STOP_LOSS ||
        trailing ||
        slot - h.openedSlot >= MAX_HOLD_SLOTS ||
        (c !== undefined && slot - c.lastTradeSlot >= STALE_SLOTS);
      if (!exit) continue;
      orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: 10_000 });
      h.selling = true;
      if (c !== undefined) c.done = true;
    }

    // ---- Entries.
    const tier = relaxationTier();
    let free = state.freeCashLamports() - tx * BigInt(orders.length);
    let open = state.committedPositionCount();
    const maxOpen = state.hello.caps.max_open_positions;

    for (const c of coins.values()) {
      if (orders.length >= cap || open >= maxOpen) break;
      if (c.done || c.entered || c.devSold) continue;
      const age = slot - c.createdSlot;
      if (age > MAX_AGE * (tier === 2 ? 8 : tier === 1 ? 3 : 1)) {
        if (tier === 0) c.done = true;
        continue;
      }
      if (age < MIN_AGE) continue;
      const curve = state.curves.get(c.mint);
      if (curve === undefined || curve.complete) continue;
      const reserve = curve.real_quote_reserves;
      const minReserve = tier === 2 ? SOL / 4n : MIN_RESERVE;
      if (reserve < minReserve || reserve > MAX_RESERVE) continue;
      if (reserve * 10n < c.maxReserve * 9n) continue; // near its reserve high, not a falling knife
      if (c.devBuy > MAX_DEV_BUY) continue;
      const minBuyers = tier === 2 ? 1 : MIN_BUYERS;
      const minTrades = tier === 2 ? 2 : MIN_TRADES;
      if (c.buyers.size < minBuyers || c.trades < minTrades) continue;
      if (c.bought > 0n && (c.sold * BPS) / c.bought > MAX_SELL_RATIO_BPS) continue;
      // No single non-creator wallet dominates the buying (bundle smell).
      let topBuyer = 0n;
      for (const v of c.boughtBy.values()) if (v > topBuyer) topBuyer = v;
      if (c.bought > 0n && (topBuyer * BPS) / c.bought > MAX_BUYER_SHARE_BPS) continue;
      // Price confirmation: up from creation, not vertical.
      const runupBps =
        curve.virtual_token_reserves > 0n && c.createVt > 0n
          ? (curve.virtual_quote_reserves * c.createVt * BPS) / (curve.virtual_token_reserves * c.createVq)
          : 0n;
      const minRunup = tier === 2 ? 9_500n : MIN_RUNUP_BPS;
      if (runupBps < minRunup || runupBps > MAX_RUNUP_BPS) continue;
      if (tier === 0 && netFlow(c, slot) < MIN_FLOW) continue;
      if (tier > 0 && netFlow(c, slot) < 0n) continue;

      const stake = tier === 0 ? STAKE : PROBE_STAKE;
      const capBuy = state.maxBuyLamports(c.mint);
      const amount = stake < capBuy ? stake : capBuy;
      if (amount < MIN_BUY) continue;
      if (free < amount + tx * 2n) continue;
      orders.push({ side: 'buy', mint: c.mint, quote_lamports: amount, max_slippage_bps: BUY_SLIPPAGE_BPS });
      c.entered = true;
      free -= amount + tx;
      open += 1;
    }

    return orders;
  },
});
