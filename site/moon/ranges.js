// Doge Moon: "What could happen? (who can know)", answered honestly as HISTORY. From the chart's own candles: for every
// past starting point, how much the price had changed 1, 2, ... H candles later. The fan drawn from the price now shows
// the middle 50% and the middle 90% of those past changes, and their median as a thin line. It is what happened before
// on this chart, nothing more: no single price, no date, nothing about reaching a level. Pure functions, unit-tested on
// series with known answers (tools/moon-tests/ranges.test.js), including that the "similar days" conditions use only
// candles up to each starting point.

export const RANGES_LABEL = 'Past ranges: what happened before, not a prediction. Who can know.';
export const RANGES_NOTE = 'The past does not repeat on schedule: these are ranges of what happened, not odds for what comes next.';
export const RANGES_DOGE = 'much uncertain. very range.';
export const RANGES_BUTTON = 'What could happen?';
export const RANGES_BUTTON_SUB = '(who can know)';
export const MIN_SIMILAR = 150; // fewer similar starting points than this: use all of them instead

/** Quantile q (0..1) of an ascending list, linear between neighbours (the usual "type 7" rule). */
export function quantile(sorted, q) {
  const n = sorted.length; if (!n) return null;
  const pos = (n - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** The two "similar day" conditions at every candle, using ONLY that candle and the ones before it:
 *  above50[i]  = close above its 50-candle average (null before 50 candles);
 *  tercile[i]  = which third the 30-candle volatility (standard deviation of log changes) is in, against all the
 *                volatilities seen up to and including i: 0 calm, 1 middle, 2 lively (null until 30 of them exist). */
export function conditions(C, { ma = 50, volN = 30, minHist = 30 } = {}) {
  const n = C.length, above50 = new Array(n).fill(null), tercile = new Array(n).fill(null), vol = new Array(n).fill(null);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += C[i].c; if (i >= ma) sum -= C[i - ma].c;
    if (i >= ma - 1) above50[i] = C[i].c > sum / ma;
  }
  const lr = C.map((k, i) => (i ? Math.log(k.c / C[i - 1].c) : 0));
  let s1 = 0, s2 = 0;
  const seen = []; // sorted volatilities so far
  for (let i = 1; i < n; i++) {
    s1 += lr[i]; s2 += lr[i] * lr[i];
    if (i > volN) { s1 -= lr[i - volN]; s2 -= lr[i - volN] * lr[i - volN]; }
    if (i >= volN) {
      const m = s1 / volN, v = Math.sqrt(Math.max(0, s2 / volN - m * m));
      vol[i] = v;
      let lo = 0, hi = seen.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (seen[mid] < v) lo = mid + 1; else hi = mid; }
      seen.splice(lo, 0, v);
      if (seen.length >= minHist) { const rank = lo / seen.length; tercile[i] = rank < 1 / 3 ? 0 : rank < 2 / 3 ? 1 : 2; }
    }
  }
  return { above50, tercile, vol };
}

/** The past ranges. For each horizon h = 1..H: every start i with a candle h later (i + h <= the newest index); the
 *  change is close[i + h] / close[i] - 1. With `similar`, only starts that match the newest candle on both conditions
 *  above; if that leaves fewer than MIN_SIMILAR starts at the last horizon, all starts are used (fellBack = true).
 *  Each horizon gives p5, p25, p50, p75, p95 and n (how many starts). */
export function pastRanges(C, { horizon = 30, similar = false, minSimilar = MIN_SIMILAR } = {}) {
  const n = C.length, last = n - 1;
  if (n < horizon + 20) return null;
  const cond = conditions(C), now = { above: cond.above50[last], tercile: cond.tercile[last] };
  let use = similar && now.above != null && now.tercile != null;
  const match = (i) => cond.above50[i] === now.above && cond.tercile[i] === now.tercile;
  let count = 0;
  if (use) { for (let i = 0; i + horizon <= last; i++) if (match(i)) count++; }
  const fellBack = use && count < minSimilar;
  if (fellBack) use = false;
  const out = [];
  for (let h = 1; h <= horizon; h++) {
    const r = [];
    for (let i = 0; i + h <= last; i++) if (!use || match(i)) r.push(C[i + h].c / C[i].c - 1);
    r.sort((x, y) => x - y);
    out.push({ h, n: r.length, p5: quantile(r, 0.05), p25: quantile(r, 0.25), p50: quantile(r, 0.5), p75: quantile(r, 0.75), p95: quantile(r, 0.95) });
  }
  return { horizons: out, sample: out[out.length - 1].n, usedSimilar: use, fellBack, now, similarCount: count };
}

const pc = (v) => (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(Math.abs(v) < 0.1 ? 1 : 0) + '%';
const int = (n) => Math.round(n).toLocaleString('en-US');
/** The plain numbers beside the fan. `unit` names one candle ('day', 'hour', '4 hours', 'week'...). */
export function rangeWords(res, unit = 'day', units = unit + 's') {
  if (!res) return 'Not enough candles on this chart yet to look back.';
  const L = res.horizons[res.horizons.length - 1], H = L.h;
  const when = `${H} ${H === 1 ? unit : units} later`;
  return `In the past, ${when} the price was between ${pc(L.p5)} and ${pc(L.p95)} nine times out of ten; half the time between ${pc(L.p25)} and ${pc(L.p75)}. Sample: ${int(L.n)} starting ${L.n === 1 ? unit : units}.`;
}
export function similarWords(res) {
  if (!res) return '';
  const side = res.now.above == null ? 'not enough candles for the 50-candle average' : res.now.above ? 'above its 50-candle average' : 'below its 50-candle average';
  const third = res.now.tercile == null ? 'volatility not known yet' : ['calm', 'middle', 'lively'][res.now.tercile] + ' third for 30-candle volatility';
  if (res.usedSimilar) return `Only starting points like now: ${side}, and in the ${third}. ${int(res.similarCount)} of them.`;
  if (res.fellBack) return `Starting points like now (${side}; ${third}): only ${int(res.similarCount)}, too few, so all starting points are used.`;
  return `All starting points on this chart. Now: ${side}, ${third}.`;
}
