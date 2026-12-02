// Doge Moon: the "auto helpers" drawn on the chart. Pure functions, no DOM: each one is a plain calculation written out
// on the page ("How the numbers are worked out") and checked by hand in tools/moon-tests/helpers.test.js. They describe
// what the candles already did. None of them says what happens next.

const DAY = 86400000;

/** The helpers, in the order of the Helpers menu, and which are on when someone first opens the page. */
export const HELPERS = ['lastSeen', 'zones', 'channel', 'swings', 'retrace', 'round', 'prevHL', 'ath', 'bigCandles', 'volSpikes', 'vprofile'];
export const HELPER_DEFAULTS = Object.freeze({
  lastSeen: true, zones: true, channel: true, swings: false, retrace: false, round: false,
  prevHL: true, ath: true, bigCandles: true, volSpikes: true, vprofile: true,
});

/* ---------- "Last time it was this low / high / this price" ---------- */

/** From the newest candle (`end`): the current low point = the lowest low of the last `k` candles, and the current high
 *  point = the highest high of the last `k` candles. For each, the most recent EARLIER candle that traded at that level
 *  (low <= level for the low, high >= level for the high). For the price now (the newest close): the previous visit,
 *  i.e. walk back over the candles that still contain the price (the current visit), then over the ones that do not
 *  (the time away), and stop at the first candle that contains it again. j = -1 when it never happened before in the
 *  data. daysAgo is counted from `nowT` (default: the newest candle's time). */
export function lastSeen(C, end = C.length - 1, k = 10, nowT = C[end] && C[end].t) {
  if (!C.length || end < 1) return null;
  const from = Math.max(0, end - k + 1);
  let iL = from, iH = from;
  for (let i = from; i <= end; i++) { if (C[i].l <= C[iL].l) iL = i; if (C[i].h >= C[iH].h) iH = i; }
  const ago = (j) => (j < 0 ? null : Math.floor((nowT - C[j].t) / DAY));
  const low = { i: iL, price: C[iL].l, j: -1 };
  for (let j = iL - 1; j >= 0; j--) if (C[j].l <= low.price) { low.j = j; break; }
  const high = { i: iH, price: C[iH].h, j: -1 };
  for (let j = iH - 1; j >= 0; j--) if (C[j].h >= high.price) { high.j = j; break; }
  const P = C[end].c, has = (x) => x.l <= P && x.h >= P;
  let j = end - 1;
  while (j >= 0 && has(C[j])) j--;
  while (j >= 0 && !has(C[j])) j--;
  const price = { i: end, price: P, j };
  for (const x of [low, high, price]) { x.t = C[x.i].t; x.daysAgo = ago(x.j); x.since = x.j >= 0 ? C[x.j].t : null; x.candles = x.j >= 0 ? x.i - x.j : null; }
  return { low, high, price };
}

/* ---------- swing points, zones, structure ---------- */

/** How many candles each side a swing point needs: 3, or more when many candles are in view (span / 60), so that a
 *  zoomed-out chart shows the big turns rather than every wiggle. */
export const pivotK = (span) => Math.max(3, Math.round(span / 60));

/** Swing points ("pivots") with i in [a, b]: a swing high is a candle whose high is above the highs of the k candles
 *  before it and not below the k after it; a swing low the mirror. Candles outside [a, b] may be used as neighbours. */
export function pivots(C, a, b, k = 3) {
  const out = [];
  for (let i = Math.max(a, k); i <= Math.min(b, C.length - 1 - k); i++) {
    let hi = true, lo = true;
    for (let d = 1; d <= k && (hi || lo); d++) {
      if (C[i - d].h >= C[i].h || C[i + d].h > C[i].h) hi = false;
      if (C[i - d].l <= C[i].l || C[i + d].l < C[i].l) lo = false;
    }
    if (hi) out.push({ i, kind: 'H', price: C[i].h, t: C[i].t });
    if (lo) out.push({ i, kind: 'L', price: C[i].l, t: C[i].t });
  }
  return out;
}

/** Groups prices that lie within `tol` (a fraction, e.g. 0.01 = 1%) of the lowest price of their group. Sorted from low
 *  to high; each group: lo, hi, mid (mean), touches (how many swing points), and the points. */
export function clusterLevels(points, tol) {
  const s = points.slice().sort((x, y) => x.price - y.price), out = [];
  let cur = null;
  for (const p of s) {
    if (cur && p.price <= cur.lo * (1 + tol)) { cur.points.push(p); cur.hi = p.price; continue; }
    cur = { lo: p.price, hi: p.price, points: [p] }; out.push(cur);
  }
  for (const c of out) { c.touches = c.points.length; c.mid = c.points.reduce((s2, p) => s2 + p.price, 0) / c.touches; }
  return out;
}

/** The clustering tolerance: 0.6 x the median candle range (high - low, as a share of the close) in view, kept between
 *  0.3% and 3%. */
export function zoneTolerance(C, a, b) {
  const r = [];
  for (let i = Math.max(0, a); i <= Math.min(C.length - 1, b); i++) if (C[i].c > 0) r.push((C[i].h - C[i].l) / C[i].c);
  r.sort((x, y) => x - y);
  const med = r.length ? (r.length % 2 ? r[r.length >> 1] : (r[(r.length >> 1) - 1] + r[r.length >> 1]) / 2) : 0.01;
  return Math.min(0.03, Math.max(0.003, med * 0.6));
}

/** Support and resistance zones: swing highs and lows in view (k each side) clustered within the tolerance; a zone needs
 *  at least 2 touches. The nearest `each` above the price and `each` below it are kept. Each zone is padded by half the
 *  tolerance so a one-price zone still shows as a band. */
export function zones(C, a, b, price, { k = 3, tol = zoneTolerance(C, a, b), each = 3, min = 2 } = {}) {
  const groups = clusterLevels(pivots(C, a, b, k), tol).filter((g) => g.touches >= min);
  const pad = (g) => ({ lo: g.lo * (1 - tol / 2), hi: g.hi * (1 + tol / 2), mid: g.mid, touches: g.touches, side: g.mid >= price ? 'above' : 'below', last: Math.max(...g.points.map((p) => p.i)) });
  const above = groups.filter((g) => g.mid >= price).sort((x, y) => x.mid - y.mid).slice(0, each).map(pad);
  const below = groups.filter((g) => g.mid < price).sort((x, y) => y.mid - x.mid).slice(0, each).map(pad);
  return { tol, k, list: [...above, ...below] };
}

/** Swing structure: the swing points in time order, with runs of the same kind merged (keeping the most extreme one),
 *  then each high named against the high before it (HH higher high, LH lower high) and each low against the low before
 *  it (HL higher low, LL lower low). Summary from the newest high and newest low: HH + HL = 'up' (a staircase up),
 *  LH + LL = 'down', anything else 'mixed'. */
export function swingStructure(piv) {
  const seq = [];
  for (const p of piv.slice().sort((x, y) => x.i - y.i || (x.kind === 'H' ? -1 : 1))) {
    const last = seq[seq.length - 1];
    if (last && last.kind === p.kind) { if ((p.kind === 'H' && p.price >= last.price) || (p.kind === 'L' && p.price <= last.price)) seq[seq.length - 1] = { ...p }; continue; }
    seq.push({ ...p });
  }
  let prevH = null, prevL = null;
  for (const p of seq) {
    if (p.kind === 'H') { if (prevH) p.label = p.price > prevH.price ? 'HH' : 'LH'; prevH = p; }
    else { if (prevL) p.label = p.price > prevL.price ? 'HL' : 'LL'; prevL = p; }
  }
  const lastH = [...seq].reverse().find((p) => p.kind === 'H' && p.label), lastL = [...seq].reverse().find((p) => p.kind === 'L' && p.label);
  const kind = !lastH || !lastL ? null : lastH.label === 'HH' && lastL.label === 'HL' ? 'up' : lastH.label === 'LH' && lastL.label === 'LL' ? 'down' : 'mixed';
  return { points: seq, kind, lastH: lastH ? lastH.label : null, lastL: lastL ? lastL.label : null };
}
export function structureWords(s) {
  if (!s.kind) return 'Not enough swings in view yet.';
  if (s.kind === 'up') return 'Higher highs and higher lows: a staircase up in the part you are looking at.';
  if (s.kind === 'down') return 'Lower highs and lower lows: a staircase down in the part you are looking at.';
  return `Mixed: the newest high is a ${s.lastH === 'HH' ? 'higher high' : 'lower high'}, the newest low a ${s.lastL === 'HL' ? 'higher low' : 'lower low'}.`;
}

/* ---------- trend channel ---------- */

/** Least-squares straight line through the closes from a to b (x = candle number), with the standard deviation of the
 *  closes around it (population form). The channel is the line +/- 2 standard deviations. r2 = how much of the ups and
 *  downs the line explains (0 to 1). */
export function regression(C, a, b) {
  a = Math.max(0, a); b = Math.min(C.length - 1, b);
  const n = b - a + 1; if (n < 3) return null;
  let sx = 0, sy = 0;
  for (let i = a; i <= b; i++) { sx += i - a; sy += C[i].c; }
  const mx = sx / n, my = sy / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = a; i <= b; i++) { const dx = i - a - mx, dy = C[i].c - my; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; }
  const slope = sxx ? sxy / sxx : 0, icept = my - slope * mx;
  let ss = 0;
  for (let i = a; i <= b; i++) { const e = C[i].c - (icept + slope * (i - a)); ss += e * e; }
  const sd = Math.sqrt(ss / n);
  return { a, b, n, slope, intercept: icept, sd, r2: syy ? 1 - ss / syy : 1, at: (i) => icept + slope * (i - a), end: icept + slope * (b - a) };
}
/** The channel's slope in plain words, per day: slope / the line's value at the newest candle x candles per day. */
export function slopeWords(reg, step) {
  if (!reg) return { perDay: null, text: 'Needs at least 3 candles in view.' };
  const base = reg.end > 0 ? reg.end : reg.at(reg.a) || 1;
  const perDay = (reg.slope / base) * (DAY / step);
  const fit = reg.r2 >= 0.7 ? 'fits closely' : reg.r2 >= 0.35 ? 'fits loosely' : 'fits poorly';
  const pct = Math.abs(perDay * 100);
  const way = pct < 0.05 ? 'is about flat' : `${perDay > 0 ? 'rises' : 'falls'} about ${pct < 1 ? pct.toFixed(2) : pct.toFixed(1)}% a day`;
  return { perDay, text: `The straight line through the closes in view ${way}; it ${fit} (R² ${reg.r2.toFixed(2)}). The band is that line ± 2 standard deviations.` };
}

/* ---------- retracements ---------- */
export const RETRACE = [0.236, 0.382, 0.5, 0.618, 0.786];
/** Levels between the highest high and lowest low in view. If the high came after the low (a move up), the levels are
 *  measured down from the high; otherwise up from the low. back = how far back the price has come, as a share of the
 *  move (0 = still at the end of the move, 1 = all the way back). */
export function retracements(hi, hiI, lo, loI, price) {
  const range = hi - lo; if (!(range > 0)) return null;
  const up = loI < hiI;
  return { up, levels: RETRACE.map((f) => ({ f, price: up ? hi - f * range : lo + f * range })), back: up ? (hi - price) / range : (price - lo) / range };
}

/* ---------- round numbers ---------- */
/** "Round" prices in a range: multiples of the smallest step of the form 1, 2 or 5 x 10^n that gives at most `max`
 *  lines between lo and hi. Returned from low to high. */
export function roundLevels(lo, hi, max = 6) {
  if (!(hi > lo) || !(lo >= 0)) return { step: null, levels: [] };
  const e0 = Math.floor(Math.log10(hi - lo)) - 2;
  for (let e = e0; e <= e0 + 6; e++) for (const m of [1, 2, 5]) {
    const step = m * 10 ** e, first = Math.ceil(lo / step - 1e-9), last = Math.floor(hi / step + 1e-9), n = last - first + 1;
    if (n <= max && n >= 1) { const levels = []; for (let q = first; q <= last; q++) levels.push(Number((q * step).toPrecision(12))); return { step: Number(step.toPrecision(12)), levels }; }
  }
  return { step: null, levels: [] };
}

/* ---------- previous day and week ---------- */
const dayOf = (t) => t - (t % DAY);
const weekOf = (t) => t - ((t + 3 * DAY) % (7 * DAY)); // Monday 00:00 UTC
/** High and low of the previous complete UTC day and the previous complete week (Monday to Sunday, UTC), from candles of
 *  any length up to a day. On weekly candles only the week is given (the candle before the newest). */
export function prevHighLow(C, step) {
  if (!C.length) return { day: null, week: null };
  const last = C[C.length - 1].t;
  const span = (startT, endT) => {
    let hi = -Infinity, lo = Infinity, n = 0;
    for (let i = C.length - 1; i >= 0 && C[i].t >= startT; i--) if (C[i].t < endT) { hi = Math.max(hi, C[i].h); lo = Math.min(lo, C[i].l); n++; }
    return n ? { hi, lo, t: startT } : null;
  };
  if (step >= 7 * DAY) { const k = C[C.length - 2]; return { day: null, week: k ? { hi: k.h, lo: k.l, t: k.t } : null }; }
  const d0 = dayOf(last), w0 = weekOf(last);
  return { day: span(d0 - DAY, d0), week: span(w0 - 7 * DAY, w0) };
}

/* ---------- unusual candles ---------- */
/** In [a, b]: gaps (a candle that does not overlap the one before: its low above the previous high, or its high below
 *  the previous low), big candles (high - low more than `mult` x the average range of the `n` candles before it) and
 *  busy candles (volume more than `mult` x the average volume of the `n` candles before it). Only earlier candles are
 *  used for each average. */
export function unusualCandles(C, a, b, { n = 20, mult = 3 } = {}) {
  const gaps = [], big = [], vol = [];
  a = Math.max(1, a); b = Math.min(C.length - 1, b);
  let sr = 0, sv = 0, cnt = 0;
  const from = Math.max(0, a - n);
  for (let j = from; j < a; j++) { sr += C[j].h - C[j].l; sv += C[j].v; cnt++; }
  for (let i = a; i <= b; i++) {
    const k = C[i], p = C[i - 1];
    if (k.l > p.h) gaps.push({ i, dir: 'up', from: p.h, to: k.l });
    else if (k.h < p.l) gaps.push({ i, dir: 'down', from: p.l, to: k.h });
    if (cnt >= Math.min(n, 5)) {
      const ar = sr / cnt, av = sv / cnt;
      if (ar > 0 && k.h - k.l > mult * ar) big.push({ i, ratio: (k.h - k.l) / ar });
      if (av > 0 && k.v > mult * av) vol.push({ i, ratio: k.v / av });
    }
    sr += k.h - k.l; sv += k.v; cnt++;
    if (cnt > n) { const o = C[i - n]; sr -= o.h - o.l; sv -= o.v; cnt--; }
  }
  return { gaps, big, vol };
}
/** With many candles in view only the strongest few flags are drawn (level of detail). */
export function strongest(list, max) { return list.length <= max ? list : list.slice().sort((x, y) => y.ratio - x.ratio).slice(0, max); }

/* ---------- volume profile ---------- */
/** Volume by price over [a, b]: the price range lo..hi is cut into `bins` equal slices and each candle's volume is
 *  shared out over the slices its high-low range covers, in proportion to the overlap (a candle with no range puts it
 *  all in the slice of its close). poc = the slice with the most volume ("point of control"). */
export function volumeProfile(C, a, b, lo, hi, bins = 40) {
  if (!(hi > lo)) return null;
  const w = (hi - lo) / bins, vol = new Array(bins).fill(0);
  const slot = (p) => Math.min(bins - 1, Math.max(0, Math.floor((p - lo) / w)));
  for (let i = Math.max(0, a); i <= Math.min(C.length - 1, b); i++) {
    const k = C[i]; if (!(k.v > 0)) continue;
    if (!(k.h > k.l)) { if (k.c >= lo && k.c <= hi) vol[slot(k.c)] += k.v; continue; }
    const l = Math.max(k.l, lo), h = Math.min(k.h, hi); if (h < l) continue;
    for (let s = slot(l); s <= slot(h); s++) {
      const ov = Math.min(h, lo + (s + 1) * w) - Math.max(l, lo + s * w);
      if (ov > 0) vol[s] += (k.v * ov) / (k.h - k.l);
    }
  }
  let poc = 0; for (let s = 1; s < bins; s++) if (vol[s] > vol[poc]) poc = s;
  return { lo, hi, w, bins, vol, poc, max: vol[poc], pocPrice: lo + (poc + 0.5) * w };
}

/* ---------- labels and clutter ---------- */

/** Places labels without overlaps. Each item {x, y, w, h, priority} is a box centred on y; in priority order (highest
 *  first, ties keep their order) each one tries its own spot, then nudges up and down by one and two label heights
 *  (and then the same at its other x positions, `xs`, if it has any), inside bounds {top, bottom, left, right}, keeping clear of `obstacles` ({x1, x2, y1, y2}: things already drawn, such
 *  as the H, L and N badges). A label that fits nowhere is hidden (shown = false). */
export function layoutLabels(items, bounds, gap = 2, obstacles = []) {
  const order = items.map((it, n) => ({ it, n })).sort((p, q) => (q.it.priority || 0) - (p.it.priority || 0) || p.n - q.n);
  const placed = obstacles.map((o) => ({ ...o })), out = items.map((it) => ({ ...it, shown: false }));
  for (const { it, n } of order) {
    let done = false;
    for (const x0 of [it.x, ...(it.xs || [])]) {
      const x = Math.min(Math.max(x0, bounds.left), bounds.right - it.w);
      for (const dy of [0, -1, 1, -2, 2]) {
        const y = it.y + dy * (it.h + gap);
        if (y - it.h / 2 < bounds.top || y + it.h / 2 > bounds.bottom) continue;
        const r = { x1: x, x2: x + it.w, y1: y - it.h / 2 - gap / 2, y2: y + it.h / 2 + gap / 2 };
        if (placed.some((q) => r.x1 < q.x2 && r.x2 > q.x1 && r.y1 < q.y2 && r.y2 > q.y1)) continue;
        placed.push(r); out[n] = { ...it, x, y, shown: true }; done = true; break;
      }
      if (done) break;
    }
  }
  return out;
}
/** Helpers fade when zoomed far out: fully drawn up to 400 candles in view, then fading to 45% at 2,000 or more. */
export function helperAlpha(span) { return span <= 400 ? 1 : span >= 2000 ? 0.45 : 1 - (0.55 * (span - 400)) / 1600; }
