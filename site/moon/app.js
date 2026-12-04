// Doge Moon: the page. Wires the charts, the data sources, the live stream, the study panels, the other views, the
// drawings, alerts, replay, sharing and the jokes together. Text from data files and APIs goes in with textContent only.
import { Chart, CATEGORY_MARK, CATEGORY_COLOR, COLORS, span as spanText } from './chart.js?v=202612032133';
import { Market, ADAPTERS, PAIRS, PAIR_IDS, VIEWS, STEP, STREAM_URL, CHAIN_EVERY } from './data.js?v=202612032133';
import { sma, ema, rsi, macd, atr, bollinger, vwap, heikinAshi, drawdown, smaValues, indexAt, applyTrade, bucketFor, alignByTime, logReturns, rollingCorrelation, rollingVolatility } from './indicators.js?v=202612032133';
import * as St from './study.js?v=202612032133';
import { parseDepth, bookStats, averageFill, depthCurve, parseTrade, parseMini, LiveFeed } from './book.js?v=202612032133';
import { cleanPrefs, encodeHash, decodeHash, deviceStore, cleanDrawings, cleanAlerts, PAIR_KEYS } from './state.js?v=202612032133';
import { MOON_STAMP } from './moonmode.js?v=202612032133';
import { moonPhase } from './astro.js?v=202612032133';
import { annotationTargets } from './jokes.js?v=202612032133';
import { h, lineChart, attachReadout, drawCalendar, monthTable, movesTable } from './views.js?v=202612032133';
import * as F from './format.js?v=202612032133';
import * as Hp from './helpers.js?v=202612032133';
import { pastRanges, rangeWords, similarWords, RANGES_LABEL, RANGES_NOTE, RANGES_DOGE } from './ranges.js?v=202612032133';
import { todaySoFar, todayWords, keyLevels, weekdayStats, hourStats, WEEKDAYS, frameSummary, sinceLastVisit, agoWords, sparkPoints } from './extras.js?v=202612032133';
import { GLOSSARY } from './glossary.js?v=202612032133';
import { Tour, shouldShowTour, markTourSeen } from './tour.js?v=202612032133';
import { hashFromDifficulty } from './data.js?v=202612032133';

const $ = (id) => document.getElementById(id);
const DAY = 86400000;
const INTRADAY = new Set(['1m', '5m', '15m', '1h', '4h']);
const FIT = { '1m': 180, '5m': 180, '15m': 180, '1h': 168, '4h': 180, '1d': 200, '1w': 160, all: Infinity };
const TF_KEYS = ['1m', '5m', '15m', '1h', '4h', '1d', '1w', 'all'];
const TF_NAME = { '1m': '1-minute', '5m': '5-minute', '15m': '15-minute', '1h': 'hourly', '4h': '4-hour', '1d': 'daily', '1w': 'weekly', all: 'daily' };
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const now = () => Date.now();

/* ---------- settings: saved on this device, overridden by a shared link ---------- */
const dev = deviceStore(globalThis.localStorage);
let prefs = cleanPrefs({ ...(dev.get('prefs') || {}) });
const fromLink = decodeHash(location.hash);
if (Object.keys(fromLink).length) prefs = cleanPrefs({ ...prefs, ...fromLink, ind: { ...prefs.ind, ...(fromLink.ind || {}) } });
function savePrefs() {
  dev.set('prefs', prefs);
  try { history.replaceState(null, '', encodeHash(prefs)); } catch { /* sandboxed */ }
}

const market = new Market({});
let drawings = cleanDrawings(dev.get('draw.' + PAIR_KEYS[prefs.pair]));
let undoStack = [];
let alerts = cleanAlerts(dev.get('alerts'));
let main = null;          // the main chart's data: {r (view result), candles, ind, view}
let daily = null;         // daily candles of the current pair {pair, candles, adapter, pairLabel}
let ticker = {};          // pair -> 24h ticker
let lastPrice = {};       // pair -> newest price seen (for alerts and the top bar tick colour)
let chainInfo = null, chainAt = 0;
let events = [];
let moonOn = false, moonAnim = 0;
let rangesOn = false, rangesRes = null;   // past ranges: never on when the page opens, never in a link
let replay = null;        // {end, timer}
let loadSeq = 0, olderBusy = false, studyTimer = 0;

/* ---------- the charts ---------- */
const chart = new Chart($('mn-chart'), {
  onCursor: (i, fromKeys) => { showReadout(i); if (fromKeys) announce(i); },
  onPin: (e, x, y) => openEvent(e, { x, y }),
  onReset: () => chart.fit(FIT[prefs.tf]),
  onNeedOlder: () => loadOlder(),
  onView: () => scheduleStudy(),
  onDraw: (d) => addDrawing(d),
  onSelect: (id) => selectDrawing(id),
});
chart.jokeTargets = annotationTargets;
const cells = [...document.querySelectorAll('.mn-cell[data-cell]')].map((el, n) => ({ el, n, chart: null, data: null, seq: 0 }));

/* ---------- formatting by quote currency ---------- */
const quoteOf = (pair) => (PAIRS[pair] ? PAIRS[pair].quote : 'USD');
const isBTC = (q) => q === 'BTC';
const fmtP = (p, q = quoteOf(prefs.pair)) => (!Number.isFinite(p) ? '–' : isBTC(q) ? (p * 1e8).toFixed(2) + ' sat' : F.price(p));
const sym = (q) => (q === 'EUR' ? '€' : q === 'BTC' ? '' : '$');
function money(p, q = quoteOf(prefs.pair)) {
  if (!Number.isFinite(p)) return '–';
  if (isBTC(q)) return p >= 0.01 ? p.toFixed(4) + ' BTC' : (p * 1e8).toFixed(p * 1e8 >= 100 ? 0 : 2) + ' sat';
  const n = p >= 1000 ? F.int(p) : p >= 1 ? p.toFixed(2) : F.price(p);
  return q === 'USDT' ? n + ' USDT' : sym(q) + n;
}
function bigMoney(v, q = quoteOf(prefs.pair)) {
  if (!Number.isFinite(v)) return '–';
  return isBTC(q) ? F.big(v) + ' BTC' : q === 'USDT' ? F.big(v) + ' USDT' : sym(q) + F.big(v);
}
function chartFmt(q) { chart.fmt = isBTC(q) ? (p) => (p * 1e8).toFixed(2) : F.price; chart.unit = isBTC(q) ? 'sat' : ''; }

/* ---------- panels and layout ---------- */
function applyPanels() {
  for (const el of document.querySelectorAll('[data-panel]')) el.hidden = !prefs.panels[el.dataset.panel];
  for (const c of document.querySelectorAll('[data-panel-opt]')) c.checked = !!prefs.panels[c.dataset.panelOpt];
  const left = document.querySelector('.mn-left'), right = document.querySelector('.mn-right');
  left.hidden = !prefs.panels.watch && !prefs.panels.info && (!prefs.panels.tools || narrow.matches);
  right.hidden = !['book', 'sizes', 'tape', 'get'].some((k) => prefs.panels[k]);
  document.querySelector('.mn-grid').dataset.left = left.hidden ? 'off' : 'on';
  document.querySelector('.mn-grid').dataset.right = right.hidden ? 'off' : 'on';
  requestAnimationFrame(() => { chart.resize(); cells.forEach((c) => c.chart && c.chart.resize()); });
}
$('mn-panels').addEventListener('change', (e) => {
  const c = e.target.closest('[data-panel-opt]'); if (!c) return;
  prefs.panels = { ...prefs.panels, [c.dataset.panelOpt]: c.checked }; savePrefs(); applyPanels();
  if (c.checked && c.dataset.panelOpt === 'views') renderView();
});
function applyLayout() {
  $('mn-charts').dataset.layout = String(prefs.layout);
  for (const b of document.querySelectorAll('[data-layout]')) if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(Number(b.dataset.layout) === prefs.layout));
  cells.forEach((c) => {
    const on = prefs.layout === 4 || (prefs.layout === 2 && c.n === 0);
    c.el.hidden = !on;
    if (on && !c.chart) {
      c.chart = new Chart(c.el.querySelector('.mn-chart'), {}, { compact: true });
      const bar = c.el.querySelector('.mn-ctf');
      for (const tf of ['15m', '1h', '4h', '1d', '1w']) bar.append(h('button', { type: 'button', 'data-tf': tf, 'aria-pressed': 'false' }, tf === '1d' ? '1D' : tf === '1w' ? '1W' : tf));
      bar.addEventListener('click', (e) => { const b = e.target.closest('button[data-tf]'); if (!b) return; prefs.cells[c.n] = b.dataset.tf; savePrefs(); loadCell(c, true); });
      c.chart.over.addEventListener('dblclick', () => c.chart.fit(FIT[prefs.cells[c.n]]));
    }
    if (on) loadCell(c, true);
  });
  requestAnimationFrame(() => { chart.resize(); cells.forEach((c) => c.chart && c.chart.resize()); });
}
document.querySelector('.mn-seg').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-layout]'); if (!b) return;
  prefs.layout = Number(b.dataset.layout); savePrefs(); applyLayout();
});

/* ---------- controls ---------- */
const NO_MARKS = { H: false, L: false, N: false, big: false, busy: false, runs: false };
function applyPrefs() {
  $('mn-log').setAttribute('aria-pressed', String(!!prefs.log));
  $('mn-type').value = prefs.type;
  $('mn-pair').value = prefs.pair;
  $('mn-source').value = prefs.source;
  for (const b of document.querySelectorAll('#mn-tf button')) b.setAttribute('aria-pressed', String(b.dataset.tf === prefs.tf));
  for (const c of document.querySelectorAll('[data-ind]')) c.checked = !!prefs.ind[c.dataset.ind];
  for (const c of document.querySelectorAll('[data-cmp]')) c.checked = !!prefs.compare[c.dataset.cmp];
  for (const sw of document.querySelectorAll('.sw[data-c]')) sw.style.background = COLORS[sw.dataset.c];
  for (const c of document.querySelectorAll('[data-helper]')) c.checked = !!prefs.helpers[c.dataset.helper];
  for (const c of document.querySelectorAll('[data-markopt]')) c.checked = !!prefs.marks[c.dataset.markopt];
  $('mn-notes').checked = !!prefs.notes;
  $('mn-clean').setAttribute('aria-pressed', String(!!prefs.clean));
  $('mn-clean2').textContent = prefs.clean ? 'Bring the helpers and marks back' : 'Clean chart: hide every helper and mark';
  chart.opt.helpers = {}; chart.opt.marks = {};
  chart.set({ log: prefs.log, type: prefs.type, ind: { ...prefs.ind, vwap: prefs.ind.vwap && INTRADAY.has(prefs.tf) }, marks: prefs.clean ? NO_MARKS : prefs.marks, helpers: prefs.clean ? {} : prefs.helpers, jokes: !!prefs.notes, categories: prefs.cats ? new Set(prefs.cats) : null });
  cells.forEach((c) => c.chart && c.chart.set({ log: prefs.log, ind: { ma20: true, ma50: false, ma200: false, ema: false, bb: false, vwap: false, volume: true, rsi: false, macd: false, atr: false, dd: false, pins: false } }));
  const btcPair = isBTC(quoteOf(prefs.pair));
  $('mn-moon').disabled = btcPair; $('mn-moon').title = btcPair ? 'Moon mode is for the dollar and euro pairs' : 'Moon mode (a joke)';
  if (btcPair && moonOn) setMoon(false);
  renderMarksCards();
}
$('mn-tf').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tf]'); if (!b || b.dataset.tf === prefs.tf) return;
  prefs.tf = b.dataset.tf; savePrefs(); applyPrefs(); closeEvent(); stopReplay(); load({ fit: true });
});
$('mn-type').addEventListener('change', (e) => { prefs.type = e.target.value; savePrefs(); applyPrefs(); if (main) setMainData(true); });
$('mn-pair').addEventListener('change', (e) => selectPair(e.target.value));
$('mn-ind').addEventListener('change', (e) => {
  const c = e.target.closest('input[data-ind]'); if (!c) return;
  prefs.ind = { ...prefs.ind, [c.dataset.ind]: c.checked }; savePrefs(); applyPrefs(); showReadout(chart.cursor);
});
$('mn-cmp').addEventListener('change', (e) => {
  const c = e.target.closest('input[data-cmp]'); if (!c) return;
  prefs.compare = { ...prefs.compare, [c.dataset.cmp]: c.checked }; savePrefs(); loadCompare();
});
$('mn-log').addEventListener('click', () => { prefs.log = !prefs.log; savePrefs(); applyPrefs(); });
$('mn-help').addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.helper) prefs.helpers = { ...prefs.helpers, [t.dataset.helper]: t.checked };
  else if (t.dataset.markopt) { const k = t.dataset.markopt; prefs.marks = k === 'H' ? { ...prefs.marks, H: t.checked, L: t.checked, N: t.checked } : { ...prefs.marks, [k]: t.checked }; }
  else if (t.id === 'mn-notes') prefs.notes = t.checked;
  else return;
  if (t.checked && prefs.clean) prefs.clean = false;
  savePrefs(); applyPrefs();
});
$('mn-clean').addEventListener('click', toggleClean);
$('mn-clean2').addEventListener('click', () => { toggleClean(); closeMenus(); });
function toggleClean() {
  prefs.clean = !prefs.clean; savePrefs(); applyPrefs();
  $('mn-live').textContent = prefs.clean ? 'Clean chart: helpers and marks hidden. Press again to bring them back.' : 'Helpers and marks back on the chart.';
}$('mn-source').addEventListener('change', (e) => { prefs.source = e.target.value; savePrefs(); load({ fit: true }); loadTickers(true); });
$('mn-forget').addEventListener('click', () => {
  dev.clearAll(); drawings = []; alerts = []; undoStack = []; chart.drawings = []; chart.alerts = []; renderAlerts(); chart.invalidate(); updateDrawButtons();
  closeMenus(); toast('Everything this page saved on this device is cleared.');
});
$('mn-csv').addEventListener('click', () => { downloadCSV(); closeMenus(); });
$('mn-retry').addEventListener('click', () => load({ fit: true, force: true }));
function closeMenus(except) { for (const d of document.querySelectorAll('.mn-menu[open]')) if (d !== except) d.open = false; }
document.addEventListener('click', (e) => { const m = e.target.closest('.mn-menu'); closeMenus(m); });
for (const m of document.querySelectorAll('.mn-menu')) m.addEventListener('toggle', () => { if (m.open) closeMenus(m); });

function selectPair(pair) {
  if (!PAIRS[pair] || pair === prefs.pair) { $('mn-pair').value = prefs.pair; return; }
  prefs.pair = pair; savePrefs();
  drawings = cleanDrawings(dev.get('draw.' + PAIR_KEYS[pair])); undoStack = []; chart.selected = null; chart.drawings = drawings; updateDrawButtons();
  daily = null; book = null; tape = []; renderTape();
  applyPrefs(); stopReplay(); closeEvent(); mtfData = {};
  load({ fit: true }); cells.forEach((c) => !c.el.hidden && loadCell(c, true));
  loadDaily(); startFeed(); loadBook(); loadTape(); renderWatch(); showTop(); renderAlerts();
}

/* ---------- loading the main chart ---------- */
function indicators(c, tf) {
  return {
    ma20: sma(c, 20), ma50: sma(c, 50), ma200: sma(c, 200), ema: ema(c, 21), bb: bollinger(c, 20, 2),
    vwap: INTRADAY.has(tf) ? vwap(c) : null, rsi: rsi(c, 14), macd: macd(c), atr: atr(c, 14), dd: drawdown(c),
    volAvg: smaValues(c.map((k) => k.v), 20),
  };
}
function stateMessage(r) {
  const names = r.tried.map((t) => ADAPTERS[t.id].name);
  if (r.reason === 'interval') return [`${TF_NAME[prefs.tf]} candles need Binance or Coinbase`, `They did not answer from this browser; the last source left (CoinGecko) has no ${TF_NAME[prefs.tf]} candles. Try 1h or 1D.`];
  if (r.reason === 'pair') return [`${prefs.pair} has no source here`, 'Pick another pair.'];
  return ['Market data is not reachable right now', `This browser could not reach ${names.join(', ') || 'the data sources'}. Some networks block exchange sites. The page tries again every minute.`];
}
async function load({ fit = false, force = false, keepView = false } = {}) {
  const seq = ++loadSeq, tf = prefs.tf;
  const prefer = prefs.source === 'auto' ? null : prefs.source;
  if (!main || fit) setState('Loading market data…', '', false, !!main && main.view === tf && main.pair === prefs.pair);
  const r = await market.view(tf, { pair: prefs.pair, prefer, force });
  if (seq !== loadSeq) return;
  if (!r.ok) {
    if (!main || main.view !== tf || main.pair !== prefs.pair) {
      chart.setData({ candles: [], ind: {} }); main = null;
      const [t, d] = stateMessage(r); setState(t, d, true);
      $('mn-src').textContent = 'No market data yet.'; renderStudy();
    } else { main.stale = true; showSource(); }
    return;
  }
  setState(null);
  main = { r, view: tf, pair: prefs.pair, candles: r.candles, ind: indicators(r.candles, tf), stale: r.stale };
  chartFmt(quoteOf(prefs.pair));
  setMainData(keepView && !fit);
  if (fit) chart.fit(FIT[tf]);
  showSource(); showReadout(chart.cursor); summarise(); scheduleStudy(0);
  if (rangesOn) computeRanges(fit);
  loadMtf();
  if (tf === '1d' || tf === 'all') { daily = { pair: prefs.pair, candles: r.candles, adapter: r.adapter, pairLabel: r.pairLabel }; afterDaily(); }
  else if (!daily || daily.pair !== prefs.pair) loadDaily();
  loadCompare();
  if (replay) setReplay(replay.end);
}
function setMainData(keepView = true) {
  if (!main) return;
  const C = replay ? main.candles.slice(0, replay.end + 1) : main.candles;
  const ind = replay ? indicators(C, main.view) : main.ind;
  const view = prefs.type === 'ha' && !main.r.adapter.lineOnly ? heikinAshi(C) : null;
  chart.timeLabel = (t) => (INTRADAY.has(main.view) ? F.dateTimeUTC(t) : main.view === '1w' ? 'Week of ' + F.dateUTC(t) : F.dateUTC(t));
  chart.setData({ candles: C, view, ind, lineOnly: !!main.r.adapter.lineOnly, quote: quoteOf(prefs.pair), keepView, step: VIEWS[main.view].step });
  chart.drawings = drawings; chart.alerts = alerts.filter((a) => a.pair === prefs.pair);
  if (main.compare) chart.compare = main.compare.map((s) => ({ ...s, closes: replay ? s.closes.slice(0, replay.end + 1) : s.closes }));
  else chart.compare = [];
  chart.invalidate();
}
async function loadDaily() {
  const pair = prefs.pair;
  const r = await market.view('1d', { pair, prefer: main ? main.r.source : null });
  if (r.ok && pair === prefs.pair) { daily = { pair, candles: r.candles, adapter: r.adapter, pairLabel: r.pairLabel }; afterDaily(); }
}
function afterDaily() {
  showInfo(); renderPlain(); renderEventList(); viewsDirty(); renderWhatIf(); renderToday(); renderSince();
  if (daily && daily.pair === prefs.pair && daily.candles.length) { const ath = St.athInfo(daily.candles, daily.candles[daily.candles.length - 1].c, now()); chart.ath = ath ? { price: ath.ath, t: ath.athT } : null; chart.invalidate(); }
}
async function loadOlder() {
  if (olderBusy || !main || replay || !['1m', '5m', '15m', '1h', '4h'].includes(main.view) || main.stale) return;
  const a = main.r.adapter; if (!a.native[main.view]) return;
  olderBusy = true;
  try {
    const e = await market.older(main.r.source, main.r.sym, main.view);
    if (e && e.candles.length > main.candles.length && main) {
      main.candles = e.candles; main.ind = indicators(e.candles, main.view); main.r = { ...main.r, candles: e.candles };
      if (main.compare) await loadCompare();
      setMainData(true); summarise();
    }
    if (e && e.exhausted) main.exhausted = true;
  } catch { /* stays as it is */ }
  setTimeout(() => { olderBusy = !!(main && main.exhausted); }, 1500);
}
function setState(title, detail = '', retry = false, quiet = false) {
  const s = $('mn-state');
  if (!title || quiet) { s.hidden = true; return; }
  $('mn-state-t').textContent = title; $('mn-state-d').textContent = detail; $('mn-retry').hidden = !retry; s.hidden = false;
}
let feedState = 'off';
function showSource() {
  const el = $('mn-src'); el.textContent = '';
  if (!main) return;
  const a = main.r.adapter;
  el.append('Data: ');
  el.append(h('a', { href: a.link, rel: 'noopener' }, a.credit));
  el.append(` · ${main.r.pairLabel} · ${TF_NAME[main.view]} candles, UTC · updated ${F.localTime(main.r.at)}`);
  if (main.r.pairLabel !== prefs.pair) el.append(h('span', { class: 'mn-badge' }, `${prefs.pair} not reachable, showing ${main.r.pairLabel}`));
  if (a.lineOnly) el.append(' · closing prices only');
  if (main.stale) el.append(' ', h('span', { class: 'mn-badge' }, `saved copy, ${F.ago(main.r.at)}`));
  if (feedState === 'live' && a.live) el.append(' ', h('span', { class: 'mn-badge live' }, 'live trades'));
}

/* ---------- secondary charts ---------- */
async function loadCell(c, fit = false) {
  if (c.el.hidden || !c.chart) return;
  const seq = ++c.seq, tf = prefs.cells[c.n];
  for (const b of c.el.querySelectorAll('.mn-ctf button')) b.setAttribute('aria-pressed', String(b.dataset.tf === tf));
  const r = await market.view(tf, { pair: prefs.pair, prefer: prefs.source === 'auto' ? null : prefs.source });
  if (seq !== c.seq) return;
  c.el.querySelector('.mn-cellpair').textContent = r.ok ? `${r.pairLabel} · ${TF_NAME[tf]}` : `${prefs.pair} · not reachable`;
  if (!r.ok) { c.chart.setData({ candles: [] }); return; }
  c.data = { r, tf, candles: r.candles };
  c.chart.fmt = isBTC(quoteOf(prefs.pair)) ? (p) => (p * 1e8).toFixed(2) : F.price;
  c.chart.timeLabel = (t) => F.dateTimeUTC(t);
  c.chart.setData({ candles: r.candles, ind: { ma20: sma(r.candles, 20) }, lineOnly: !!r.adapter.lineOnly, step: VIEWS[tf].step, keepView: !fit });
  c.chart.el = c.el.querySelector('.mn-chart'); c.chart.el.setAttribute('aria-label', `${r.pairLabel}, ${TF_NAME[tf]} candles, last ${fmtP(r.candles[r.candles.length - 1].c)}`);
  if (fit) c.chart.fit(FIT[tf]);
  applyPrefs();
}

/* ---------- compare ---------- */
async function loadCompare() {
  if (!main) return;
  const want = ['BTC', 'ETH'].filter((k) => prefs.compare[k]);
  if (!want.length || main.r.adapter.lineOnly && main.r.source !== 'coingecko') { main.compare = null; setMainData(true); return; }
  const out = [];
  for (const asset of want) {
    const r = await market.other(asset, main.view, main.r.source);
    if (!r.ok || !main) { toast(`${asset} for Compare needs ${ADAPTERS[main ? main.r.source : 'binance'].name} with ${TF_NAME[prefs.tf]} candles; it did not answer.`); continue; }
    const map = new Map(r.candles.map((k) => [k.t, k.c]));
    out.push({ name: asset, closes: main.candles.map((k) => map.get(k.t) ?? null) });
  }
  if (!main) return;
  main.compare = out; setMainData(true);
}

/* ---------- readout, summary, screen reader ---------- */
function showReadout(i) {
  const el = $('mn-readout'); el.textContent = '';
  const C = chart.raw; if (!main || !C || !C.length) return;
  if (i == null || i < 0) i = C.length - 1;
  const k = C[i], prev = C[i - 1]; if (!k) return;
  const add = (label, value, cls) => { const s = h('span'); if (label) s.append(h('span', { class: 'k' }, label)); s.append(h('b', { class: cls || null }, value)); el.append(s); };
  add('', chart.timeLabel ? chart.timeLabel(k.t) : F.dateUTC(k.t));
  if (!main.r.adapter.lineOnly) { add('O', fmtP(k.o)); add('H', fmtP(k.h)); add('L', fmtP(k.l)); }
  add('C', fmtP(k.c));
  if (prev) { const ch = k.c / prev.c - 1; add('', F.pct(ch), ch >= 0 ? 'mn-up' : 'mn-down'); }
  add('Vol', F.big(k.v) + ' DOGE');
  const I = chart.ind;
  for (const [key, name] of [['ma20', 'MA20'], ['ma50', 'MA50'], ['ma200', 'MA200'], ['ema', 'EMA21'], ['vwap', 'VWAP']]) if (prefs.ind[key] && I[key] && I[key][i] != null) add(name, fmtP(I[key][i]), 'c-' + key);
  if (prefs.ind.bb && I.bb && I.bb.up[i] != null) add('BB', `${fmtP(I.bb.lo[i])} – ${fmtP(I.bb.up[i])}`, 'c-bb');
  if (prefs.ind.rsi && I.rsi && I.rsi[i] != null) add('RSI', I.rsi[i].toFixed(1));
  if (prefs.ind.macd && I.macd && I.macd.line[i] != null) add('MACD', isBTC(quoteOf(prefs.pair)) ? (I.macd.line[i] * 1e8).toFixed(3) : I.macd.line[i].toPrecision(3));
  if (prefs.ind.atr && I.atr && I.atr[i] != null) add('ATR', fmtP(I.atr[i]));
  if (prefs.ind.dd && I.dd) add('DD', F.pct(I.dd[i], 1));
}
function describe(i) {
  const C = chart.raw, k = C[i], prev = C[i - 1];
  const when = chart.timeLabel ? chart.timeLabel(k.t) : F.dateUTC(k.t);
  let s = main.r.adapter.lineOnly ? `${when}. Price ${fmtP(k.c)}.` : `${when}. Open ${fmtP(k.o)}, high ${fmtP(k.h)}, low ${fmtP(k.l)}, close ${fmtP(k.c)}.`;
  if (prev) s += ` ${F.pct(k.c / prev.c - 1)} on the previous candle.`;
  s += ` Volume ${F.big(k.v)} DOGE.`;
  const ev = eventAtIndex(i); if (ev) s += ` Event: ${ev.title}. Press Enter to read it.`;
  return s;
}
let lastAnnounce = 0;
function announce(i) {
  const t = performance.now(); const live = $('mn-live');
  const say = () => { if (main && chart.raw[i]) live.textContent = describe(i); };
  clearTimeout(announce.t);
  if (t - lastAnnounce > 400) { lastAnnounce = t; say(); } else announce.t = setTimeout(say, 400);
}
function summarise() {
  if (!main) return;
  const C = main.candles, a = main.r.adapter, first = C[0], last = C[C.length - 1];
  let lo = Infinity, hi = -Infinity; for (const k of C) { if (k.l < lo) lo = k.l; if (k.h > hi) hi = k.h; }
  const d = St.directionChecks(C);
  $('mn-summary').textContent = `Dogecoin, ${main.r.pairLabel}, ${TF_NAME[main.view]} candles from ${a.name}: ${F.int(C.length)} candles from ${F.dateUTC(first.t)} to ${F.dateUTC(last.t)}. Last price ${fmtP(last.c)}. Lowest ${fmtP(lo)}, highest ${fmtP(hi)} in this data. ${St.directionWords(d)} The study panels below the chart say the same in words. Download the data as CSV from the More menu.`;
}

/* ---------- the study panels ---------- */
function scheduleStudy(delay = 160) { clearTimeout(studyTimer); studyTimer = setTimeout(renderStudy, delay); }
function renderStudy() {
  const C = chart.raw;
  if (!main || !C || C.length < 2) { $('mn-say').textContent = St.helperLine(null); return; }
  const d = St.directionChecks(C);
  $('mn-say').textContent = rangesOn ? RANGES_DOGE[0].toUpperCase() + RANGES_DOGE.slice(1) : St.helperLine(d.direction);
  $('mn-say-sub').textContent = `${main.r.pairLabel}, ${TF_NAME[main.view]} chart${replay ? ', replay at ' + chart.timeLabel(C[C.length - 1].t) : ''}: ${St.directionWords(d).toLowerCase()} Calm words about the chart as it is, not advice.`;
  $('sd-dir').textContent = d.direction ? { up: 'Going up', down: 'Going down', sideways: 'Going sideways' }[d.direction] + ` (${d.count} of ${d.made})` : 'Not enough candles yet';
  $('sd-dir').className = 'mn-big ' + (d.direction === 'up' ? 'mn-up' : d.direction === 'down' ? 'mn-down' : '');
  const ul = $('sd-checks'); ul.textContent = '';
  for (const c of d.checks) ul.append(h('li', { class: c.pass == null ? 'na' : c.pass ? 'yes' : 'no' }, h('span', { class: 'mn-ck', 'aria-hidden': 'true' }, c.pass == null ? '–' : c.pass ? '✓' : '✗'), h('span', { class: 'mn-vh' }, c.pass == null ? 'Not enough candles: ' : c.pass ? 'Yes: ' : 'No: '), c.label));
  $('sd-trend').textContent = St.trend(C).text;
  const r = chart.ind.rsi ? chart.ind.rsi[C.length - 1] : null, m = St.momentum(r);
  $('sd-mom').textContent = m.text; $('sd-mom-dot').style.left = (r == null ? 50 : r) + '%'; $('sd-mom-dot').hidden = r == null;
  const rp = St.rangePosition(C, 50);
  if (rp) { $('sd-range').textContent = `${rp.where} of its last ${rp.n} candles: ${Math.round(rp.pos * 100)}% of the way from the low (${fmtP(rp.lo)}) to the high (${fmtP(rp.hi)}).`; $('sd-range-dot').style.left = (rp.pos * 100).toFixed(1) + '%'; }
  const v = St.volatility(C);
  $('sd-vol').textContent = v.level ? `${v.level[0].toUpperCase() + v.level.slice(1)}: an average candle spans about ${(v.now * 100).toFixed(2)}% of the price (ATR 14), against a usual ${(v.usual * 100).toFixed(2)}% over the last 100 candles.` : 'Not enough candles yet (needs 14).';
  renderMarksCards();
  summarise();
}
const MARK_INFO = {
  H: ['H', 'Highest in view', 'The highest price any candle reached in the part of the chart you are looking at.'],
  L: ['L', 'Lowest in view', 'The lowest price any candle reached in view.'],
  N: ['N', 'Now', 'The newest close in view, with dashed arrows showing the % move from H and L in time order.'],
  big: ['↕', 'Biggest single move', 'The candle that moved most from its open to its close.'],
  busy: ['▮', 'Busiest moment', 'The candle with the most volume, against the average in view.'],
  runs: ['≡', 'Longest green and red runs', 'The most candles in a row that closed above, or below, their open.'],
};
const HELPER_INFO = {
  lastSeen: ['⇠', 'Last time it was this low, high or price', 'Dashed lines from the current low, high and price back to the last earlier candle that traded there, with the date and how long ago.', 'lastseen', 'seenLow'],
  zones: ['▤', 'Support and resistance zones', 'Soft bands where swing highs or lows bunched together before; the label counts the touches. Places to watch, not walls.', 'zones', 'zoneDown'],
  channel: ['⟋', 'Trend channel', 'A straight line through the closes in view with a band 2 standard deviations wide each side.', 'channel', 'channel'],
  swings: ['⌇', 'Swings', 'Turning points marked HH, HL, LH or LL: higher or lower than the one before.', 'swings', 'swing'],
  retrace: ['%', 'How far back it has come', 'Levels between the high and low in view (23.6% to 78.6%) and how much of that move the price has given back.', 'retrace', 'retrace'],
  round: ['○', 'Round numbers', 'Faint lines at round prices near the price, the ones people tend to talk about.', null, 'round'],
  prevHL: ['◫', 'Previous day and week', 'High and low of the last complete UTC day and Monday-to-Sunday week.', null, 'prevDay'],
  ath: ['★', 'Highest price', 'The highest price in the daily data, as a line when in view (or a note at the top) with its distance from now.', null, 'ath'],
  bigCandles: ['◆', 'Gaps and big candles', 'Candles with a range over 3× the 20 before them, and gaps where a candle did not overlap the one before.', 'flags', 'bigCandle'],
  volSpikes: ['●', 'Unusually high volume', 'Candles with volume over 3× the average of the 20 before them, marked at the foot of the chart.', 'flags', 'volSpike'],
  vprofile: ['▥', 'Volume by price', 'Bars on the right edge: how much DOGE traded at each price in view. The longest is the busiest price.', 'vprofile', 'vprofile'],
};
function helperValues(C, a, b) {
  const out = {}; if (!C || C.length < 5) return out;
  const last = Math.min(b, C.length - 1), z = C[C.length - 1], when = (t) => (chart.timeLabel ? chart.timeLabel(t) : F.dateUTC(t));
  const span = chart.span, k = Hp.pivotK(span), stepMs = chart.step || 86400000;
  const seen = Hp.lastSeen(C, C.length - 1, 10, z.t + stepMs);
  if (seen) {
    const one = (x, w) => (x.j < 0 ? `${w} ${fmtP(x.price)}: not seen before in this data` : `${w} ${fmtP(x.price)}: last on ${F.dateUTC(x.since)}, ${agoWords(z.t + stepMs - x.since)}`);
    out.lastSeen = [one(seen.low, 'Low'), one(seen.high, 'High'), seen.price.j < 0 ? `Price ${fmtP(seen.price.price)}: first time here in this data` : `Price ${fmtP(seen.price.price)}: last here ${F.dateUTC(seen.price.since)}`].join(' · ');
  }
  const zn = Hp.zones(C, a, last, z.c, { k });
  out.zones = zn.list.length ? zn.list.map((x) => `${fmtP(x.lo)}–${fmtP(x.hi)} ×${x.touches}`).join(' · ') + ` (within ${(zn.tol * 100).toFixed(1)}%, k = ${k})` : `No price was touched twice in view (within ${(zn.tol * 100).toFixed(1)}%).`;
  out.channel = Hp.slopeWords(Hp.regression(C, a, last), stepMs).text;
  out.swings = Hp.structureWords(Hp.swingStructure(Hp.pivots(C, a, last, k)));
  const mk = St.markers(C, a, last), ret = mk && Hp.retracements(mk.H.price, mk.H.i, mk.L.price, mk.L.i, z.c);
  out.retrace = ret ? `The move in view went ${ret.up ? 'up' : 'down'} from ${fmtP(ret.up ? mk.L.price : mk.H.price)} to ${fmtP(ret.up ? mk.H.price : mk.L.price)}; the price has come ${Math.round(Math.max(0, ret.back) * 100)}% of the way back.` : '–';
  const S = chart.scale, P = chart.L && chart.L.panes.price;
  if (S && P) { const rl = Hp.roundLevels(S.p(P.plotBottom), S.p(P.plotTop), 6); out.round = rl.levels.map(fmtP).join(' · ') || '–'; }
  const ph = Hp.prevHighLow(C, stepMs);
  out.prevHL = [ph.day && `Day ${fmtP(ph.day.lo)}–${fmtP(ph.day.hi)}`, ph.week && `week of ${F.dateUTC(ph.week.t)} ${fmtP(ph.week.lo)}–${fmtP(ph.week.hi)}`].filter(Boolean).join(' · ') || 'Needs candles of a day or shorter.';
  if (chart.ath) out.ath = `${fmtP(chart.ath.price)} on ${F.dateUTC(chart.ath.t)}; the price now is ${F.pct(z.c / chart.ath.price - 1, 1)} from it.`;
  const un = Hp.unusualCandles(C, a, last);
  out.bigCandles = `${un.big.length} big candle${un.big.length === 1 ? '' : 's'} and ${un.gaps.length} gap${un.gaps.length === 1 ? '' : 's'} in view${un.big.length ? `; the largest ${Hp.strongest(un.big, 1)[0].ratio.toFixed(1)}× usual on ${when(C[Hp.strongest(un.big, 1)[0].i].t)}` : ''}.`;
  out.volSpikes = `${un.vol.length} in view${un.vol.length ? `; the largest ${Hp.strongest(un.vol, 1)[0].ratio.toFixed(1)}× usual on ${when(C[Hp.strongest(un.vol, 1)[0].i].t)}` : ''}.`;
  if (chart.vpInfo) out.vprofile = `Busiest price in view: about ${fmtP(chart.vpInfo.pocPrice)}.`;
  return out;
}
function renderMarksCards() {
  const ul = $('mn-marks'); if (!ul) return;
  const C = chart.raw, ok = main && C && C.length > 2;
  const [a, b] = ok ? chart.visible() : [0, -1];
  const mk = ok ? St.markers(C, a, b) : null, bm = ok ? St.biggestMove(C, a, b) : null, bz = ok ? St.busiest(C, a, b) : null, runs = ok ? St.longestRuns(C, a, b) : null;
  const when = (t) => (chart.timeLabel ? chart.timeLabel(t) : F.dateUTC(t));
  const value = ok ? helperValues(C, a, b) : {};
  Object.assign(value, {
    H: mk && `${fmtP(mk.H.price)} · ${when(mk.H.t)}`,
    L: mk && `${fmtP(mk.L.price)} · ${when(mk.L.t)}`,
    N: mk && `${fmtP(mk.N.price)}${mk.legs.length ? ' · ' + mk.legs.map((l) => `${l.from}→${l.to} ${F.pct(l.pct, 1)}`).join(', ') : ''}`,
    big: bm && `${F.pct(bm.pct, 2)} · ${when(bm.t)}`,
    busy: bz && `${F.big(bz.v)} DOGE${bz.ratio ? `, ${bz.ratio.toFixed(1)}× the average` : ''} · ${when(bz.t)}`,
    runs: runs && [runs.green && `${runs.green.len} green (${F.pct(runs.green.pct, 1)})`, runs.red && `${runs.red.len} red (${F.pct(runs.red.pct, 1)})`].filter(Boolean).join(' · '),
  });
  if (!ul.children.length) {
    const card = (k, kind, icon, title, text, color, termId) => {
      const btn = h('button', { type: 'button', class: 'mn-toggle', role: 'switch', 'aria-checked': 'false', 'data-k': k, 'data-kind': kind }, h('span', { class: 'mn-vh' }, `Show ${title} on the chart`));
      btn.addEventListener('click', () => {
        const val = prefs.clean ? true : !(kind === 'mark' ? prefs.marks[k] : prefs.helpers[k]); // touching a switch ends "Clean chart"
        if (kind === 'mark') prefs.marks = { ...prefs.marks, [k]: val }; else prefs.helpers = { ...prefs.helpers, [k]: val };
        prefs.clean = false;
        savePrefs(); applyPrefs();
      });
      const ic = h('span', { class: 'mn-mk mk-' + k, 'aria-hidden': 'true' }, icon); if (color) ic.style.background = COLORS[color];
      const hd = h('h3', null, title); if (termId) hd.append(' ', h('span', { 'data-term': termId }));
      return h('li', { class: 'mn-mark', 'data-k': k, 'data-kind': kind }, ic, h('div', { class: 'mn-mark-b' }, hd, h('p', { class: 'mn-mark-v' }), h('details', { class: 'mn-mark-more' }, h('summary', null, 'What it is'), h('p', { class: 'mn-mark-d' }, text))), btn);
    };
    ul.append(h('li', { class: 'mn-markh' }, 'Marks'));
    for (const k of Object.keys(MARK_INFO)) { const [icon, title, text] = MARK_INFO[k]; ul.append(card(k, 'mark', icon, title, text)); }
    ul.append(h('li', { class: 'mn-markh' }, 'Helpers'));
    for (const k of Hp.HELPERS) { const [icon, title, text, termId, color] = HELPER_INFO[k]; ul.append(card(k, 'helper', icon, title, text, color, termId)); }
    addTermButtons(ul);
  }
  for (const li of ul.querySelectorAll('.mn-mark')) {
    const k = li.dataset.k, isMark = li.dataset.kind === 'mark';
    li.querySelector('.mn-mark-v').textContent = value[k] || '–';
    const on = !prefs.clean && (isMark ? prefs.marks[k] : prefs.helpers[k]);
    li.querySelector('.mn-toggle').setAttribute('aria-checked', String(!!on));
  }
}

/* ---------- "The numbers, in plain words" ---------- */
function renderPlain() {
  const dl = $('mn-plain'); dl.textContent = '';
  const q = quoteOf(prefs.pair), t = ticker[prefs.pair];
  const price = lastPrice[prefs.pair] ?? (t && t.price) ?? (main && main.candles.length ? main.candles[main.candles.length - 1].c : null);
  const row = (term, ...dd) => dl.append(h('div', null, h('dt', null, term), h('dd', null, ...dd)));
  const pc = (v) => h('span', { class: v >= 0 ? 'mn-up' : 'mn-down' }, F.pct(v));
  if (price == null) { row('Price', 'Waiting for market data.'); return; }
  row('Price', h('strong', null, money(price, q)), ` for 1 DOGE (${t ? t.pairLabel : prefs.pair}).`);
  if (t && Number.isFinite(t.change)) {
    const ex = St.changeExample(t.change, q);
    row('24h change', pc(t.change), `. ${isBTC(q) ? '0.01 BTC' : sym(q) + '100'} of DOGE bought a day ago would be worth ${isBTC(q) ? ex.now.toFixed(5) + ' BTC' : sym(q) + ex.now.toFixed(2)} now.`);
  }
  if (t && t.high > 0 && t.low > 0) {
    const pos = St.between(price, t.low, t.high);
    row('24h high and low', `${fmtP(t.low, q)} to ${fmtP(t.high, q)}. The price is ${Math.round(pos * 100)}% of the way up from the low.`, h('span', { class: 'mn-minirange', 'aria-hidden': 'true' }, h('i', { style: `left:${(pos * 100).toFixed(1)}%` })));
  }
  if (t && Number.isFinite(t.volume)) {
    const vu = daily && daily.pair === prefs.pair ? St.volumeVsUsual(t.volume, daily.candles, now()) : null;
    row('24h volume', `${F.big(t.volume)} DOGE (${bigMoney(t.volumeQuote, q)})`, vu ? `: ${vu.words}, ${vu.ratio.toFixed(2)}× the usual day (median of the last ${vu.days} days).` : '.');
  }
  if (daily && daily.pair === prefs.pair && daily.candles.length) {
    const ch = St.changesOver(daily.candles, price);
    const parts = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [365, '1 year']].filter(([d]) => ch[d]).map(([d, l]) => [l, ch[d].pct]);
    if (parts.length) row('Over time', ...parts.flatMap(([l, v], i) => [i ? ' · ' : '', `${l} `, pc(v)]));
    const ath = St.athInfo(daily.candles, price, now());
    if (ath) {
      row('From the highest price', pc(ath.fromAth), ` below ${fmtP(ath.ath, q)} on ${F.dateUTC(ath.athT)}, ${F.int(ath.daysSince)} days ago (highest in this source's data since ${F.dateUTC(ath.since)}).`);
      row('From the cycle low', pc(ath.fromLow), ` above ${fmtP(ath.low, q)} on ${F.dateUTC(ath.lowT)}, the lowest price since that high.`);
    }
  }
  const w = St.worth(price);
  row('What DOGE is worth now', w.map((x) => `${F.int(x.n)} DOGE = ${money(x.value, q)}`).join(' · '));
  renderLevels();
}

/* ---------- the top bar, watchlist and coin facts ---------- */
async function loadTickers(force = false) {
  const t = await market.tickers({ force });
  for (const [k, v] of Object.entries(t)) { ticker[k] = { ...(ticker[k] || {}), ...v }; if (!lastPrice[k] || v.source !== 'binance' || feedState !== 'live') lastPrice[k] = v.price; }
  renderWatch(); showTop(); renderPlain(); renderConvert(); renderToday(); renderSince();
}
let shownPrice = null;
function showTop() {
  const q = quoteOf(prefs.pair), t = ticker[prefs.pair];
  const price = lastPrice[prefs.pair] ?? (t && t.price) ?? (main && main.candles.length ? main.candles[main.candles.length - 1].c : null);
  const el = $('mn-price');
  if (price != null) {
    el.textContent = isBTC(q) ? fmtP(price, q) : sym(q) + F.price(price);
    if (shownPrice != null && price !== shownPrice) { el.classList.remove('tick-up', 'tick-down'); void el.offsetWidth; el.classList.add(price > shownPrice ? 'tick-up' : 'tick-down'); }
    shownPrice = price;
    document.title = `${isBTC(q) ? fmtP(price, q) : F.price(price)} ${prefs.pair} · Doge Moon | DogeJS`;
  }
  const set = (id, text, cls) => { const e = $(id); e.textContent = text; e.className = cls || ''; };
  if (t) {
    $('mn-chg').textContent = Number.isFinite(t.change) ? F.pct(t.change) + ' 24h' : ''; $('mn-chg').className = 'mn-chg ' + (t.change >= 0 ? 'mn-up' : 'mn-down');
    set('tb-high', t.high > 0 ? fmtP(t.high, q) : '–'); set('tb-low', t.low > 0 ? fmtP(t.low, q) : '–');
    set('tb-vol', Number.isFinite(t.volume) ? F.big(t.volume) + ' DOGE' : '–');
  }
  if (price != null) {
    const supply = chainInfo ? chainInfo.supply : St.supplyAt(St.heightAt(6481411, Date.UTC(2026, 11, 2, 5, 34, 7), now()));
    $('tb-cap').textContent = bigMoney(price * supply, q);
    $('tb-cap').title = `${F.price(price)} × about ${(supply / 1e9).toFixed(2)} billion DOGE (estimated from the block height)`;
  }
}
const WATCH_ROWS = ['DOGE/USDT', 'DOGE/USD', 'DOGE/BTC', 'DOGE/EUR'];
function renderWatch() {
  const ul = $('mn-watch'); ul.textContent = '';
  for (const p of WATCH_ROWS) {
    const t = ticker[p], q = quoteOf(p), price = lastPrice[p] ?? (t && t.price);
    const btn = h('button', { type: 'button', class: 'mn-wrow', 'aria-pressed': String(p === prefs.pair), 'data-pair': p },
      h('span', { class: 'mn-wp' }, p, t && t.pairLabel && t.pairLabel !== p ? h('small', null, ' via ' + t.pairLabel) : null),
      h('span', { class: 'mn-wv' }, price != null ? (isBTC(q) ? fmtP(price, q) : F.price(price)) : '–'),
      h('span', { class: 'mn-wc ' + (t && t.change >= 0 ? 'mn-up' : 'mn-down') }, t && Number.isFinite(t.change) ? F.pct(t.change) : '–'));
    btn.addEventListener('click', () => selectPair(p));
    ul.append(h('li', null, btn));
  }
  for (const [s, name] of [['BTCUSDT', 'BTC/USDT'], ['ETHUSDT', 'ETH/USDT']]) {
    const t = ticker[s]; if (!t) continue;
    ul.append(h('li', { class: 'mn-wother' }, h('span', { class: 'mn-wp' }, name, spark(s)), h('span', { class: 'mn-wv' }, F.int(t.price)), h('span', { class: 'mn-wc ' + (t.change >= 0 ? 'mn-up' : 'mn-down') }, F.pct(t.change))));
  }
  const srcs = [...new Set(WATCH_ROWS.map((p) => ticker[p] && ticker[p].source).filter(Boolean))].map((id) => ADAPTERS[id].credit);
  $('watch-src').textContent = srcs.length ? `24 hours. ${srcs.join(', ')}.` : 'Waiting for prices.';
}
function showInfo() {
  if (chainInfo) { $('in-supply').textContent = `≈ ${(chainInfo.supply / 1e9).toFixed(2)} billion`; $('in-height').textContent = F.int(chainInfo.height); }
  if (daily && daily.candles.length) {
    const ath = St.athInfo(daily.candles, daily.candles[daily.candles.length - 1].c, now());
    $('in-ath').textContent = ''; $('in-ath').append(fmtP(ath.ath, quoteOf(daily.pair)), h('small', null, F.dateUTC(ath.athT)));
    $('in-ath-note').textContent = `(since ${F.monthYear(ath.since)})`;
  }
}

/* ---------- live stream: trades, book, tickers (Binance pairs only) ---------- */
const feed = new LiveFeed({ base: STREAM_URL, onMessage: onStream, onState: (s) => { feedState = s; $('mn-livedot').className = 'mn-livedot ' + s; $('mn-livedot').title = { live: 'Live: trades arrive as they happen', waiting: 'Stream dropped; reconnecting', connecting: 'Connecting to the live stream', paused: 'Paused while the tab is hidden' }[s] || 'No live stream'; showSource(); } });
const binSym = (pair) => (PAIRS[pair] && PAIRS[pair].src.binance) || null;
function startFeed() {
  const s = binSym(prefs.pair);
  if (!s || prefs.source === 'coinbase' || prefs.source === 'coingecko') { feed.stop(); return; }
  const l = s.toLowerCase();
  const minis = ['DOGEUSDT', 'DOGEBTC', 'DOGEEUR', 'BTCUSDT', 'ETHUSDT'].map((x) => x.toLowerCase() + '@miniTicker');
  feed.start([`${l}@aggTrade`, `${l}@depth20@1000ms`, ...minis]);
}
let tape = [], tapeTimer = 0, liveTimer = 0, book = null, bookDeep = null, bookAt = 0;
function onStream(stream, data) {
  const cur = binSym(prefs.pair); if (!cur) return;
  const [s, kind] = stream.split('@');
  if (kind === 'miniTicker') {
    const m = parseMini(data);
    const pair = Object.keys(PAIRS).find((p) => PAIRS[p].src.binance === m.sym && (p !== 'DOGE/USD'));
    const key = pair || m.sym;
    if (pair && ticker[pair] && ticker[pair].source !== 'binance') return;
    ticker[key] = { ...(ticker[key] || {}), ...m, source: 'binance', pairLabel: ticker[key]?.pairLabel || m.sym };
    if (pair && pair !== prefs.pair) { const prev = lastPrice[pair]; lastPrice[pair] = m.price; checkAlerts(pair, prev, m.price); }
    scheduleLive();
    return;
  }
  if (s !== cur.toLowerCase()) return;
  if (kind === 'aggTrade') {
    const tr = parseTrade(data);
    const prev = lastPrice[prefs.pair]; lastPrice[prefs.pair] = tr.p; checkAlerts(prefs.pair, prev, tr.p);
    tape.unshift(tr); if (tape.length > 40) tape.length = 40;
    if (!tapeTimer) tapeTimer = setTimeout(() => { tapeTimer = 0; renderTape(); }, 250);
    if (main && main.r.source === 'binance' && main.r.sym === cur && !main.stale) {
      const res = applyTrade(main.candles, tr, bucketFor(VIEWS[main.view].step));
      if (res === 'new') celebrate(main.candles[main.candles.length - 2]);
    }
    for (const c of cells) if (c.data && c.data.r.source === 'binance' && c.data.r.sym === cur) applyTrade(c.data.candles, tr, bucketFor(VIEWS[c.data.tf].step));
    scheduleLive();
  } else if (kind.startsWith('depth')) {
    book = parseDepth(data); bookAt = now();
    renderBook(false);
  }
}
/** Live changes are folded in at most about twice a second: indicators, chart, top bar, study. */
function scheduleLive() {
  if (liveTimer) return;
  liveTimer = setTimeout(() => {
    liveTimer = 0;
    if (main && !replay) { main.ind = indicators(main.candles, main.view); setMainData(true); showReadout(chart.cursor); scheduleStudy(400); }
    for (const c of cells) if (c.data && c.chart) { c.chart.ind = { ma20: sma(c.data.candles, 20) }; c.chart.invalidate(); }
    showTop(); renderWatch();
  }, 450);
}
function renderTape() {
  const ol = $('mn-tape'); ol.textContent = '';
  const q = quoteOf(prefs.pair);
  if (!binSym(prefs.pair)) { ol.append(h('li', { class: 'mn-empty' }, 'Live trades are shown for the Binance pairs (DOGE/USDT, DOGE/BTC, DOGE/EUR).')); $('tp-src').textContent = ''; return; }
  if (!tape.length) { ol.append(h('li', { class: 'mn-empty' }, 'Waiting for trades from Binance…')); return; }
  for (const tr of tape.slice(0, 30)) ol.append(h('li', { class: tr.side }, h('span', null, F.localTime(tr.t) + ':' + String(new Date(tr.t).getSeconds()).padStart(2, '0')), h('span', { class: 'p' }, isBTC(q) ? (tr.p * 1e8).toFixed(2) : F.price(tr.p)), h('span', null, F.big(tr.q, 1))));
  $('tp-src').textContent = `${prefs.pair} on Binance. Green: the buyer took the offer; red: the seller hit the bid. Times in your clock.`;
}
async function loadTape() {
  const s = binSym(prefs.pair); if (!s) { renderTape(); return; }
  try {
    const rows = await market.get(`https://data-api.binance.vision/api/v3/aggTrades?symbol=${s}&limit=30`);
    if (binSym(prefs.pair) !== s) return;
    const got = rows.map(parseTrade).sort((a, b) => b.t - a.t);
    const seen = new Set(tape.map((x) => x.id)); tape = [...tape, ...got.filter((x) => !seen.has(x.id))].sort((a, b) => b.t - a.t).slice(0, 40);
    if (!lastPrice[prefs.pair] && tape.length) lastPrice[prefs.pair] = tape[0].p;
  } catch { /* the stream fills it, or the empty state says why */ }
  renderTape();
}
async function loadBook() {
  const s = binSym(prefs.pair);
  if (!s || !prefs.panels.book && !prefs.panels.sizes) { renderBook(true); return; }
  try {
    const d = parseDepth(await market.get(`https://data-api.binance.vision/api/v3/depth?symbol=${s}&limit=500`));
    if (binSym(prefs.pair) !== s) return;
    bookDeep = d; bookAt = now(); if (!book || feedState !== 'live') book = d;
  } catch { /* shown as not reachable */ }
  renderBook(true);
}
function renderBook(full) {
  const s = binSym(prefs.pair), q = quoteOf(prefs.pair);
  $('bk-pair').textContent = s ? prefs.pair : '';
  const body = $('bk-body');
  if (!s) {
    body.hidden = true; $('bk-src').textContent = 'The order book is shown for the Binance pairs (DOGE/USDT, DOGE/BTC, DOGE/EUR). Coinbase\'s market data terms could not be checked, so its book is not shown here.';
    $('sz-body').textContent = ''; $('sz-src').textContent = 'Needs the order book of a Binance pair.'; return;
  }
  if (!book && !bookDeep) { body.hidden = true; $('bk-src').textContent = 'Needs Binance (order book); it has not answered yet.'; $('sz-src').textContent = 'Needs the Binance order book.'; return; }
  body.hidden = false;
  const live = book || bookDeep, deep = bookDeep || book;
  const top = bookStats(live), wide = bookStats(deep);
  const pf = (p) => (isBTC(q) ? (p * 1e8).toFixed(2) : F.price(p));
  if (top) {
    $('bk-spread').textContent = `${pf(top.spread)} (${(top.spreadPct * 100).toFixed(3)}%)`;
    $('bk-mid').textContent = pf(top.mid);
  }
  if (wide) {
    $('bk-bid1').textContent = `${wide.bidsShort ? '≥ ' : ''}${F.big(wide.bids.doge)} DOGE`;
    $('bk-ask1').textContent = `${wide.asksShort ? '≥ ' : ''}${F.big(wide.asks.doge)} DOGE`;
  }
  // ladder: 10 asks (highest first) then 10 bids
  const lad = $('bk-ladder'); lad.textContent = '';
  const asks = live.asks.slice(0, 10).reverse(), bids = live.bids.slice(0, 10);
  const mx = Math.max(...asks.map((x) => x[1]), ...bids.map((x) => x[1]), 1);
  lad.append(h('div', { role: 'row', class: 'mn-lrow mn-lhead' }, h('span', { role: 'columnheader' }, `Price${isBTC(q) ? ' (sat)' : ''}`), h('span', { role: 'columnheader' }, 'DOGE'), h('span', { role: 'columnheader' }, 'Total')));
  const lrow = ([p, qq], side) => { const r = h('div', { role: 'row', class: 'mn-lrow ' + side }, h('span', { role: 'cell', class: 'p' }, pf(p)), h('span', { role: 'cell' }, F.big(qq, 1)), h('span', { role: 'cell' }, (isBTC(q) ? '' : sym(q)) + F.big(p * qq, 1) + (isBTC(q) ? ' BTC' : ''))); r.style.setProperty('--w', ((qq / mx) * 100).toFixed(1) + '%'); return r; };
  for (const x of asks) lad.append(lrow(x, 'ask'));
  if (top) lad.append(h('div', { role: 'row', class: 'mn-lrow mn-lmid' }, h('span', { role: 'cell' }, pf(top.mid)), h('span', { role: 'cell' }, 'mid'), h('span', { role: 'cell' }, `spread ${(top.spreadPct * 100).toFixed(3)}%`)));
  for (const x of bids) lad.append(lrow(x, 'bid'));
  if (full || !renderBook.lastDepth || now() - renderBook.lastDepth > 3000) { renderBook.lastDepth = now(); drawDepth(deep); renderSizes(deep); }
  $('bk-src').textContent = `Binance Vision (CC BY-NC-SA 4.0) · ${feedState === 'live' ? 'live, every second' : 'updated ' + F.localTime(bookAt)} · within 1% uses the top 500 levels.`;
}
function drawDepth(b) {
  const cv = $('bk-depth'), d = depthCurve(b, 0.02); if (!d || !cv.offsetParent) return;
  const box = cv.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1), W = Math.max(160, box.width), H = Math.max(80, box.height);
  cv.width = W * dpr; cv.height = H * dpr; const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.fillStyle = '#0B0F14'; x.fillRect(0, 0, W, H);
  const lo = d.mid * (1 - d.band), hi = d.mid * (1 + d.band), mxq = Math.max(d.bids.length ? d.bids[d.bids.length - 1][1] : 0, d.asks.length ? d.asks[d.asks.length - 1][1] : 0, 1);
  const X = (p) => ((p - lo) / (hi - lo)) * W, Y = (v) => H - 16 - (v / mxq) * (H - 24);
  for (const [side, pts, col, fill] of [['bid', d.bids, '#1FB07D', 'rgba(31,176,125,.18)'], ['ask', d.asks, '#E5484D', 'rgba(229,72,77,.18)']]) {
    if (!pts.length) continue;
    x.beginPath(); x.moveTo(X(d.mid), Y(0));
    for (const [p, v] of pts) { x.lineTo(X(p), Y(v)); }
    x.lineTo(X(pts[pts.length - 1][0]), Y(0)); x.closePath(); x.fillStyle = fill; x.fill();
    x.beginPath(); x.moveTo(X(d.mid), Y(0)); for (const [p, v] of pts) x.lineTo(X(p), Y(v)); x.strokeStyle = col; x.lineWidth = 1.5; x.stroke();
    void side;
  }
  x.fillStyle = '#8A96A8'; x.font = '10px "JetBrains Mono", monospace'; x.textBaseline = 'bottom';
  x.textAlign = 'left'; x.fillText('−2%', 2, H - 2); x.textAlign = 'center'; x.fillText('mid', W / 2, H - 2); x.textAlign = 'right'; x.fillText('+2%', W - 2, H - 2);
  x.textAlign = 'left'; x.textBaseline = 'top'; x.fillText(F.big(mxq) + ' DOGE', 4, 4);
}
function renderSizes(b) {
  const tb = $('sz-body'); tb.textContent = ''; const q = quoteOf(prefs.pair);
  for (const n of [1000, 10000, 100000, 1000000]) {
    const buy = averageFill(b.asks, n), sell = averageFill(b.bids, n);
    const cell = (f) => (f ? h('td', null, fmtP(f.avg, q), h('small', null, ` ${f.complete ? '' : 'book ends at ' + F.big(f.filled) + ' · '}${F.pct(f.impact, 3)} vs best`)) : h('td', null, '–'));
    tb.append(h('tr', null, h('th', { scope: 'row' }, F.big(n, 0)), cell(buy), cell(sell)));
  }
  $('sz-src').textContent = `From the top 500 price levels on Binance, ${F.localTime(bookAt)}. Real orders also pay fees.`;
}

/* ---------- alerts ---------- */
function renderAlerts() {
  const ul = $('mn-alertlist'); ul.textContent = '';
  const mine = alerts.filter((a) => a.pair === prefs.pair);
  for (const a of mine) {
    const del = h('button', { type: 'button', class: 'mn-x sm', 'aria-label': `Remove the alert ${a.dir} ${fmtP(a.level)}` }, '×');
    del.addEventListener('click', () => { alerts = alerts.filter((x) => x.id !== a.id); dev.set('alerts', alerts); renderAlerts(); setMainData(true); });
    ul.append(h('li', null, `${a.dir === 'above' ? 'Above' : 'Below'} ${fmtP(a.level)}`, del));
  }
  if (!mine.length) ul.append(h('li', { class: 'mn-empty' }, `No alerts for ${prefs.pair} yet.`));
  const others = alerts.length - mine.length; if (others) ul.append(h('li', { class: 'mn-empty' }, `${others} more on other pairs.`));
}
$('mn-alertform').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = quoteOf(prefs.pair), raw = $('mn-alert-level').value.replace(',', '.').trim();
  let level = parseFloat(raw); if (isBTC(q) && level > 0.01) level = level / 1e8; // typed in satoshis
  const dir = $('mn-alert-dir').value, price = lastPrice[prefs.pair] ?? (main && main.candles.length ? main.candles[main.candles.length - 1].c : null);
  const msg = $('mn-alert-msg');
  if (!(level > 0)) { msg.textContent = 'Type a price, for example ' + (price ? fmtP(price * 1.05) : '0.1') + '.'; return; }
  if (price && ((dir === 'above' && price >= level) || (dir === 'below' && price <= level))) { msg.textContent = `The price (${fmtP(price)}) is already ${dir} that.`; return; }
  alerts.push({ id: Math.random().toString(36).slice(2, 10), pair: prefs.pair, dir, level });
  alerts = cleanAlerts(alerts);
  if (!dev.set('alerts', alerts)) msg.textContent = 'Saved for this visit only (this browser does not let the page keep it).';
  else msg.textContent = `Added. You will see a note here when ${prefs.pair} goes ${dir} ${fmtP(level)}.`;
  $('mn-alert-level').value = ''; renderAlerts(); setMainData(true);
  if ('Notification' in window && Notification.permission === 'default' && !$('mn-notify')) {
    const ask = h('button', { type: 'button', class: 'mn-btn ghost', id: 'mn-notify' }, 'Also show a system notification');
    ask.addEventListener('click', async () => { try { const p = await Notification.requestPermission(); msg.textContent = p === 'granted' ? 'Notifications on for this site.' : 'No notifications; the note on this page still shows.'; } catch { /* old browser */ } ask.remove(); });
    msg.after(ask);
  }
});
function checkAlerts(pair, prev, price) {
  for (const a of alerts.filter((x) => x.pair === pair)) {
    if (!St.alertFires(a, prev, price)) continue;
    alerts = alerts.filter((x) => x.id !== a.id); dev.set('alerts', alerts);
    const text = `${pair} went ${a.dir} ${fmtP(a.level, quoteOf(pair))} (now ${fmtP(price, quoteOf(pair))}).`;
    toast('Alert: ' + text, true);
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Doge Moon alert', { body: text, icon: '../images/icon-192.png' }); } catch { /* not allowed here */ }
    renderAlerts(); setMainData(true);
  }
}
function toast(text, important = false) {
  const box = $('mn-toasts'); const t = h('div', { class: 'mn-toast' + (important ? ' hot' : ''), role: important ? 'alert' : 'status' }, h('span', null, text));
  const x = h('button', { type: 'button', class: 'mn-x sm', 'aria-label': 'Dismiss' }, '×'); x.addEventListener('click', () => t.remove()); t.append(x);
  box.append(t); setTimeout(() => t.remove(), important ? 15000 : 5000);
}

/* ---------- drawings ---------- */
function persistDrawings() { if (!dev.set('draw.' + PAIR_KEYS[prefs.pair], drawings)) toast('Drawings are kept for this visit only (this browser does not let the page save them).'); }
function addDrawing(d) {
  if (d.type === 'note') { openNoteBox(d); return; }
  pushUndo(); drawings = cleanDrawings([...drawings, { ...d, id: Math.random().toString(36).slice(2, 10) }]); afterDraw();
  if (d.type !== 'level') setTool(null);
}
function pushUndo() { undoStack.push(JSON.stringify(drawings)); if (undoStack.length > 50) undoStack.shift(); }
function afterDraw() { chart.drawings = drawings; persistDrawings(); chart.invalidate(); updateDrawButtons(); $('mn-live').textContent = `${drawings.length} drawing${drawings.length === 1 ? '' : 's'} on ${prefs.pair}.`; }
function selectDrawing(id) { chart.selected = id; chart.invalidate(); updateDrawButtons(); }
function updateDrawButtons() {
  $('mn-undo').disabled = !undoStack.length;
  $('mn-del').disabled = !drawings.length;
  $('mn-del').title = chart.selected ? 'Delete the selected drawing (Delete)' : 'Delete all drawings on this pair';
}
function setTool(tool) {
  chart.setTool(tool);
  for (const b of document.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
  $('mn-chart').dataset.tool = tool || '';
  if (tool) $('mn-live').textContent = { level: 'Level: click the chart, or press Enter on a candle.', trend: 'Trend line: drag on the chart, or press Enter on two candles.', measure: 'Measure: drag on the chart, or press Enter on two candles.', note: 'Note: click the chart, or press Enter on a candle.' }[tool];
}
document.querySelector('.mn-draw').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tool]'); if (!b) return;
  setTool(chart.tool === b.dataset.tool ? null : b.dataset.tool);
});
$('mn-undo').addEventListener('click', undo);
function undo() { if (!undoStack.length) return; drawings = cleanDrawings(JSON.parse(undoStack.pop())); chart.selected = null; afterDraw(); }
$('mn-del').addEventListener('click', deleteDrawing);
function deleteDrawing() {
  if (!drawings.length) return; pushUndo();
  drawings = chart.selected ? drawings.filter((d) => d.id !== chart.selected) : []; chart.selected = null; afterDraw();
}
let noteAt = null;
function openNoteBox(d) {
  noteAt = d.a; const box = $('mn-notebox'); box.hidden = false; $('mn-note-text').value = ''; $('mn-note-text').focus();
}
$('mn-notebox').addEventListener('submit', (e) => {
  e.preventDefault(); const text = $('mn-note-text').value.trim(); $('mn-notebox').hidden = true;
  if (text && noteAt) { pushUndo(); drawings = cleanDrawings([...drawings, { type: 'note', a: noteAt, text, id: Math.random().toString(36).slice(2, 10) }]); afterDraw(); }
  setTool(null); $('mn-chart').focus();
});
$('mn-note-cancel').addEventListener('click', () => { $('mn-notebox').hidden = true; setTool(null); $('mn-chart').focus(); });
let keyPoint = null;
function placeAtCursor() {
  const C = chart.raw; if (!C.length) return false;
  const i = chart.cursor >= 0 ? chart.cursor : C.length - 1, p = { t: C[i].t, p: C[i].c };
  if (chart.tool === 'level' || chart.tool === 'note') { addDrawing({ type: chart.tool, a: p }); return true; }
  if (chart.tool === 'trend' || chart.tool === 'measure') {
    if (!keyPoint) { keyPoint = p; $('mn-live').textContent = 'First point set. Move to the second candle and press Enter.'; return true; }
    const a = keyPoint; keyPoint = null; addDrawing({ type: chart.tool, a, b: p }); return true;
  }
  return false;
}

/* ---------- keyboard on the chart ---------- */
$('mn-chart').addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { if (drawings.length) { e.preventDefault(); deleteDrawing(); } return; }
  if (e.key === ']' || e.key === '[') { e.preventDefault(); stepEvent(e.key === ']' ? 1 : -1); return; }
  if (e.key === 'Enter') {
    if (chart.tool) { e.preventDefault(); placeAtCursor(); return; }
    if (chart.cursor >= 0) { const ev = eventAtIndex(chart.cursor); if (ev) { e.preventDefault(); openEvent(ev, null, true); } }
    return;
  }
  if (e.key === 'Escape' && chart.tool) { setTool(null); keyPoint = null; e.preventDefault(); return; }
  const tfKey = e.shiftKey ? -1 : '12345678'.indexOf(e.key);
  if (tfKey >= 0) { e.preventDefault(); $('mn-tf').querySelector(`[data-tf="${TF_KEYS[tfKey]}"]`).click(); return; }
  const k = e.key.length === 1 ? e.key.toLowerCase() : '';
  if (k === 'c') { e.preventDefault(); toggleClean(); return; }
  if (k === 'r') { e.preventDefault(); setRanges(!rangesOn); return; }
  if (k === 'm') { e.preventDefault(); if (!$('mn-moon').disabled) setMoon(!moonOn); return; }
  if (e.key === '?') { e.preventDefault(); openKeys(); return; }
  if (chart.key(e)) e.preventDefault();
});
$('mn-chart').addEventListener('blur', () => { if (chart.cursor >= 0 && !chart.hover) chart.clearCursor(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('mn-gloss').hidden) { closeGloss(true); return; }
  const m = document.querySelector('.mn-menu[open]'); if (m) { m.open = false; m.querySelector('summary').focus(); return; }
  if (!$('mn-evpop').hidden) { closeEvent(true); return; }
  if (!$('mn-notebox').hidden) { $('mn-notebox').hidden = true; setTool(null); return; }
  if (chart.tool) setTool(null);
});

/* ---------- replay ---------- */
$('mn-replaybtn').addEventListener('click', () => (replay ? stopReplay() : startReplay()));
function startReplay() {
  if (!main || main.candles.length < 30) return;
  const C = main.candles, start = Math.max(20, C.length - 120);
  replay = { end: start, timer: 0 };
  $('mn-replay').hidden = false; $('mn-replaybtn').setAttribute('aria-pressed', 'true');
  const d = $('mn-replay-date'); d.min = F.isoDay(C[20].t); d.max = F.isoDay(C[C.length - 1].t);
  setReplay(start); chart.fit(80); $('mn-replay-date').focus();
}
function setReplay(end) {
  if (!replay || !main) return;
  replay.end = Math.max(1, Math.min(main.candles.length - 1, end));
  setMainData(true);
  const C = main.candles, t = C[replay.end].t;
  $('mn-replay-date').value = F.isoDay(t);
  $('mn-replay-at').textContent = `${chart.timeLabel(t)} · candle ${F.int(replay.end + 1)} of ${F.int(C.length)}, later candles hidden`;
  scheduleStudy(60);
  if (rangesOn) computeRanges(false);
  if (replay.end >= C.length - 1) pausePlay();
  const st = chart.start + chart.span; if (replay.end > st - 3) chart.pan(-chart.cw * (replay.end - st + 6));
}
function stopReplay() { if (!replay) return; pausePlay(); replay = null; $('mn-replay').hidden = true; $('mn-replaybtn').setAttribute('aria-pressed', 'false'); setMainData(true); chart.fit(FIT[prefs.tf]); scheduleStudy(0); }
function pausePlay() { if (replay && replay.timer) { clearInterval(replay.timer); replay.timer = 0; } $('mn-rp-play').setAttribute('aria-pressed', 'false'); $('mn-rp-play').lastChild.textContent = 'Play'; }
$('mn-rp-play').addEventListener('click', () => {
  if (!replay) return;
  if (replay.timer) { pausePlay(); return; }
  $('mn-rp-play').setAttribute('aria-pressed', 'true'); $('mn-rp-play').lastChild.textContent = 'Pause';
  replay.timer = setInterval(() => setReplay(replay.end + 1), Number($('mn-rp-speed').value));
});
$('mn-rp-speed').addEventListener('change', () => { if (replay && replay.timer) { pausePlay(); $('mn-rp-play').click(); } });
$('mn-rp-back').addEventListener('click', () => replay && setReplay(replay.end - 1));
$('mn-rp-fwd').addEventListener('click', () => replay && setReplay(replay.end + 1));
$('mn-rp-exit').addEventListener('click', stopReplay);
$('mn-replay-date').addEventListener('change', (e) => {
  if (!replay || !main) return; const t = Date.parse(e.target.value + 'T00:00:00Z'); if (!Number.isFinite(t)) return;
  let i = indexAt(main.candles, t); if (main.candles[i].t > t && i > 0) i--; setReplay(i); chart.centerOn(Math.max(0, i - 40));
});

/* ---------- Moon mode (a joke) ---------- */
$('mn-moon').addEventListener('click', () => setMoon(!moonOn));
function setMoon(on) {
  moonOn = on && !isBTC(quoteOf(prefs.pair));
  $('mn-moon').setAttribute('aria-pressed', String(moonOn));
  $('mn-moon').querySelector('.mn-moon-s').textContent = moonOn ? 'on · tap to land' : 'a joke · tap me';
  cancelAnimationFrame(moonAnim);
  if (!moonOn) { chart.moon = null; chart.invalidate(); $('mn-live').textContent = 'Moon mode off.'; return; }
  $('mn-live').textContent = `Moon mode on. ${MOON_STAMP}.`;
  if (reduceMotion()) { chart.moon = { progress: 1 }; chart.invalidate(); return; }
  const t0 = performance.now(), dur = 1800;
  chart.moon = { progress: 0 };
  const step = (t) => { if (!chart.moon) return; const p = Math.min(1, (t - t0) / dur); chart.moon.progress = 1 - (1 - p) ** 3; chart.draw(); if (p < 1) moonAnim = requestAnimationFrame(step); };
  moonAnim = requestAnimationFrame(step);
}
/** A tiny "wow" when a live candle closes green (not with reduced motion, not in a hidden tab). */
function celebrate(closed) {
  if (!closed || !(closed.c > closed.o) || reduceMotion() || document.hidden) return;
  const box = $('mn-celebrate'); if (box.childElementCount > 2) return;
  const w = h('span', { class: 'mn-wow' }, ['wow', 'such green', 'very candle'][Math.floor(Math.random() * 3)]);
  w.style.top = Math.max(30, (chart.lastY || 100) - 20) + 'px';
  box.append(w); setTimeout(() => w.remove(), 1600);
}

/* ---------- share ---------- */
$('mn-share-img').addEventListener('click', () => { shareImage(); closeMenus(); });
$('mn-share-link').addEventListener('click', async () => {
  const url = location.origin + location.pathname + encodeHash(prefs);
  try { await navigator.clipboard.writeText(url); $('mn-share-msg').textContent = 'Link copied. It opens this pair, time frame and indicators.'; }
  catch { $('mn-share-msg').textContent = url; }
});
$('mn-share-x').addEventListener('click', () => { updateShareLink(); setTimeout(closeMenus, 0); });
function updateShareLink() {
  const ph = moonPhase(now()); const pct = Math.round(ph.fraction * 100);
  const text = `Watching the Dogecoin price on DogeJS. The Moon is ${pct}% full, so Doge is ${pct}% to the moon. (It is a joke. Much science.)`;
  $('mn-share-x').href = 'https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent('https://dogejs.com/moon/' + encodeHash(prefs));
}
function shareLines() {
  const a = main.r.adapter, last = chart.raw[chart.raw.length - 1];
  const lines = [`${main.r.pairLabel} · ${TF_NAME[main.view]} · ${fmtP(last.c)}`, `Data: ${a.credit} · ${F.dateTimeUTC(main.r.at)}${replay ? ' · replay' : ''}${prefs.notes ? ' · pink notes are jokes' : ''}`];
  if (chart.moon) lines.push(MOON_STAMP);
  if (chart.fanDrawn) lines.push(RANGES_LABEL);
  return lines;
}
function shareImage() {
  if (!main) return;
  chart.draw(); chart.drawOverlay();
  const shot = chart.snapshot(), dpr = chart.dpr, lines = shareLines();
  const head = Math.round((lines.length > 2 ? 76 : 58) * dpr), footH = Math.round(32 * dpr);
  const c = document.createElement('canvas'); c.width = shot.width; c.height = shot.height + head + footH;
  const x = c.getContext('2d');
  x.fillStyle = '#0B0F14'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(shot, 0, head);
  x.scale(dpr, dpr);
  const W = c.width / dpr, H = c.height / dpr;
  x.fillStyle = '#F4F7FB'; x.font = '700 18px Figtree, system-ui, sans-serif'; x.textBaseline = 'middle'; x.fillText(lines[0], 14, 20);
  x.fillStyle = '#8A96A8'; x.font = '500 12px "JetBrains Mono", monospace'; x.fillText(lines[1], 14, 40);
  if (lines[2]) { x.fillStyle = lines[2] === MOON_STAMP ? '#FF4FA3' : '#C7D2FE'; x.font = '800 13px Figtree, system-ui, sans-serif'; x.fillText(lines.slice(2).join('   ·   '), 14, 60); }
  x.fillStyle = '#8A96A8'; x.font = '500 12px "JetBrains Mono", monospace'; x.fillText('Not financial advice.', 14, H - 16);
  const coin = document.querySelector('.mn-coin');
  x.textAlign = 'right'; x.fillStyle = '#F4F7FB'; x.font = '700 13px Figtree, system-ui, sans-serif'; x.fillText('dogejs.com/moon', W - 12, H - 16);
  if (coin && coin.complete) x.drawImage(coin, W - 12 - x.measureText('dogejs.com/moon').width - 24, H - 25, 18, 18);
  shareImage.last = lines;
  c.toBlob(async (blob) => {
    if (!blob) return;
    const name = `doge-${PAIR_KEYS[prefs.pair].toLowerCase()}-${main.view}-${F.isoDay(now())}.png`;
    const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
    if (file && navigator.canShare && matchMedia('(hover: none)').matches && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Doge Moon' }); return; } catch { /* cancelled: download instead */ }
    }
    const url = URL.createObjectURL(blob); const link = h('a', { href: url, download: name }); document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, 'image/png');
}
function downloadCSV() {
  if (!main) return;
  const C = chart.raw, I = chart.ind, a = main.r.adapter;
  const rows = [['time_utc', 'open', 'high', 'low', 'close', 'volume_doge', 'ma20', 'ma50', 'ma200', 'ema21', 'bb_upper', 'bb_lower', 'rsi14', 'macd', 'macd_signal', 'atr14', 'drawdown', 'pair', 'source']];
  const n = (v, d = 10) => (v == null || !Number.isFinite(v) ? '' : +v.toFixed(d));
  C.forEach((k, i) => rows.push([new Date(k.t).toISOString(), k.o, k.h, k.l, k.c, n(k.v, 2), n(I.ma20[i]), n(I.ma50[i]), n(I.ma200[i]), n(I.ema[i]), n(I.bb.up[i]), n(I.bb.lo[i]), n(I.rsi[i], 2), n(I.macd.line[i]), n(I.macd.signal[i]), n(I.atr[i]), n(I.dd[i], 4), main.r.pairLabel, a.credit]));
  const csv = rows.map((r) => r.map(F.csvField).join(',')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const link = h('a', { href: url, download: `doge-${a.id}-${main.view}-${F.isoDay(now())}.csv` }); document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ---------- other views ---------- */
const tabs = [...document.querySelectorAll('#mn-tabs [role=tab]')];
function selectTab(id, focus = false) {
  prefs.view = id; savePrefs();
  for (const t of tabs) { const on = t.dataset.view === id; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; $(t.getAttribute('aria-controls')).hidden = !on; if (on && focus) t.focus(); }
  renderView();
}
$('mn-tabs').addEventListener('click', (e) => { const t = e.target.closest('[role=tab]'); if (t) selectTab(t.dataset.view); });
$('mn-tabs').addEventListener('keydown', (e) => {
  const i = tabs.findIndex((t) => t.dataset.view === prefs.view); let j = null;
  if (e.key === 'ArrowRight') j = (i + 1) % tabs.length; else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length; else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = tabs.length - 1;
  if (j != null) { e.preventDefault(); selectTab(tabs[j].dataset.view, true); }
});
let viewsDone = {};
function viewsDirty() { viewsDone = {}; if (isViewVisible()) renderView(); }
function isViewVisible() { const s = document.querySelector('.mn-views'); return s && !s.hidden; }
function renderView() {
  if (!isViewVisible()) return;
  const v = prefs.view;
  if (v === 'events') { renderEventList(); return; }
  if (viewsDone[v]) return;
  if (v === 'returns') renderReturns(); else if (v === 'cycles') renderCycles(); else if (v === 'vsbtc') renderVsBtc(); else if (v === 'patterns') renderPatterns();
}
const needDaily = (el, what) => { el.textContent = `${what} needs the daily candles of ${prefs.pair}; they have not loaded (Binance, Coinbase or CoinGecko must answer).`; };
let calYear = null;
function renderReturns() {
  const src = $('rt-src');
  if (!daily || daily.pair !== prefs.pair) { needDaily(src, 'This view'); return; }
  viewsDone.returns = true;
  const rets = St.dailyReturns(daily.candles), years = [...new Set(rets.map((d) => new Date(d.t).getUTCFullYear()))];
  if (!years.includes(calYear)) calYear = years[years.length - 1];
  const yb = $('rt-years'); yb.textContent = '';
  for (const y of years) { const b = h('button', { type: 'button', 'aria-pressed': String(y === calYear) }, String(y)); b.addEventListener('click', () => { calYear = y; viewsDone.returns = false; renderReturns(); }); yb.append(b); }
  const cv = $('rt-cal'), cal = drawCalendar(cv, rets, calYear);
  const up = cal.list.filter((d) => d.r > 0).length, best = cal.list.reduce((m, d) => (!m || d.r > m.r ? d : m), null), worst = cal.list.reduce((m, d) => (!m || d.r < m.r ? d : m), null);
  cv.setAttribute('aria-label', `Daily changes in ${calYear}: ${up} up days and ${cal.list.length - up} down or flat days.${best ? ` Best ${F.pct(best.r, 1)} on ${F.dateUTC(best.t)}, worst ${F.pct(worst.r, 1)} on ${F.dateUTC(worst.t)}.` : ''} The month table next to it has the same data as text.`);
  cv.onpointermove = cv.onpointerdown = (e) => {
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    const hit = cal.hits.find((x) => px >= x.x - 1 && px <= x.x + x.w + 1 && py >= x.y - 1 && py <= x.y + x.w + 1);
    if (hit) $('rt-read').textContent = `${F.dateUTC(hit.d.t)}: ${F.pct(hit.d.r, 2)}`;
  };
  $('rt-read').textContent = best ? `${calYear}: ${up} up days of ${cal.list.length}. Best ${F.pct(best.r, 1)} (${F.dateUTC(best.t)}), worst ${F.pct(worst.r, 1)} (${F.dateUTC(worst.t)}).` : '';
  const t = $('rt-table'); t.textContent = ''; t.append(monthTable(St.monthlyReturns(daily.candles)));
  src.textContent = `${daily.pairLabel}, daily closes (UTC days), ${daily.adapter.credit}.`;
}
function renderCycles() {
  const src = $('cy-src');
  if (!daily || daily.pair !== prefs.pair) { needDaily(src, 'This view'); return; }
  viewsDone.cycles = true;
  const D = daily.candles, cy = St.cycles(D, now()), q = quoteOf(daily.pair);
  $('cy-sum').textContent = `Highest close ${fmtP(cy.peakClose, q)} on ${F.dateUTC(cy.peakT)}, ${F.int(cy.daysSincePeak)} days ago. Now ${F.pct(cy.now, 1)} below it. Deepest point since: ${F.pct(cy.worst, 1)} on ${F.dateUTC(cy.worstT)}.`;
  const ts = D.map((k) => k.t);
  const ddS = () => [{ name: 'Below the high', t: ts, v: cy.dd, color: COLORS.dd, fill: 'rgba(229,72,77,.15)', fillTo: 0 }];
  let g1 = lineChart($('cy-dd'), ddS(), { fmt: (v) => Math.round(v * 100) + '%', max: 0, marker: { t: cy.peakT, v: 0, label: 'highest close' } });
  attachReadout($('cy-dd'), $('cy-dd-read'), () => g1, ddS, (v) => F.pct(v, 1));
  const vol = rollingVolatility(D, 30, 365);
  const vS = () => [{ name: '30-day volatility', t: ts, v: vol, color: COLORS.atr }];
  const lastVol = vol[vol.length - 1];
  const vols = vol.filter((x) => x != null);
  $('cy-vol-sum').textContent = lastVol != null ? `Now ${(lastVol * 100).toFixed(0)}% in yearly terms; the median since ${F.monthYear(D[0].t)} is ${(St.median(vols) * 100).toFixed(0)}%.` : '';
  let g2 = lineChart($('cy-vol'), vS(), { fmt: (v) => Math.round(v * 100) + '%', min: 0 });
  attachReadout($('cy-vol'), $('cy-vol-read'), () => g2, vS, (v) => (v * 100).toFixed(0) + '%');
  const box = $('cy-tables'); box.textContent = '';
  box.append(h('h3', null, 'Largest rises within 90 days'), movesTable(St.bigMoves(D, { dir: 'up' }), 'Largest rises: from a daily close to the highest close in the next 90 days, not overlapping', (p) => fmtP(p, q)));
  box.append(h('h3', null, 'Largest falls within 90 days'), movesTable(St.bigMoves(D, { dir: 'down' }), 'Largest falls: from a daily close to the lowest close in the next 90 days, not overlapping', (p) => fmtP(p, q)));
  src.textContent = `${daily.pairLabel}, daily closes, ${daily.adapter.credit}. What happened; it says nothing about what comes next.`;
  addEventListener('resize', () => { if (prefs.view === 'cycles') { g1 = lineChart($('cy-dd'), ddS(), { fmt: (v) => Math.round(v * 100) + '%', max: 0 }); g2 = lineChart($('cy-vol'), vS(), { fmt: (v) => Math.round(v * 100) + '%', min: 0 }); } }, { once: true });
}
async function renderVsBtc() {
  const src = $('vb-src'); src.textContent = 'Loading DOGE/BTC and BTC/USDT…';
  const [ratio, doge, btc] = await Promise.all([market.view('1d', { pair: 'DOGE/BTC' }), market.view('1d', { pair: 'DOGE/USDT' }), market.other('BTC', '1d', 'binance')]);
  if (ratio.ok) {
    viewsDone.vsbtc = true;
    const R = ratio.candles, ts = R.map((k) => k.t);
    const s = () => [{ name: 'DOGE/BTC', t: ts, v: R.map((k) => k.c * 1e8), color: COLORS.BTC }];
    const g = lineChart($('vb-ratio'), s(), { log: true, fmt: (v) => (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + ' sat' });
    attachReadout($('vb-ratio'), $('vb-ratio-read'), () => g, s, (v) => v.toFixed(1) + ' sat');
    const last = R[R.length - 1], yr = R[Math.max(0, R.length - 366)];
    $('vb-sum').textContent = `1 DOGE = ${(last.c * 1e8).toFixed(1)} satoshis now (${F.pct(last.c / yr.c - 1, 1)} over a year). A rising line means DOGE did better than bitcoin.`;
  } else $('vb-sum').textContent = 'DOGE/BTC needs Binance, Coinbase or CoinGecko; none answered.';
  if (doge.ok && btc.ok) {
    const al = alignByTime(doge.candles, btc.candles);
    const ra = logReturns(al.map((x) => x.a.c)), rb = logReturns(al.map((x) => x.b.c));
    const corr = rollingCorrelation(ra, rb, 90), ts = al.map((x) => x.t);
    const s = () => [{ name: '90-day correlation', t: ts, v: corr, color: COLORS.ma50 }];
    const g = lineChart($('vb-corr'), s(), { min: -1, max: 1, fmt: (v) => v.toFixed(1), refLines: [{ v: 0 }] });
    attachReadout($('vb-corr'), $('vb-corr-read'), () => g, s, (v) => v.toFixed(2));
    const c = corr[corr.length - 1];
    $('vb-corr-sum').textContent = c == null ? '' : `${c.toFixed(2)} now: ${c > 0.7 ? 'they have mostly moved together' : c > 0.4 ? 'they have often moved together' : c > 0.1 ? 'only a loose link' : 'little or no link'} over the last 90 days.`;
  } else $('vb-corr-sum').textContent = 'The correlation needs daily DOGE/USDT and BTC/USDT from Binance; they did not answer.';
  src.textContent = `${ratio.ok ? ratio.adapter.credit + ', ' + ratio.pairLabel : ''}${btc.ok ? '; BTC/USDT from Binance Vision' : ''}. Daily closes, UTC.`;
}
/* On-chain */
let clockTimer = 0;
async function loadChain(force = false) {
  const open = netOnScreen && !document.hidden;
  const r = await market.chain({ force, every: open ? CHAIN_EVERY.open : CHAIN_EVERY.closed });
  if (!r.ok) { $('ch-src').textContent = 'Network numbers need Blockchair; it has not answered from this browser yet.'; return; }
  chainInfo = r.data; chainAt = r.at; chainStale = !!r.stale;
  showInfo(); showTop(); renderChain(); updateShareLink();
}
let chainStale = false;
function renderChain() {
  if (!chainInfo) { $('ch-src').textContent = 'Waiting for Blockchair…'; return; }
  const d = chainInfo;
  const set = (id, ...v) => { const e = $(id); e.textContent = ''; e.append(...v); };
  set('ch-height', F.int(d.height));
  set('ch-blocks', d.blocks24h != null ? `${F.int(d.blocks24h)} (aim 1,440)` : '–');
  set('ch-tx', F.int(d.tx24h));
  set('ch-fees', d.avgFee != null && d.tx24h ? `≈ ${F.int(d.avgFee * d.tx24h)} DOGE` : '–', d.medianFee != null ? h('small', null, `median ${d.medianFee.toFixed(3)} DOGE a transaction`) : '');
  set('ch-mempool', d.mempool != null ? `${F.int(d.mempool)} transactions` : '–', d.mempoolBytes != null ? h('small', null, `${F.big(d.mempoolBytes, 1)} bytes`) : '');
  set('ch-hash', F.hashrate(d.hashrate));
  set('ch-diff', F.big(d.difficulty));
  set('ch-supply', `≈ ${(d.supply / 1e9).toFixed(3)} billion DOGE`);
  const inf = St.inflation(d.supply);
  set('ch-new', `${(St.NEW_PER_YEAR / 1e9).toFixed(3)} billion`, h('small', null, `${(inf.now * 100).toFixed(2)}% of all coins`));
  if (d.largest) set('ch-largest', `≈ $${F.big(d.largest.usd)}`, h('small', null, h('a', { href: `https://blockchair.com/dogecoin/transaction/${d.largest.hash}`, rel: 'noopener' }, 'view on Blockchair')));
  $('ch-inflation').textContent = `About ${(St.NEW_PER_YEAR / 1e9).toFixed(3)} billion new DOGE a year (10,000 a block), a fixed amount, so a falling share of all coins: ${(inf.now * 100).toFixed(2)}% now, ${(inf.nextYear * 100).toFixed(2)}% a year from now.`;
  $('ch-budget').textContent = `Requests: Blockchair allows 1,440 free request points a day. Network numbers cost 1 point: every 2 minutes while this section is on screen (at most 720 a day), every 10 minutes otherwise (144 a day). The 30-day trends cost 33 points, once a day. Worst case 753 a day. This visit has used ${market.chainPoints || 0} point${market.chainPoints === 1 ? '' : 's'} so far.`;
  const src = $('ch-src'); src.textContent = '';
  src.append(h('a', { href: 'https://blockchair.com/dogecoin', rel: 'noopener' }, 'Blockchair'), `${chainStale ? ', saved copy' : ''}. Updated ${F.localTime(chainAt)}. Coins in existence: estimate from the block height.`);
  tickClock();
  clearInterval(clockTimer); clockTimer = setInterval(() => { if (!netOnScreen || document.hidden) return; tickClock(); if (now() - chainAt > CHAIN_EVERY.open) loadChain(); }, 1000);
}
function tickClock() {
  if (!chainInfo || !chainInfo.blockTime) return;
  const c = St.blockClock(chainInfo.blockTime, now()), s = Math.round(c.elapsed / 1000);
  $('ch-elapsed').textContent = s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const ring = $('ch-ring'), L = 2 * Math.PI * 52; ring.style.strokeDasharray = `${(c.fraction * L).toFixed(1)} ${L.toFixed(1)}`; ring.classList.toggle('over', c.over);
  $('ch-clock-words').textContent = `Block ${F.int(chainInfo.height)} was ${s < 60 ? s + ' seconds' : Math.floor(s / 60) + ' min ' + (s % 60) + ' s'} ago: ${c.words}. Dogecoin aims for one block a minute; blocks are found at random, so gaps of a few minutes are normal.`;
}
/* Converter and what if */
function rates() {
  const usd = ticker['DOGE/USDT'] || ticker['DOGE/USD'], eur = ticker['DOGE/EUR'], btc = ticker['DOGE/BTC'];
  return { DOGE: 1, USD: usd ? (lastPrice['DOGE/USDT'] ?? usd.price) : null, EUR: eur ? (lastPrice['DOGE/EUR'] ?? eur.price) : null, BTC: btc ? (lastPrice['DOGE/BTC'] ?? btc.price) : null, src: { USD: usd && usd.pairLabel, EUR: eur && eur.pairLabel, BTC: btc && btc.pairLabel } };
}
function renderConvert() {
  const R = rates(), amt = parseFloat(String($('cv-amount').value).replace(/,/g, '')), from = $('cv-from').value;
  const out = $('cv-out'); out.textContent = '';
  for (const to of ['DOGE', 'USD', 'EUR', 'BTC']) {
    if (to === from) continue;
    const v = St.convert(amt, from, to, R);
    out.append(h('li', null, h('span', null, to), h('strong', null, v == null ? (R[to] == null || R[from] == null ? `needs the DOGE/${to === 'DOGE' ? from : to} price` : '–') : to === 'BTC' ? v.toFixed(8) : to === 'DOGE' ? F.int(v) + (v < 100 ? v.toFixed(2).slice(-3) : '') : (to === 'EUR' ? '€' : '$') + (v >= 1 ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : F.price(v)))));
  }
  $('cv-rates').textContent = `1 DOGE = ${R.USD ? '$' + F.price(R.USD) + ` (${R.src.USD})` : '–'}, ${R.EUR ? '€' + F.price(R.EUR) : '–'}, ${R.BTC ? (R.BTC * 1e8).toFixed(2) + ' sat' : '–'}. USDT counted as a dollar.`;
}
$('cv-form').addEventListener('input', renderConvert);
$('cv-form').addEventListener('submit', (e) => e.preventDefault());
function renderWhatIf() {
  const out = $('wi-out'); out.textContent = '';
  if (!daily || daily.pair !== prefs.pair) { out.append(h('p', null, `Needs the daily candles of ${prefs.pair}.`)); return; }
  const D = daily.candles, q = quoteOf(daily.pair); $('wi-cur').textContent = isBTC(q) ? 'BTC' : sym(q);
  const dateEl = $('wi-date'); dateEl.min = F.isoDay(D[0].t); dateEl.max = F.isoDay(D[D.length - 1].t);
  if (!dateEl.value) dateEl.value = F.isoDay(D[Math.max(0, D.length - 366)].t);
  const pres = $('wi-presets');
  if (!pres.childElementCount || pres.dataset.pair !== daily.pair) {
    pres.textContent = ''; pres.dataset.pair = daily.pair;
    let lo = 0, hi = 0; D.forEach((k, i) => { if (k.c < D[lo].c) lo = i; if (k.c > D[hi].c) hi = i; });
    const pick = [['First day of the chart', 0], ['One year ago', Math.max(0, D.length - 366)], ['The highest close', hi], ['The lowest close', lo], ['30 days ago', Math.max(0, D.length - 31)]];
    for (const [label, i] of pick) { const b = h('button', { type: 'button', class: 'mn-chip' }, `${label} (${F.dateUTC(D[i].t)})`); b.addEventListener('click', () => { dateEl.value = F.isoDay(D[i].t); renderWhatIf(); }); pres.append(b); }
  }
  const amount = parseFloat(String($('wi-amount').value).replace(/,/g, ''));
  const price = lastPrice[daily.pair] ?? D[D.length - 1].c;
  const r = St.whatIf(D, Date.parse(dateEl.value + 'T00:00:00Z'), amount, price);
  if (!r.ok) { $('wi-doge').hidden = true; out.append(h('p', null, r.reason === 'before' ? `The chart's data starts on ${F.dateUTC(r.first)}.` : r.reason === 'input' ? 'Type an amount above 0.' : 'No candle for that day.')); return; }
  dogeReacts(r.pct);
  const mny = (v) => (isBTC(q) ? v.toFixed(6) + ' BTC' : sym(q) + v.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 }));
  out.append(h('p', { class: 'mn-wi-big' }, mny(r.value), ' ', h('span', { class: r.pct >= 0 ? 'mn-up' : 'mn-down' }, `(${F.pct(r.pct, 1)})`)),
    h('p', { class: 'mn-wi-math' }, `${mny(r.amount)} ÷ ${fmtP(r.buyPrice, q)} (close on ${F.dateUTC(r.t)}) = ${F.int(r.coins)} DOGE. ${F.int(r.coins)} × ${fmtP(r.price, q)} (now) = ${mny(r.value)}.`));
}
$('wi-form').addEventListener('input', renderWhatIf);
$('wi-form').addEventListener('submit', (e) => e.preventDefault());

/* ---------- events ---------- */
async function loadEvents() {
  try {
    const res = await fetch('events.json?v=202612021730', { credentials: 'omit' });
    const j = await res.json();
    events = (j.events || []).filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date) && typeof e.title === 'string')
      .map((e) => ({ ...e, t: Date.parse(e.date + 'T00:00:00Z'), sources: Array.isArray(e.sources) ? e.sources : [] }))
      .sort((a, b) => a.t - b.t);
    buildCats(j.categories || {});
    chart.setEvents(events);
    renderEventList();
  } catch { /* the list stays empty; the chart works without pins */ }
}
function buildCats(names) {
  const box = document.querySelector('.mn-cats');
  for (const [key, label] of Object.entries(names)) {
    if (!CATEGORY_MARK[key]) continue;
    const c = h('input', { type: 'checkbox', value: key }); c.checked = !prefs.cats || prefs.cats.includes(key);
    const d = h('span', { class: 'mn-dot', 'aria-hidden': 'true' }, CATEGORY_MARK[key]); d.style.background = CATEGORY_COLOR[key];
    box.append(h('label', { class: 'mn-cat' }, c, d, label));
  }
  box.addEventListener('change', () => {
    const on = [...box.querySelectorAll('input:checked')].map((i) => i.value);
    prefs.cats = on.length === box.querySelectorAll('input').length ? null : on; savePrefs(); applyPrefs(); renderEventList();
  });
}
function renderEventList() {
  const list = $('mn-evlist'); if (!events.length) return;
  const start = daily && daily.candles.length ? daily.candles[0].t : null;
  list.textContent = '';
  for (const e of events) {
    const li = h('li', { class: 'mn-ev' });
    if (prefs.cats && !prefs.cats.includes(e.category)) li.hidden = true;
    const d = h('span', { class: 'mn-dot', 'aria-hidden': 'true' }, CATEGORY_MARK[e.category] || ''); d.style.background = CATEGORY_COLOR[e.category] || '#999';
    const go = h('button', { type: 'button', class: 'mn-evgo' }, 'Show on the chart');
    go.addEventListener('click', () => goToEvent(e, go));
    const srcs = h('ul', { class: 'mn-evsrc', 'aria-label': 'Sources' });
    for (const s of e.sources.slice(0, 3)) { if (typeof s.url !== 'string' || !/^https:\/\//.test(s.url)) continue; srcs.append(h('li', null, h('a', { href: s.url, rel: 'noopener', target: '_blank' }, `${s.publisher || 'Source'}`, h('span', { class: 'mn-vh' }, ' (opens in a new tab)')))); }
    li.append(h('div', { class: 'mn-evdate' }, d, h('time', { datetime: e.date }, F.dateUTC(e.t)), start && e.t < start ? h('em', null, 'before the chart') : null),
      h('div', { class: 'mn-evbody' }, h('h3', null, e.title), h('p', null, e.text || ''), h('p', { class: 'mn-evpx' }, priceOn(e)), srcs, start && e.t >= start ? go : null));
    list.append(li);
  }
}
function eventIndex(e) {
  const C = chart.raw; if (!main || !C.length) return -1;
  if (e.t < C[0].t || e.t > C[C.length - 1].t + (chart.step || 0)) return -1;
  let i = indexAt(C, e.t); if (C[i].t > e.t && i > 0) i--; return i;
}
function eventAtIndex(i) { return events.find((e) => (!prefs.cats || prefs.cats.includes(e.category)) && eventIndex(e) === i) || null; }
async function goToEvent(e, from) {
  if (main && eventIndex(e) < 0 && !['1d', 'all', '1w'].includes(prefs.tf)) { prefs.tf = '1d'; savePrefs(); applyPrefs(); await load({ fit: true }); }
  const i = eventIndex(e);
  if (i >= 0) { chart.centerOn(i); chart.setCursor(i); }
  $('mn-app').scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' });
  requestAnimationFrame(() => openEvent(e, i >= 0 ? { x: chart.x(i), y: 40 } : null, true, from));
}
function stepEvent(dir) {
  const vis = events.filter((e) => (!prefs.cats || prefs.cats.includes(e.category)) && eventIndex(e) >= 0);
  if (!vis.length) return;
  const cur = chart.cursor >= 0 ? chart.cursor : (dir > 0 ? -1 : Infinity);
  const next = dir > 0 ? vis.find((e) => eventIndex(e) > cur) : [...vis].reverse().find((e) => eventIndex(e) < cur);
  if (!next) return;
  const i = eventIndex(next); chart.setCursor(i, true); chart.centerOn(i); announce(i);
  chart.selectedEvent = next.id; chart.invalidate();
}
let evReturn = null;
function openEvent(e, at, focus = false, from = null) {
  const pop = $('mn-evpop');
  evReturn = from || document.activeElement;
  chart.selectedEvent = e.id; chart.invalidate();
  const cat = { chain: 'Network', software: 'Software', markets: 'Markets', culture: 'Culture', statements: 'Statements' }[e.category] || '';
  $('mn-evpop-meta').textContent = `${F.dateUTC(e.t)} · ${cat}`;
  $('mn-evpop-h').textContent = e.title; $('mn-evpop-t').textContent = e.text || ''; $('mn-evpop-px').textContent = priceOn(e);
  const ul = $('mn-evpop-src'); ul.textContent = '';
  for (const s of e.sources.slice(0, 4)) {
    if (typeof s.url !== 'string' || !/^https:\/\//.test(s.url)) continue;
    ul.append(h('li', null, h('a', { href: s.url, rel: 'noopener', target: '_blank' }, `${s.publisher || 'Source'}: ${s.title || s.url}`, h('span', { class: 'mn-vh' }, ' (opens in a new tab)'))));
  }
  pop.hidden = false;
  const wrap = pop.parentElement.getBoundingClientRect(), pw = pop.offsetWidth;
  const x = at ? Math.min(Math.max(8, at.x - pw / 2), wrap.width - pw - 8) : 12;
  pop.style.left = x + 'px'; pop.style.top = (at ? Math.max(8, Math.min(at.y + 18, wrap.height - pop.offsetHeight - 8)) : 12) + 'px';
  if (focus) $('mn-evpop-x').focus({ preventScroll: true });
}
function priceOn(e) {
  const src = daily && daily.candles.length ? daily : null;
  if (!src) return '';
  const C = src.candles;
  if (e.t < C[0].t) return `Before the chart's data, which starts on ${F.dateUTC(C[0].t)}.`;
  const k = C[indexAt(C, e.t)];
  if (Math.abs(k.t - e.t) > DAY) return '';
  return `Close that day: ${fmtP(k.c, quoteOf(src.pair))} ${isBTC(quoteOf(src.pair)) ? '' : quoteOf(src.pair)} (${src.adapter.name}, ${src.pairLabel}, UTC day).`;
}
function closeEvent(restore) {
  const pop = $('mn-evpop'); if (pop.hidden) return; pop.hidden = true; chart.selectedEvent = null; chart.invalidate();
  if (restore && evReturn && evReturn.focus) evReturn.focus({ preventScroll: true });
}
$('mn-evpop-x').addEventListener('click', () => closeEvent(true));

/* ---------- past ranges: "What could happen? (who can know)" ---------- */
const RANGE_H = 30;
const UNIT = { '1m': ['minute', 'minutes'], '5m': ['5-minute candle', '5-minute candles'], '15m': ['15-minute candle', '15-minute candles'], '1h': ['hour', 'hours'], '4h': ['4-hour candle', '4-hour candles'], '1d': ['day', 'days'], all: ['day', 'days'], '1w': ['week', 'weeks'] };
$('mn-rangesbtn').addEventListener('click', () => setRanges(!rangesOn));
$('rg-close').addEventListener('click', () => { setRanges(false); $('mn-rangesbtn').focus(); });
$('rg-similar').addEventListener('change', (e) => { prefs.rangesSimilar = e.target.checked; savePrefs(); computeRanges(false); });
function setRanges(on) {
  rangesOn = !!on && !!main;
  $('mn-rangesbtn').setAttribute('aria-pressed', String(rangesOn));
  $('mn-rangesbox').hidden = !rangesOn;
  if (!rangesOn) { rangesRes = null; chart.fan = null; chart.showFuture(0); if (main) chart.fit(FIT[prefs.tf]); scheduleStudy(0); $('mn-live').textContent = 'Past ranges off.'; return; }
  computeRanges(true);
  $('mn-live').textContent = `Past ranges on. ${RANGES_LABEL} ${$('rg-words').textContent}`;
}
function computeRanges(refit) {
  if (!rangesOn || !main) return;
  const C = replay ? main.candles.slice(0, replay.end + 1) : main.candles;
  rangesRes = pastRanges(C, { horizon: RANGE_H, similar: prefs.rangesSimilar });
  const [u1, uN] = UNIT[main.view] || ['candle', 'candles'];
  $('rg-similar').checked = !!prefs.rangesSimilar;
  $('rg-words').textContent = rangeWords(rangesRes, u1, uN);
  $('rg-similar-words').textContent = similarWords(rangesRes);
  $('rg-note').textContent = `${RANGES_NOTE} From ${F.int(C.length)} ${TF_NAME[main.view]} candles of ${main.r.pairLabel} (${main.r.adapter.name}), before fees.`;
  const tb = $('rg-table'); tb.textContent = '';
  if (rangesRes) for (const hh of [1, 7, 14, 30]) {
    const r = rangesRes.horizons[hh - 1]; if (!r) continue;
    const pc = (v) => h('span', { class: v >= 0 ? 'mn-up' : 'mn-down' }, F.pct(v, 1));
    tb.append(h('tr', null, h('th', { scope: 'row' }, `${hh} ${hh === 1 ? u1 : uN}`), h('td', null, pc(r.p25), ' to ', pc(r.p75)), h('td', null, pc(r.p5), ' to ', pc(r.p95)), h('td', null, pc(r.p50)), h('td', null, F.int(r.n))));
  }
  chart.fan = rangesRes ? { res: rangesRes } : null;
  if (refit) chart.showFuture(RANGE_H); else chart.invalidate();
  scheduleStudy(0);
}

/* ---------- other time frames at a glance ---------- */
let mtfData = {};
const MTF = [['1h', '1h'], ['4h', '4h'], ['1d', '1D'], ['1w', '1W']];
async function loadMtf() {
  const pair = prefs.pair;
  if (mtfData.pair === pair && now() - mtfData.at < 5 * 60000) { renderMtf(); return; }
  if (loadMtf.busy) return; loadMtf.busy = true;
  const out = { pair, at: now(), frames: {} };
  try {
    for (const [tf] of MTF) {
      const C = main && main.view === tf && main.pair === pair ? main.candles : null;
      const r = C ? { ok: true, candles: C } : await market.view(tf, { pair, prefer: main ? main.r.source : null });
      if (pair !== prefs.pair) return;
      out.frames[tf] = r.ok ? frameSummary(r.candles) : null;
    }
    mtfData = out;
  } finally { loadMtf.busy = false; }
  renderMtf();
}
function renderMtf() {
  const box = $('mn-mtf'); box.textContent = '';
  box.append(h('span', { class: 'mn-mtf-h' }, 'At a glance'));
  for (const [tf, label] of MTF) {
    const f = mtfData.pair === prefs.pair ? mtfData.frames && mtfData.frames[tf] : null;
    const b = h('button', { type: 'button', class: 'mn-mtf-b ' + (f && f.direction ? 'd-' + f.direction : ''), 'data-tf': tf, 'aria-pressed': String(prefs.tf === tf) },
      h('b', null, label), h('span', { class: 'mn-mtf-dot', 'aria-hidden': 'true' }), h('span', null, f ? f.short : '…'), f && f.rsi != null ? h('small', null, ` RSI ${Math.round(f.rsi)}`) : null);
    b.setAttribute('aria-label', f ? `${label}: ${f.dir}, ${f.count} of ${f.made} checks up${f.rsi != null ? `, RSI ${Math.round(f.rsi)} (${f.mom})` : ''}. Show this time frame.` : `${label}: loading. Show this time frame.`);
    b.addEventListener('click', () => { if (prefs.tf !== tf) { prefs.tf = tf; savePrefs(); applyPrefs(); closeEvent(); stopReplay(); load({ fit: true }); } });
    box.append(b);
  }
}

/* ---------- today so far, key levels, since your last visit ---------- */
function curPrice() { const t = ticker[prefs.pair]; return lastPrice[prefs.pair] ?? (t && t.price) ?? (main && main.candles.length ? main.candles[main.candles.length - 1].c : null); }
function renderToday() {
  const grid = $('td-grid'); grid.textContent = '';
  const d = daily && daily.pair === prefs.pair ? todaySoFar(daily.candles, now()) : null;
  if (!d) { $('td-words').textContent = daily ? 'Today\'s daily candle has not started yet.' : 'Needs the daily candles.'; $('td-dot').hidden = true; return; }
  const q = quoteOf(prefs.pair), row = (k, ...v) => grid.append(h('div', null, h('dt', null, k), h('dd', null, ...v)));
  row('Open', fmtP(d.open, q)); row('High', fmtP(d.high, q)); row('Low', fmtP(d.low, q));
  row('Now', fmtP(d.last, q), ' ', h('span', { class: d.change >= 0 ? 'mn-up' : 'mn-down' }, F.pct(d.change, 1)));
  row('Volume', `${F.big(d.volume)} DOGE`, d.volVsUsual != null ? h('small', null, `${d.volVsUsual.toFixed(1)}× usual for this time of day`) : '');
  $('td-dot').hidden = false; $('td-dot').style.left = (d.pos * 100).toFixed(1) + '%';
  $('td-words').textContent = todayWords(d) + ` The dot shows where the price sits between today's low and high.`;
}
function renderLevels() {
  const ul = $('kl-list'); ul.textContent = '';
  const price = curPrice();
  if (!daily || daily.pair !== prefs.pair || !(price > 0)) { ul.append(h('li', { class: 'mn-empty' }, 'Needs the daily candles.')); return; }
  const q = quoteOf(prefs.pair); let nowShown = false;
  for (const lv of keyLevels(daily.candles, price)) {
    if (!nowShown && lv.price < price) { ul.append(h('li', { class: 'mn-lv-now' }, h('span', null, 'Price now'), h('span', { class: 'p' }, fmtP(price, q)), h('span', null, ''))); nowShown = true; }
    ul.append(h('li', null, h('span', null, lv.name, lv.t ? h('small', null, F.dateUTC(lv.t)) : null), h('span', { class: 'p' }, fmtP(lv.price, q)), h('span', { class: 'd ' + (lv.dist >= 0 ? 'mn-up' : 'mn-down') }, F.pct(lv.dist, 1))));
  }
  if (!nowShown) ul.append(h('li', { class: 'mn-lv-now' }, h('span', null, 'Price now'), h('span', { class: 'p' }, fmtP(price, q)), h('span', null, '')));
}
let sinceShown = false;
function renderSince() {
  const price = curPrice(); if (!(price > 0) || sinceShown || !ticker[prefs.pair]) return;
  sinceShown = true;
  const r = sinceLastVisit(dev.get('visit'), { t: now(), price, pair: prefs.pair });
  dev.set('visit', r.next);
  const el = $('mn-since');
  if (r.show) { el.hidden = false; el.textContent = `Since your last visit (${agoWords(r.age)}): ${fmtP(r.from)} then, ${fmtP(price)} now, ${F.pct(r.change, 1)}.`; }
}
addEventListener('pagehide', () => { const price = curPrice(); if (price > 0) dev.set('visit', sinceLastVisit(dev.get('visit'), { t: now(), price, pair: prefs.pair }).next); });

/* ---------- BTC and ETH sparklines in the watchlist ---------- */
let sparks = {};
async function loadSparks() {
  for (const [asset, sym] of [['BTC', 'BTCUSDT'], ['ETH', 'ETHUSDT']]) {
    try { const r = await market.other(asset, '1d', 'binance'); if (r.ok) sparks[sym] = r.candles.slice(-30).map((k) => k.c); } catch { /* no line, just the numbers */ }
  }
  renderWatch();
}
function spark(sym) {
  const pts = sparks[sym] ? sparkPoints(sparks[sym], 56, 18) : ''; if (!pts) return null;
  const up = sparks[sym][sparks[sym].length - 1] >= sparks[sym][0];
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), pl = document.createElementNS(NS, 'polyline');
  svg.setAttribute('viewBox', '0 0 56 18'); svg.setAttribute('class', 'mn-spark'); svg.setAttribute('aria-hidden', 'true');
  pl.setAttribute('points', pts); pl.setAttribute('class', up ? 'up' : 'dn'); svg.append(pl); return svg;
}

/* ---------- the what-if Doge ---------- */
const WI_DOGE = [
  [1, 'dog-cheer.webp', 'such timing. very lucky. much wow.'],
  [0.05, 'dog-cheer.webp', 'such timing. very lucky.'],
  [-0.05, 'dog-point.webp', 'much flat. very sideways.'],
  [-0.5, 'doge.webp', 'much ouch. hindsight is very 20/20.'],
  [-Infinity, 'doge.webp', 'very ouch. such hindsight. wow.'],
];
function dogeReacts(pct) {
  const [, img, line] = WI_DOGE.find(([min]) => pct >= min);
  const el = $('wi-doge-img'), src = `../images/${img}?v=202612021730`;
  if (!el.src.endsWith(src.slice(2))) el.src = src;
  $('wi-say').textContent = line; $('wi-doge').hidden = false;
}

/* ---------- phones: the converter and what-if right after the chart ---------- */
const narrow = matchMedia('(max-width: 719.98px)');
function placeTools() {
  const tools = $('mn-tools');
  if (narrow.matches) { if (tools.previousElementSibling !== $('mn-helper')) $('mn-helper').after(tools); }
  else if (tools.parentElement !== document.querySelector('.mn-left')) document.querySelector('.mn-left').append(tools);
}
narrow.addEventListener('change', placeTools);

/* ---------- words: "?" buttons and the glossary ---------- */
function addTermButtons(root) {
  for (const sp of root.querySelectorAll('span[data-term]')) {
    const id = sp.dataset.term, t = GLOSSARY[id]; if (!t) continue;
    const b = h('button', { type: 'button', class: 'mn-q', 'data-term': id, 'aria-label': `What is ${t[0].replace(/ \(.*\)$/, '')}?`, 'aria-haspopup': 'dialog' }, '?');
    sp.replaceWith(b);
  }
}
let glossFrom = null;
document.addEventListener('click', (e) => {
  const b = e.target.closest('button.mn-q');
  const pop = $('mn-gloss');
  if (b) { e.preventDefault(); openGloss(b); return; }
  if (!pop.hidden && !e.target.closest('#mn-gloss')) closeGloss(false);
});
function openGloss(b) {
  const t = GLOSSARY[b.dataset.term]; if (!t) return;
  const pop = $('mn-gloss'); glossFrom = b;
  $('mn-gloss-h').textContent = t[0]; $('mn-gloss-t').textContent = t[1];
  pop.hidden = false;
  const r = b.getBoundingClientRect(), w = pop.offsetWidth, hh = pop.offsetHeight;
  pop.style.left = Math.min(Math.max(8, r.left - w / 2), innerWidth - w - 8) + 'px';
  pop.style.top = (r.bottom + hh + 12 < innerHeight ? r.bottom + 8 : Math.max(8, r.top - hh - 8)) + 'px';
  $('mn-gloss-x').focus({ preventScroll: true });
}
function closeGloss(restore = true) { const pop = $('mn-gloss'); if (pop.hidden) return; pop.hidden = true; if (restore && glossFrom) glossFrom.focus({ preventScroll: true }); }
$('mn-gloss-x').addEventListener('click', () => closeGloss(true));
$('mn-gloss-all').addEventListener('click', () => closeGloss(false));
addEventListener('scroll', () => closeGloss(false), { passive: true });
function buildGlossary() {
  const dl = $('mn-glosslist'); dl.textContent = '';
  for (const [id, [name, text]] of Object.entries(GLOSSARY)) dl.append(h('div', { id: 'w-' + id }, h('dt', null, name), h('dd', null, text)));
  addTermButtons(document);
}

/* ---------- the network section ---------- */
let netOnScreen = false;
function watchNetwork() {
  const sec = $('network');
  const seen = () => { renderChain(); loadChain(); loadChainHistory(); };
  if (!('IntersectionObserver' in window)) { netOnScreen = true; return; }
  new IntersectionObserver((list) => { const was = netOnScreen; netOnScreen = list.some((x) => x.isIntersecting); if (netOnScreen && !was) seen(); }, { rootMargin: '200px 0px' }).observe(sec);
}
let histRows = null;
async function loadChainHistory() {
  const r = await market.chainHistory();
  if (!r.ok) { $('ch-t-tx-sum').textContent = 'needs Blockchair'; return; }
  histRows = r.rows; renderTrends(); if (chainInfo) renderChain();
}
function renderTrends() {
  if (!histRows || !histRows.length) return;
  const ts = histRows.map((x) => x.t), lastOf = (a) => a[a.length - 1], med = (a) => St.median(a);
  const defs = [
    ['ch-t-tx', 'Transactions', histRows.map((x) => x.tx), COLORS.ma50, (v) => F.big(v, 0), (v) => F.int(v)],
    ['ch-t-fee', 'Fees (DOGE)', histRows.map((x) => x.fees), COLORS.ma20, (v) => F.big(v, 0), (v) => F.int(v) + ' DOGE'],
    ['ch-t-hash', 'Hashrate', histRows.map((x) => hashFromDifficulty(x.difficulty)), COLORS.ema, (v) => F.hashrate(v), (v) => F.hashrate(v)],
  ];
  for (const [id, name, v, color, axis, fmt] of defs) {
    const ser = () => [{ name, t: ts, v, color, fill: 'rgba(255,255,255,.04)' }];
    const g = lineChart($(id), ser(), { fmt: axis, dayTicks: true });
    attachReadout($(id), $(id + '-read'), () => g, ser, (x) => fmt(x));
    const ch = lastOf(v) / med(v) - 1;
    $(id + '-sum').textContent = `${fmt(lastOf(v))} on ${F.dayMonth(lastOf(ts))}, ${Math.abs(ch) < 0.1 ? 'about the 30-day middle' : ch > 0 ? `${Math.round(ch * 100)}% above the 30-day middle` : `${Math.round(-ch * 100)}% below the 30-day middle`}.`;
  }
}
addEventListener('resize', () => { if (histRows) renderTrends(); });

/* ---------- weekday and hour (Other views) ---------- */
async function renderPatterns() {
  const src = $('pt-src');
  if (!daily || daily.pair !== prefs.pair) { needDaily(src, 'This view'); return; }
  viewsDone.patterns = true;
  const wd = weekdayStats(daily.candles), tb = $('pt-wd'); tb.textContent = '';
  const mx = Math.max(...wd.map((x) => Math.abs(x.mean || 0)), 1e-9);
  for (const x of wd) {
    const bar = h('span', { class: 'mn-pbar ' + (x.mean >= 0 ? 'up' : 'dn'), 'aria-hidden': 'true' }); bar.style.width = (Math.abs(x.mean) / mx * 100).toFixed(1) + '%';
    tb.append(h('tr', null, h('th', { scope: 'row' }, WEEKDAYS[x.wd]), h('td', { class: 'mn-pcell' }, bar, h('span', { class: x.mean >= 0 ? 'mn-up' : 'mn-down' }, F.pct(x.mean, 2))), h('td', null, F.pct(x.median, 2)), h('td', null, Math.round(x.up * 100) + '%'), h('td', null, F.int(x.n))));
  }
  const best = wd.reduce((m, x) => (x.mean > m.mean ? x : m)), worst = wd.reduce((m, x) => (x.mean < m.mean ? x : m));
  $('pt-wd-sum').textContent = `Since ${F.monthYear(daily.candles[0].t)}, the average ${WEEKDAYS[best.wd]} closed ${F.pct(best.mean, 2)} and the average ${WEEKDAYS[worst.wd]} ${F.pct(worst.mean, 2)}. The middle values (medians) are much closer to zero: a few big days pull the averages.`;
  src.textContent = `${daily.pairLabel}, daily closes (UTC days), ${daily.adapter.credit}.`;
  const r = await market.view('1h', { pair: prefs.pair, prefer: daily.adapter.id });
  const box = $('pt-hr'); box.textContent = '';
  if (!r.ok) { $('pt-hr-sum').textContent = 'The hour view needs hourly candles; they did not load.'; return; }
  const hs = hourStats(r.candles), mz = Math.max(...hs.map((x) => x.size || 0), 1e-9);
  for (const x of hs) {
    const col = h('div', { class: 'mn-hcol', title: `${String(x.h).padStart(2, '0')}:00 UTC: average ${F.pct(x.mean, 2)}, average size ${F.pct(x.size, 2).replace('+', '')}, ${x.n} hours` });
    const bar = h('i', { class: x.mean >= 0 ? 'up' : 'dn' }); bar.style.height = ((x.size / mz) * 100).toFixed(1) + '%';
    col.append(bar, h('span', null, x.h % 3 === 0 ? String(x.h).padStart(2, '0') : ''));
    col.addEventListener('pointerenter', () => { $('pt-hr-read').textContent = col.title; });
    box.append(col);
  }
  const busy = hs.reduce((m, x) => (x.size > m.size ? x : m)), calm = hs.reduce((m, x) => (x.size < m.size ? x : m));
  $('pt-hr-sum').textContent = `Bar height: how big the average hourly move was (either way); colour: whether the average was up or down. Over the last ${F.int(r.candles.length)} hours, the liveliest hour was ${String(busy.h).padStart(2, '0')}:00 UTC (${F.pct(busy.size, 2).replace('+', '')}) and the calmest ${String(calm.h).padStart(2, '0')}:00 (${F.pct(calm.size, 2).replace('+', '')}). Only a few weeks of hours: small samples.`;
  src.textContent += ` Hours: ${r.pairLabel}, ${r.adapter.credit}.`;
}

/* ---------- keyboard shortcuts sheet and the tour ---------- */
const sheet = $('mn-keys-sheet');
function openKeys() { closeMenus(); if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', ''); }
$('mn-keysbtn').addEventListener('click', openKeys);
const tour = new Tour($('mn-tour'), { reduced: reduceMotion, onEnd: (skipped) => { $('mn-live').textContent = skipped ? 'Tour skipped. "Show the tour" is in the ··· menu.' : 'Tour done. Much learn.'; } });
$('mn-tourbtn').addEventListener('click', () => { closeMenus(); startTour('menu'); });
function startTour(how) { if (tour.open) return; markTourSeen(dev, how); requestAnimationFrame(() => tour.start()); }
function maybeTour() { if (shouldShowTour(dev) && !tour.open) startTour('first'); }

/* ---------- refresh, politely; pause when hidden ---------- */
let lastRefresh = now();
async function refresh() {
  if (document.visibilityState !== 'visible') return;
  lastRefresh = now();
  await load({ keepView: true });
  cells.forEach((c) => !c.el.hidden && loadCell(c));
  await loadTickers();
  loadChain();
}
setInterval(refresh, 60000);
setInterval(() => { if (document.visibilityState === 'visible' && binSym(prefs.pair) && (prefs.panels.book || prefs.panels.sizes)) loadBook(); }, 30000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { feed.pause(); return; }
  feed.resume();
  if (now() - lastRefresh > 60000) refresh();
});
addEventListener('resize', () => { if (book || bookDeep) drawDepth(bookDeep || book); if (prefs.view === 'returns') { viewsDone.returns = false; renderView(); } });

/* ---------- start ---------- */
applyPrefs(); applyPanels(); applyLayout(); renderAlerts(); updateDrawButtons(); updateShareLink(); renderWatch(); renderConvert(); placeTools(); buildGlossary(); watchNetwork();
selectTab(prefs.view);
try { history.replaceState(null, '', encodeHash(prefs)); } catch { /* sandboxed */ }
(async () => {
  await load({ fit: true });
  loadEvents(); startFeed();
  await loadTickers();
  loadBook(); loadTape(); loadChain(); loadSparks();
})();
setTimeout(maybeTour, 1500);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => chart.invalidate());
// for the capture and test scripts only: draw timings and the requests made (no data leaves the page)
window.__moon = { chart, market, feed, cells, get main() { return main; }, get current() { return main; }, get prefs() { return prefs; }, get book() { return book; }, get tape() { return tape; }, setMoon, get moonOn() { return moonOn; }, shareLines: () => shareLines(), get alerts() { return alerts; }, get drawings() { return drawings; }, setRanges, get rangesOn() { return rangesOn; }, get ranges() { return rangesRes; }, get tour() { return tour; } };
