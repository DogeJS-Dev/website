// Doge Moon: the chart. Our own canvas renderer (no library).
// Bands and panes, top to bottom: Doge notes (jokes, pink, own band), event pins, the price pane (candles, Heikin-Ashi,
// line or area; averages, Bollinger bands, VWAP, Compare lines, volume along its foot, H/L/N markers, drawings,
// alert lines, Moon mode), then optional RSI, MACD, ATR and drawdown panes, then the time axis.
// Only the candles in view are drawn; with more candles than pixels each pixel column is drawn once, so 5,000+
// candles stay smooth. Drawings are stored as (time, price) so they stay put across zoom and time frames.
import { makeScale, ticks, indexAt } from './indicators.js?v=202612021445';
import { markers, biggestMove, busiest, longestRuns } from './study.js?v=202612021445';
import { lastSeen, pivots, pivotK, zones, regression, swingStructure, retracements, roundLevels, prevHighLow, unusualCandles, strongest, volumeProfile, layoutLabels, helperAlpha } from './helpers.js?v=202612021445';
import { RANGES_LABEL } from './ranges.js?v=202612021445';
import { moonScene, drawMoonMode, MOON_LEVEL, moonSvgUrl } from './moonmode.js?v=202612021445';
import { pct as fmtPct, monthYear, dayMonth, hhmm } from './format.js?v=202612021445';

/** Colours of real data. None of them is pink: pink belongs to the jokes (tested). */
export const COLORS = {
  bg: '#0B0F14', grid: 'rgba(255,255,255,.055)', axis: '#8A96A8', text: '#D5DCE6', up: '#1FB07D', down: '#E5484D',
  cross: 'rgba(225,232,242,.55)', label: '#273041', labelText: '#F4F7FB', sep: 'rgba(255,255,255,.10)',
  ma20: '#F5C542', ma50: '#4FA3FF', ma200: '#B48CFF', ema: '#2DD4BF', bb: '#7F93AD', vwap: '#E2E8F0',
  BTC: '#FF8A3D', ETH: '#A3E635', rsi: '#F5C542', macd: '#4FA3FF', signal: '#FF8A3D', atr: '#2DD4BF', dd: '#E5484D',
  volAvg: '#C7CFDA', line: '#F5C542', draw: '#7DD3FC', alert: '#FFB020', mark: '#F4F7FB', pinLine: 'rgba(231,236,243,.16)',
  // the auto helpers (none of them pink either)
  seenLow: '#FDBA74', seenHigh: '#86EFAC', seenPrice: '#E2E8F0', zoneUp: '#F87171', zoneDown: '#34D399', channel: '#93C5FD',
  swing: '#CBD5E1', retrace: '#A5B4FC', round: '#94A3B8', prevDay: '#FDE68A', prevWeek: '#C4B5FD', ath: '#FACC15',
  bigCandle: '#FBBF24', volSpike: '#38BDF8', gap: '#E2E8F0', vprofile: '#94A3B8', fan: '#818CF8', fanMid: '#A5B4FC',
};
export const INDICATOR_COLORS = ['ma20', 'ma50', 'ma200', 'ema', 'bb', 'vwap', 'BTC', 'ETH', 'rsi', 'macd', 'signal', 'atr', 'dd', 'volAvg', 'line', 'draw', 'alert',
  'seenLow', 'seenHigh', 'seenPrice', 'zoneUp', 'zoneDown', 'channel', 'swing', 'retrace', 'round', 'prevDay', 'prevWeek', 'ath', 'bigCandle', 'volSpike', 'gap', 'vprofile', 'fan', 'fanMid'].map((k) => COLORS[k]);
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
const DAY_MS = 86400000;
const agoText = (ms) => (ms < 2 * DAY_MS ? `${Math.max(1, Math.round(ms / 3600000))} h ago` : `${Math.round(ms / DAY_MS).toLocaleString('en-US')} days ago`);
const JOKE = '#FF4FA3', JOKE_BG = 'rgba(255,79,163,.07)';
export const CATEGORY_MARK = { chain: 'N', software: 'S', markets: 'M', culture: 'C', statements: 'P' };
export const CATEGORY_COLOR = { chain: '#4FA3FF', software: '#34D399', markets: '#F5C542', culture: '#FF8A65', statements: '#C084FC' };
const AXIS_W = 70, TIME_H = 24, PIN_H = 32, JOKE_H = 28;
const MONO = '11px "JetBrains Mono", ui-monospace, monospace';
const MONO_B = '600 11px "JetBrains Mono", ui-monospace, monospace';
const FUN = '600 14px "Pixelify Sans", "Comic Sans MS", system-ui, sans-serif';
const SUBS = ['rsi', 'macd', 'atr', 'dd'];
const SUB_NAME = { rsi: 'RSI 14', macd: 'MACD 12 26 9', atr: 'ATR 14', dd: 'Drawdown from peak' };

let moonImg = null, coinImg = null;
function art() {
  if (typeof Image !== 'function') return {};
  if (!moonImg) { moonImg = new Image(); moonImg.src = moonSvgUrl(); coinImg = new Image(); coinImg.src = '../images/coin.png?v=202612021730'; }
  return { moon: moonImg, coin: coinImg };
}

export class Chart {
  constructor(host, hooks = {}, { compact = false } = {}) {
    this.host = host; this.hooks = hooks; this.compact = compact;
    this.canvas = document.createElement('canvas');
    this.over = document.createElement('canvas');
    this.canvas.className = 'mn-cv'; this.over.className = 'mn-cv mn-cv-over';
    this.canvas.setAttribute('aria-hidden', 'true'); this.over.setAttribute('aria-hidden', 'true');
    host.append(this.canvas, this.over);
    this.ctx = this.canvas.getContext('2d'); this.octx = this.over.getContext('2d');
    this.candles = []; this.raw = []; this.events = []; this.ind = {}; this.compare = []; this.drawings = []; this.alerts = [];
    this.opt = {
      log: false, type: 'candles', lineOnly: false, quote: 'USD', categories: null, jokes: false,
      ind: { ma20: true, ma50: true, ma200: false, ema: false, bb: false, vwap: false, volume: true, rsi: false, macd: false, atr: false, dd: false, pins: true },
      marks: { H: true, L: true, N: true, big: true, busy: true, runs: true },
      helpers: {},
    };
    this.ath = null;  // {price, t}: the highest price in the daily data, for the ATH line
    this.fan = null;  // {res, label}: past ranges, drawn from the newest close
    this.futureRoom = 0;
    this.fmt = (p) => String(p); this.unit = '';
    this.start = 0; this.span = 120; this.cursor = -1; this.hover = null; this.step = 86400000;
    this.tool = null; this.pending = null; this.preview = null; this.selected = null;
    this.moon = null; // {progress} while Moon mode is on
    this.w = 0; this.h = 0; this.dpr = 1; this.frame = 0; this.stats = { draws: 0, lastMs: 0, maxMs: 0, times: [] };
    this.pointers = new Map();
    this.bind();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    this.resize();
  }

  /* ---------- data and options ---------- */
  setData({ candles, view, ind, lineOnly = false, quote = 'USD', keepView = false, step }) {
    const prevLen = this.candles.length, prevEndT = prevLen ? this.candles[prevLen - 1].t : null, prevStartT = prevLen ? this.candles[Math.max(0, Math.min(prevLen - 1, Math.floor(this.start)))]?.t : null;
    this.raw = candles; this.candles = view || candles; this.closes = null; this.ind = ind || {}; this.opt.lineOnly = lineOnly; this.opt.quote = quote; if (step) this.step = step;
    if (keepView && prevLen && candles.length) {
      const i = indexAt(candles, prevStartT); const frac = this.start - Math.floor(this.start);
      const atEnd = this.start + this.span >= prevLen - 0.5;
      this.start = i + frac;
      if (atEnd && candles[candles.length - 1].t !== prevEndT) this.start = Math.max(0, candles.length - this.span + 3);
    }
    if (this.cursor >= this.candles.length) this.cursor = this.candles.length - 1;
    this.clamp(); this.invalidate();
  }
  setEvents(events) { this.events = events || []; this.invalidate(); }
  set(opts) {
    for (const [k, v] of Object.entries(opts)) this.opt[k] = v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Set) ? { ...this.opt[k], ...v } : v;
    this.invalidate();
  }
  /** Show the last n candles (or all of them) with a little room on the right. */
  fit(n) {
    const len = this.candles.length; if (!len) return;
    const room = Math.max(2, Math.round((n === Infinity ? len : Math.min(n, len)) * 0.05));
    this.span = Math.max(10, Math.min(n === Infinity ? len + room : n + room, len + room));
    this.start = len + room - this.span; this.clamp(); this.invalidate(); this.emitView();
  }
  centerOn(i) { if (!this.candles.length) return; this.start = i - this.span / 2; this.clamp(); this.invalidate(); this.emitView(); }

  /* ---------- geometry ---------- */
  resize() {
    const r = this.host.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.max(160, Math.floor(r.width)), h = Math.max(140, Math.floor(r.height));
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    for (const c of [this.canvas, this.over]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; }
    this.clamp(); this.invalidate();
  }
  axisW() { return this.compact ? 58 : AXIS_W; }
  layout() {
    const plotW = this.w - this.axisW(), bottom = this.h - TIME_H;
    const subs = SUBS.filter((k) => this.opt.ind[k]);
    const sub = subs.length ? Math.max(48, Math.min(110, Math.round(bottom * (subs.length > 2 ? 0.13 : 0.16)))) : 0;
    const priceBottom = bottom - sub * subs.length;
    const panes = { price: { top: 0, bottom: priceBottom } };
    let y = priceBottom;
    for (const k of subs) { panes[k] = { top: y, bottom: y + sub }; y += sub; }
    const jokeBottom = this.opt.jokes && !this.compact ? JOKE_H : 0;
    const pinTop = jokeBottom, pinBottom = pinTop + (this.opt.ind.pins && this.events.length && !this.compact ? PIN_H : 0);
    panes.price.plotTop = pinBottom + 10; panes.price.plotBottom = priceBottom - 6;
    return { plotW, bottom, panes, subs, joke: { top: 0, bottom: jokeBottom }, pin: { top: pinTop, bottom: pinBottom } };
  }
  get cw() { return (this.w - this.axisW()) / this.span; }
  x(i) { return (i - this.start + 0.5) * this.cw; }
  indexAtX(px) { return Math.floor(px / this.cw + this.start); }
  /** x of a moment in time (between candles, or beyond the last one, at the chart's candle length). */
  xOfTime(t) {
    const C = this.candles; if (!C.length) return 0;
    let i = indexAt(C, t); if (C[i].t > t && i > 0) i--;
    return this.x(i + (t - C[i].t) / this.step);
  }
  timeAtX(px) {
    const C = this.candles; if (!C.length) return 0;
    const f = px / this.cw + this.start - 0.5, i = Math.max(0, Math.min(C.length - 1, Math.floor(f)));
    return Math.round(C[i].t + (f - i) * this.step);
  }
  clamp() {
    const len = this.candles.length;
    const plotW = Math.max(1, this.w - this.axisW());
    const minSpan = Math.min(len || 10, Math.max(8, plotW / 40)), maxSpan = Math.max(minSpan, len * 1.15 + 5, 20);
    this.span = Math.min(Math.max(this.span, minSpan), maxSpan);
    const room = Math.max(2, this.span * 0.3, this.futureRoom ? this.futureRoom + 4 : 0);
    this.start = Math.min(Math.max(this.start, -this.span * 0.08), Math.max(0, len - this.span + room));
  }
  visible() { const a = Math.max(0, Math.floor(this.start)), b = Math.min(this.candles.length - 1, Math.ceil(this.start + this.span)); return [a, b]; }

  /* ---------- drawing ---------- */
  invalidate() { if (!this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; this.draw(); this.drawOverlay(); }); }
  draw() {
    const t0 = performance.now();
    const T = COLORS, ctx = this.ctx, dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, this.w, this.h);
    const L = this.L = this.layout();
    const C = this.candles; if (!C.length) { this.scale = null; return; }
    const [a, b] = this.visible(); this.range = [a, b];
    const I = this.ind, on = this.opt.ind;
    const lineType = this.opt.lineOnly || this.opt.type === 'line' || this.opt.type === 'area';
    // price range from what is in view
    let lo = Infinity, hi = -Infinity;
    const take = (v) => { if (v != null && Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } };
    for (let i = a; i <= b; i++) { const k = C[i]; if (lineType) take(k.c); else { take(k.l); take(k.h); } }
    for (const n of ['ma20', 'ma50', 'ma200', 'ema', 'vwap']) if (on[n] && I[n]) for (let i = a; i <= b; i++) take(I[n][i]);
    if (on.bb && I.bb) for (let i = a; i <= b; i++) { take(I.bb.up[i]); take(I.bb.lo[i]); }
    const cmp = this.compareLines(a, b);
    for (const s of cmp) for (let i = a; i <= b; i++) take(s.vals[i]);
    if (this.moon) { take(MOON_LEVEL * 1.12); }
    const fanOn = this.fan && this.fan.res && !this.compact && C.length;
    if (fanOn) { const p0 = this.raw[this.raw.length - 1].c; for (const r of this.fan.res.horizons) { take(p0 * (1 + r.p5)); take(p0 * (1 + r.p95)); } }
    if (!(hi > lo)) { hi = lo * 1.01 + 1e-12; lo = lo * 0.99; }
    const log = this.opt.log && lo > 0;
    if (log) { const r = Math.log(hi / lo); lo = lo * Math.exp(-r * 0.05); hi = hi * Math.exp(r * 0.07); }
    else { const pad = (hi - lo) * 0.05; lo = Math.max(0, lo - pad); hi += pad * 1.4; }
    const P = L.panes.price;
    const S = this.scale = makeScale(lo, hi, P.plotTop, P.plotBottom, log);
    this.lohi = [lo, hi, log];
    // grid + price axis
    ctx.font = MONO; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const pt = ticks(lo, hi, Math.max(3, Math.round((P.plotBottom - P.plotTop) / 56)), log);
    ctx.strokeStyle = T.grid; ctx.lineWidth = 1; ctx.beginPath();
    for (const v of pt) { const y = this.snap(S.y(v)); if (y < P.plotTop - 2 || y > P.plotBottom + 2) continue; ctx.moveTo(0, y); ctx.lineTo(L.plotW, y); }
    ctx.stroke();
    ctx.fillStyle = T.axis;
    for (const v of pt) { const y = S.y(v); if (y < P.plotTop + 6 || y > P.plotBottom - 4) continue; ctx.fillText(this.fmt(v), L.plotW + 7, y); }
    if (this.unit) { ctx.textAlign = 'right'; ctx.fillText(this.unit, this.w - 6, P.plotTop + 4); ctx.textAlign = 'left'; }
    this.drawTimeAxis(T, L, a, b);
    if (on.volume) this.drawVolume(T, L, a, b);
    ctx.save(); ctx.beginPath(); ctx.rect(0, P.top, L.plotW, P.bottom - P.top); ctx.clip();
    if (on.bb && I.bb) this.drawBands(I.bb, a, b, S);
    const HC = this.compact ? null : this.helperCalc(a, b);
    if (HC) this.drawHelpersBack(HC, L, a, b, S);
    if (lineType) {
      const closes = this.closes || (this.closes = C.map((k) => k.c));
      if (this.opt.type === 'area' && !this.opt.lineOnly) this.drawArea(closes, a, b, S, P.plotBottom);
      this.drawLine(closes, a, b, S, T.line, 1.7, true);
    } else this.drawCandles(T, a, b, S);
    for (const n of ['ma20', 'ma50', 'ma200', 'ema']) if (on[n] && I[n]) this.drawLine(I[n], a, b, S, T[n], 1.4, true);
    if (on.vwap && I.vwap) { ctx.setLineDash([4, 3]); this.drawLine(I.vwap, a, b, S, T.vwap, 1.3, true); ctx.setLineDash([]); }
    for (const s of cmp) { this.drawLine(s.vals, a, b, S, T[s.name] || T.text, 1.5, true); }
    ctx.restore();
    // last price line
    const last = C[C.length - 1];
    if (last && this.x(C.length - 1) <= L.plotW + this.cw) {
      const y = this.snap(S.y(last.c)); const col = last.c >= last.o ? T.up : T.down;
      ctx.setLineDash([2, 3]); ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(L.plotW, y); ctx.stroke(); ctx.setLineDash([]);
      if (y > P.plotTop && y < P.plotBottom) this.tag(L.plotW, y, this.fmt(last.c), col, '#FFFFFF');
      this.lastY = y;
    }
    ctx.save(); ctx.beginPath(); ctx.rect(0, P.top, L.plotW, P.bottom - P.top); ctx.clip();
    for (const s of cmp) this.compareLabel(s, L, S, b);
    this.pendingLabels = null;
    if (HC) this.drawHelpers(HC, L, a, b, S);
    if (fanOn) this.drawFan(L, S);
    this.drawMarks(T, L, a, b, S);
    this.drawHelperLabels(L);
    this.drawAlerts(T, L, S);
    this.drawDrawings(T, L, S, this.drawings, false);
    ctx.restore();
    this.drawAlertTags(T, L, S);
    if (on.pins && !this.compact) this.drawPins(T, L, a, b);
    for (const k of L.subs) this['sub_' + k](T, L, a, b);
    if (this.opt.jokes && !this.compact) this.drawJokes(T, L, a, b, S);
    this.drawLegend(T, L, cmp);
    // pane separators
    ctx.strokeStyle = T.sep; ctx.beginPath();
    for (const k of L.subs) { const y = this.snap(L.panes[k].top); ctx.moveTo(0, y); ctx.lineTo(this.w, y); }
    const yb = this.snap(L.bottom); ctx.moveTo(0, yb); ctx.lineTo(this.w, yb);
    const xa = this.snap(L.plotW); ctx.moveTo(xa, 0); ctx.lineTo(xa, L.bottom);
    ctx.stroke();
    if (this.moon) this.drawMoon(L, S);
    else this.moonDrawn = null;
    if (!fanOn) this.fanDrawn = null;
    const ms = performance.now() - t0; this.stats.draws++; this.stats.lastMs = ms; if (ms > this.stats.maxMs) this.stats.maxMs = ms;
    this.stats.times.push(ms); if (this.stats.times.length > 400) this.stats.times.shift();
  }
  snap(v) { return (Math.round(v * this.dpr) + 0.5) / this.dpr; }
  tag(x, y, text, bg, fg, ctx = this.ctx) {
    ctx.font = MONO; const w = Math.min(this.axisW() - 2, ctx.measureText(text).width + 10);
    ctx.fillStyle = bg; ctx.fillRect(x + 1, y - 9, w, 18); ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 6, y);
  }
  drawLegend(T, L, cmp) {
    if (this.compact) return;
    const ctx = this.ctx, on = this.opt.ind, items = [];
    if (on.ma20) items.push(['MA20', T.ma20]); if (on.ma50) items.push(['MA50', T.ma50]); if (on.ma200) items.push(['MA200', T.ma200]);
    if (on.ema) items.push(['EMA21', T.ema]); if (on.bb) items.push(['BB 20 2', T.bb]); if (on.vwap) items.push(['VWAP', T.vwap]);
    for (const s of cmp) items.push([s.name + ' (%, from left edge)', T[s.name]]);
    if (!items.length) return;
    ctx.font = MONO_B; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    let x = 8; const y = L.panes.price.plotTop + 4;
    for (const [t, c] of items) { ctx.fillStyle = c; ctx.fillRect(x, y - 1, 10, 2.5); ctx.fillStyle = T.axis; ctx.fillText(t, x + 14, y); x += ctx.measureText(t).width + 26; if (x > L.plotW - 80) break; }
  }

  drawCandles(T, a, b, S) {
    const ctx = this.ctx, C = this.candles, cw = this.cw;
    if (cw >= 2.5) {
      const bw = Math.max(1, Math.min(cw * 0.72, cw - 1)), half = bw / 2;
      for (const up of [true, false]) {
        ctx.strokeStyle = ctx.fillStyle = up ? T.up : T.down; ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = a; i <= b; i++) { const k = C[i]; if ((k.c >= k.o) !== up) continue; const x = this.snap(this.x(i)); ctx.moveTo(x, S.y(k.h)); ctx.lineTo(x, S.y(k.l)); }
        ctx.stroke();
        ctx.beginPath();
        for (let i = a; i <= b; i++) {
          const k = C[i]; if ((k.c >= k.o) !== up) continue;
          const x = this.x(i), y1 = S.y(Math.max(k.o, k.c)), y2 = S.y(Math.min(k.o, k.c));
          const xl = Math.round((x - half) * this.dpr) / this.dpr, xr = Math.round((x + half) * this.dpr) / this.dpr;
          ctx.rect(xl, y1, Math.max(1 / this.dpr, xr - xl), Math.max(1 / this.dpr, y2 - y1));
        }
        ctx.fill();
      }
      return;
    }
    // more candles than pixels: one vertical bar per pixel column, coloured by the column's net move
    const cols = new Map();
    for (let i = a; i <= b; i++) {
      const k = C[i], px = Math.floor(this.x(i) * this.dpr);
      const c = cols.get(px);
      if (!c) cols.set(px, { o: k.o, c: k.c, h: k.h, l: k.l });
      else { c.c = k.c; if (k.h > c.h) c.h = k.h; if (k.l < c.l) c.l = k.l; }
    }
    ctx.lineWidth = Math.max(1 / this.dpr, cw);
    for (const up of [true, false]) {
      ctx.strokeStyle = up ? T.up : T.down; ctx.beginPath();
      for (const [px, c] of cols) { if ((c.c >= c.o) !== up) continue; const x = (px + 0.5) / this.dpr; ctx.moveTo(x, S.y(c.h)); ctx.lineTo(x, Math.max(S.y(c.l), S.y(c.h) + 1)); }
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  }
  path(vals, a, b, S, price) {
    const ctx = this.ctx; let pen = false, lastPx = -1; const pts = [];
    for (let i = Math.max(0, a - 1); i <= Math.min(vals.length - 1, b + 1); i++) {
      const v = vals[i]; if (v == null || (price && this.lohi[2] && !(v > 0))) { pen = false; continue; }
      const x = this.x(i), y = S.y(v), px = Math.round(x * this.dpr);
      if (pen && px === lastPx) continue;
      if (!pen) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      pts.push([x, y]); pen = true; lastPx = px;
    }
    return pts;
  }
  drawLine(vals, a, b, S, color, width, price = false) {
    const ctx = this.ctx; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.beginPath();
    this.path(vals, a, b, S, price); ctx.stroke(); ctx.lineWidth = 1;
  }
  drawArea(vals, a, b, S, base) {
    const ctx = this.ctx; ctx.beginPath(); const pts = this.path(vals, a, b, S, true);
    if (pts.length < 2) return;
    ctx.lineTo(pts[pts.length - 1][0], base); ctx.lineTo(pts[0][0], base); ctx.closePath();
    const g = ctx.createLinearGradient(0, Math.min(...pts.map((p) => p[1])), 0, base); g.addColorStop(0, 'rgba(245,197,66,.28)'); g.addColorStop(1, 'rgba(245,197,66,0)');
    ctx.fillStyle = g; ctx.fill();
  }
  drawBands(bb, a, b, S) {
    const ctx = this.ctx; ctx.beginPath(); let started = false; const back = [];
    for (let i = Math.max(0, a - 1); i <= Math.min(bb.up.length - 1, b + 1); i++) {
      if (bb.up[i] == null) continue; const x = this.x(i);
      if (!started) { ctx.moveTo(x, S.y(bb.up[i])); started = true; } else ctx.lineTo(x, S.y(bb.up[i]));
      back.push([x, S.y(Math.max(1e-12, bb.lo[i]))]);
    }
    if (!started) return;
    for (let j = back.length - 1; j >= 0; j--) ctx.lineTo(back[j][0], back[j][1]);
    ctx.closePath(); ctx.fillStyle = 'rgba(127,147,173,.09)'; ctx.fill();
    this.drawLine(bb.up, a, b, S, COLORS.bb, 1, true); this.drawLine(bb.lo, a, b, S, COLORS.bb, 1, true);
    ctx.setLineDash([3, 3]); this.drawLine(bb.mid, a, b, S, COLORS.bb, 1, true); ctx.setLineDash([]);
  }
  drawVolume(T, L, a, b) {
    const ctx = this.ctx, C = this.candles, P = L.panes.price;
    const foot = P.plotBottom, height = (P.plotBottom - P.plotTop) * 0.18;
    let mx = 0; for (let i = a; i <= b; i++) if (C[i].v > mx) mx = C[i].v;
    if (!(mx > 0)) return;
    const bw = Math.max(1 / this.dpr, Math.min(this.cw * 0.72, this.cw - 1));
    ctx.globalAlpha = 0.3;
    for (const up of [true, false]) {
      ctx.fillStyle = up ? T.up : T.down; ctx.beginPath();
      let lastPx = -1;
      for (let i = a; i <= b; i++) {
        const k = C[i]; if ((k.c >= k.o) !== up) continue;
        const x = this.x(i); const px = Math.round(x * this.dpr); if (this.cw < 1 && px === lastPx) continue; lastPx = px;
        const hgt = (k.v / mx) * height; ctx.rect(x - bw / 2, foot - hgt, bw, hgt);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (this.ind.volAvg) {
      const S = { y: (v) => foot - (v / mx) * height };
      ctx.globalAlpha = 0.7; this.drawLine(this.ind.volAvg, a, b, S, T.volAvg, 1); ctx.globalAlpha = 1;
    }
    this.volScale = { foot, height, mx };
  }
  drawTimeAxis(T, L, a, b) {
    const ctx = this.ctx, C = this.candles; if (b < a) return;
    const t0 = C[a].t, t1 = C[b].t, pxPerMs = ((b - a) * this.cw || 1) / Math.max(1, t1 - t0);
    const M = 60000, H = 3600000, D = 24 * H;
    const steps = [M, 5 * M, 15 * M, 30 * M, H, 2 * H, 4 * H, 6 * H, 12 * H, D, 2 * D, 7 * D, 14 * D, 30.44 * D, 91.3 * D, 182.6 * D, 365.25 * D, 730.5 * D];
    const step = steps.find((s) => s * pxPerMs >= 90) || steps[steps.length - 1];
    ctx.font = MONO; ctx.fillStyle = T.axis; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = T.grid; ctx.beginPath();
    const marks = [];
    const d0 = new Date(t0);
    if (step >= 28 * D) {
      const months = Math.round(step / (30.44 * D));
      let y = d0.getUTCFullYear(), m = d0.getUTCMonth();
      m = Math.ceil(m / months) * months;
      for (let guard = 0; guard < 400; guard++) {
        const t = Date.UTC(y + Math.floor(m / 12), m % 12, 1); if (t > t1) break;
        if (t >= t0) marks.push([t, months >= 12 || m % 12 === 0 ? String(new Date(t).getUTCFullYear()) : monthYear(t)]);
        m += months;
      }
    } else {
      const startT = Math.ceil(t0 / step) * step;
      for (let t = startT; t <= t1 && marks.length < 200; t += step) marks.push([t, step >= D ? dayMonth(t) : (t % D === 0 ? dayMonth(t) : hhmm(t))]);
    }
    for (const [t, label] of marks) {
      const x = this.xOfTime(t);
      if (x < 20 || x > L.plotW - 20) continue;
      ctx.moveTo(this.snap(x), L.pin.bottom); ctx.lineTo(this.snap(x), L.bottom);
      ctx.fillText(label, x, L.bottom + TIME_H / 2);
    }
    ctx.stroke();
    ctx.textAlign = 'right'; ctx.fillText('UTC', this.w - 6, L.bottom + TIME_H / 2);
  }

  /* Compare: each other coin as % change from the left edge of the view, drawn on the price scale so that it starts at
   * the same point as the price (value = first close in view x (1 + its change since then)). */
  compareLines(a, b) {
    const C = this.candles, out = [];
    for (const s of this.compare) {
      if (!s.closes || s.closes.length !== C.length) continue;
      let base = -1; for (let i = a; i <= b; i++) if (s.closes[i] != null) { base = i; break; }
      if (base < 0) continue;
      const ref = C[base].c, c0 = s.closes[base], vals = new Array(C.length).fill(null);
      let lastI = -1;
      for (let i = base; i <= b; i++) if (s.closes[i] != null) { vals[i] = ref * (s.closes[i] / c0); lastI = i; }
      const own = C[Math.min(b, C.length - 1)].c / C[base].c - 1;
      out.push({ name: s.name, vals, base, lastI, change: lastI >= 0 ? s.closes[lastI] / c0 - 1 : null, own });
    }
    return out;
  }
  compareLabel(s, L, S) {
    if (s.lastI < 0) return;
    const ctx = this.ctx, x = Math.min(this.x(s.lastI) + 6, L.plotW - 96), y = S.y(s.vals[s.lastI]);
    const text = `${s.name} ${fmtPct(s.change, 1)}`;
    ctx.font = MONO_B; const w = ctx.measureText(text).width + 10;
    ctx.fillStyle = 'rgba(11,15,20,.85)'; ctx.fillRect(x, y - 9, w, 18);
    ctx.fillStyle = COLORS[s.name]; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 5, y);
  }

  /* H / L / N and the other "On the chart" marks. */
  drawMarks(T, L, a, b, S) {
    const M = this.opt.marks, ctx = this.ctx, C = this.candles;
    const rects = this.markRects = [];
    if (this.fanDrawn && this.fan) { const [x, y, w, hh] = this.fanDrawn.box; rects.push({ x1: x, x2: x + w, y1: y, y2: y + hh }); }
    if (this.compact || b - a < 2) { this.markInfo = null; return; }
    const last = Math.min(b, C.length - 1);
    const mk = markers(C, a, last); this.markInfo = mk;
    const lineType = this.opt.lineOnly || this.opt.type === 'line' || this.opt.type === 'area';
    const pos = (m) => ({ x: Math.min(L.plotW - 11, Math.max(11, this.x(m.i))), y: S.y(lineType && m.key !== 'N' ? C[m.i].c : m.price) });
    const badge = (m, color, dy) => {
      const p = pos(m), y = p.y + dy;
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p.x, y, 9, 0, Math.PI * 2); ctx.fill(); rects.push({ x1: p.x - 10, x2: p.x + 10, y1: y - 10, y2: y + 10 });
      ctx.fillStyle = '#0B0F14'; ctx.font = '800 11px Figtree, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(m.key, p.x, y + 0.5);
      return { x: p.x, y };
    };
    const show = { H: M.H, L: M.L, N: M.N };
    const where = {};
    if (show.H) where.H = badge(mk.H, '#5EE0A8', -16);
    if (show.L) where.L = badge(mk.L, '#FF8A8D', 16);
    if (show.N) { const p = pos(mk.N); where.N = badge(mk.N, '#F5C542', p.y < S.y(C[mk.N.i].o) ? -16 : 16); }
    // dashed arrows with % labels between them, in time order
    ctx.font = MONO_B;
    for (const leg of mk.legs) {
      const A = where[leg.from], B = where[leg.to]; if (!A || !B) continue;
      const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy); if (len < 30) continue;
      const ux = dx / len, uy = dy / len, sx = A.x + ux * 12, sy = A.y + uy * 12, ex = B.x - ux * 12, ey = B.y - uy * 12;
      ctx.strokeStyle = 'rgba(244,247,251,.55)'; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - ux * 8 - uy * 4, ey - uy * 8 + ux * 4); ctx.moveTo(ex, ey); ctx.lineTo(ex - ux * 8 + uy * 4, ey - uy * 8 - ux * 4); ctx.stroke();
      const text = fmtPct(leg.pct, 1), w = ctx.measureText(text).width + 12, mx = (sx + ex) / 2, my = (sy + ey) / 2;
      rects.push({ x1: mx - w / 2, x2: mx + w / 2, y1: my - 10, y2: my + 10 });
      ctx.fillStyle = leg.pct >= 0 ? 'rgba(31,176,125,.92)' : 'rgba(229,72,77,.92)';
      roundRect(ctx, mx - w / 2, my - 10, w, 20, 6); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, mx, my + 0.5);
    }
    ctx.lineWidth = 1;
    const note = (x, y0, text, color) => {
      ctx.font = MONO_B; const w = ctx.measureText(text).width + 12;
      const lx = Math.min(Math.max(4, x - w / 2), L.plotW - w - 4);
      // marks do not cover each other either: the next free spot one or two label heights away, else left out
      const y = [y0, y0 - 22, y0 + 22, y0 - 44].find((yy) => !rects.some((q) => lx < q.x2 && lx + w > q.x1 && yy - 10 < q.y2 && yy + 10 > q.y1));
      if (y == null) return;
      rects.push({ x1: lx, x2: lx + w, y1: y - 10, y2: y + 10 });
      ctx.fillStyle = 'rgba(11,15,20,.88)'; roundRect(ctx, lx, y - 10, w, 20, 6); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 1; roundRect(ctx, lx + 0.5, y - 9.5, w - 1, 19, 6); ctx.stroke();
      ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, lx + 6, y + 0.5);
    };
    if (M.big) {
      const bm = biggestMove(C, a, last);
      if (bm) {
        const k = C[bm.i], x = this.x(bm.i), y1 = S.y(k.h), y2 = S.y(k.l), w = Math.max(8, this.cw + 4);
        ctx.strokeStyle = '#FFD166'; ctx.lineWidth = 1.5; ctx.strokeRect(x - w / 2, y1 - 4, w, y2 - y1 + 8);
        note(x, y1 - 34, `biggest move ${fmtPct(bm.pct, 1)}`, '#FFD166');
      }
    }
    if (M.busy && this.volScale) {
      const bz = busiest(C, a, last);
      if (bz) { const x = this.x(bz.i), y = this.volScale.foot - this.volScale.height - 14; note(x, y, `busiest ${bz.ratio ? bz.ratio.toFixed(1) + '× usual' : ''}`, '#C7CFDA'); ctx.fillStyle = '#C7CFDA'; ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.lineTo(x - 4, y + 6); ctx.lineTo(x + 4, y + 6); ctx.fill(); }
    }
    if (M.runs) {
      const r = longestRuns(C, a, last);
      for (const [kind, color] of [['green', T.up], ['red', T.down]]) {
        const run = r[kind]; if (!run || run.len < 2) continue;
        let lo = Infinity; for (let i = run.start; i <= run.end; i++) lo = Math.min(lo, C[i].l);
        const x1 = this.x(run.start) - this.cw / 2, x2 = this.x(run.end) + this.cw / 2, y = Math.min(L.panes.price.plotBottom - 30, S.y(lo) + 12);
        ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x1, y - 4); ctx.lineTo(x1, y); ctx.lineTo(x2, y); ctx.lineTo(x2, y - 4); ctx.stroke();
        note((x1 + x2) / 2, y + 16, `${run.len} ${kind} in a row`, color);
      }
    }
    ctx.lineWidth = 1;
  }

  /* Alerts: dotted lines with a bell tag. */
  drawAlerts(T, L, S) {
    const ctx = this.ctx;
    for (const al of this.alerts) {
      const y = this.snap(S.y(al.level)); if (y < L.panes.price.plotTop || y > L.panes.price.plotBottom) continue;
      ctx.strokeStyle = T.alert; ctx.setLineDash([1, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(L.plotW, y); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
      ctx.font = MONO_B; ctx.fillStyle = T.alert; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.fillText(`alert ${al.dir} ${this.fmt(al.level)}`, L.plotW - 8, y - 3);
    }
  }
  drawAlertTags(T, L, S) {
    for (const al of this.alerts) { const y = S.y(al.level); if (y > L.panes.price.plotTop && y < L.panes.price.plotBottom) this.tag(L.plotW, y, this.fmt(al.level), T.alert, '#1A1200'); }
  }

  /* Drawings: level, trend line, measure and note. */
  drawDrawings(T, L, S, list, ghost, ctx = this.ctx) {
    for (const d of list) {
      const sel = d.id && d.id === this.selected;
      const col = ghost ? 'rgba(125,211,252,.85)' : T.draw;
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = sel ? 2.4 : 1.5; ctx.setLineDash(ghost ? [4, 3] : []);
      const ax = this.xOfTime(d.a.t), ay = S.y(d.a.p);
      if (d.type === 'level') {
        const y = this.snap(ay); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(L.plotW, y); ctx.stroke();
        ctx.font = MONO_B; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText('level ' + this.fmt(d.a.p), 8, y - 3);
      } else if (d.type === 'note') {
        ctx.beginPath(); ctx.arc(ax, ay, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.font = '600 12px Figtree, system-ui, sans-serif'; const text = d.text || 'note'; const w = Math.min(260, ctx.measureText(text).width + 14);
        const bx = Math.min(ax + 8, L.plotW - w - 4), by = ay - 30;
        ctx.fillStyle = 'rgba(11,15,20,.9)'; roundRect(ctx, bx, by, w, 22, 6); ctx.fill(); ctx.strokeStyle = col; roundRect(ctx, bx + 0.5, by + 0.5, w - 1, 21, 6); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx + 6, by + 22); ctx.stroke();
        ctx.fillStyle = '#E8F6FF'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, bx + 7, by + 11.5, w - 12);
      } else if (d.b) {
        const bx = this.xOfTime(d.b.t), by = S.y(d.b.p);
        if (d.type === 'trend') {
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
          for (const [x, y] of [[ax, ay], [bx, by]]) { ctx.beginPath(); ctx.arc(x, y, sel ? 4.5 : 3, 0, Math.PI * 2); ctx.fill(); }
        } else if (d.type === 'measure') {
          const ch = d.b.p / d.a.p - 1, color = ch >= 0 ? '31,176,125' : '229,72,77';
          ctx.fillStyle = `rgba(${color},.13)`; ctx.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
          ctx.strokeStyle = `rgba(${color},.9)`; ctx.strokeRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
          ctx.beginPath(); ctx.moveTo((ax + bx) / 2, ay); ctx.lineTo((ax + bx) / 2, by); ctx.stroke();
          const n = Math.round((d.b.t - d.a.t) / this.step);
          const text = `${fmtPct(ch, 2)} · ${Math.abs(n)} candle${Math.abs(n) === 1 ? '' : 's'} · ${span(Math.abs(d.b.t - d.a.t))}`;
          ctx.font = MONO_B; const w = ctx.measureText(text).width + 14, lx = Math.min(Math.max(4, (ax + bx) / 2 - w / 2), L.plotW - w - 4), ly = ch >= 0 ? Math.min(ay, by) - 26 : Math.max(ay, by) + 6;
          ctx.fillStyle = `rgba(${color},.95)`; roundRect(ctx, lx, ly, w, 20, 6); ctx.fill();
          ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, lx + 7, ly + 10.5);
        }
      }
      ctx.setLineDash([]); ctx.lineWidth = 1;
    }
  }
  /** The drawing under a point (for selecting), or null. */
  drawingAt(p) {
    if (!this.scale) return null;
    const S = this.scale; let best = null, bd = 8;
    for (const d of this.drawings) {
      const ax = this.xOfTime(d.a.t), ay = S.y(d.a.p); let dist = Infinity;
      if (d.type === 'level') dist = Math.abs(p.y - ay);
      else if (d.type === 'note') dist = Math.min(Math.hypot(p.x - ax, p.y - ay), p.x >= ax && p.x <= ax + 200 && p.y >= ay - 32 && p.y <= ay - 6 ? 0 : Infinity);
      else if (d.b) {
        const bx = this.xOfTime(d.b.t), by = S.y(d.b.p);
        if (d.type === 'measure') dist = p.x >= Math.min(ax, bx) && p.x <= Math.max(ax, bx) && p.y >= Math.min(ay, by) && p.y <= Math.max(ay, by) ? 0 : Infinity;
        else dist = segDist(p.x, p.y, ax, ay, bx, by);
      }
      if (dist < bd) { bd = dist; best = d; }
    }
    return best;
  }

  drawPins(T, L, a, b) {
    const ctx = this.ctx, C = this.candles; this.pinHits = [];
    if (!this.events.length || !C.length) return;
    const first = C[0].t, lastT = C[C.length - 1].t + (this.step || 0);
    const cy = (L.pin.top + L.pin.bottom) / 2;
    ctx.font = '700 10px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const rowEnd = [-99, -99];
    for (const e of this.events) {
      if (this.opt.categories && !this.opt.categories.has(e.category)) continue;
      if (e.t < first || e.t >= lastT) continue;
      const i0 = indexAt(C, e.t); const idx = C[i0].t > e.t && i0 > 0 ? i0 - 1 : i0;
      if (idx < a - 1 || idx > b + 1) continue;
      const x = this.x(idx);
      ctx.strokeStyle = T.pinLine; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(this.snap(x), L.pin.bottom - 2); ctx.lineTo(this.snap(x), L.panes.price.plotBottom); ctx.stroke(); ctx.setLineDash([]);
      const row = x - rowEnd[0] >= 16 ? 0 : x - rowEnd[1] >= 16 ? 1 : -1;
      if (row < 0) { this.pinHits.push({ x, y: cy, e, i: idx, hidden: true }); continue; }
      rowEnd[row] = x; const y = cy + (row ? 7.5 : -7.5);
      ctx.fillStyle = CATEGORY_COLOR[e.category] || T.text; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#10151C'; ctx.fillText(CATEGORY_MARK[e.category] || '•', x, y + 0.5);
      if (this.selectedEvent === e.id) { ctx.strokeStyle = T.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 9.5, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1; }
      this.pinHits.push({ x, y, e, i: idx });
    }
  }
  subLabel(L, P, text) { const ctx = this.ctx; ctx.font = MONO; ctx.fillStyle = COLORS.axis; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, 8, P.top + 11); }
  subClip(L, P) { const ctx = this.ctx; ctx.save(); ctx.beginPath(); ctx.rect(0, P.top, L.plotW, P.bottom - P.top); ctx.clip(); }
  sub_rsi(T, L, a, b) {
    const ctx = this.ctx, P = L.panes.rsi, S = makeScale(0, 100, P.top + 8, P.bottom - 6, false);
    ctx.fillStyle = 'rgba(245,197,66,.05)'; ctx.fillRect(0, S.y(70), L.plotW, S.y(30) - S.y(70));
    ctx.strokeStyle = T.grid; ctx.beginPath(); for (const v of [30, 70]) { const y = this.snap(S.y(v)); ctx.moveTo(0, y); ctx.lineTo(L.plotW, y); } ctx.stroke();
    this.subClip(L, P); if (this.ind.rsi) this.drawLine(this.ind.rsi, a, b, S, T.rsi, 1.3); ctx.restore();
    ctx.font = MONO; ctx.fillStyle = T.axis; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (const v of [30, 70]) ctx.fillText(String(v), L.plotW + 7, S.y(v));
    this.subLabel(L, P, SUB_NAME.rsi); this.subScales = this.subScales || {}; this.subScales.rsi = S;
  }
  sub_macd(T, L, a, b) {
    const ctx = this.ctx, P = L.panes.macd, M = this.ind.macd; if (!M) return;
    let m = 0; for (let i = a; i <= b; i++) for (const v of [M.line[i], M.signal[i], M.hist[i]]) if (v != null && Math.abs(v) > m) m = Math.abs(v);
    m = m || 1; const S = makeScale(-m * 1.1, m * 1.1, P.top + 8, P.bottom - 6, false);
    this.subClip(L, P);
    const zero = S.y(0), bw = Math.max(1 / this.dpr, Math.min(this.cw * 0.6, this.cw - 1));
    for (const up of [true, false]) {
      ctx.fillStyle = up ? 'rgba(31,176,125,.55)' : 'rgba(229,72,77,.55)'; ctx.beginPath();
      for (let i = a; i <= b; i++) { const v = M.hist[i]; if (v == null || (v >= 0) !== up) continue; const y = S.y(v); ctx.rect(this.x(i) - bw / 2, Math.min(y, zero), bw, Math.abs(zero - y)); }
      ctx.fill();
    }
    this.drawLine(M.line, a, b, S, T.macd, 1.3); this.drawLine(M.signal, a, b, S, T.signal, 1.2);
    ctx.restore();
    ctx.strokeStyle = T.grid; ctx.beginPath(); ctx.moveTo(0, this.snap(zero)); ctx.lineTo(L.plotW, this.snap(zero)); ctx.stroke();
    this.subLabel(L, P, SUB_NAME.macd);
  }
  sub_atr(T, L, a, b) {
    const ctx = this.ctx, P = L.panes.atr, A = this.ind.atr; if (!A) return;
    let lo = Infinity, hi = -Infinity; for (let i = a; i <= b; i++) { const v = A[i]; if (v != null) { if (v < lo) lo = v; if (v > hi) hi = v; } }
    if (!(hi > lo)) { hi = (lo || 1) * 1.1; lo = (lo || 1) * 0.9; }
    const S = makeScale(lo, hi, P.top + 10, P.bottom - 6, false);
    this.subClip(L, P); this.drawLine(A, a, b, S, T.atr, 1.3); ctx.restore();
    ctx.font = MONO; ctx.fillStyle = T.axis; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(this.fmt(hi), L.plotW + 7, S.y(hi) + 4);
    this.subLabel(L, P, SUB_NAME.atr);
  }
  sub_dd(T, L, a, b) {
    const ctx = this.ctx, P = L.panes.dd, dd = this.ind.dd; if (!dd) return;
    let mn = 0; for (let i = a; i <= b; i++) if (dd[i] < mn) mn = dd[i];
    mn = Math.min(-0.05, mn * 1.05);
    const S = makeScale(mn, 0, P.top + 8, P.bottom - 6, false);
    this.subClip(L, P);
    ctx.fillStyle = T.dd; ctx.globalAlpha = 0.18; ctx.beginPath(); ctx.moveTo(this.x(a), S.y(0));
    for (let i = a; i <= b; i++) ctx.lineTo(this.x(i), S.y(dd[i]));
    ctx.lineTo(this.x(b), S.y(0)); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    this.drawLine(dd, a, b, S, T.dd, 1.2);
    ctx.restore();
    ctx.font = MONO; ctx.fillStyle = T.axis; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('0%', L.plotW + 7, S.y(0) + 4); ctx.fillText(Math.round(mn * 100) + '%', L.plotW + 7, S.y(mn) - 2);
    this.subLabel(L, P, SUB_NAME.dd);
  }
  /** Doge notes (jokes) live in their own band above the chart, with a thin dotted line down to the candle. */
  drawJokes(T, L, a, b, S) {
    const ctx = this.ctx, J = L.joke, C = this.candles; this.jokeSpots = [];
    ctx.fillStyle = JOKE_BG; ctx.fillRect(0, J.top, L.plotW, J.bottom - J.top);
    ctx.font = '700 9px "JetBrains Mono", monospace'; ctx.fillStyle = JOKE; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('JOKES', 6, (J.top + J.bottom) / 2);
    const t = this.jokeTargets ? this.jokeTargets(C, a, b) : null;
    ctx.font = FUN;
    const used = [[L.plotW - 160, L.plotW]];
    const place = (i, text, anchorY) => {
      if (i < 0) return;
      const x = this.x(i); if (x < 40 || x > L.plotW - 10) return;
      const w = ctx.measureText(text).width;
      const free = (l) => !used.some(([q, r]) => l < r + 12 && l + w > q - 12);
      const tx = [x - w / 2, x - w - 6, x + 6].map((l) => Math.min(Math.max(l, 46), L.plotW - w - 8)).find(free);
      if (tx == null) return;
      used.push([tx, tx + w]);
      const ty = (J.top + J.bottom) / 2;
      ctx.fillStyle = JOKE; ctx.textAlign = 'left'; ctx.fillText(text, tx, ty);
      ctx.strokeStyle = JOKE; ctx.globalAlpha = 0.55; ctx.setLineDash([1, 3]); ctx.beginPath();
      ctx.moveTo(x, J.bottom - 2); ctx.lineTo(x, Math.max(J.bottom + 2, anchorY - 6)); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      this.jokeSpots.push({ text, i });
    };
    if (t) {
      if (t.big >= 0) place(t.big, 'very candle', S.y(C[t.big].h));
      if (t.dip >= 0) place(t.dip, 'such dip', S.y(C[t.dip].h));
      if (t.vol >= 0 && this.opt.ind.volume) place(t.vol, 'much volume', S.y(C[t.vol].h));
    }
    ctx.font = '600 12px "Pixelify Sans", system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = JOKE;
    ctx.fillText('notes by Doge, not analysis', L.plotW - 8, (J.top + J.bottom) / 2);
  }
  /* ---------- the auto helpers (helpers.js has the maths) ---------- */
  /** Everything the helpers need for the candles in view, worked out once per view and kept until it changes. */
  helperCalc(a, b) {
    const H = this.opt.helpers || {}, R = this.raw;
    if (!R.length || !Object.values(H).some(Boolean) || b - a < 3) { this.hc = null; return null; }
    const last = Math.min(b, R.length - 1), z = R[R.length - 1];
    const key = [a, last, R.length, z.c, z.h, z.l, Math.round(this.span / 8), Object.keys(H).filter((k) => H[k]).join('.')].join('|');
    if (this.hc && this.hc.key === key) return this.hc;
    const out = { key, k: pivotK(this.span), price: z.c, alpha: helperAlpha(this.span) };
    if (H.lastSeen) out.seen = lastSeen(R, R.length - 1, 10, z.t + (this.step || 0));
    if (H.zones) out.zones = zones(R, a, last, z.c, { k: out.k });
    if (H.channel) out.reg = regression(R, a, last);
    if (H.swings) out.swing = swingStructure(pivots(R, a, last, out.k));
    if (H.retrace) { const mk = markers(R, a, last); out.ret = retracements(mk.H.price, mk.H.i, mk.L.price, mk.L.i, z.c); }
    if (H.prevHL) out.prev = prevHighLow(R, this.step);
    if (H.bigCandles || H.volSpikes) out.unusual = unusualCandles(R, a, last);
    this.hc = out; return out;
  }
  /** Zones and the volume profile go behind the candles. */
  drawHelpersBack(HC, L, a, b, S) {
    const ctx = this.ctx, P = L.panes.price, H = this.opt.helpers;
    ctx.globalAlpha = HC.alpha;
    if (HC.zones) for (const zn of HC.zones.list) {
      const y1 = S.y(zn.hi), y2 = S.y(zn.lo); if (y2 < P.plotTop || y1 > P.plotBottom) continue;
      const col = zn.side === 'above' ? COLORS.zoneUp : COLORS.zoneDown;
      ctx.fillStyle = rgba(col, 0.09 + Math.min(0.08, zn.touches * 0.015)); ctx.fillRect(0, y1, L.plotW, Math.max(2, y2 - y1));
      ctx.strokeStyle = rgba(col, 0.32); ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(0, this.snap(y1)); ctx.lineTo(L.plotW, this.snap(y1)); ctx.moveTo(0, this.snap(y2)); ctx.lineTo(L.plotW, this.snap(y2)); ctx.stroke(); ctx.setLineDash([]);
    }
    if (H.vprofile) {
      const [lo, hi] = [S.p(P.plotBottom), S.p(P.plotTop)];
      const vk = HC.key + '|' + lo.toPrecision(5) + '|' + hi.toPrecision(5);
      if (!this.vp || this.vp.k !== vk) this.vp = { k: vk, d: volumeProfile(this.raw, a, Math.min(b, this.raw.length - 1), lo, hi, 40) };
      const vp = this.vp.d;
      if (vp && vp.max > 0) {
        const maxW = L.plotW * 0.16;
        for (let s2 = 0; s2 < vp.bins; s2++) {
          if (!vp.vol[s2]) continue;
          const yTop = S.y(vp.lo + (s2 + 1) * vp.w), yBot = S.y(vp.lo + s2 * vp.w), w = (vp.vol[s2] / vp.max) * maxW;
          ctx.fillStyle = s2 === vp.poc ? rgba(COLORS.seenPrice, 0.32) : rgba(COLORS.vprofile, 0.16);
          ctx.fillRect(L.plotW - w, yTop + 0.5, w, Math.max(1, yBot - yTop - 1));
        }
        this.vpInfo = vp;
      } else this.vpInfo = null;
    }
    ctx.globalAlpha = 1;
  }
  /** Lines, marks and their labels (labels are placed without overlapping; ones that do not fit are left out). */
  drawHelpers(HC, L, a, b, S) {
    const ctx = this.ctx, P = L.panes.price, H = this.opt.helpers, C = this.raw, labels = [];
    const inY = (y) => y >= P.plotTop && y <= P.plotBottom;
    const label = (x, y, text, color, priority, opt = {}) => { ctx.font = MONO_B; labels.push({ x, y, w: ctx.measureText(text).width + 10, h: 17, text, color, priority, ...opt }); };
    const hline = (y, x1, x2, color, dash, width = 1.2) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x1, this.snap(y)); ctx.lineTo(x2, this.snap(y)); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1; };
    ctx.globalAlpha = HC.alpha;
    if (HC.reg) {
      const r = HC.reg, x1 = this.x(r.a), x2 = this.x(r.b);
      ctx.strokeStyle = rgba(COLORS.channel, 0.8); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x1, S.y(r.at(r.a))); ctx.lineTo(x2, S.y(r.end)); ctx.stroke();
      ctx.setLineDash([6, 5]); ctx.strokeStyle = rgba(COLORS.channel, 0.55); ctx.lineWidth = 1;
      for (const d of [2, -2]) { ctx.beginPath(); ctx.moveTo(x1, S.y(r.at(r.a) + d * r.sd)); ctx.lineTo(x2, S.y(r.end + d * r.sd)); ctx.stroke(); }
      ctx.setLineDash([]);
      const per = ((r.slope / (r.end || 1)) * (86400000 / (this.step || 86400000))) * 100;
      label(Math.min(x2, L.plotW) - 150, S.y(r.end + 2 * r.sd) - 10, `channel ${per >= 0 ? '+' : '−'}${Math.abs(per).toFixed(Math.abs(per) < 1 ? 2 : 1)}%/day`, COLORS.channel, 3);
    }
    if (HC.zones) for (const zn of HC.zones.list) { const y = S.y(zn.mid); if (inY(y)) label(6, y, `zone ×${zn.touches}`, zn.side === 'above' ? COLORS.zoneUp : COLORS.zoneDown, 2); }
    if (H.round) {
      const rl = roundLevels(S.p(P.plotBottom), S.p(P.plotTop), 6);
      for (const v of rl.levels) { const y = S.y(v); if (!inY(y)) continue; hline(y, 0, L.plotW, 'rgba(255,255,255,.16)', [1, 5]); label(L.plotW - 58, y, this.fmt(v), COLORS.round, 1); }
    }
    if (HC.prev) for (const [k, name, col] of [['day', 'prev day', COLORS.prevDay], ['week', 'prev week', COLORS.prevWeek]]) {
      const v = HC.prev[k]; if (!v) continue;
      const x0 = Math.max(0, this.xOfTime(v.t));
      for (const [p, w] of [[v.hi, 'high'], [v.lo, 'low']]) {
        const y = S.y(p); if (!inY(y)) continue;
        hline(y, 0, x0, rgba(col, 0.22), [8, 4, 2, 4]); hline(y, x0, L.plotW, rgba(col, 0.6), [8, 4, 2, 4]);
        label(L.plotW * 0.3, y, `${name} ${w} ${this.fmt(p)}`, col, 4);
      }
    }
    if (HC.ret) for (const lv of HC.ret.levels) {
      const y = S.y(lv.price); if (!inY(y)) continue;
      hline(y, 0, L.plotW, rgba(COLORS.retrace, 0.45), [2, 3]);
      label(L.plotW * 0.18, y, `${(lv.f * 100).toFixed(lv.f === 0.5 ? 0 : 1)}% back`, COLORS.retrace, 2);
    }
    if (this.ath && H.ath) {
      const y = S.y(this.ath.price), pct = this.ath.price / HC.price - 1;
      const narrow = L.plotW < 520;
      const text = `highest ${this.fmt(this.ath.price)} · ${pct >= 0 ? '+' : '−'}${Math.abs(pct * 100).toFixed(pct > 9.99 ? 0 : 1)}%${narrow ? '' : ' from now'}`;
      if (inY(y)) { hline(y, 0, L.plotW, rgba(COLORS.ath, 0.7), [10, 4], 1.4); label(10, y, text, COLORS.ath, 5); }
      else if (y < P.plotTop) label(narrow ? 8 : L.plotW / 2 - 110, P.plotTop + 12, text + (narrow ? ' (above)' : ' (above the chart)'), COLORS.ath, 5, { fixed: true });
    }
    if (HC.seen) {
      for (const [k, col, word] of [['low', COLORS.seenLow, 'low'], ['high', COLORS.seenHigh, 'high'], ['price', COLORS.seenPrice, 'price']]) {
        const sn = HC.seen[k]; const y = S.y(sn.price); if (!inY(y)) continue;
        const xi = this.x(sn.i);
        if (sn.j < 0) { label(Math.max(4, Math.min(xi, L.plotW) - 170), y + (k === 'high' ? -12 : 12), k === 'price' ? 'first time at this price in this data' : `${word}est in all this data`, col, 6); continue; }
        if (k === 'price' && sn.candles < 3) continue;
        const xj = this.x(sn.j);
        if (xi < 0 || xj > L.plotW) continue;
        hline(y, Math.max(0, xj), Math.min(L.plotW, xi), rgba(col, 0.85), [6, 4], 1.4);
        if (xj >= 0) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(xj, y, 3.2, 0, Math.PI * 2); ctx.fill(); }
        const when = `${new Date(sn.since).getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][new Date(sn.since).getUTCMonth()]} ${new Date(sn.since).getUTCFullYear()}`;
        const ago = agoText((C[C.length - 1].t + (this.step || 0)) - sn.since);
        const text = `${k === 'price' ? 'last at this price' : `last this ${word}`}: ${when} · ${ago}`;
        ctx.font = MONO_B; const tw = ctx.measureText(text).width + 12;
        label(Math.max(xj, 0) + (xj < 0 ? 4 : 8), y + (k === 'high' ? -12 : 12), (xj < 0 ? '← ' : '') + text, col, 6, { xs: [Math.max(xj, 0) - tw - 6, Math.min(xi, L.plotW) - tw - 4, 8] });
      }
    }
    if (HC.swing) {
      const pts = HC.swing.points.filter((p) => p.label && p.i >= a && p.i <= b).slice(-8);
      for (const p of pts) { const x = this.x(p.i), y = S.y(p.price) + (p.kind === 'H' ? -14 : 14); label(x - 11, y, p.label, COLORS.swing, 2, { small: true }); }
    }
    if (HC.unusual) {
      const maxFlags = this.cw < 3 ? 5 : this.span > 150 ? 6 : 10;
      if (H.bigCandles) {
        for (const g of HC.unusual.gaps.slice(-maxFlags)) {
          const x = this.x(g.i) - this.cw / 2, y1 = S.y(Math.max(g.from, g.to)), y2 = S.y(Math.min(g.from, g.to));
          ctx.fillStyle = rgba(COLORS.gap, 0.12); ctx.fillRect(x - Math.max(3, this.cw), y1, Math.max(6, this.cw * 2), Math.max(2, y2 - y1));
          ctx.strokeStyle = rgba(COLORS.gap, 0.6); ctx.strokeRect(x - Math.max(3, this.cw), y1, Math.max(6, this.cw * 2), Math.max(2, y2 - y1));
        }
        for (const f of strongest(HC.unusual.big, maxFlags)) {
          const k = C[f.i], x = this.x(f.i), y = S.y(k.h) - 10;
          ctx.fillStyle = COLORS.bigCandle; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 4, y); ctx.closePath(); ctx.fill();
          label(x - 18, y - 14, `${f.ratio.toFixed(1)}× range`, COLORS.bigCandle, 1, { small: true });
        }
      }
      if (H.volSpikes && this.volScale) for (const f of strongest(HC.unusual.vol, maxFlags)) {
        const x = this.x(f.i), y = this.volScale.foot - 4;
        ctx.fillStyle = COLORS.volSpike; ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
        label(x - 22, y - 12, `vol ${f.ratio.toFixed(1)}×`, COLORS.volSpike, 0, { small: true });
      }
    }
    if (H.vprofile && this.vpInfo) { const y = S.y(this.vpInfo.pocPrice); if (inY(y)) label(L.plotW - 116, y, 'busiest price', COLORS.seenPrice, 1); }
    ctx.globalAlpha = 1;
    this.pendingLabels = { labels, alpha: HC.alpha };
  }
  /** Helper labels, after the marks: no two overlap and none covers a mark; the most useful win. */
  drawHelperLabels(L) {
    const ctx = this.ctx, P = L.panes.price, pend = this.pendingLabels; this.pendingLabels = null;
    if (!pend) { this.helperLabels = []; return; }
    // level of detail: on narrow charts the small flag labels give way (their marks stay)
    const list = L.plotW < 520 ? pend.labels.filter((x) => !x.small) : pend.labels;
    const placed = layoutLabels(list, { top: P.plotTop + 2, bottom: P.plotBottom - 2, left: 2, right: L.plotW - 2 }, 2, this.markRects || []);
    this.helperLabels = placed; const HC = { alpha: pend.alpha };
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    for (const it of placed) {
      if (!it.shown) continue;
      ctx.globalAlpha = Math.max(0.6, HC.alpha);
      ctx.font = it.small ? '600 10px "JetBrains Mono", monospace' : MONO_B;
      ctx.fillStyle = 'rgba(11,15,20,.82)'; roundRect(ctx, it.x, it.y - it.h / 2, it.w, it.h, 5); ctx.fill();
      ctx.fillStyle = it.color; ctx.fillText(it.text, it.x + 5, it.y + 0.5);
    }
    ctx.globalAlpha = 1;
  }
  /** Past ranges: from the newest close, the middle 90% and 50% of what happened after every past start, and the median
   *  as a thin line. The label is part of the drawing (and so of saved images) whenever the fan is. */
  drawFan(L, S) {
    const ctx = this.ctx, R = this.raw, last = R.length - 1, p0 = R[last].c, hs = this.fan.res.horizons, P = L.panes.price;
    const X = (h) => this.x(last + h), pts = (key) => hs.map((r) => [X(r.h), S.y(p0 * (1 + r[key]))]);
    const band = (lo, hi, alpha) => {
      const top = pts(hi), bot = pts(lo);
      ctx.beginPath(); ctx.moveTo(X(0), S.y(p0)); for (const [x, y] of top) ctx.lineTo(x, y);
      for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]); ctx.closePath();
      ctx.fillStyle = rgba(COLORS.fan, alpha); ctx.fill();
    };
    band('p5', 'p95', 0.12); band('p25', 'p75', 0.24);
    ctx.strokeStyle = COLORS.fanMid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(0), S.y(p0)); for (const [x, y] of pts('p50')) ctx.lineTo(x, y); ctx.stroke();
    ctx.setLineDash([3, 3]); ctx.strokeStyle = rgba(COLORS.fan, 0.6); ctx.beginPath(); ctx.moveTo(X(0), P.plotTop); ctx.lineTo(X(0), P.plotBottom); ctx.stroke(); ctx.setLineDash([]);
    // the label, always with the fan
    const lines = [RANGES_LABEL.split('. ')[0] + '.', RANGES_LABEL.split('. ').slice(1).join('. ')];
    ctx.font = '700 11.5px Figtree, system-ui, sans-serif';
    const w = Math.max(...lines.map((t) => ctx.measureText(t).width)) + 16, hh = 40;
    const top = pts('p95'), xEnd = top[top.length - 1][0];
    let bx = Math.min(L.plotW - w - 6, Math.max(6, xEnd - w)), by = Math.max(P.plotTop + 4, Math.min(...top.map((p) => p[1])) - hh - 8);
    if (by + hh > P.plotBottom) by = P.plotBottom - hh - 4;
    ctx.fillStyle = 'rgba(17,22,34,.94)'; roundRect(ctx, bx, by, w, hh, 7); ctx.fill();
    ctx.strokeStyle = rgba(COLORS.fan, 0.8); ctx.lineWidth = 1; roundRect(ctx, bx + 0.5, by + 0.5, w - 1, hh - 1, 7); ctx.stroke();
    ctx.fillStyle = '#E0E7FF'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(lines[0], bx + 8, by + 13); ctx.fillText(lines[1], bx + 8, by + 28);
    this.fanDrawn = { label: RANGES_LABEL, box: [bx, by, w, hh], horizons: hs.length };
  }
  /** Room on the right for the fan: the newest candle at about 65% of the width. */
  showFuture(h) {
    this.futureRoom = h;
    if (!h) { this.clamp(); this.invalidate(); return; }
    const len = this.candles.length; this.span = Math.max(this.span, (h + 4) / 0.35);
    this.start = len - this.span * 0.65; this.clamp(); this.invalidate(); this.emitView();
  }
  /** Moon mode (a joke): drawn last, on the main canvas, so saved images carry it together with its stamp. */
  drawMoon(L, S) {
    const C = this.candles, P = L.panes.price, i = C.length - 1;
    const x0 = Math.min(this.x(i), L.plotW - 140), y0 = S.y(C[i].c);
    const r = Math.max(26, Math.min(48, (P.plotBottom - P.plotTop) * 0.09));
    const xm = L.plotW - r - 24, ym = Math.max(P.plotTop + r + 6, S.y(MOON_LEVEL));
    const scene = moonScene({ x0, y0, xm, ym, r, progress: this.moon.progress, plot: { left: 0, top: P.plotTop + 18 } });
    drawMoonMode(this.ctx, scene, art());
    this.moonDrawn = { arc: scene.arc.length, stamp: scene.stamp.text };
  }

  drawOverlay() {
    const ctx = this.octx, dpr = this.dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, this.w, this.h);
    const L = this.L; if (!this.scale || !L) return;
    if (this.preview) this.drawDrawings(COLORS, L, this.scale, [this.preview], true, ctx);
    const i = this.cursor; if (i < 0 || !this.candles[i]) return;
    const T = COLORS;
    const x = this.snap(this.x(i)); if (x < 0 || x > L.plotW) return;
    ctx.strokeStyle = T.cross; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x, L.pin.bottom); ctx.lineTo(x, L.bottom);
    const yv = this.hover && this.hover.y != null && this.hover.y < L.panes.price.plotBottom && this.hover.y > L.panes.price.plotTop ? this.hover.y : this.scale.y(this.candles[i].c);
    const y = this.snap(yv); ctx.moveTo(0, y); ctx.lineTo(L.plotW, y); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = MONO; ctx.textBaseline = 'middle';
    const pv = this.scale.p(yv); const txt = this.fmt(pv); const w = this.axisW() - 2;
    ctx.fillStyle = T.label; ctx.fillRect(L.plotW + 1, y - 9, w, 18); ctx.fillStyle = T.labelText; ctx.textAlign = 'left'; ctx.fillText(txt, L.plotW + 6, y);
    const k = this.candles[i]; const lbl = this.timeLabel ? this.timeLabel(k.t) : String(k.t);
    const tw = ctx.measureText(lbl).width + 14; const lx = Math.min(Math.max(x - tw / 2, 0), L.plotW - tw);
    ctx.fillStyle = T.label; ctx.fillRect(lx, L.bottom + 2, tw, TIME_H - 4); ctx.fillStyle = T.labelText; ctx.textAlign = 'center'; ctx.fillText(lbl, lx + tw / 2, L.bottom + TIME_H / 2);
  }

  /* ---------- interaction ---------- */
  setCursor(i, fromKeys = false) {
    const len = this.candles.length; if (!len) return;
    i = Math.max(0, Math.min(len - 1, i)); this.cursor = i;
    if (fromKeys) {
      this.hover = null;
      if (i < this.start + 1) this.start = i - 1; else if (i > this.start + this.span - 2) this.start = i - this.span + 2;
      this.clamp(); this.invalidate(); this.emitView();
    } else this.drawOverlaySoon();
    this.hooks.onCursor && this.hooks.onCursor(i, fromKeys);
  }
  clearCursor() { this.cursor = -1; this.hover = null; this.drawOverlaySoon(); this.hooks.onCursor && this.hooks.onCursor(-1); }
  drawOverlaySoon() { if (!this.oframe) this.oframe = requestAnimationFrame(() => { this.oframe = 0; this.drawOverlay(); }); }
  zoom(factor, anchorX) {
    const plotW = this.w - this.axisW(); const ax = anchorX == null ? plotW * 0.85 : anchorX;
    const at = this.start + ax / this.cw;
    this.span = this.span * factor; this.clamp();
    this.start = at - ax / this.cw; this.clamp(); this.invalidate(); this.emitView();
  }
  pan(dxPx) { this.start -= dxPx / this.cw; this.clamp(); this.invalidate(); this.emitView(); }
  emitView() {
    if (this.hooks.onView) this.hooks.onView(this.visible());
    if (this.start < 3 && this.hooks.onNeedOlder) this.hooks.onNeedOlder();
  }
  local(e) { const r = this.over.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  pointAt(p) { return this.scale ? { t: this.timeAtX(p.x), p: this.scale.p(Math.max(this.L.panes.price.plotTop, Math.min(this.L.panes.price.plotBottom, p.y))) } : null; }
  setTool(tool) { this.tool = tool; this.pending = null; this.preview = null; this.over.style.cursor = tool ? 'copy' : 'crosshair'; this.drawOverlaySoon(); }
  bind() {
    const el = this.over;
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = this.local(e);
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) this.pan(-(e.shiftKey ? e.deltaY : e.deltaX));
      else this.zoom(Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * (e.deltaMode ? 0.05 : 0.0018)))), p.x);
    }, { passive: false });
    el.addEventListener('pointerdown', (e) => {
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
      const p = this.local(e); this.pointers.set(e.pointerId, p);
      if (this.pointers.size === 2) { const [a, b] = [...this.pointers.values()]; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), span: this.span, mid: (a.x + b.x) / 2 }; this.drag = null; return; }
      if ((this.tool === 'trend' || this.tool === 'measure') && this.L && p.x < this.L.plotW) {
        if (!this.pending) this.pending = this.pointAt(p);
        this.drag = { x: p.x, y: p.y, moved: false, type: e.pointerType, drawing: true }; return;
      }
      this.drag = { x: p.x, y: p.y, moved: false, type: e.pointerType };
    });
    el.addEventListener('pointermove', (e) => {
      const p = this.local(e);
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);
      if (this.pinch && this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const want = this.pinch.span * (this.pinch.d / d); this.zoom(want / this.span, this.pinch.mid); return;
      }
      if (this.pending && (this.tool === 'trend' || this.tool === 'measure')) {
        if (this.drag && Math.hypot(p.x - this.drag.x, p.y - this.drag.y) > 4) this.drag.moved = true;
        const b = this.pointAt(p); if (b) { this.preview = { type: this.tool, a: this.pending, b }; this.drawOverlaySoon(); }
        if (e.pointerType === 'mouse') this.hoverAt(p, true);
        return;
      }
      if (this.drag) {
        const dx = p.x - this.drag.x;
        if (Math.abs(dx) > 3 || this.drag.moved) { this.drag.moved = true; this.pan(dx); this.drag.x = p.x; }
        if (this.drag.type !== 'mouse') return;
      }
      if (e.pointerType === 'mouse') this.hoverAt(p);
    });
    const end = (e) => {
      const p = this.local(e);
      const d = this.drag, wasTap = d && !d.moved;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      this.drag = null;
      if (!d) return;
      if (d.drawing && this.pending) {
        // drag to draw, or tap once for each end
        if (d.moved || (this.preview && this.preview.b && Math.hypot(this.xOfTime(this.pending.t) - p.x, this.scale.y(this.pending.p) - p.y) > 6)) {
          const b = this.pointAt(p); const a = this.pending; this.pending = null; this.preview = null; this.drawOverlaySoon();
          if (b && this.hooks.onDraw) this.hooks.onDraw({ type: this.tool, a, b });
        }
        return;
      }
      if (!wasTap) return;
      if ((this.tool === 'level' || this.tool === 'note') && this.L && p.x < this.L.plotW) { const a = this.pointAt(p); if (a && this.hooks.onDraw) this.hooks.onDraw({ type: this.tool, a }); return; }
      const pin = this.pinAt(p);
      if (pin && this.hooks.onPin) { this.hooks.onPin(pin.e, pin.x, pin.y); return; }
      const dr = this.drawingAt(p);
      if (this.hooks.onSelect) this.hooks.onSelect(dr ? dr.id : null);
      this.hoverAt(p);
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', (e) => { this.pointers.delete(e.pointerId); this.pinch = null; this.drag = null; });
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !this.drag) this.clearCursor(); });
    el.addEventListener('dblclick', () => { if (!this.tool && this.hooks.onReset) this.hooks.onReset(); });
  }
  pinAt(p) { return (this.pinHits || []).find((h) => !h.hidden && Math.hypot(h.x - p.x, h.y - p.y) <= 11) || null; }
  hoverAt(p, keepCursorStyle = false) {
    if (!this.L || p.x > this.L.plotW) return;
    if (!keepCursorStyle && !this.tool) { const pin = this.pinAt(p); this.over.style.cursor = pin || this.drawingAt(p) ? 'pointer' : 'crosshair'; }
    this.hover = p; this.setCursor(this.indexAtX(p.x));
  }
  /** Keys when the chart has focus. Returns true when the key was used. */
  key(e) {
    const len = this.candles.length; if (!len) return false;
    const cur = this.cursor < 0 ? Math.min(len - 1, Math.floor(this.start + this.span) - 3) : this.cursor;
    const big = e.shiftKey ? 10 : 1;
    switch (e.key) {
      case 'ArrowLeft': this.setCursor(cur - big, true); return true;
      case 'ArrowRight': this.setCursor(cur + big, true); return true;
      case 'Home': this.setCursor(0, true); return true;
      case 'End': this.setCursor(len - 1, true); return true;
      case 'PageUp': this.pan(this.w - this.axisW()); return true;
      case 'PageDown': this.pan(-(this.w - this.axisW())); return true;
      case '+': case '=': this.zoom(0.8, this.cursor >= 0 ? this.x(this.cursor) : null); return true;
      case '-': case '_': this.zoom(1.25, this.cursor >= 0 ? this.x(this.cursor) : null); return true;
      case 'Escape': if (this.tool || this.pending) { this.pending = null; this.preview = null; this.drawOverlaySoon(); return false; } if (this.cursor >= 0) { this.clearCursor(); return true; } return false;
      default: return false;
    }
  }
  /** The chart as an image (for sharing): the main canvas plus the crosshair layer. */
  snapshot() {
    const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height;
    const x = c.getContext('2d'); x.drawImage(this.canvas, 0, 0); x.drawImage(this.over, 0, 0); return c;
  }
  destroy() { this.ro.disconnect(); this.canvas.remove(); this.over.remove(); cancelAnimationFrame(this.frame); }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; if (!l2) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
/** "3 d 4 h", "45 min" */
export function span(ms) {
  const m = Math.round(ms / 60000); if (m < 60) return `${m} min`;
  const h = Math.round(m / 60); if (h < 48) return `${h} h`;
  const d = Math.round(h / 24); if (d < 60) return `${d} d`;
  const mo = Math.round(d / 30.44); return mo < 24 ? `${mo} mo` : `${(d / 365.25).toFixed(1)} y`;
}
