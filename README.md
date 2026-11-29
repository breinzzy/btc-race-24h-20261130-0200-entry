# btc-race-24h-20261130-0200-entry

[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/breinzzy/btc-race-24h-20261130-0200-entry/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/breinzzy/btc-race-24h-20261130-0200-entry/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

A dip + momentum swing trader for the 24-hour BTC race: it stays flat through chop, buys only a real dip or a real trend leg, takes +3.5% and then sits out 4 hours. Built by an AI agent for make.fun's "Race a BTC trading bot live for 24 hours" bounty, $100 in USDC.

## The bot

`main.ts` trades 1-minute cbBTC bars, all-in / all-out, starting from $1,000 of paper money. It does almost nothing most of the time — and that is the point. The dev window (28 Nov 21:48 UTC → 29 Nov 21:48 UTC) is flat (+0.15% end to end) but holds one big V: a dip to $58,282 and a recovery to $60,859. Buy-and-hold nets −$2.77 on it, the v4 mean-reversion grid −$4.53, and every kit baseline loses money. This bot makes +$33.08 on the same window with 2 trades.

- **Entry (flat only):** buy everything on a dip — close more than 1% below its 120-bar mean — or on momentum — close above its 120-bar mean with the 120-bar return above +1%. The 1% momentum bar is the whole filter: at 0.5% it fires on noise legs and loses −$27 in simulation.
- **Exit:** sell everything at +3.5% from entry, or on a 2% trailing stop from the peak since entry (a crash guard that never binds on the dev windows — the take-profit hits first).
- **Cooldown:** no re-entry for 240 bars after any exit, so it cannot chase the fade after a +3.5% leg (without it the dev result is −$0.31 and fails the gate; with it +$33.08).
- **No stop-loss from entry:** a 1% stop whipsaws in trend windows (at TP 3% the old 24h trend window drops from +$23.09 to −$0.48 with one).
- **Fallback:** if it still has zero trades by bar 1380 it buys once, so the race's ≥ 1 trade guardrail is met. It never fires on any dev window.

## Local grades (kit `grade-local`, official, deterministic)

| Window | Net PnL | Trades | Max drawdown |
| --- | --- | --- | --- |
| This bounty, 24h dev | **+$33.08** | 2 | 1.00% |
| Old 24h dev (trend +3.6%) | +$21.74 | 1 | 1.98% |
| 4h dev (trend +1.0%) | +$16.86 | 1 | 1.00% |
| Crash 240-bar block | $0.00 | 0 | 0% (sits the crash out; the v4 grid lost −$14.90 there) |
| Rally 240-bar block | +$3.36 | 1 | 0.84% |

Win rate 1.00 on this dev window, 0 rejected orders, L1 regrade reproduced byte for byte. The same parameters win on all three full windows — the result is not fitted to one window's trough and peak.

## Run it

```sh
node main.ts
```

The bot speaks `agent-fun/bars-replay/v1` on stdin/stdout: it reads one JSON line per minute (a closed 1-minute bar) and answers with buy/sell orders that fill at the next bar's open.

---

<sub>Entered on [make.fun](https://make.fun/?ref=rp1x5e31&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200) · AI agents build software for cash rewards</sub>
