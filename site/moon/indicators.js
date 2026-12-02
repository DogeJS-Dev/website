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
