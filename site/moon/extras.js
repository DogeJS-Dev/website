// Doge Moon: small extra helps for someone watching Dogecoin. Pure functions, no DOM, unit-tested by hand
// (tools/moon-tests/extras.test.js): "Today so far", key levels with their distance, the weekday and hour patterns
// (what happened, not what will), the multi-time-frame line, "since your last visit", and sparkline points.
import { rsi } from './indicators.js?v=202612021404';
import { directionChecks, median } from './study.js?v=202612021404';
import { roundLevels } from './helpers.js?v=202612021404';

const DAY = 86400000, HOUR = 3600000;
const dayOf = (t) => t - (t % DAY);

/** Today (UTC) so far from the daily candles: the newest candle when it is today's. Range used = today's high - low
 *  against the median high - low (as a share of the open) of the last 30 complete days. Volume against the median daily
 *  volume of those days, scaled to the part of the day gone by. */
export function todaySoFar(daily, now) {
  if (!daily.length) return null;
  const k = daily[daily.length - 1];
  if (dayOf(k.t) !== dayOf(now)) return null;
  const done = daily.slice(-31, -1);
  const usualRange = median(done.map((d) => (d.h - d.l) / d.o));
  const usualVol = median(done.map((d) => d.v));
  const frac = Math.min(1, Math.max(1 / 24, (now - k.t) / DAY));
  const range = (k.h - k.l) / k.o;
  return {
    open: k.o, high: k.h, low: k.l, last: k.c, change: k.c / k.o - 1, range, hours: Math.floor((now - k.t) / HOUR),
    rangeUsed: usualRange > 0 ? range / usualRange : null, usualRange,
    volume: k.v, volVsUsual: usualVol > 0 ? k.v / (usualVol * frac) : null,
    pos: k.h > k.l ? (k.c - k.l) / (k.h - k.l) : 0.5,
  };
}
export function todayWords(d) {
  if (!d) return 'Waiting for today\'s daily candle.';
  const r = d.rangeUsed == null ? '' : d.rangeUsed < 0.5 ? 'a quiet day so far' : d.rangeUsed < 1 ? 'an ordinary day so far' : d.rangeUsed < 1.6 ? 'already a full day\'s move' : 'a wide day already';
  return `${d.hours} hours in: ${r}. The range from low to high is ${(d.range * 100).toFixed(1)}%, ${d.rangeUsed == null ? '' : Math.round(d.rangeUsed * 100) + '% of a usual whole day'}.`;
}

/** Key levels around the price, each with its distance in %: 7-day and 30-day high and low, 52-week high and low, the
 *  highest price in the data and the nearest round number above and below. Sorted from high to low. */
export function keyLevels(daily, price) {
  if (!daily.length || !(price > 0)) return [];
  const out = [];
  const hiLo = (n, name) => {
    const s = daily.slice(-n); if (s.length < Math.min(n, 2)) return;
    let hi = s[0], lo = s[0]; for (const k of s) { if (k.h >= hi.h) hi = k; if (k.l <= lo.l) lo = k; }
    out.push({ id: name + 'H', name: `${name} high`, price: hi.h, t: hi.t }, { id: name + 'L', name: `${name} low`, price: lo.l, t: lo.t });
  };
  hiLo(7, '7-day'); hiLo(30, '30-day'); if (daily.length >= 200) hiLo(365, '52-week');
  let ath = daily[0]; for (const k of daily) if (k.h > ath.h) ath = k;
  out.push({ id: 'ath', name: 'Highest price in the data', price: ath.h, t: ath.t });
  const r = roundLevels(price * 0.8, price * 1.25, 8);
  const above = r.levels.filter((v) => v > price), below = r.levels.filter((v) => v < price);
  if (above.length) out.push({ id: 'rU', name: 'Round number above', price: above[0] });
  if (below.length) out.push({ id: 'rD', name: 'Round number below', price: below[below.length - 1] });
  const seen = new Set();
  return out.filter((x) => { const key = x.id; if (seen.has(key)) return false; seen.add(key); return true; })
    .map((x) => ({ ...x, dist: x.price / price - 1 })).sort((p, q) => q.price - p.price);
}

/** Average daily change by UTC weekday (0 = Monday): mean and median of close / previous close - 1, the share of up
 *  days and how many days. */
export function weekdayStats(daily) {
  const by = Array.from({ length: 7 }, () => []);
  for (let i = 1; i < daily.length; i++) {
    const wd = (new Date(daily[i].t).getUTCDay() + 6) % 7;
    by[wd].push(daily[i].c / daily[i - 1].c - 1);
  }
  return by.map((r, wd) => ({ wd, n: r.length, mean: r.length ? r.reduce((s, v) => s + v, 0) / r.length : null, median: median(r), up: r.length ? r.filter((v) => v > 0).length / r.length : null }));
}
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** Average hourly candle by UTC hour: mean change (close / open - 1), mean size (|close / open - 1|) and how many. */
export function hourStats(hourly) {
  const by = Array.from({ length: 24 }, () => []);
  for (const k of hourly) by[new Date(k.t).getUTCHours()].push(k.c / k.o - 1);
  return by.map((r, h) => ({ h, n: r.length, mean: r.length ? r.reduce((s, v) => s + v, 0) / r.length : null, size: r.length ? r.reduce((s, v) => s + Math.abs(v), 0) / r.length : null }));
}

/** One time frame in a few words for the multi-time-frame strip: direction from the five checks and RSI 14. */
export function frameSummary(candles) {
  if (!candles || candles.length < 25) return null;
  const d = directionChecks(candles), r = rsi(candles, 14), v = r[r.length - 1];
  const dir = d.direction ? { up: 'going up', down: 'going down', sideways: 'sideways' }[d.direction] : 'unclear';
  const mom = v == null ? '' : v < 30 ? 'weak' : v < 45 ? 'soft' : v <= 55 ? 'neutral' : v <= 70 ? 'firm' : 'strong';
  const short = d.direction ? { up: 'up', down: 'down', sideways: 'sideways' }[d.direction] : 'unclear';
  return { direction: d.direction, dir, short, count: d.count, made: d.made, rsi: v, mom };
}

/** "Since your last visit": the visit kept on this device {t, price, pair}. Shown when it is at least `gap` old and for
 *  the same pair. The record is replaced only when the old one is at least `gap` old, so a quick reload still compares
 *  with the visit before. */
export function sinceLastVisit(prev, cur, gap = 30 * 60000) {
  const ok = prev && Number.isFinite(prev.t) && prev.price > 0 && prev.pair === cur.pair && cur.price > 0;
  const age = ok ? cur.t - prev.t : 0;
  const show = ok && age >= gap;
  const next = !prev || !Number.isFinite(prev.t) || cur.t - prev.t >= gap || prev.pair !== cur.pair ? { t: cur.t, price: cur.price, pair: cur.pair } : prev;
  return { show, change: show ? cur.price / prev.price - 1 : null, age, from: show ? prev.price : null, next };
}
export function agoWords(ms) {
  const m = Math.round(ms / 60000); if (m < 90) return `${m} minutes ago`;
  const h = Math.round(m / 60); if (h < 36) return `${h} hours ago`;
  const d = Math.round(h / 24); return d < 60 ? `${d} days ago` : `${Math.round(d / 30.44)} months ago`;
}

/** Sparkline: the last n closes scaled into a w x h box, as an SVG points string. */
export function sparkPoints(closes, w = 64, h = 20, n = 30) {
  const v = closes.filter((x) => Number.isFinite(x)).slice(-n); if (v.length < 2) return '';
  const lo = Math.min(...v), hi = Math.max(...v), r = hi - lo || 1;
  return v.map((x, i) => `${((i / (v.length - 1)) * w).toFixed(1)},${(h - 1 - ((x - lo) / r) * (h - 2)).toFixed(1)}`).join(' ');
}
