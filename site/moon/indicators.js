// Doge Moon Predictor: the market maths. Pure functions, no DOM, unit-tested in tools/moon-tests.
// A candle is {t, o, h, l, c, v, q?}: t = open time in ms (UTC), prices in the quote currency, v = volume in DOGE,
// q = volume in the quote currency when the exchange reports it.

/** Simple moving average of closes over n candles; null until n candles exist. */
export function sma(candles, n) {
  const out = new Array(candles.length).fill(null);
  if (!(n > 0)) return out;
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].c;
    if (i >= n) sum -= candles[i - n].c;
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

/** RSI with Wilder's smoothing (the usual 14-period RSI). null for the first n candles.
 *  avgGain/avgLoss start as the plain average of the first n changes, then avg = (prev * (n - 1) + now) / n.
 *  RSI = 100 - 100 / (1 + avgGain / avgLoss); 100 when there were no losses, 50 when nothing moved. */
export function rsi(candles, n = 14) {
  const out = new Array(candles.length).fill(null);
  if (candles.length <= n) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = candles[i].c - candles[i - 1].c;
    if (d > 0) gain += d; else loss -= d;
  }
  gain /= n; loss /= n;
  out[n] = value(gain, loss);
  for (let i = n + 1; i < candles.length; i++) {
    const d = candles[i].c - candles[i - 1].c;
    gain = (gain * (n - 1) + (d > 0 ? d : 0)) / n;
    loss = (loss * (n - 1) + (d < 0 ? -d : 0)) / n;
    out[i] = value(gain, loss);
  }
  return out;
  function value(g, l) {
    if (l === 0) return g === 0 ? 50 : 100;
    return 100 - 100 / (1 + g / l);
  }
}

/** Drawdown of each close from the highest close so far, as a fraction (0 = at the peak, -0.5 = half way down). */
export function drawdown(candles) {
  const out = new Array(candles.length);
  let peak = -Infinity;
  for (let i = 0; i < candles.length; i++) {
    if (candles[i].c > peak) peak = candles[i].c;
    out[i] = peak > 0 ? candles[i].c / peak - 1 : 0;
  }
  return out;
}

/** The highest high in the candles and when it happened. */
export function allTimeHigh(candles) {
  let best = null;
  for (const k of candles) if (!best || k.h > best.h) best = k;
  return best ? { price: best.h, t: best.t } : null;
}

/** Price scale: value -> pixel y (top = 0). Log scale needs positive min/max. */
export function makeScale(min, max, top, bottom, log) {
  if (log) {
    const a = Math.log(min), b = Math.log(max), span = b - a || 1;
    return {
      y: (p) => bottom - ((Math.log(p) - a) / span) * (bottom - top),
      p: (y) => Math.exp(a + ((bottom - y) / (bottom - top)) * span),
    };
  }
  const span = max - min || 1;
  return {
    y: (p) => bottom - ((p - min) / span) * (bottom - top),
    p: (y) => min + ((bottom - y) / (bottom - top)) * span,
  };
}

/** "Nice" tick values between min and max (about count of them). For log scales, 1-2-5 steps per decade. */
export function ticks(min, max, count, log) {
  if (!(max > min)) return [min];
  if (log && min > 0) {
    const out = [];
    const lo = Math.floor(Math.log10(min)), hi = Math.ceil(Math.log10(max));
    const steps = hi - lo <= 1 ? [1, 1.5, 2, 3, 4, 5, 6, 8] : hi - lo <= 3 ? [1, 2, 5] : [1];
    for (let e = lo; e <= hi; e++) for (const s of steps) { const v = s * 10 ** e; if (v >= min && v <= max) out.push(+v.toPrecision(6)); }
    if (out.length >= 2) return thin(out, count);
  }
  const raw = (max - min) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(+v.toPrecision(12));
  return out;
  function thin(a, n) { if (a.length <= n * 1.6) return a; const k = Math.ceil(a.length / n); return a.filter((_, i) => i % k === 0); }
}

/** Groups candles into longer ones: every candle whose start falls in the same bucket is merged.
 *  bucketOf(t) returns the bucket's start time. Used for 1h -> 4h and 1D -> 1W (weeks start Monday 00:00 UTC). */
export function resample(candles, bucketOf) {
  const out = [];
  let cur = null;
  for (const k of candles) {
    const b = bucketOf(k.t);
    if (!cur || cur.t !== b) { cur = { t: b, o: k.o, h: k.h, l: k.l, c: k.c, v: k.v }; if (k.q != null) cur.q = k.q; out.push(cur); }
    else { if (k.h > cur.h) cur.h = k.h; if (k.l < cur.l) cur.l = k.l; cur.c = k.c; cur.v += k.v; if (k.q != null) cur.q = (cur.q || 0) + k.q; }
  }
  return out;
}
export const bucket4h = (t) => t - (t % (4 * 3600000));
/** Monday 00:00 UTC of the week holding t (1970-01-01 was a Thursday, hence the 3-day shift). */
export const bucketWeek = (t) => { const d = 86400000, w = 7 * d; return t - ((t + 3 * d) % w); };

/** Merges new candles into old ones by open time (new wins), keeps the order and drops duplicates. */
export function mergeCandles(old, fresh) {
  if (!old.length) return fresh.slice();
  if (!fresh.length) return old.slice();
  const map = new Map();
  for (const k of old) map.set(k.t, k);
  for (const k of fresh) map.set(k.t, k);
  return [...map.values()].sort((a, b) => a.t - b.t);
}

/** Change over the last 24 hours from hourly candles: {change, volume, high, low, from, to}. */
export function last24h(hourly, now = Date.now()) {
  if (!hourly.length) return null;
  const since = now - 24 * 3600000;
  const win = hourly.filter((k) => k.t >= since - 3600000 + 1);
  if (!win.length) return null;
  const first = win[0], last = win[win.length - 1];
  let v = 0, vq = 0, h = -Infinity, l = Infinity;
  for (const k of win) { v += k.v; vq += k.q != null ? k.q : k.v * (k.h + k.l + k.c) / 3; if (k.h > h) h = k.h; if (k.l < l) l = k.l; }
  return { change: last.c / first.o - 1, volume: v, volumeQuote: vq, high: h, low: l, price: last.c, from: first.t, to: last.t };
}

/** Index of the candle whose time is closest to t (candles sorted by t); -1 when empty. */
export function indexAt(candles, t) {
  let lo = 0, hi = candles.length - 1;
  if (hi < 0) return -1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (candles[m].t < t) lo = m + 1; else hi = m; }
  if (lo > 0 && Math.abs(candles[lo - 1].t - t) < Math.abs(candles[lo].t - t)) lo--;
  return lo;
}

/* ---------- more indicators (round AK). Each is causal: a value at candle i uses candles 0..i only. ---------- */

/** Exponential moving average of a list of numbers (nulls are skipped until the first n values exist).
 *  Seeded with the simple average of the first n values, then ema = value * k + previous * (1 - k), k = 2 / (n + 1). */
export function emaValues(vals, n) {
  const out = new Array(vals.length).fill(null);
  if (!(n > 0)) return out;
  const k = 2 / (n + 1);
  let seen = 0, sum = 0, prev = null;
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i];
    if (v == null || !Number.isFinite(v)) continue;
    if (prev == null) {
      sum += v; seen++;
      if (seen === n) { prev = sum / n; out[i] = prev; }
      continue;
    }
    prev = v * k + prev * (1 - k); out[i] = prev;
  }
  return out;
}
export const ema = (candles, n) => emaValues(candles.map((k) => k.c), n);

/** Bollinger bands: middle = MA n of closes, upper/lower = middle +/- mult x the population standard deviation of
 *  the same n closes (the usual 20, 2). */
export function bollinger(candles, n = 20, mult = 2) {
  const len = candles.length, mid = new Array(len).fill(null), up = new Array(len).fill(null), lo = new Array(len).fill(null);
  let sum = 0, sq = 0;
  for (let i = 0; i < len; i++) {
    const c = candles[i].c; sum += c; sq += c * c;
    if (i >= n) { const o = candles[i - n].c; sum -= o; sq -= o * o; }
    if (i >= n - 1) {
      const m = sum / n; const sd = Math.sqrt(Math.max(0, sq / n - m * m));
      mid[i] = m; up[i] = m + mult * sd; lo[i] = m - mult * sd;
    }
  }
  return { mid, up, lo };
}

/** MACD: EMA fast of closes minus EMA slow; signal = EMA (signal) of the MACD line; histogram = MACD - signal. */
export function macd(candles, fast = 12, slow = 26, signal = 9) {
  const f = ema(candles, fast), s = ema(candles, slow);
  const line = f.map((v, i) => (v != null && s[i] != null ? v - s[i] : null));
  const sig = emaValues(line, signal);
  const hist = line.map((v, i) => (v != null && sig[i] != null ? v - sig[i] : null));
  return { line, signal: sig, hist };
}

/** True range of each candle: the largest of high - low, |high - previous close|, |low - previous close|
 *  (the first candle has no previous close, so its true range is high - low). */
export function trueRange(candles) {
  return candles.map((k, i) => {
    if (i === 0) return k.h - k.l;
    const pc = candles[i - 1].c;
    return Math.max(k.h - k.l, Math.abs(k.h - pc), Math.abs(k.l - pc));
  });
}
/** Average true range with Wilder's smoothing: the first value (at candle n) is the plain average of the first n true
 *  ranges, then atr = (previous x (n - 1) + true range) / n. */
export function atr(candles, n = 14) {
  const tr = trueRange(candles), out = new Array(candles.length).fill(null);
  if (candles.length < n) return out;
  let a = 0; for (let i = 0; i < n; i++) a += tr[i]; a /= n; out[n - 1] = a;
  for (let i = n; i < candles.length; i++) { a = (a * (n - 1) + tr[i]) / n; out[i] = a; }
  return out;
}

/** Volume-weighted average price, restarted at the start of each session (a UTC day by default):
 *  sum(typical price x volume) / sum(volume) since the session began, typical price = (high + low + close) / 3. */
export function vwap(candles, sessionOf = (t) => t - (t % 86400000)) {
  const out = new Array(candles.length).fill(null);
  let s = null, pv = 0, vv = 0;
  for (let i = 0; i < candles.length; i++) {
    const k = candles[i], ses = sessionOf(k.t);
    if (ses !== s) { s = ses; pv = 0; vv = 0; }
    const tp = (k.h + k.l + k.c) / 3; pv += tp * k.v; vv += k.v;
    out[i] = vv > 0 ? pv / vv : tp;
  }
  return out;
}

/** Heikin-Ashi candles: close = (o + h + l + c) / 4; open = (previous HA open + previous HA close) / 2, the first
 *  one (o + c) / 2; high = max(h, HA open, HA close); low = min(l, HA open, HA close). Volume and time unchanged. */
export function heikinAshi(candles) {
  const out = new Array(candles.length);
  for (let i = 0; i < candles.length; i++) {
    const k = candles[i];
    const c = (k.o + k.h + k.l + k.c) / 4;
    const o = i === 0 ? (k.o + k.c) / 2 : (out[i - 1].o + out[i - 1].c) / 2;
    out[i] = { t: k.t, o, h: Math.max(k.h, o, c), l: Math.min(k.l, o, c), c, v: k.v };
  }
  return out;
}

/** Simple moving average of any list of numbers (nulls count as gaps: the average restarts after one). */
export function smaValues(vals, n) {
  const out = new Array(vals.length).fill(null);
  let sum = 0, run = 0;
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i];
    if (v == null || !Number.isFinite(v)) { sum = 0; run = 0; continue; }
    sum += v; run++;
    if (run > n) { sum -= vals[i - n]; run = n; }
    if (run === n) out[i] = sum / n;
  }
  return out;
}

/** Natural-log returns between consecutive closes: r[i] = ln(c[i] / c[i-1]); r[0] = null. */
export function logReturns(closes) {
  return closes.map((c, i) => (i === 0 || !(c > 0) || !(closes[i - 1] > 0) ? null : Math.log(c / closes[i - 1])));
}

/** Pearson correlation of two equal-length lists (nulls skipped pairwise). null when fewer than 3 pairs or no spread. */
export function correlation(a, b) {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i]; if (x == null || y == null) continue;
    n++; sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y;
  }
  if (n < 3) return null;
  const cov = sab - (sa * sb) / n, va = saa - (sa * sa) / n, vb = sbb - (sb * sb) / n;
  if (!(va > 0) || !(vb > 0)) return null;
  return cov / Math.sqrt(va * vb);
}
/** Rolling correlation over the last n values at each point (null until n values exist). */
export function rollingCorrelation(a, b, n) {
  const out = new Array(a.length).fill(null);
  for (let i = n - 1; i < a.length; i++) out[i] = correlation(a.slice(i - n + 1, i + 1), b.slice(i - n + 1, i + 1));
  return out;
}

/** Sample standard deviation (n - 1) of a list; null for fewer than 2 values. */
export function stdev(vals) {
  const v = vals.filter((x) => x != null && Number.isFinite(x));
  if (v.length < 2) return null;
  const m = v.reduce((s, x) => s + x, 0) / v.length;
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1));
}
/** Rolling volatility: the sample standard deviation of the last n log returns, scaled to a year
 *  (x square root of periodsPerYear: 365 for daily candles, crypto trades every day). */
export function rollingVolatility(candles, n = 30, periodsPerYear = 365) {
  const r = logReturns(candles.map((k) => k.c)), out = new Array(candles.length).fill(null);
  for (let i = n; i < candles.length; i++) { const s = stdev(r.slice(i - n + 1, i + 1)); out[i] = s == null ? null : s * Math.sqrt(periodsPerYear); }
  return out;
}

/** Pairs two candle lists by open time: {t, a, b} for every time both have (both sorted by time). */
export function alignByTime(a, b) {
  const out = []; let j = 0;
  for (let i = 0; i < a.length; i++) {
    while (j < b.length && b[j].t < a[i].t) j++;
    if (j < b.length && b[j].t === a[i].t) out.push({ t: a[i].t, a: a[i], b: b[j] });
  }
  return out;
}

/** Folds one live trade {t, p, q} into the candles (in place) and returns what happened: 'update' (the newest candle
 *  moved), 'new' (a new candle was started), or 'old' (the trade is older than the newest candle: ignored). */
export function applyTrade(candles, trade, bucketOf) {
  if (!candles.length || !(trade.p > 0) || !Number.isFinite(trade.t)) return 'old';
  const last = candles[candles.length - 1], b = bucketOf(trade.t), q = trade.q > 0 ? trade.q : 0;
  if (b < last.t) return 'old';
  if (b === last.t) {
    last.c = trade.p; if (trade.p > last.h) last.h = trade.p; if (trade.p < last.l) last.l = trade.p; last.v += q;
    if (last.q != null) last.q += q * trade.p;
    return 'update';
  }
  const k = { t: b, o: last.c, h: Math.max(last.c, trade.p), l: Math.min(last.c, trade.p), c: trade.p, v: q };
  if (last.q != null) k.q = q * trade.p;
  candles.push(k);
  return 'new';
}

/** Start of the candle holding time t for a step in ms (weeks start Monday 00:00 UTC). */
export function bucketFor(step) {
  if (step === 7 * 86400000) return bucketWeek;
  return (t) => t - (t % step);
}
