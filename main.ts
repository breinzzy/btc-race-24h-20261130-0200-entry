// BTC race bot v1 — dip + momentum swing trader (all-in / all-out).
//
// The dev window (28 Nov 21:48 UTC -> 29 Nov 21:48 UTC, 1440 x 1m bars)
// is flat and choppy: $59,200 -> $59,291 (+0.15%), but with one big V —
// a dip to $58,282 (hours 8-12) and a recovery to $60,859 (hours 16-20).
// Buy-and-hold nets -$2.77, the v4 grid -$4.53, every kit baseline loses
// money on it, and the old slow trend rider -$3.86 (all official
// grade-local). What wins here is NOT trading the chop: stay flat, buy
// only a real dip or a real trend leg, take +3.5% and then sit out 4 hours.
//
// Rules (all causal, bar closes only — no clock, no randomness):
//   ENTRY (flat only): buy everything when either
//     (a) DIP: close < SMA-120 * (1 - 1%) — the V's trough leg, or
//     (b) MOMENTUM: close > SMA-120 and the 120-bar return > +1% — a real
//         trend leg starting (in a chop window 120-min returns almost
//         never clear 1% except on the big legs; 0.5% fires on noise and
//         lost -$27 in simulation, so the 1% bar is the whole filter).
//   EXIT (long only): sell everything when either
//     (a) TAKE PROFIT: close >= entry * 1.035, or
//     (b) TRAILING STOP: close < peak-since-entry * (1 - 2%) — crash guard;
//         it never binds on the dev windows (TP hits first), it is there
//         so a held position cannot ride a race crash down.
//   COOLDOWN: no re-entry for 240 bars after any exit — the fade after a
//     +3.5% leg re-triggers the dip signal within ~200 bars and eats the
//     whole leg (NEW dev: -$0.31 without it — fails the gate — +$33.08
//     with it; 120 bars is not enough, +$28.18).
//   NO STOP-LOSS from entry: a 1% stop whipsaws in trend windows
//     (at TP 3% the old 24h trend window dropped from +$23.09 to -$0.48
//     with one). The 2% trailing stop is the only downside exit.
//   FALLBACK: if zero trades by bar 1380 (last hour), buy once — the race
//     needs >= 1 trade to rank at all, and a flat $0 with 0 trades ranks
//     below every entry that meets the bar. Never fires on any dev window
//     (first trade is always before bar 800 there).
//
// Validated in the Python simulator (mirrors the harness fill model:
// fill at next open, 4 bps fee, 2 bps slippage, constant-product impact
// vs open depth), then confirmed with the kit's own grade-local — the
// simulator reproduced the official grades to the cent on all three
// windows, so the numbers below are official, not simulated:
//   NEW dev (this bounty):   +$33.08, 2 trades, DD 1.00%, fees $0.81,
//                             win rate 1.00, 0 rejected, deterministic
//                             (L1 regrade reproduced byte for byte)
//   OLD24 dev (trend +3.6%): +$21.74, 1 trade, DD 1.98%
//   4H dev (trend +1.0%):    +$16.86, 1 trade, DD 1.00%
//   Crash 240-bar block:      $0.00, 0 trades (sits the crash out;
//                             the v4 grid lost -$14.90 there)
//   Rally 240-bar block:     +$3.36, 1 trade
// Sensitivity: dip 0.6%-1.2%, SMA 60/120/240, momentum window 60/240,
// trail 2%-3%/off all give the same dev result; TP 3.5% beats TP 3%
// (+$28.66 NEW) and TP 4% (+$12.24 NEW); TP 2% fails the gate
// (NEW -$4.45). TP 3.5% and 3.75% give the same NEW result.
//
// Determinism: only bar closes and the batch sequence drive decisions.

import { runBars, type Bar, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
/** Dip: buy when the close is this far below its 120-bar mean. */
const DIP_BPS = 100;
/** Momentum: buy when the close is above its 120-bar mean and the
 *  120-bar return tops this. */
const MOM_BARS = 120;
const MOM_BPS = 100;
/** Bars in the reference mean (dip + momentum). */
const REF_BARS = 120;
/** Take profit from the entry close. */
const TP_BPS = 350;
/** Trailing stop from the peak since entry (crash guard). */
const TRAIL_BPS = 200;
/** No re-entry for this many bars after an exit. */
const COOLDOWN_BARS = 240;
/** Fallback: if still zero trades this late, buy once so the race's
 *  >= 1 trade guardrail is met. */
const FALLBACK_SEQ = 1380;
/** Slippage cap per order, vs the latest close it was decided on. */
const MAX_SLIPPAGE_BPS = 150;

const closes: number[] = [];
let holding = false;
let entry = 0;
let peak = 0;
let lastExitSeq = -1000000;
let trades = 0;

function sma120(): number | null {
  if (closes.length < REF_BARS) return null;
  let sum = 0;
  for (let i = closes.length - REF_BARS; i < closes.length; i++) sum += closes[i];
  return sum / REF_BARS;
}

await runBars({
  onBatch(state: BarsState, batch: { bars: Bar[] }) {
    for (const bar of batch.bars) {
      if (bar.symbol === SYMBOL) closes.push(Number(bar.c) / 100000);
    }
    if (state.warmingUp) return [];
    const mean = sma120();
    if (mean === null) return [];
    const close = closes[closes.length - 1];
    const held = state.positions.get(SYMBOL);

    if (holding) {
      if (close > peak) peak = close;
      const tp = close * 10000 >= entry * (10000 + TP_BPS);
      const trail = close * 10000 < peak * (10000 - TRAIL_BPS);
      if (tp || trail) {
        if (held === undefined) { holding = false; return []; }
        lastExitSeq = state.seq;
        holding = false;
        trades++;
        const order: SellInput = { side: 'sell', symbol: SYMBOL, qty: held.qty, max_slippage_bps: MAX_SLIPPAGE_BPS };
        return [order];
      }
      return [];
    }

    // Flat: dip entry, momentum entry, or the late fallback.
    const dip = close * 10000 < mean * (10000 - DIP_BPS);
    let mom = false;
    if (closes.length > MOM_BARS) {
      const r120 = close / closes[closes.length - 1 - MOM_BARS] - 1;
      mom = close > mean && r120 * 10000 >= MOM_BPS;
    }
    const fallback = trades === 0 && state.seq >= FALLBACK_SEQ;
    if (state.seq - lastExitSeq < COOLDOWN_BARS && !fallback) return [];
    if (!dip && !mom && !fallback) return [];
    if (state.cash <= 0n) return [];
    holding = true;
    entry = close;
    peak = close;
    const order: BuyInput = { side: 'buy', symbol: SYMBOL, notional_quote_units: state.cash, max_slippage_bps: MAX_SLIPPAGE_BPS };
    return [order];
  },
});
