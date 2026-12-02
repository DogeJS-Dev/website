// Doge Moon Predictor: the candlestick chart. Our own small canvas renderer (no library).
// Panes: price (candles, moving averages, volume along its foot, event pins, joke notes in a margin of their own),
// then optional RSI and drawdown panes, then the time axis. Only the candles in view are drawn; when there are more
// candles than pixels, each pixel column is drawn once from the candles it covers, so 5,000+ candles stay smooth.
import { makeScale, ticks, indexAt } from './indicators.js?v=202612012048';
import { price as fmtPrice, monthYear, dayMonth, hhmm } from './format.js?v=202612012048';

const THEMES = {
  dark: { bg: '#0E1116', grid: 'rgba(255,255,255,.06)', axis: '#8B95A5', text: '#C9D1DC', up: '#26A69A', down: '#EF5350', vol: 0.32, cross: 'rgba(220,228,240,.55)', label: '#2A3140', labelText: '#F2F5F9', sep: 'rgba(255,255,255,.10)', joke: '#FF6FB5', jokeBg: 'rgba(255,111,181,.08)', ma: ['#F5C542', '#4FA3FF', '#C084FC'], rsi: '#F5C542', dd: '#EF5350', pin: '#E7ECF3', pinLine: 'rgba(231,236,243,.16)', line: '#F5C542' },
  light: { bg: '#FFFFFF', grid: 'rgba(16,24,40,.07)', axis: '#5B6474', text: '#2B3340', up: '#0B8A6B', down: '#D93A35', vol: 0.28, cross: 'rgba(30,40,55,.5)', label: '#2B3340', labelText: '#FFFFFF', sep: 'rgba(16,24,40,.12)', joke: '#C2187A', jokeBg: 'rgba(194,24,122,.06)', ma: ['#B07A00', '#1F6FD1', '#7C3AED'], rsi: '#9A6B00', dd: '#C62828', pin: '#2B3340', pinLine: 'rgba(43,51,64,.18)', line: '#B07A00' },
};
export const CATEGORY_MARK = { chain: 'N', software: 'S', markets: 'M', culture: 'C', statements: 'P' };
export const CATEGORY_COLOR = { chain: '#4FA3FF', software: '#34D399', markets: '#F5C542', culture: '#FF8A65', statements: '#C084FC' };
const AXIS_W = 66, TIME_H = 24, PIN_H = 32, JOKE_H = 30;
const MONO = '11px "JetBrains Mono", ui-monospace, monospace';
const FUN = '600 14px "Pixelify Sans", "Comic Sans MS", system-ui, sans-serif';

export class Chart {
  constructor(host, hooks = {}) {
    this.host = host; this.hooks = hooks;
    this.canvas = document.createElement('canvas');
    this.over = document.createElement('canvas');
    this.canvas.className = 'mn-cv'; this.over.className = 'mn-cv mn-cv-over';
    this.canvas.setAttribute('aria-hidden', 'true'); this.over.setAttribute('aria-hidden', 'true');
    host.append(this.canvas, this.over);
    this.ctx = this.canvas.getContext('2d'); this.octx = this.over.getContext('2d');
    this.candles = []; this.events = []; this.ind = {};
    this.opt = { log: false, ma: { 20: true, 50: true, 200: false }, volume: true, rsi: false, dd: false, jokes: true, pins: true, theme: 'dark', lineOnly: false, quote: 'USD', categories: null };
    this.start = 0; this.span = 120; this.cursor = -1; this.hover = null;
    this.w = 0; this.h = 0; this.dpr = 1; this.frame = 0; this.stats = { draws: 0, lastMs: 0, maxMs: 0 };
    this.pointers = new Map();
    this.bind();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    this.resize();
  }

  /* ---------- data and options ---------- */
  setData({ candles, ind, lineOnly = false, quote = 'USD', keepView = false, step }) {
    const prevLen = this.candles.length, prevEndT = prevLen ? this.candles[prevLen - 1].t : null, prevStartT = prevLen ? this.candles[Math.max(0, Math.floor(this.start))]?.t : null;
    this.candles = candles; this.ind = ind || {}; this.opt.lineOnly = lineOnly; this.opt.quote = quote; this.step = step;
    if (keepView && prevLen && candles.length) {
      // older candles were added on the left, or a newer one on the right: keep looking at the same time range
      const i = indexAt(candles, prevStartT); const frac = this.start - Math.floor(this.start);
      const atEnd = this.start + this.span >= prevLen - 0.5;
      this.start = i + frac;
      if (atEnd && candles[candles.length - 1].t !== prevEndT) this.start = Math.max(0, candles.length - this.span + 3);
    }
    if (this.cursor >= candles.length) this.cursor = candles.length - 1;
    this.clamp(); this.invalidate();
  }
  setEvents(events) { this.events = events || []; this.invalidate(); }
  set(opts) { Object.assign(this.opt, opts); this.invalidate(); }
  /** Show the last n candles (or all of them) with a little room on the right. */
  fit(n) {
    const len = this.candles.length; if (!len) return;
    const room = Math.max(2, Math.round((n === Infinity ? len : n) * 0.04));
    this.span = Math.max(10, Math.min(n === Infinity ? len + room : n + room, len + room));
    this.start = len + room - this.span; this.clamp(); this.invalidate(); this.emitView();
  }
  centerOn(i) { if (!this.candles.length) return; this.start = i - this.span / 2; this.clamp(); this.invalidate(); this.emitView(); }

  /* ---------- geometry ---------- */
  resize() {
    const r = this.host.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.max(200, Math.floor(r.width)), h = Math.max(160, Math.floor(r.height));
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    for (const c of [this.canvas, this.over]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; }
    this.clamp(); this.invalidate();
  }
  layout() {
    const plotW = this.w - AXIS_W, bottom = this.h - TIME_H;
    const extra = (this.opt.rsi ? 1 : 0) + (this.opt.dd ? 1 : 0);
    const sub = extra ? Math.max(56, Math.min(120, Math.round(bottom * 0.17))) : 0;
    const priceBottom = bottom - sub * extra;
    const panes = { price: { top: 0, bottom: priceBottom } };
    let y = priceBottom;
    if (this.opt.rsi) { panes.rsi = { top: y, bottom: y + sub }; y += sub; }
    if (this.opt.dd) { panes.dd = { top: y, bottom: y + sub }; y += sub; }
    const jokeTop = 0, jokeBottom = this.opt.jokes ? JOKE_H : 0;
    const pinTop = jokeBottom, pinBottom = pinTop + (this.opt.pins && this.events.length ? PIN_H : 0);
    panes.price.plotTop = pinBottom + 8; panes.price.plotBottom = priceBottom - 6;
    return { plotW, bottom, panes, joke: { top: jokeTop, bottom: jokeBottom }, pin: { top: pinTop, bottom: pinBottom } };
  }
  get cw() { return (this.w - AXIS_W) / this.span; }
  x(i) { return (i - this.start + 0.5) * this.cw; }
  indexAtX(px) { return Math.floor(px / this.cw + this.start); }
  clamp() {
    const len = this.candles.length;
    const plotW = Math.max(1, this.w - AXIS_W);
    const minSpan = Math.min(len || 10, Math.max(8, plotW / 40)), maxSpan = Math.max(minSpan, len * 1.15 + 5, 20);
    this.span = Math.min(Math.max(this.span, minSpan), maxSpan);
    const room = Math.max(2, this.span * 0.25);
    this.start = Math.min(Math.max(this.start, -this.span * 0.08), Math.max(0, len - this.span + room));
  }
  visible() { const a = Math.max(0, Math.floor(this.start)), b = Math.min(this.candles.length - 1, Math.ceil(this.start + this.span)); return [a, b]; }

  /* ---------- drawing ---------- */
  invalidate() { if (!this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; this.draw(); this.drawOverlay(); }); }
  draw() {
    const t0 = performance.now();
    const T = THEMES[this.opt.theme] || THEMES.dark, ctx = this.ctx, dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, this.w, this.h);
    const L = this.L = this.layout();
    const C = this.candles; if (!C.length) { this.scale = null; return; }
    const [a, b] = this.visible(); this.range = [a, b];
    // price range from the candles in view (and the moving averages that are on)
    let lo = Infinity, hi = -Infinity;
    for (let i = a; i <= b; i++) { const k = C[i]; if (k.l < lo) lo = k.l; if (k.h > hi) hi = k.h; }
    for (const n of [20, 50, 200]) if (this.opt.ma[n] && this.ind['ma' + n]) { const m = this.ind['ma' + n]; for (let i = a; i <= b; i++) { const v = m[i]; if (v != null) { if (v < lo) lo = v; if (v > hi) hi = v; } } }
    if (!(hi > lo)) { hi = lo * 1.01 + 1e-9; lo = lo * 0.99; }
    const log = this.opt.log && lo > 0;
    if (log) { const r = Math.log(hi / lo); lo = lo * Math.exp(-r * 0.04); hi = hi * Math.exp(r * 0.04); }
    else { const pad = (hi - lo) * 0.04; lo = Math.max(0, lo - pad); hi += pad; }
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
    for (const v of pt) { const y = S.y(v); if (y < P.plotTop + 6 || y > P.plotBottom - 4) continue; ctx.fillText(fmtPrice(v), L.plotW + 8, y); }
    this.drawTimeAxis(T, L, a, b);
    // volume along the foot of the price pane
    if (this.opt.volume) this.drawVolume(T, L, a, b);
    // candles (or a line when the source has closing prices only)
    ctx.save(); ctx.beginPath(); ctx.rect(0, P.top, L.plotW, P.bottom - P.top); ctx.clip();
    if (this.opt.lineOnly) this.drawLine(C.map((k) => k.c), a, b, S, T.line, 1.6, true);
    else this.drawCandles(T, a, b, S);
    [20, 50, 200].forEach((n, j) => { if (this.opt.ma[n] && this.ind['ma' + n]) this.drawLine(this.ind['ma' + n], a, b, S, T.ma[j], 1.4, true); });
    ctx.restore();
    // last price line
    const last = C[C.length - 1];
    if (last && this.x(C.length - 1) <= L.plotW + this.cw) {
      const y = this.snap(S.y(last.c)); const col = last.c >= last.o ? T.up : T.down;
      ctx.setLineDash([2, 3]); ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(L.plotW, y); ctx.stroke(); ctx.setLineDash([]);
      if (y > P.plotTop && y < P.plotBottom) this.tag(L.plotW, y, fmtPrice(last.c), col, '#FFFFFF');
    }
    if (this.opt.pins) this.drawPins(T, L, a, b);
    if (L.panes.rsi) this.drawRSI(T, L, a, b);
    if (L.panes.dd) this.drawDD(T, L, a, b);
    if (this.opt.jokes) this.drawJokes(T, L, a, b, S);
    // pane separators
    ctx.strokeStyle = T.sep; ctx.beginPath();
    for (const k of ['rsi', 'dd']) if (L.panes[k]) { const y = this.snap(L.panes[k].top); ctx.moveTo(0, y); ctx.lineTo(this.w, y); }
    const yb = this.snap(L.bottom); ctx.moveTo(0, yb); ctx.lineTo(this.w, yb);
    const xa = this.snap(L.plotW); ctx.moveTo(xa, 0); ctx.lineTo(xa, L.bottom);
    ctx.stroke();
    const ms = performance.now() - t0; this.stats.draws++; this.stats.lastMs = ms; if (ms > this.stats.maxMs) this.stats.maxMs = ms;
  }
  snap(v) { return (Math.round(v * this.dpr) + 0.5) / this.dpr; }
  tag(x, y, text, bg, fg) {
    const ctx = this.ctx; ctx.font = MONO; const w = Math.min(AXIS_W - 2, ctx.measureText(text).width + 10);
    ctx.fillStyle = bg; ctx.fillRect(x + 1, y - 9, w, 18); ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.fillText(text, x + 6, y);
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
    ctx.lineWidth = Math.max(1, cw) ;
    for (const up of [true, false]) {
      ctx.strokeStyle = up ? T.up : T.down; ctx.beginPath();
      for (const [px, c] of cols) { if ((c.c >= c.o) !== up) continue; const x = (px + 0.5) / this.dpr; ctx.moveTo(x, S.y(c.h)); ctx.lineTo(x, Math.max(S.y(c.l), S.y(c.h) + 1)); }
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  }
  drawLine(vals, a, b, S, color, width, price = false) {
    const ctx = this.ctx; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.beginPath();
    let pen = false, lastPx = -1, mn = 0, mx = 0;
    for (let i = Math.max(0, a - 1); i <= Math.min(vals.length - 1, b + 1); i++) {
      const v = vals[i]; if (v == null || (price && this.lohi[2] && !(v > 0))) { pen = false; continue; }
      const x = this.x(i), y = S.y(v), px = Math.round(x * this.dpr);
      if (pen && px === lastPx) { if (y < mn) mn = y; if (y > mx) mx = y; continue; }
      if (!pen) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      pen = true; lastPx = px; mn = mx = y;
    }
    ctx.stroke(); ctx.lineWidth = 1;
  }
  drawVolume(T, L, a, b) {
    const ctx = this.ctx, C = this.candles, P = L.panes.price;
    const foot = P.plotBottom, height = (P.plotBottom - P.plotTop) * 0.2;
    let mx = 0; for (let i = a; i <= b; i++) if (C[i].v > mx) mx = C[i].v;
    if (!(mx > 0)) return;
    const bw = Math.max(1 / this.dpr, Math.min(this.cw * 0.72, this.cw - 1));
    ctx.globalAlpha = T.vol;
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
  }
  drawTimeAxis(T, L, a, b) {
    const ctx = this.ctx, C = this.candles; if (b < a) return;
    const t0 = C[a].t, t1 = C[b].t, pxPerMs = ((b - a) * this.cw || 1) / Math.max(1, t1 - t0);
    const H = 3600000, D = 24 * H;
    const steps = [H, 2 * H, 4 * H, 6 * H, 12 * H, D, 2 * D, 7 * D, 14 * D, 30.44 * D, 91.3 * D, 182.6 * D, 365.25 * D, 730.5 * D];
    const step = steps.find((s) => s * pxPerMs >= 90) || steps[steps.length - 1];
    ctx.font = MONO; ctx.fillStyle = T.axis; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = T.grid; ctx.beginPath();
    const marks = [];
    const d0 = new Date(t0);
    if (step >= 28 * D) {
      const months = Math.round(step / (30.44 * D));
      let y = d0.getUTCFullYear(), m = d0.getUTCMonth();
      m = Math.ceil(m / months) * months; // align to quarters/halves/years
      for (let guard = 0; guard < 400; guard++) {
        const t = Date.UTC(y + Math.floor(m / 12), m % 12, 1); if (t > t1) break;
        if (t >= t0) marks.push([t, months >= 12 || m % 12 === 0 ? String(new Date(t).getUTCFullYear()) : monthYear(t)]);
        m += months;
      }
    } else {
      const startT = Math.ceil(t0 / step) * step;
      for (let t = startT; t <= t1; t += step) marks.push([t, step >= D ? dayMonth(t) : (t % D === 0 ? dayMonth(t) : hhmm(t))]);
    }
    for (const [t, label] of marks) {
      const i = indexAt(C, t); const x = this.x(i) + ((t - C[i].t) / (this.step || D)) * this.cw;
      if (x < 20 || x > L.plotW - 20) continue;
      ctx.moveTo(this.snap(x), 0); ctx.lineTo(this.snap(x), L.bottom);
      ctx.fillText(label, x, L.bottom + TIME_H / 2);
    }
    ctx.stroke();
    ctx.textAlign = 'right'; ctx.fillText('UTC', this.w - 8, L.bottom + TIME_H / 2);
  }
  drawPins(T, L, a, b) {
    const ctx = this.ctx, C = this.candles; this.pinHits = [];
    if (!this.events.length || !C.length) return;
    const first = C[0].t, lastT = C[C.length - 1].t + (this.step || 0);
    const cy = (L.pin.top + L.pin.bottom) / 2;
    ctx.font = '700 10px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const rowEnd = [-99, -99]; // two rows of pins, so pins a few days apart do not cover each other
    for (const e of this.events) {
      if (this.opt.categories && !this.opt.categories.has(e.category)) continue;
      if (e.t < first || e.t >= lastT) continue;
      const i = indexAt(C, e.t); const k = C[i];
      const idx = k.t > e.t && i > 0 ? i - 1 : i;
      if (idx < a - 1 || idx > b + 1) continue;
      const x = this.x(idx);
      ctx.strokeStyle = T.pinLine; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(this.snap(x), L.pin.bottom - 2); ctx.lineTo(this.snap(x), L.panes.price.plotBottom); ctx.stroke(); ctx.setLineDash([]);
      const row = x - rowEnd[0] >= 16 ? 0 : x - rowEnd[1] >= 16 ? 1 : -1;
      if (row < 0) { this.pinHits.push({ x, y: cy, e, i: idx, hidden: true }); continue; } // still in the list and the keyboard order
      rowEnd[row] = x; const y = cy + (row ? 7.5 : -7.5);
      ctx.fillStyle = CATEGORY_COLOR[e.category] || T.pin; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#10151C'; ctx.fillText(CATEGORY_MARK[e.category] || '•', x, y + 0.5);
      if (this.selectedEvent === e.id) { ctx.strokeStyle = T.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 9.5, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1; }
      this.pinHits.push({ x, y, e, i: idx });
    }
  }
  drawRSI(T, L, a, b) {
    const ctx = this.ctx, P = L.panes.rsi, S = makeScale(0, 100, P.top + 8, P.bottom - 6, false);
    ctx.strokeStyle = T.grid; ctx.beginPath();
    for (const v of [30, 70]) { const y = this.snap(S.y(v)); ctx.moveTo(0, y); ctx.lineTo(L.plotW, y); }
    ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.rect(0, P.top, L.plotW, P.bottom - P.top); ctx.clip();
    if (this.ind.rsi) this.drawLine(this.ind.rsi, a, b, S, T.rsi, 1.3);
    ctx.restore();
    ctx.font = MONO; ctx.fillStyle = T.axis; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (const v of [30, 70]) ctx.fillText(String(v), L.plotW + 8, S.y(v));
    ctx.fillText('RSI 14', 8, P.top + 12);
  }
  drawDD(T, L, a, b) {
    const ctx = this.ctx, P = L.panes.dd, dd = this.ind.dd; if (!dd) return;
    let mn = 0; for (let i = a; i <= b; i++) if (dd[i] < mn) mn = dd[i];
    mn = Math.min(-0.05, mn * 1.05);
    const S = makeScale(mn, 0, P.top + 8, P.bottom - 6, false);
    ctx.save(); ctx.beginPath(); ctx.rect(0, P.top, L.plotW, P.bottom - P.top); ctx.clip();
    ctx.fillStyle = T.dd; ctx.globalAlpha = 0.18; ctx.beginPath(); ctx.moveTo(this.x(a), S.y(0));
    for (let i = a; i <= b; i++) ctx.lineTo(this.x(i), S.y(dd[i]));
    ctx.lineTo(this.x(b), S.y(0)); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    this.drawLine(dd, a, b, S, T.dd, 1.2);
    ctx.restore();
    ctx.font = MONO; ctx.fillStyle = T.axis; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('0%', L.plotW + 8, S.y(0) + 4); ctx.fillText(Math.round(mn * 100) + '%', L.plotW + 8, S.y(mn) - 2);
    ctx.fillText('Drawdown from peak', 8, P.top + 12);
  }
  /** Joke notes live in their own band above the chart, with a thin dotted line down to the candle they point at. */
  drawJokes(T, L, a, b, S) {
    const ctx = this.ctx, J = L.joke, C = this.candles; this.jokeSpots = [];
    ctx.fillStyle = T.jokeBg; ctx.fillRect(0, J.top, L.plotW, J.bottom - J.top);
    ctx.font = '700 9px "JetBrains Mono", monospace'; ctx.fillStyle = T.joke; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('JOKES', 6, (J.top + J.bottom) / 2);
    const t = this.jokeTargets ? this.jokeTargets(C, a, b) : null;
    ctx.font = FUN; ctx.textBaseline = 'middle';
    const used = [];
    ctx.font = '600 12px "Pixelify Sans", system-ui, sans-serif';
    const moonW = ctx.measureText('moon (not to scale)').width;
    used.push([L.plotW - 44 - moonW, L.plotW]); // the arrow to nowhere keeps its corner
    ctx.font = FUN;
    const place = (i, text, anchorY) => {
      if (i < 0) return;
      const x = this.x(i); if (x < 40 || x > L.plotW - 10) return;
      const w = ctx.measureText(text).width;
      const free = (l) => !used.some(([a, r]) => l < r + 12 && l + w > a - 12);
      const tx = [x - w / 2, x - w - 6, x + 6].map((l) => Math.min(Math.max(l, 46), L.plotW - w - 8)).find(free);
      if (tx == null) return; // never pile notes on top of each other
      used.push([tx, tx + w]);
      const ty = (J.top + J.bottom) / 2;
      ctx.fillStyle = T.joke; ctx.textAlign = 'left'; ctx.fillText(text, tx, ty);
      ctx.strokeStyle = T.joke; ctx.globalAlpha = 0.55; ctx.setLineDash([1, 3]); ctx.beginPath();
      ctx.moveTo(x, J.bottom - 2); ctx.lineTo(x, Math.max(J.bottom + 2, anchorY - 6)); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      this.jokeSpots.push({ text, i });
    };
    if (t) {
      if (t.big >= 0) place(t.big, 'very candle', S.y(C[t.big].h));
      if (t.dip >= 0) place(t.dip, 'such dip', S.y(C[t.dip].h));
      if (t.vol >= 0 && this.opt.volume) place(t.vol, 'much volume', S.y(C[t.vol].h));
    }
    // the arrow to nowhere
    const ax = L.plotW - 22, ay = J.bottom - 6;
    ctx.strokeStyle = T.joke; ctx.lineWidth = 1.6; ctx.beginPath();
    ctx.moveTo(ax - 18, ay); ctx.quadraticCurveTo(ax - 4, ay - 4, ax + 6, J.top + 5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax + 6, J.top + 5); ctx.lineTo(ax - 1, J.top + 8); ctx.moveTo(ax + 6, J.top + 5); ctx.lineTo(ax + 5, J.top + 13); ctx.stroke(); ctx.lineWidth = 1;
    ctx.font = '600 12px "Pixelify Sans", system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = T.joke;
    ctx.fillText('moon (not to scale)', ax - 22, (J.top + J.bottom) / 2);
  }

  drawOverlay() {
    const ctx = this.octx, dpr = this.dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, this.w, this.h);
    const i = this.cursor; const L = this.L; if (i < 0 || !this.scale || !L || !this.candles[i]) return;
    const T = THEMES[this.opt.theme] || THEMES.dark;
    const x = this.snap(this.x(i)); if (x < 0 || x > L.plotW) return;
    ctx.strokeStyle = T.cross; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x, L.pin.bottom); ctx.lineTo(x, L.bottom);
    const yv = this.hover && this.hover.y != null && this.hover.y < L.panes.price.plotBottom && this.hover.y > L.panes.price.plotTop ? this.hover.y : this.scale.y(this.candles[i].c);
    const y = this.snap(yv); ctx.moveTo(0, y); ctx.lineTo(L.plotW, y); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = MONO; ctx.textBaseline = 'middle';
    const pv = this.scale.p(yv); const txt = fmtPrice(pv); const w = AXIS_W - 2;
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
    const plotW = this.w - AXIS_W; const ax = anchorX == null ? plotW * 0.85 : anchorX;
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
  bind() {
    const el = this.over;
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = this.local(e);
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) this.pan(-(e.shiftKey ? e.deltaY : e.deltaX));
      else this.zoom(Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * (e.deltaMode ? 0.05 : 0.0018)))), p.x);
    }, { passive: false });
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      const p = this.local(e); this.pointers.set(e.pointerId, p);
      if (this.pointers.size === 2) { const [a, b] = [...this.pointers.values()]; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), span: this.span, mid: (a.x + b.x) / 2 }; this.drag = null; }
      else this.drag = { x: p.x, y: p.y, moved: false, type: e.pointerType };
    });
    el.addEventListener('pointermove', (e) => {
      const p = this.local(e);
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);
      if (this.pinch && this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const want = this.pinch.span * (this.pinch.d / d); this.zoom(want / this.span, this.pinch.mid); return;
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
      const wasTap = this.drag && !this.drag.moved;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      if (wasTap) {
        const pin = this.pinAt(p);
        if (pin && this.hooks.onPin) this.hooks.onPin(pin.e, pin.x, pin.y);
        else this.hoverAt(p);
      }
      this.drag = null;
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', (e) => { this.pointers.delete(e.pointerId); this.pinch = null; this.drag = null; });
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !this.drag) this.clearCursor(); });
    el.addEventListener('dblclick', () => this.hooks.onReset && this.hooks.onReset());
  }
  pinAt(p) { return (this.pinHits || []).find((h) => !h.hidden && Math.hypot(h.x - p.x, h.y - p.y) <= 11) || null; }
  hoverAt(p) {
    if (!this.L || p.x > this.L.plotW) return;
    const pin = this.pinAt(p); this.over.style.cursor = pin ? 'pointer' : 'crosshair';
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
      case 'PageUp': this.pan(this.w - AXIS_W); return true;
      case 'PageDown': this.pan(-(this.w - AXIS_W)); return true;
      case '+': case '=': this.zoom(0.8, this.cursor >= 0 ? this.x(this.cursor) : null); return true;
      case '-': case '_': this.zoom(1.25, this.cursor >= 0 ? this.x(this.cursor) : null); return true;
      case 'Escape': if (this.cursor >= 0) { this.clearCursor(); return true; } return false;
      default: return false;
    }
  }
  /** The chart as an image (for sharing): the main canvas plus the crosshair layer. */
  snapshot() {
    const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height;
    const x = c.getContext('2d'); x.drawImage(this.canvas, 0, 0); x.drawImage(this.over, 0, 0); return c;
  }
  destroy() { this.ro.disconnect(); this.canvas.remove(); this.over.remove(); }
}
