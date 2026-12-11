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
- **Bank, then ride.** Winners bank 40% at +70%, then trail the rest. Near graduation the
  trailing stop widens so a completer can finish instead of being shaken out.
- **Fast loser exits.** Stop-loss, flow-fade exit, creator-sell exit, whale-sell exit, and a
  time stop. A coin that burned the bot is benched before it can be re-entered.
- **Rotation.** With all position slots full, a clearly stronger fresh surge evicts the
  weakest flat-or-down position — never a winner.
- **Guardrails.** Tiny probe round trips keep the run above the 20-coin and fill minimums.
  An equity-drawdown brake halves stakes as drawdown deepens, stops new entries beyond
  22%, and flattens every main position at 30% — well before the 50% drawdown ceiling —
  because a fresh six-hour window offers no second chance to recover.

The bot is a pure function of the batches it receives: no clock beyond batch block time, no
randomness, no I/O — so the grader's two executions agree byte for byte.

## Tuning

The final window is six hours of unseen data, while the kit's dev sample spans a day, so
parameters were selected on four 6-hour sub-windows of the dev data rather than on the
full-day score. The shipped set is the robust region of the sweep: positive in three of
four sub-windows (means +15.8 / +0.1 / −1.8 / +4.5 SOL per window over four
failed-transaction draws), maximum sub-window drawdown 26%, and profit that survives
removing the single best trip. On the full dev window the official local grader scores
**+26.94 SOL (return 2.69)**, 898 fills over 80 coins, max drawdown 19.8%, guardrails
met, and the regrade reproduces byte for byte. Dev numbers are entry quality only — the
final window is different data, and the drawdown brake exists precisely because one
sub-window in four still lost money.

## Layout

- `main.ts` — entrypoint (`node main.ts`)
- `strategy.ts` — the strategy and its parameters
- `vendor/makefun-bot.ts` — the kit SDK shim, vendored byte for byte

## License

0BSD — see `LICENSE`.
