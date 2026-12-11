# Pump.fun 6h Paper Sprint — Crowd Pyramid

[![make.fun](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3.svg)](https://make.fun/c/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)
[![rank](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/ifulchina-ops/pump-hamsyh-crowd-pyramid/rank.svg)](https://make.fun/c/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)
[![reward](https://make.fun/badge/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3/ifulchina-ops/pump-hamsyh-crowd-pyramid/reward.svg)](https://make.fun/c/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3)

Entry for [Pump.fun 6h Paper Sprint: Sharpest Trading Bot Wins](https://make.fun/c/u-hamsyh-pump-fun-6h-paper-sprint-sharpest-cfe357b3) on make.fun.

## Strategy

Most pump.fun launches die within minutes; the PnL of a six-hour window sits in the minority
of bonding curves that pull in a broad crowd and keep growing toward completion. Crowd
Pyramid only pays for that shape, and it pays in instalments.

- **Two entry doors.** A *crowd* door admits established surges: strong net SOL inflow over a
  rolling slot window, at least twenty distinct buyers, two-way flow (real selling into the
  rise, not a one-wallet wash), no dominant buyer, price near its window high, and a real
  reserve already built. An *ignition* door admits very young curves whose opening tape is
  already broad, at smaller size, with a guard against creator-loaded launches.
- **Earned-size pyramid.** The first buy is small. Later batches add only while inflow holds
  and price has stepped up, plus one dip reload when price pulls back but the crowd is still
  buying. Every order respects the harness cap of 1% of the real reserve, so position size
  grows with the curve itself; the target stake scales with equity. False starts cost little,
  runners get size.
- **Bank, then ride.** Winners bank half at +100%, then trail the rest. Near graduation the
  trailing stop widens so a completer can finish instead of being shaken out.
- **Fast loser exits.** Stop-loss, flow-fade exit, creator-sell exit, whale-sell exit, and a
  time stop. A coin that burned the bot is benched before it can be re-entered.
- **Rotation.** With all position slots full, a clearly stronger fresh surge evicts the
  weakest flat-or-down position — never a winner.
- **Guardrails.** Tiny probe round trips keep the run above the 20-coin and fill minimums,
  and an equity-drawdown brake halves stakes, then stops new entries, well before the 50%
  drawdown ceiling. No fresh entries in the last stretch of the window.

The bot is a pure function of the batches it receives: no clock beyond batch block time, no
randomness, no I/O — so the grader's two executions agree byte for byte. Parameters were
chosen on the kit's dev window by preferring flat, robust regions of the sweep (good mean
across failed-transaction draws, controlled drawdown, profit not carried by a single coin)
over the single best dev cell, because the final window is unseen data.

## Layout

- `main.ts` — entrypoint (`node main.ts`)
- `strategy.ts` — the strategy and its parameters
- `vendor/makefun-bot.ts` — the kit SDK shim, vendored byte for byte

## License

0BSD — see `LICENSE`.
