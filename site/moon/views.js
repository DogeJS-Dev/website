// Doge Moon: the "Other views" (returns calendar and table, cycles and drawdowns, DOGE vs BTC, weekday and hour) and
// the small canvas line charts they and the network trends use. DOM is built with createElement and textContent only.
import { makeScale, ticks } from './indicators.js?v=202612032038';
import * as F from './format.js?v=202612032038';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 86400000;

/** h('p', {class: 'x'}, 'text', child) : a tiny element builder (text always goes in as text). */
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v; else if (k === 'style') el.style.cssText = v; // CSSOM, allowed by the page's CSP
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

/** Colour for a % change: green up, red down, stronger with size (clamped at +/- cap). */
export function heat(r, cap = 0.1) {
  if (r == null || !Number.isFinite(r)) return 'rgba(255,255,255,.04)';
  const a = Math.min(1, Math.abs(r) / cap);
  return r >= 0 ? `rgba(31,176,125,${(0.12 + a * 0.78).toFixed(3)})` : `rgba(229,72,77,${(0.12 + a * 0.78).toFixed(3)})`;
}

/** Darker cell colours for tables, so white text stays readable (contrast 4.5:1 or more on every shade). */
export function heatCell(r, cap = 0.6) {
  if (r == null || !Number.isFinite(r)) return 'transparent';
  const a = Math.min(1, Math.abs(r) / cap);
  return r >= 0 ? `rgba(14,105,70,${(0.2 + a * 0.8).toFixed(3)})` : `rgba(160,34,40,${(0.2 + a * 0.8).toFixed(3)})`;
}

/* ---------- small line charts ---------- */
/** Draws one or more series on a canvas sized to its box. series: [{t: [...], v: [...], color, fill?, dash?}].
 *  opts: {fmt, log, min, max, zeroLine, refLines: [{v, label}], marker: {t, v, label}}. Returns a hit-tester. */
export function lineChart(canvas, series, opts = {}) {
  const box = canvas.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1);
  const W = Math.max(200, Math.floor(box.width)), H = Math.max(120, Math.floor(box.height));
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0B0F14'; ctx.fillRect(0, 0, W, H);
  const padL = 8, padR = 62, padT = 12, padB = 22, plotW = W - padL - padR;
  let t0 = Infinity, t1 = -Infinity, lo = Infinity, hi = -Infinity;
  for (const s of series) s.t.forEach((t, i) => { const v = s.v[i]; if (v == null || !Number.isFinite(v)) return; if (t < t0) t0 = t; if (t > t1) t1 = t; if (v < lo) lo = v; if (v > hi) hi = v; });
  if (!(t1 > t0)) return null;
  if (opts.min != null) lo = Math.min(lo, opts.min); if (opts.max != null) hi = Math.max(hi, opts.max);
  if (!(hi > lo)) { hi = lo + 1; }
  const log = opts.log && lo > 0;
  if (!log) { const pad = (hi - lo) * 0.06; if (opts.min == null) lo -= pad; if (opts.max == null) hi += pad; }
  const S = makeScale(lo, hi, padT, H - padB, log), X = (t) => padL + ((t - t0) / (t1 - t0)) * plotW;
  const fmt = opts.fmt || ((v) => v.toFixed(2));
  ctx.font = '11px "JetBrains Mono", ui-monospace, monospace'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.beginPath();
  const tk = ticks(lo, hi, 4, log);
  for (const v of tk) { const y = Math.round(S.y(v)) + 0.5; ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); }
  ctx.stroke(); ctx.fillStyle = '#8A96A8';
  for (const v of tk) { const y = S.y(v); if (y > padT + 4 && y < H - padB - 2) ctx.fillText(fmt(v), padL + plotW + 6, y); }
  // years along the bottom (or days, for short charts)
  ctx.textAlign = 'center';
  if (opts.dayTicks) {
    for (let t = t1; t >= t0; t -= 7 * DAY) { const x = X(t), d = new Date(t); if (x > padL + 18 && x <= padL + plotW) ctx.fillText(`${d.getUTCDate()} ${MON[d.getUTCMonth()]}`, Math.min(x, padL + plotW - 18), H - padB / 2); }
  } else {
  const y0 = new Date(t0).getUTCFullYear(), y1 = new Date(t1).getUTCFullYear();
  const every = Math.max(1, Math.ceil((y1 - y0 + 1) / Math.max(2, plotW / 70)));
  for (let y = y0 + 1; y <= y1; y += every) { const x = X(Date.UTC(y, 0, 1)); if (x > padL + 14 && x < padL + plotW - 14) { ctx.fillText(String(y), x, H - padB / 2); ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(Math.round(x), padT, 1, H - padT - padB); ctx.fillStyle = '#8A96A8'; } }
  }
  for (const r of opts.refLines || []) {
    const y = Math.round(S.y(r.v)) + 0.5; ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke(); ctx.setLineDash([]);
    if (r.label) { ctx.textAlign = 'left'; ctx.fillStyle = '#8A96A8'; ctx.fillText(r.label, padL + 4, y - 8); }
  }
  for (const s of series) {
    ctx.beginPath(); let pen = false, first = null, last = null;
    s.t.forEach((t, i) => { const v = s.v[i]; if (v == null || !Number.isFinite(v) || (log && !(v > 0))) { pen = false; return; } const x = X(t), y = S.y(v); if (!pen) { ctx.moveTo(x, y); if (!first) first = [x, y]; } else ctx.lineTo(x, y); pen = true; last = [x, y]; });
    ctx.strokeStyle = s.color; ctx.lineWidth = 1.5; ctx.setLineDash(s.dash || []); ctx.stroke(); ctx.setLineDash([]);
    if (s.fill && first && last) { const base = s.fillTo != null ? S.y(s.fillTo) : H - padB; ctx.lineTo(last[0], base); ctx.lineTo(first[0], base); ctx.closePath(); ctx.fillStyle = s.fill; ctx.fill(); }
  }
  if (opts.marker) {
    const m = opts.marker, x = X(m.t), y = S.y(m.v);
    ctx.fillStyle = '#F5C542'; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    if (m.label) { ctx.textAlign = x > W / 2 ? 'right' : 'left'; ctx.fillStyle = '#F5C542'; ctx.fillText(m.label, x + (x > W / 2 ? -8 : 8), y + 12); }
  }
  return { X, S, t0, t1, padL, plotW, W, H };
}

/** Hover / tap readout for a line chart: shows the date and the series values nearest the pointer. */
export function attachReadout(canvas, out, getGeom, series, fmt) {
  const show = (e) => {
    const g = getGeom(); if (!g) return;
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left;
    const t = g.t0 + ((x - g.padL) / g.plotW) * (g.t1 - g.t0);
    const parts = [];
    for (const s of series()) {
      let best = -1, bd = Infinity; for (let i = 0; i < s.t.length; i++) { const d = Math.abs(s.t[i] - t); if (d < bd && s.v[i] != null) { bd = d; best = i; } }
      if (best >= 0) { if (!parts.length) parts.push(F.dateUTC(s.t[best])); parts.push(`${s.name}: ${fmt(s.v[best], s)}`); }
    }
    out.textContent = parts.join(' · ');
  };
  canvas.addEventListener('pointermove', show); canvas.addEventListener('pointerdown', show);
}

/* ---------- returns ---------- */
/** The heat calendar of one year on a canvas: a column per week (Monday first), a row per weekday. */
export function drawCalendar(canvas, rets, year) {
  const list = rets.filter((d) => new Date(d.t).getUTCFullYear() === year);
  const box = canvas.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1);
  const W = Math.max(280, Math.floor(box.width));
  const jan1 = Date.UTC(year, 0, 1), off = (new Date(jan1).getUTCDay() + 6) % 7; // Monday = 0
  const cols = 54, gap = 2, labelW = 26, cell = Math.max(5, Math.min(16, Math.floor((W - labelW - 4) / cols) - gap));
  const Hh = 18 + 7 * (cell + gap) + 4;
  canvas.style.height = Hh + 'px'; canvas.width = Math.round(W * dpr); canvas.height = Math.round(Hh * dpr);
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0B0F14'; ctx.fillRect(0, 0, W, Hh);
  ctx.font = '10px "JetBrains Mono", ui-monospace, monospace'; ctx.fillStyle = '#8A96A8'; ctx.textBaseline = 'middle';
  ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].forEach((d, i) => d && ctx.fillText(d, 0, 18 + i * (cell + gap) + cell / 2));
  const pos = (t) => { const day = Math.floor((t - jan1) / DAY) + off; return { col: Math.floor(day / 7), row: day % 7 }; };
  for (let m = 0; m < 12; m++) { const p = pos(Date.UTC(year, m, 1)); ctx.fillText(MON[m], labelW + p.col * (cell + gap), 8); }
  const hits = [];
  // empty days of the year first, so gaps show
  const days = (Date.UTC(year + 1, 0, 1) - jan1) / DAY;
  for (let d = 0; d < days; d++) { const p = pos(jan1 + d * DAY); ctx.fillStyle = 'rgba(255,255,255,.035)'; ctx.fillRect(labelW + p.col * (cell + gap), 18 + p.row * (cell + gap), cell, cell); }
  for (const d of list) {
    const p = pos(d.t), x = labelW + p.col * (cell + gap), y = 18 + p.row * (cell + gap);
    ctx.fillStyle = heat(d.r); ctx.fillRect(x, y, cell, cell);
    hits.push({ x, y, w: cell, d });
  }
  return { hits, list };
}

/** Month-by-year table with averages (a real <table>, so it is the accessible version of the calendar too). */
export function monthTable(m) {
  const years = Object.keys(m.years).map(Number).sort((a, b) => b - a);
  const cell = (r, tag = 'td') => { const c = h(tag, { class: 'mn-rt' }, r == null ? '–' : F.pct(r, 1)); if (r != null) c.style.background = heatCell(r, 0.6); return c; };
  const head = h('tr', null, h('th', { scope: 'col' }, 'Year'), ...MON.map((x) => h('th', { scope: 'col' }, x)), h('th', { scope: 'col' }, 'Year'));
  const rows = years.map((y) => h('tr', null, h('th', { scope: 'row' }, String(y)), ...m.years[y].map((r) => cell(r)), cell(m.yearly[y])));
  const avg = h('tr', { class: 'mn-avg' }, h('th', { scope: 'row' }, 'Average'), ...m.avg.map((r) => cell(r)), h('td', null, ''));
  const med = h('tr', { class: 'mn-avg' }, h('th', { scope: 'row' }, 'Median'), ...m.med.map((r) => cell(r)), h('td', null, ''));
  const up = h('tr', { class: 'mn-avg' }, h('th', { scope: 'row' }, 'Up years'), ...m.up.map((u, i) => h('td', { class: 'mn-rt' }, m.count[i] ? `${u} of ${m.count[i]}` : '–')), h('td', null, ''));
  return h('div', { class: 'mn-tablewrap', tabindex: '0', role: 'region', 'aria-label': 'Monthly returns table' },
    h('table', { class: 'mn-table mn-rtable' }, h('caption', { class: 'mn-vh' }, 'Monthly change of the closing price, by year, with averages'), h('thead', null, head), h('tbody', null, ...rows), h('tfoot', null, avg, med, up)));
}

/** Table of the largest rises or falls. */
export function movesTable(list, caption, fmtPrice) {
  return h('div', { class: 'mn-tablewrap' }, h('table', { class: 'mn-table' }, h('caption', null, caption),
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'From'), h('th', { scope: 'col' }, 'To'), h('th', { scope: 'col' }, 'Close then'), h('th', { scope: 'col' }, 'Close later'), h('th', { scope: 'col' }, 'Change'))),
    h('tbody', null, ...list.map((x) => h('tr', null, h('td', null, F.dateUTC(x.from)), h('td', null, `${F.dateUTC(x.to)} (${x.days} d)`), h('td', null, fmtPrice(x.fromPrice)), h('td', null, fmtPrice(x.toPrice)), h('td', { class: x.pct >= 0 ? 'mn-up' : 'mn-down' }, F.pct(x.pct, 0)))))));
}
