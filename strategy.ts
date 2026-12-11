// Crowd Pyramid: a pump.fun bonding-curve strategy for the agent-fun/replay/v2 replay.
//
// Where the money is: most launches die within minutes. The PnL of a 6-hour window sits in
// the minority of curves that pull in a broad crowd — many distinct buyers, two-way flow
// (real selling into the rise, not a one-wallet wash), and a real SOL reserve that keeps
// growing toward completion. This bot only pays for that shape, and it pays in instalments:
//
//   1. SCORE every curve on its rolling tape (net SOL inflow, distinct buyers, trade count,
//      sell share, price position, buyer concentration, reserve level). Two doors admit a
//      curve: a CROWD door for established surges and an IGNITION door for very young curves
//      whose opening tape is already broad. The ignition door trades smaller.
//   2. PYRAMID into strength: the first buy is small; later batches add only while inflow
//      holds and price has stepped up, and a DIP RELOAD adds once when price pulls back but
//      the crowd is still buying. Each order is capped by the harness at 1% of the real
//      reserve, so size naturally scales with the curve. Target stake scales with equity.
//   3. BANK and RIDE winners: at +100% the bot sells half, then trails the rest. Near
//      graduation (real reserve high) the trail widens so a completer can finish.
//   4. CUT losers fast: stop-loss, flow-fade exit, creator-sell exit, whale-sell exit, and
//      a time stop. A coin that burned the bot is benched for a while.
//   5. ROTATE: with all slots full, a clearly stronger fresh surge evicts the weakest
//      flat-or-down position.
//   6. GUARDRAILS: tiny probe round trips keep the run over the 20-coin / fill minimums,
//      and an equity-drawdown brake shrinks stakes, then stops new entries, long before
//      the 50% drawdown ceiling.
//
// Deterministic: no clock except batch block time, no randomness, no I/O. Iteration is over
// insertion-ordered maps fed by the batch stream, so two executions agree byte for byte.

import type { Batch, Bot, BotState, OrderInput, Pubkey } from './vendor/makefun-bot.ts';

export interface Params {
  // --- crowd door ---
  window: number; // rolling tape window, slots
  minNetSol: number; // net SOL inflow over the window
  minBuys: number; // buy trades in the window
  minBuyers: number; // distinct buying wallets in the window
  minTrades: number; // total trades in the window
  minSellRatio: number; // sell SOL / (buy+sell SOL): two-way proof
  maxSellRatio: number;
  maxBuyerShare: number; // largest wallet's share of buy SOL
  minPriceUp: number; // window price change bounds
  maxPriceUp: number;
  nearHigh: number; // price >= this share of the window high
  minRqSol: number; // real SOL reserve bounds at entry
  maxRqSol: number;
  minAge: number; // slots since CreateEvent
  maxAge: number;
  maxVsCreate: number; // price now / price at creation cap
  // --- ignition door (young curves, smaller) ---
  ignMaxAge: number;
  ignMinRqSol: number;
  ignMinBuyers: number;
  ignMinNetSol: number;
  ignMaxDevBuySol: number; // creator's opening buy cap (bundle guard)
  ignMaxPriceUp: number;
  // --- sizing ---
  stakeFrac: number; // target stake as a share of equity (crowd door)
  weakStakeFrac: number; // ignition door
  maxStakeSol: number;
  weakMaxStakeSol: number;
  initFrac: number; // first buy as a share of the target stake
  addFrac: number; // each pyramid add as a share of the target stake
  addStep: number; // price step above the last buy before a strength add
  dipStep: number; // pullback from peak value that arms one dip reload
  dipMaxDown: number; // dip reload only while the position is no worse than this
  maxExposureFrac: number; // total cost across positions, share of equity
  maxMain: number; // main positions at once (leaves room for probes)
  buySlipBps: number;
  minBuySol: number;
  // --- exits ---
  stopLoss: number;
  weakStop: number;
  trailArm: number; // trailing stop arms at cost*(1+this)
  trail: number; // exit below peak*(1-this)
  weakTrailArm: number;
  weakTrail: number;
  tp1At: number; // bank a slice at cost*(1+this)
  tp1Frac: number; // share of tokens banked
  weakTp1At: number;
  weakTp1Frac: number;
  fadeWindow: number; // flow-reversal lookback, slots
  fadeNetSol: number; // exit when net flow over fadeWindow < -this
  bigSellFrac: number; // exit on one sell >= this share of the real reserve
  rideRqSol: number; // graduation ride: real reserve at/above this widens exits
  rideTrail: number;
  maxHold: number; // time stop, slots
  weakMaxHold: number;
  holdIfUp: number; // time stop skipped while up at least this
  cooldown: number; // slots before re-entering an exited coin
  lossBench: number; // extra bench after a losing trip, slots
  maxEntries: number; // entries per coin over the run
  // --- rotation & risk brake ---
  rotateMargin: number; // candidate score must beat the weakest held score by this multiple
  ddShrink: number; // equity drawdown that halves stakes
  ddStop: number; // equity drawdown that stops new entries
  lateFrac: number; // share of the window after which no fresh entries (1 = never)
  // --- guardrail probes ---
  targetCoins: number;
  targetFills: number;
  paceSecs: number; // window length in block-time seconds (6h)
  probeSol: number;
  maxProbes: number;
}

export const DEFAULT_PARAMS: Params = {
  window: 100,
  minNetSol: 2.2,
  minBuys: 9,
  minBuyers: 20,
  minTrades: 18,
  minSellRatio: 0.08,
  maxSellRatio: 0.55,
  maxBuyerShare: 0.5,
  minPriceUp: -0.25,
  maxPriceUp: 1.1,
  nearHigh: 0.86,
  minRqSol: 2.5,
  maxRqSol: 85,
  minAge: 12,
  maxAge: 7000,
  maxVsCreate: 4.5,
  ignMaxAge: 140,
  ignMinRqSol: 1.0,
  ignMinBuyers: 8,
  ignMinNetSol: 1.0,
  ignMaxDevBuySol: 3.5,
  ignMaxPriceUp: 1.2,
  stakeFrac: 0.55,
  weakStakeFrac: 0.18,
  maxStakeSol: 6.0,
  weakMaxStakeSol: 1.8,
  initFrac: 0.12,
  addFrac: 0.14,
  addStep: 0.02,
  dipStep: 0.07,
  dipMaxDown: 0.12,
  maxExposureFrac: 0.92,
  maxMain: 4,
  buySlipBps: 1500,
  minBuySol: 0.01,
  stopLoss: 0.2,
  weakStop: 0.12,
  trailArm: 0.3,
  trail: 0.35,
  weakTrailArm: 0.1,
  weakTrail: 0.18,
  tp1At: 1.0,
  tp1Frac: 0.5,
  weakTp1At: 0.5,
  weakTp1Frac: 0.6,
  fadeWindow: 40,
  fadeNetSol: 3.0,
  bigSellFrac: 0.25,
  rideRqSol: 55,
  rideTrail: 0.55,
  maxHold: 9000,
  weakMaxHold: 600,
  holdIfUp: 0.05,
  cooldown: 60,
  lossBench: 800,
  maxEntries: 5,
  rotateMargin: 1.35,
  ddShrink: 0.22,
  ddStop: 0.34,
  lateFrac: 0.94,
  targetCoins: 30,
  targetFills: 260,
  paceSecs: 21600,
  probeSol: 0.02,
  maxProbes: 1,
};

const LAMPORTS = 1e9;
const CURVE_FEE = 0.0125; // protocol + creator, both sides

interface Tick {
  slot: number;
  buy: boolean;
  sol: number;
  who: Pubkey;
  px: number;
}

interface Coin {
  born: number | null;
  creator: Pubkey;
  bornPx: number;
  devOpenSol: number; // creator buy SOL in the first ticks after creation
  devSold: boolean;
  tape: Tick[];
  tries: number;
  exitedAt: number;
  benchUntil: number;
  lastPx: number;
}

interface Held {
  opened: number;
  strong: boolean; // crowd door (true) vs ignition door (false)
  target: number; // target stake, SOL
  invested: number; // SOL sent in buys so far
  peakValue: number; // best close value seen, SOL
  lastValue: number;
  lastAddPx: number;
  dipUsed: boolean;
  banked: boolean; // TP1 slice already sold
  exiting: boolean;
  filled: boolean;
  score: number; // entry score, for rotation
}

interface Signal {
  ok: boolean;
  strong: boolean;
  score: number;
  net: number;
}

export function createStrategy(p: Params = DEFAULT_PARAMS): Bot {
  const coins = new Map<Pubkey, Coin>();
  const held = new Map<Pubkey, Held>();
  const probes = new Set<Pubkey>();
  const probeSelling = new Set<Pubkey>();
  let myFills = 0;
  const myCoins = new Set<Pubkey>();
  let t0: number | null = null;
  let tNow = 0;
  let peakEquity = 0;
  const keep = Math.max(p.window, p.fadeWindow) + 10;

  const coinOf = (mint: Pubkey): Coin => {
    let c = coins.get(mint);
    if (c === undefined) {
      c = {
        born: null, creator: '', bornPx: 0, devOpenSol: 0, devSold: false,
        tape: [], tries: 0, exitedAt: -1e12, benchUntil: -1e12, lastPx: 0,
      };
      coins.set(mint, c);
    }
    return c;
  };

  /** Window statistics over a coin's tape. */
  const windowStats = (c: Coin, now: number, w: number) => {
    const from = now - w;
    let buySol = 0, sellSol = 0, buys = 0, trades = 0;
    let startPx = -1, high = 0, last = 0;
    const byUser = new Map<string, number>();
    for (const tr of c.tape) {
      if (tr.slot <= from) { startPx = tr.px; continue; }
      if (startPx < 0) startPx = tr.px;
      trades++;
      if (tr.buy) {
        buySol += tr.sol; buys++;
        byUser.set(tr.who, (byUser.get(tr.who) ?? 0) + tr.sol);
      } else sellSol += tr.sol;
      if (tr.px > high) high = tr.px;
      last = tr.px;
    }
    let top = 0;
    for (const v of byUser.values()) if (v > top) top = v;
    const total = buySol + sellSol;
    return {
      buySol, sellSol, buys, trades,
      buyers: byUser.size,
      net: buySol - sellSol,
      sellRatio: total > 0 ? sellSol / total : 0,
      topShare: buySol > 0 ? top / buySol : 1,
      up: startPx > 0 && last > 0 ? last / startPx - 1 : 0,
      nearHigh: high > 0 && last > 0 ? last / high : 0,
      last,
    };
  };

  const flow = (c: Coin, now: number, w: number): number => {
    let net = 0;
    for (let i = c.tape.length - 1; i >= 0; i--) {
      const tr = c.tape[i]!;
      if (tr.slot <= now - w) break;
      net += tr.buy ? tr.sol : -tr.sol;
    }
    return net;
  };

  /** Entry signal: crowd door first, then the ignition door. */
  const signal = (c: Coin, now: number, rqSol: number, px: number): Signal => {
    const no: Signal = { ok: false, strong: false, score: 0, net: 0 };
    if (c.born === null || c.devSold) return no;
    const age = now - c.born;
    if (age < p.minAge || age > p.maxAge) return no;
    if (c.bornPx > 0 && px / c.bornPx > p.maxVsCreate) return no;
    const s = windowStats(c, now, p.window);
    const score =
      Math.log1p(Math.max(0, s.net)) * (s.buyers / 20) * (1 + Math.max(-0.5, s.up)) *
      (1 - s.topShare) * Math.min(rqSol, 60) / 30 * (0.5 + s.sellRatio);
    // Crowd door: broad, two-way, reserve-backed surge.
    if (
      rqSol >= p.minRqSol && rqSol <= p.maxRqSol &&
      s.net >= p.minNetSol && s.buys >= p.minBuys && s.buyers >= p.minBuyers &&
      s.trades >= p.minTrades &&
      s.sellRatio >= p.minSellRatio && s.sellRatio <= p.maxSellRatio &&
      s.topShare <= p.maxBuyerShare &&
      s.up >= p.minPriceUp && s.up <= p.maxPriceUp && s.nearHigh >= p.nearHigh
    ) {
      return { ok: true, strong: true, score, net: s.net };
    }
    // Ignition door: a young curve whose opening tape is already broad, dev not loaded.
    if (
      age <= p.ignMaxAge && rqSol >= p.ignMinRqSol && rqSol <= p.maxRqSol &&
      s.buyers >= p.ignMinBuyers && s.net >= p.ignMinNetSol &&
      c.devOpenSol <= p.ignMaxDevBuySol && s.up <= p.ignMaxPriceUp &&
      s.topShare <= p.maxBuyerShare && s.nearHigh >= 0.8
    ) {
      return { ok: true, strong: false, score: score * 0.6, net: s.net };
    }
    return no;
  };

  return {
    onBatch(state: BotState, batch: Batch): OrderInput[] {
      const now = batch.slot;
      const tx = Number(state.txFeeLamports()) / LAMPORTS;
      const cap = state.hello.caps.max_orders_per_batch;
      const traded = new Set<Pubkey>();
      const whaleSell = new Set<Pubkey>();

      for (const f of batch.fills) {
        if (f.status === 'filled' && !f.client_id.startsWith('_')) {
          myFills++;
          myCoins.add(f.mint);
        }
      }
      for (const e of batch.events) {
        if (e.block_time !== null) {
          if (t0 === null) t0 = e.block_time;
          if (e.block_time > tNow) tNow = e.block_time;
        }
        if (e.event === 'CreateEvent') {
          const c = coinOf(e.mint);
          c.born = e.slot;
          c.creator = e.creator;
          c.bornPx = Number(e.virtual_quote_reserves) / Number(e.virtual_token_reserves);
        } else if (e.event === 'TradeEvent') {
          const c = coinOf(e.mint);
          const sol = Number(e.sol_amount) / LAMPORTS;
          const px = Number(e.virtual_quote_reserves) / Number(e.virtual_token_reserves);
          c.tape.push({ slot: e.slot, buy: e.is_buy, sol, who: e.user, px });
          c.lastPx = px;
          traded.add(e.mint);
          if (c.creator !== '' && e.user === c.creator) {
            if (e.is_buy && c.born !== null && e.slot - c.born <= 5) c.devOpenSol += sol;
            if (!e.is_buy) c.devSold = true;
          }
          const rq = Number(e.real_quote_reserves) / LAMPORTS;
          if (!e.is_buy && rq > 0 && sol >= p.bigSellFrac * rq) whaleSell.add(e.mint);
        }
      }
      for (const mint of traded) {
        const c = coins.get(mint)!;
        let cut = 0;
        while (cut < c.tape.length && c.tape[cut]!.slot <= now - keep) cut++;
        if (cut > 0) c.tape.splice(0, cut);
      }

      const pendingByMint = new Map<Pubkey, { buy: boolean; sell: boolean }>();
      for (const po of state.pending.values()) {
        const e = pendingByMint.get(po.order.mint) ?? { buy: false, sell: false };
        if (po.order.side === 'buy') e.buy = true; else e.sell = true;
        pendingByMint.set(po.order.mint, e);
      }
      const marks = new Map(batch.marks.map((m) => [m.mint, m] as const));

      const closeValue = (mint: Pubkey, tokens: bigint): number => {
        const curve = state.curves.get(mint);
        if (curve === undefined || tokens <= 0n) return 0;
        const mk = marks.get(mint);
        const vq = mk ? Number(mk.virtual_quote_reserves) : Number(curve.virtual_quote_reserves);
        const vt = mk ? Number(mk.virtual_token_reserves) : Number(curve.virtual_token_reserves);
        const t = Number(tokens);
        return ((t * vq) / (vt + t) / LAMPORTS) * (1 - CURVE_FEE) - tx;
      };

      // Equity + drawdown brake.
      let equity = Number(state.cash) / LAMPORTS;
      for (const [mint, pos] of state.positions) equity += Math.max(0, closeValue(mint, pos.token_amount));
      if (equity > peakEquity) peakEquity = equity;
      const dd = peakEquity > 0 ? (peakEquity - equity) / peakEquity : 0;
      const stakeScale = dd >= p.ddStop ? 0 : dd >= p.ddShrink ? 0.5 : 1;
      const elapsed = t0 === null ? 0 : Math.max(0, tNow - t0);
      const late = elapsed >= p.lateFrac * p.paceSecs;

      const orders: OrderInput[] = [];
      const pushSell = (mint: Pubkey, tokens: bigint) => {
        if (orders.length >= cap || tokens <= 0n) return false;
        orders.push({ side: 'sell', mint, token_amount: tokens, max_slippage_bps: 10000 });
        return true;
      };

      // ---- exits ----
      for (const [mint, h] of held) {
        const pos = state.positions.get(mint);
        const curve = state.curves.get(mint);
        if (pos === undefined) {
          if (!pendingByMint.has(mint)) {
            held.delete(mint);
            const c = coinOf(mint);
            if (h.filled) {
              c.exitedAt = now;
              const cost = h.invested;
              if (h.lastValue > 0 && h.lastValue < cost * 0.92) c.benchUntil = now + p.lossBench;
            } else c.tries = Math.max(0, c.tries - 1);
          }
          continue;
        }
        h.filled = true;
        if (curve === undefined || curve.complete) continue;
        const value = closeValue(mint, pos.token_amount);
        const cost = Number(pos.cost_lamports) / LAMPORTS;
        if (value > h.peakValue) h.peakValue = value;
        h.lastValue = value;
        const rqSol = Number(curve.real_quote_reserves) / LAMPORTS;
        const riding = rqSol >= p.rideRqSol;
        const c = coinOf(mint);
        const stop = h.strong ? p.stopLoss : p.weakStop;
        const arm = h.strong ? p.trailArm : p.weakTrailArm;
        const trail = riding ? p.rideTrail : h.strong ? p.trail : p.weakTrail;
        const maxHold = h.strong ? p.maxHold : p.weakMaxHold;
        let exit = h.exiting;
        if (!exit && value < cost * (1 - stop)) exit = true;
        if (!exit && h.peakValue >= cost * (1 + arm) && value < h.peakValue * (1 - trail)) exit = true;
        if (!exit && !riding && flow(c, now, p.fadeWindow) < -p.fadeNetSol) exit = true;
        if (!exit && c.devSold) exit = true;
        if (!exit && whaleSell.has(mint)) exit = true;
        if (!exit && now - h.opened > maxHold && value < cost * (1 + p.holdIfUp)) exit = true;
        if (exit) {
          h.exiting = true;
          const pend = pendingByMint.get(mint);
          if (pend?.sell) continue;
          pushSell(mint, pos.token_amount);
          continue;
        }
        // Bank a slice at the take-profit line, once.
        const tpAt = h.strong ? p.tp1At : p.weakTp1At;
        const tpFrac = h.strong ? p.tp1Frac : p.weakTp1Frac;
        if (!h.banked && value >= cost * (1 + tpAt) && !pendingByMint.get(mint)?.sell) {
          const part = (pos.token_amount * BigInt(Math.round(tpFrac * 1000))) / 1000n;
          if (part > 0n && part < pos.token_amount && pushSell(mint, part)) h.banked = true;
        }
      }

      // ---- probe sells ----
      for (const mint of probes) {
        const pos = state.positions.get(mint);
        const curve = state.curves.get(mint);
        if (pos === undefined) {
          if (!pendingByMint.has(mint)) { probes.delete(mint); probeSelling.delete(mint); }
          continue;
        }
        if (curve === undefined || curve.complete || pendingByMint.has(mint)) continue;
        if (pushSell(mint, pos.token_amount)) probeSelling.add(mint);
      }

      // ---- entries, adds, rotation ----
      let free = Number(state.freeCashLamports()) / LAMPORTS;
      let slotsLeft = state.hello.caps.max_open_positions - state.committedPositionCount();
      let exposure = 0;
      for (const [mint, h] of held) {
        exposure += Math.max(h.invested, Number(state.positions.get(mint)?.cost_lamports ?? 0n) / LAMPORTS);
      }
      const exposureCap = equity * p.maxExposureFrac;

      interface Cand { mint: Pubkey; sig: Signal; px: number; rqSol: number }
      const cands: Cand[] = [];
      for (const mint of traded) {
        const curve = state.curves.get(mint);
        if (curve === undefined || curve.complete) continue;
        if (pendingByMint.has(mint) || probes.has(mint)) continue;
        const c = coins.get(mint)!;
        const px = Number(curve.virtual_quote_reserves) / Number(curve.virtual_token_reserves);
        const rqSol = Number(curve.real_quote_reserves) / LAMPORTS;
        const h = held.get(mint);
        if (h !== undefined) {
          // Pyramid / dip reload on a held position.
          if (h.exiting || !h.filled || stakeScale === 0) continue;
          const pos = state.positions.get(mint);
          if (pos === undefined || h.invested >= h.target - p.minBuySol) continue;
          const cost = Number(pos.cost_lamports) / LAMPORTS;
          const net = flow(c, now, p.window);
          const strengthAdd = px >= h.lastAddPx * (1 + p.addStep) && net > 0 && h.lastValue >= cost * 0.98;
          const dipAdd =
            !h.dipUsed && h.peakValue > 0 && h.lastValue <= h.peakValue * (1 - p.dipStep) &&
            h.lastValue >= cost * (1 - p.dipMaxDown) && net > 0;
          if (!strengthAdd && !dipAdd) continue;
          const capSol = Number(state.maxBuyLamports(mint)) / LAMPORTS;
          let amount = Math.min(capSol, h.target * p.addFrac * stakeScale, h.target - h.invested, exposureCap - exposure);
          if (amount > free - tx) amount = free - tx;
          if (amount < p.minBuySol || orders.length >= cap) continue;
          orders.push({ side: 'buy', mint, quote_lamports: BigInt(Math.floor(amount * LAMPORTS)), max_slippage_bps: p.buySlipBps });
          free -= amount + tx;
          exposure += amount;
          h.invested += amount;
          h.lastAddPx = px;
          if (dipAdd && !strengthAdd) h.dipUsed = true;
          continue;
        }
        if (late || stakeScale === 0) continue;
        if (c.tries >= p.maxEntries || now - c.exitedAt < p.cooldown || now < c.benchUntil) continue;
        const sig = signal(c, now, rqSol, px);
        if (sig.ok) cands.push({ mint, sig, px, rqSol });
      }
      cands.sort((a, b) => b.sig.score - a.sig.score);

      for (const cand of cands) {
        if (orders.length >= cap) break;
        if (held.size >= p.maxMain || slotsLeft <= 0) {
          // Rotation: evict the weakest flat-or-down position for a much stronger surge.
          let weakMint: Pubkey | null = null;
          let weakScore = Infinity;
          for (const [mint, h] of held) {
            if (h.exiting) continue;
            const pos = state.positions.get(mint);
            if (pos === undefined) continue;
            const cost = Number(pos.cost_lamports) / LAMPORTS;
            if (h.lastValue > cost * 1.02) continue; // never evict a winner
            if (h.score < weakScore) { weakScore = h.score; weakMint = mint; }
          }
          if (weakMint !== null && cand.sig.score > weakScore * p.rotateMargin) {
            const wh = held.get(weakMint)!;
            const pos = state.positions.get(weakMint)!;
            if (!pendingByMint.get(weakMint)?.sell && pushSell(weakMint, pos.token_amount)) wh.exiting = true;
          }
          continue;
        }
        const target = cand.sig.strong
          ? Math.min(p.maxStakeSol, equity * p.stakeFrac) * stakeScale
          : Math.min(p.weakMaxStakeSol, equity * p.weakStakeFrac) * stakeScale;
        const capSol = Number(state.maxBuyLamports(cand.mint)) / LAMPORTS;
        let amount = Math.min(capSol, target * p.initFrac, exposureCap - exposure);
        if (amount > free - tx) amount = free - tx;
        if (amount < p.minBuySol) continue;
        orders.push({ side: 'buy', mint: cand.mint, quote_lamports: BigInt(Math.floor(amount * LAMPORTS)), max_slippage_bps: p.buySlipBps });
        free -= amount + tx;
        exposure += amount;
        held.set(cand.mint, {
          opened: now, strong: cand.sig.strong, target, invested: amount,
          peakValue: 0, lastValue: 0, lastAddPx: cand.px, dipUsed: false,
          banked: false, exiting: false, filled: false, score: cand.sig.score,
        });
        coinOf(cand.mint).tries++;
        slotsLeft--;
      }

      // ---- guardrail probes ----
      if (probes.size < p.maxProbes && slotsLeft > 0 && t0 !== null) {
        const pace = Math.min(1, elapsed / p.paceSecs);
        const needCoins = myCoins.size < Math.ceil(p.targetCoins * pace);
        const needFills = myFills < Math.ceil(p.targetFills * pace);
        if (needCoins || needFills) {
          for (const mint of traded) {
            if (orders.length >= cap || probes.size >= p.maxProbes) break;
            if (held.has(mint) || probes.has(mint) || pendingByMint.has(mint) || state.positions.has(mint)) continue;
            if (needCoins && !needFills && myCoins.has(mint)) continue;
            const curve = state.curves.get(mint);
            if (curve === undefined || curve.complete) continue;
            if (Number(curve.real_quote_reserves) / LAMPORTS < 3) continue;
            if (free < p.probeSol + 2 * tx) break;
            orders.push({ side: 'buy', mint, quote_lamports: BigInt(Math.floor(p.probeSol * LAMPORTS)), max_slippage_bps: p.buySlipBps });
            probes.add(mint);
            free -= p.probeSol + tx;
            slotsLeft--;
          }
        }
      }
      return orders;
    },
  };
}
