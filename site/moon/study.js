// Doge Moon: the study panels in plain words. Pure functions, no DOM; every formula here is written out on the page
// ("How the numbers are worked out") and checked by hand in tools/moon-tests. Wording is calm and describes what the
// data shows. Nothing here says what anyone should do.
import { sma, rsi, atr, indexAt, drawdown } from './indicators.js?v=202612022138';

const DAY = 86400000;
export const NOT_A_SIGNAL = 'This describes the chart as it is. It is not a signal to buy or sell.';

/* ---------- "What the chart is doing" ---------- */

/** The five direction checks on the newest candle (index `end`, default the last one). Each is {id, label, pass, detail};
 *  pass is null when there are not enough candles for it. count = checks passed; direction: 4-5 'up', 0-1 'down',
 *  2-3 'sideways' (null when fewer than three checks can be made). */
export function directionChecks(candles, end = candles.length - 1) {
  const C = candles, i = end;
  const m20 = sma(C.slice(0, i + 1), 20), m50 = sma(C.slice(0, i + 1), 50);
  const at = (arr, j) => (j >= 0 && j < arr.length ? arr[j] : null);
  const c = C[i] ? C[i].c : null, c5 = i >= 5 ? C[i - 5].c : null;
  const a20 = at(m20, i), a50 = at(m50, i), a20p = at(m20, i - 5);
  let volPass = null;
  if (i >= 24 && c5 != null) {
    let last5 = 0, prior = 0;
    for (let j = i - 4; j <= i; j++) last5 += C[j].v;
    for (let j = i - 24; j <= i - 5; j++) prior += C[j].v;
    volPass = last5 / 5 > prior / 20 && c > c5;
  }
  const checks = [
    { id: 'above20', label: 'Price is above its 20-candle average', pass: a20 == null || c == null ? null : c > a20 },
    { id: 'short-long', label: 'The 20-candle average is above the 50-candle average', pass: a20 == null || a50 == null ? null : a20 > a50 },
    { id: 'rising', label: 'The 20-candle average is rising (higher than 5 candles ago)', pass: a20 == null || a20p == null ? null : a20 > a20p },
    { id: 'higher5', label: 'Price is higher than 5 candles ago', pass: c5 == null ? null : c > c5 },
    { id: 'volume', label: 'Volume is above usual while price rises (last 5 candles against the 20 before)', pass: volPass },
  ];
  const made = checks.filter((x) => x.pass != null);
  const count = made.filter((x) => x.pass).length;
  const direction = made.length < 3 ? null : count >= 4 ? 'up' : count <= 1 ? 'down' : 'sideways';
  return { checks, count, made: made.length, direction };
}

/** The Doge helper's one line (Doge-speak, calm, no advice). */
export function helperLine(direction) {
  return {
    up: 'Doge is going up. Such climb, very calm.',
    down: 'Doge is going down. Much patience.',
    sideways: 'Doge is going sideways. Much wait.',
  }[direction] || 'Doge is still reading the chart. Much loading.';
}
export function directionWords(d) {
  if (!d.direction) return 'Not enough candles yet to say.';
  const word = { up: 'Going up', down: 'Going down', sideways: 'Going sideways' }[d.direction];
  return `${word}: ${d.count} of ${d.made} checks point up.`;
}

/** Trend from the 50-candle average: price above it and the average rising = uptrend; below and falling = downtrend;
 *  anything else = no clear trend. Also how many candles in a row price has closed on its current side. */
export function trend(candles, end = candles.length - 1) {
  const m = sma(candles.slice(0, end + 1), 50), i = end;
  if (i < 59 || m[i] == null || m[i - 10] == null) return { kind: null, text: 'Not enough candles yet (needs 60).' };
  const above = candles[i].c > m[i], rising = m[i] > m[i - 10];
  let run = 0;
  for (let j = i; j >= 0 && m[j] != null && (candles[j].c > m[j]) === above; j--) run++;
  const kind = above && rising ? 'up' : !above && !rising ? 'down' : 'none';
  const side = above ? 'above' : 'below', slope = rising ? 'rising' : 'falling';
  const text = kind === 'up' ? `Uptrend: price has closed above its 50-candle average for ${run} candle${run === 1 ? '' : 's'}, and that average is rising.`
    : kind === 'down' ? `Downtrend: price has closed below its 50-candle average for ${run} candle${run === 1 ? '' : 's'}, and that average is falling.`
    : `No clear trend: price is ${side} its 50-candle average, but the average is ${slope}.`;
  return { kind, run, above, rising, text };
}

/** RSI (14) in words. */
export function momentum(value) {
  if (value == null || !Number.isFinite(value)) return { zone: null, text: 'Not enough candles yet (needs 15).' };
  const v = Math.round(value);
  if (value < 30) return { zone: 'weak', value, text: `Weak: RSI ${v} of 100. Losses have been much bigger than gains over the last 14 candles (under 30 is often called "oversold").` };
  if (value < 45) return { zone: 'soft', value, text: `Soft: RSI ${v} of 100. Losses have been a little bigger than gains over the last 14 candles.` };
  if (value <= 55) return { zone: 'neutral', value, text: `Neutral: RSI ${v} of 100. Gains and losses have been about even over the last 14 candles.` };
  if (value <= 70) return { zone: 'firm', value, text: `Firm: RSI ${v} of 100. Gains have been a little bigger than losses over the last 14 candles.` };
  return { zone: 'strong', value, text: `Strong: RSI ${v} of 100. Gains have been much bigger than losses over the last 14 candles (over 70 is often called "overbought").` };
}

/** Where the last close sits between the lowest low and the highest high of the last n candles (0 = at the low, 1 = at the high). */
export function rangePosition(candles, n = 50, end = candles.length - 1) {
  const from = Math.max(0, end - n + 1);
  if (end < 1) return null;
  let lo = Infinity, hi = -Infinity;
  for (let j = from; j <= end; j++) { if (candles[j].l < lo) lo = candles[j].l; if (candles[j].h > hi) hi = candles[j].h; }
  const c = candles[end].c, pos = hi > lo ? (c - lo) / (hi - lo) : 0.5;
  const where = pos < 0.2 ? 'Near the bottom' : pos < 0.4 ? 'In the lower part' : pos <= 0.6 ? 'In the middle' : pos <= 0.8 ? 'In the upper part' : 'Near the top';
  return { pos, lo, hi, n: end - from + 1, where };
}

/** Volatility: ATR (14) as a share of the price, against its own median over the last 100 candles. */
export function volatility(candles, end = candles.length - 1) {
  const a = atr(candles.slice(0, end + 1), 14);
  if (a[end] == null) return { level: null };
  const now = a[end] / candles[end].c;
  const hist = [];
  for (let j = Math.max(13, end - 99); j <= end; j++) if (a[j] != null) hist.push(a[j] / candles[j].c);
  const usual = median(hist);
  const ratio = usual > 0 ? now / usual : 1;
  const level = ratio < 0.75 ? 'calm' : ratio > 1.33 ? 'lively' : 'normal';
  return { level, now, usual, ratio };
}

export function median(list) {
  const v = list.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/* ---------- "On the chart" ---------- */

/** H (highest high in view), L (lowest low in view), N (the newest close in view), and the legs between them in time
 *  order with their percentage moves: from the earlier of H/L to the later, then from the later to N. */
export function markers(candles, a, b) {
  a = Math.max(0, a); b = Math.min(candles.length - 1, b);
  if (b < a) return null;
  let hi = a, lo = a;
  for (let i = a; i <= b; i++) { if (candles[i].h > candles[hi].h) hi = i; if (candles[i].l < candles[lo].l) lo = i; }
  const H = { key: 'H', i: hi, price: candles[hi].h, t: candles[hi].t };
  const L = { key: 'L', i: lo, price: candles[lo].l, t: candles[lo].t };
  const N = { key: 'N', i: b, price: candles[b].c, t: candles[b].t };
  const [first, second] = hi <= lo ? [H, L] : [L, H];
  const legs = [];
  if (second.i !== first.i) legs.push({ from: first.key, to: second.key, pct: second.price / first.price - 1, candles: second.i - first.i });
  if (N.i !== second.i || N.price !== second.price) legs.push({ from: second.key, to: 'N', pct: N.price / second.price - 1, candles: N.i - second.i });
  return { H, L, N, legs, first: first.key };
}

/** The candle with the biggest move from its open to its close (either way). */
export function biggestMove(candles, a, b) {
  let best = -1, size = -1;
  for (let i = Math.max(0, a); i <= Math.min(candles.length - 1, b); i++) {
    const m = Math.abs(candles[i].c / candles[i].o - 1); if (m > size) { size = m; best = i; }
  }
  return best < 0 ? null : { i: best, t: candles[best].t, pct: candles[best].c / candles[best].o - 1 };
}

/** The candle with the most volume, and how many times the average volume in view that was. */
export function busiest(candles, a, b) {
  let best = -1, sum = 0, n = 0;
  for (let i = Math.max(0, a); i <= Math.min(candles.length - 1, b); i++) { sum += candles[i].v; n++; if (best < 0 || candles[i].v > candles[best].v) best = i; }
  if (best < 0) return null;
  const avg = sum / n;
  return { i: best, t: candles[best].t, v: candles[best].v, ratio: avg > 0 ? candles[best].v / avg : null };
}

/** Longest runs of green candles (close > open) and red candles (close < open) in view; ties go to the most recent. */
export function longestRuns(candles, a, b) {
  const out = { green: null, red: null };
  let kind = null, start = 0;
  const close = (end) => {
    if (!kind) return;
    const len = end - start + 1, cur = out[kind];
    if (!cur || len >= cur.len) out[kind] = { start, end, len, pct: candles[end].c / candles[start].o - 1, t0: candles[start].t, t1: candles[end].t };
  };
  for (let i = Math.max(0, a); i <= Math.min(candles.length - 1, b); i++) {
    const k = candles[i], now = k.c > k.o ? 'green' : k.c < k.o ? 'red' : null;
    if (now !== kind) { close(i - 1); kind = now; start = i; }
  }
  close(Math.min(candles.length - 1, b));
  return out;
}

/* ---------- "The numbers, in plain words" ---------- */

/** "$100 of DOGE bought a day ago would be worth $98.79 now." For BTC pairs the example is 0.01 BTC. */
export function changeExample(change, quote) {
  if (!Number.isFinite(change)) return null;
  const base = quote === 'BTC' ? 0.01 : 100;
  return { base, now: base * (1 + change) };
}

/** Where price sits between a low and a high (0..1). */
export const between = (p, lo, hi) => (hi > lo ? Math.min(1, Math.max(0, (p - lo) / (hi - lo))) : 0.5);

/** 24 h volume against the usual: the median daily volume of the last 30 complete days. */
export function volumeVsUsual(vol24, daily, now) {
  const done = daily.filter((k) => k.t + DAY <= now).slice(-30).map((k) => k.v);
  const usual = median(done);
  if (!(usual > 0) || !Number.isFinite(vol24)) return null;
  const ratio = vol24 / usual;
  const words = ratio < 0.6 ? 'quiet' : ratio < 0.85 ? 'a little quieter than usual' : ratio <= 1.2 ? 'about normal' : ratio <= 2 ? 'busier than usual' : 'very busy';
  return { usual, ratio, words, days: done.length };
}

/** Change of the price against the daily close d days before the newest daily candle (7, 30, 90, 365). */
export function changesOver(daily, price, days = [7, 30, 90, 365]) {
  const out = {};
  if (!daily.length) return out;
  const last = daily[daily.length - 1];
  for (const d of days) {
    const t = last.t - d * DAY;
    if (t < daily[0].t) { out[d] = null; continue; }
    const k = daily[indexAt(daily, t)];
    out[d] = Math.abs(k.t - t) <= DAY / 2 ? { pct: price / k.c - 1, from: k.c, t: k.t } : null;
  }
  return out;
}

/** The highest high in the data (all-time high of this source), how far below it the price is, and the cycle low:
 *  the lowest low since that high. */
export function athInfo(daily, price, now = Date.now()) {
  if (!daily.length) return null;
  let hi = 0;
  for (let i = 1; i < daily.length; i++) if (daily[i].h > daily[hi].h) hi = i;
  let lo = hi;
  for (let i = hi; i < daily.length; i++) if (daily[i].l < daily[lo].l) lo = i;
  return {
    ath: daily[hi].h, athT: daily[hi].t, fromAth: price / daily[hi].h - 1, daysSince: Math.floor((now - daily[hi].t) / DAY),
    low: daily[lo].l, lowT: daily[lo].t, fromLow: price / daily[lo].l - 1, since: daily[0].t,
  };
}

/** What 1, 100 and 10,000 DOGE are worth at a price. */
export const worth = (price, amounts = [1, 100, 10000]) => amounts.map((n) => ({ n, value: n * price }));

/* ---------- Other views ---------- */

/** Daily % change: close / previous close - 1 (the first day: close / open - 1). */
export function dailyReturns(daily) {
  return daily.map((k, i) => ({ t: k.t, r: i === 0 ? k.c / k.o - 1 : k.c / daily[i - 1].c - 1 }));
}

/** Month-by-year returns: each month = its last close / the last close of the month before - 1 (the first month in
 *  the data starts from its first open). Averages per month are plain means of the years that have that month. */
export function monthlyReturns(daily) {
  const months = new Map(); // 'YYYY-M' -> {y, m, first, last}
  for (const k of daily) {
    const d = new Date(k.t), y = d.getUTCFullYear(), m = d.getUTCMonth(), key = y * 12 + m;
    const e = months.get(key); if (!e) months.set(key, { y, m, key, open: k.o, close: k.c, firstT: k.t, lastT: k.t }); else { e.close = k.c; e.lastT = k.t; }
  }
  const list = [...months.values()].sort((a, b) => a.key - b.key);
  const years = {};
  let prev = null;
  for (const e of list) {
    const ref = prev && prev.key === e.key - 1 ? prev.close : e.open;
    const r = e.close / ref - 1;
    (years[e.y] = years[e.y] || new Array(12).fill(null))[e.m] = r;
    prev = e;
  }
  const avg = [], med = [], up = [], count = [];
  for (let m = 0; m < 12; m++) {
    const vals = Object.values(years).map((row) => row[m]).filter((v) => v != null);
    count[m] = vals.length; up[m] = vals.filter((v) => v > 0).length;
    avg[m] = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
    med[m] = median(vals);
  }
  // whole years: last close of the year / last close of the year before - 1 (first year from its first open)
  const yearly = {};
  const ys = Object.keys(years).map(Number).sort((a, b) => a - b);
  for (const y of ys) {
    const inYear = list.filter((e) => e.y === y), before = list.filter((e) => e.y === y - 1);
    const ref = before.length ? before[before.length - 1].close : inYear[0].open;
    yearly[y] = inYear[inYear.length - 1].close / ref - 1;
  }
  return { years, avg, med, up, count, yearly };
}

/** The largest rises (dir 'up') or falls ('down') within a window of `days` candles: for every start day, the best
 *  later close inside the window; then the biggest ones that do not overlap, largest first. */
export function bigMoves(daily, { days = 90, count = 5, dir = 'up' } = {}) {
  const cands = [];
  for (let i = 0; i < daily.length - 1; i++) {
    let best = -1;
    for (let j = i + 1; j <= Math.min(daily.length - 1, i + days); j++) {
      if (best < 0 || (dir === 'up' ? daily[j].c > daily[best].c : daily[j].c < daily[best].c)) best = j;
    }
    const pct = daily[best].c / daily[i].c - 1;
    if ((dir === 'up' && pct > 0) || (dir === 'down' && pct < 0)) cands.push({ i, j: best, pct });
  }
  cands.sort((a, b) => (dir === 'up' ? b.pct - a.pct : a.pct - b.pct));
  const used = [], out = [];
  for (const c of cands) {
    if (used.some(([a, b]) => c.i <= b && c.j >= a)) continue;
    used.push([c.i, c.j]);
    out.push({ from: daily[c.i].t, to: daily[c.j].t, fromPrice: daily[c.i].c, toPrice: daily[c.j].c, pct: c.pct, days: Math.round((daily[c.j].t - daily[c.i].t) / DAY) });
    if (out.length >= count) break;
  }
  return out;
}

/** Drawdown curve and time since the highest close. */
export function cycles(daily, now = Date.now()) {
  const dd = drawdown(daily);
  let peak = 0; for (let i = 1; i < daily.length; i++) if (daily[i].c >= daily[peak].c) peak = i;
  let worst = 0; for (let i = 1; i < dd.length; i++) if (dd[i] < dd[worst]) worst = i;
  return { dd, peakT: daily.length ? daily[peak].t : null, peakClose: daily.length ? daily[peak].c : null, daysSincePeak: daily.length ? Math.floor((now - daily[peak].t) / DAY) : null, now: dd[dd.length - 1], worst: dd[worst], worstT: daily.length ? daily[worst].t : null };
}

/** "If you had bought `amount` of the quote currency of DOGE on a day": at that UTC day's close, valued at `price` now. */
export function whatIf(daily, dayT, amount, price) {
  if (!daily.length || !(amount > 0) || !(price > 0)) return { ok: false, reason: 'input' };
  if (dayT < daily[0].t) return { ok: false, reason: 'before', first: daily[0].t };
  if (dayT > daily[daily.length - 1].t) return { ok: false, reason: 'after', last: daily[daily.length - 1].t };
  const k = daily[indexAt(daily, dayT)];
  if (Math.abs(k.t - dayT) > DAY / 2) return { ok: false, reason: 'gap' };
  const coins = amount / k.c, value = coins * price;
  return { ok: true, t: k.t, buyPrice: k.c, coins, value, pct: value / amount - 1, amount, price };
}

/** Converter: rates are "how much of X one DOGE is worth" ({DOGE: 1, USD: 0.059, EUR: 0.054, BTC: 0.00000099}). */
export function convert(amount, from, to, rates) {
  if (!Number.isFinite(amount) || !(rates[from] > 0) || !(rates[to] > 0)) return null;
  return (amount / rates[from]) * rates[to];
}

/* ---------- On-chain ---------- */

export const BLOCK_AIM = 60000;              // Dogecoin aims for one block a minute
export const REWARD = 10000;                  // DOGE per block since block 600,000 (fixed, no halvings)
export const BLOCKS_PER_YEAR = 525600;        // 60 x 24 x 365
export const NEW_PER_YEAR = REWARD * BLOCKS_PER_YEAR; // 5,256,000,000

/** The "next block" clock: time since the last block against the one-minute aim. */
export function blockClock(lastBlockMs, now) {
  if (!Number.isFinite(lastBlockMs)) return null;
  const elapsed = Math.max(0, now - lastBlockMs);
  const words = elapsed < BLOCK_AIM ? 'within the usual minute' : elapsed < 3 * BLOCK_AIM ? 'a little longer than average' : 'a longer gap than average';
  return { elapsed, fraction: Math.min(1, elapsed / BLOCK_AIM), over: elapsed > BLOCK_AIM, words };
}

/** Coins issued up to and including block h, from Dogecoin Core's reward rules (src/dogecoin.cpp):
 *  blocks 1-144,999 paid a random 1..(1,000,000 >> halvings) DOGE (counted here at its average), then fixed rewards
 *  halving every 100,000 blocks from 250,000, and 10,000 DOGE per block from block 600,000. An estimate: the early
 *  random rewards are averaged and lost or burned coins are not subtracted. */
export function supplyAt(h) {
  if (!(h >= 0)) return null;
  let s = 0;
  const seg = (from, to, each) => { if (h >= from) s += (Math.min(h, to) - from + 1) * each; };
  seg(1, 99999, 500000.5);
  seg(100000, 144999, 250000.5);
  seg(145000, 199999, 250000);
  seg(200000, 299999, 125000);
  seg(300000, 399999, 62500);
  seg(400000, 499999, 31250);
  seg(500000, 599999, 15625);
  if (h >= 600000) s += (h - 600000 + 1) * 10000;
  return s;
}

/** New supply per year and what share of all coins that is now and a year from now (the share falls every year
 *  because the yearly amount is fixed while the total grows). */
export function inflation(supply) {
  if (!(supply > 0)) return null;
  return { perYear: NEW_PER_YEAR, now: NEW_PER_YEAR / supply, nextYear: NEW_PER_YEAR / (supply + NEW_PER_YEAR) };
}

/** Rough block height at a time from a known block and one block a minute (used only when Blockchair is missing). */
export const heightAt = (known, knownT, t) => Math.round(known + (t - knownT) / BLOCK_AIM);

/* ---------- alerts ---------- */
/** Does a price alert fire between two prices? 'above' fires when the price reaches the level from below (or is
 *  already at or over it on the first price seen, e.g. it crossed while the page was closed); 'below' the mirror. */
export function alertFires(alert, prev, price) {
  if (!(price > 0) || !(alert.level > 0)) return false;
  if (alert.dir === 'above') return price >= alert.level && (prev == null || prev < alert.level);
  if (alert.dir === 'below') return price <= alert.level && (prev == null || prev > alert.level);
  return false;
}
