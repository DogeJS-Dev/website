// Doge Moon Predictor: the page. Wires the chart, the data layer, the rails, the events and the jokes together.
// All text from data files and APIs goes into the page with textContent only.
import { Chart, CATEGORY_MARK, CATEGORY_COLOR } from './chart.js?v=202612012048';
import { Market, ADAPTERS, DEFAULT_ORDER } from './data.js?v=202612012048';
import { sma, rsi, drawdown, allTimeHigh, indexAt, last24h } from './indicators.js?v=202612012048';
import { moonPhase, nextPhase } from './astro.js?v=202612012048';
import { moonForecast, wowIndex, wowWord, fortune, annotationTargets } from './jokes.js?v=202612012048';
import * as F from './format.js?v=202612012048';

const $ = (id) => document.getElementById(id);
const page = document.querySelector('.mn-page');
const app = $('mn-app');
const PREFS_KEY = 'dogejs.moon.prefs';
const DEFAULTS = { view: '1d', ma20: true, ma50: true, ma200: false, volume: true, rsi: false, dd: false, pins: true, log: false, serious: false, theme: 'dark', source: 'auto', cats: null };
const FIT = { '1h': 168, '4h': 180, '1d': 200, '1w': 160, all: Infinity };
const VIEW_NAME = { '1h': 'hourly', '4h': '4-hour', '1d': 'daily', '1w': 'weekly', all: 'daily' };

let prefs = loadPrefs();
let current = null;   // the result shown: {view, source, adapter, candles, ind, at, stale}
let daily = null;     // daily candles of the source shown, for the highest price and event prices
let chainInfo = null;
let events = [];
let lastAnnounce = 0, olderBusy = false, loadSeq = 0;

function loadPrefs() { try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(PREFS_KEY)) || {}) }; } catch { return { ...DEFAULTS }; } }
function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* private mode: fine */ } }

const order = (app.dataset.sources || '').split(/\s+/).filter((s) => ADAPTERS[s]);
const market = new Market({ order: order.length ? order : DEFAULT_ORDER });

const chart = new Chart($('mn-chart'), {
  onCursor: (i, fromKeys) => { showReadout(i); if (fromKeys) announce(i); },
  onPin: (e, x, y) => openEvent(e, { x, y }),
  onReset: () => chart.fit(FIT[prefs.view]),
  onNeedOlder: () => loadOlder(),
});
chart.jokeTargets = annotationTargets;

/* ---------- layout: the app fills the screen under the header and the intro strip ---------- */
function sizeApp() { const intro = document.querySelector('.mn-intro'); page.style.setProperty('--mn-intro-h', (intro ? intro.offsetHeight : 0) + 'px'); }
sizeApp(); addEventListener('resize', sizeApp);

/* ---------- controls ---------- */
function applyPrefs() {
  app.dataset.theme = prefs.theme;
  if (prefs.serious) page.dataset.serious = ''; else delete page.dataset.serious;
  $('mn-serious').setAttribute('aria-checked', String(!!prefs.serious));
  $('mn-log').setAttribute('aria-pressed', String(!!prefs.log));
  $('mn-theme').textContent = prefs.theme === 'dark' ? 'Light theme' : 'Dark theme';
  $('mn-source').value = prefs.source;
  for (const b of document.querySelectorAll('.mn-tf button')) b.setAttribute('aria-pressed', String(b.dataset.view === prefs.view));
  for (const c of document.querySelectorAll('#mn-ind input[data-opt]')) c.checked = !!prefs[c.dataset.opt];
  chart.set({ theme: prefs.theme, log: prefs.log, ma: { 20: prefs.ma20, 50: prefs.ma50, 200: prefs.ma200 }, volume: prefs.volume, rsi: prefs.rsi, dd: prefs.dd, pins: prefs.pins, jokes: !prefs.serious, categories: prefs.cats ? new Set(prefs.cats) : null });
}
document.querySelector('.mn-tf').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-view]'); if (!b || b.dataset.view === prefs.view) return;
  prefs.view = b.dataset.view; savePrefs(); applyPrefs(); closeEvent(); load(prefs.view, { fit: true });
});
$('mn-ind').addEventListener('change', (e) => {
  const c = e.target.closest('input[data-opt]'); if (!c) return;
  prefs[c.dataset.opt] = c.checked; savePrefs(); applyPrefs(); showReadout(chart.cursor);
});
$('mn-log').addEventListener('click', () => { prefs.log = !prefs.log; savePrefs(); applyPrefs(); });
$('mn-serious').addEventListener('click', () => { prefs.serious = !prefs.serious; savePrefs(); applyPrefs(); updateShareLink(); });
$('mn-theme').addEventListener('click', () => { prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark'; savePrefs(); applyPrefs(); closeMenus(); });
$('mn-source').addEventListener('change', (e) => { prefs.source = e.target.value; savePrefs(); load(prefs.view, { fit: true }); loadStats(); });
$('mn-forget').addEventListener('click', () => {
  try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('dogejs.moon.')) localStorage.removeItem(k); } } catch { /* nothing saved */ }
  closeMenus(); $('mn-src').textContent = 'Saved data cleared from this device.';
});
$('mn-csv').addEventListener('click', () => { downloadCSV(); closeMenus(); });
$('mn-share-img').addEventListener('click', () => { shareImage(); closeMenus(); });
$('mn-share-x').addEventListener('click', () => { updateShareLink(); setTimeout(closeMenus, 0); });
$('mn-retry').addEventListener('click', () => load(prefs.view, { fit: true, force: true }));
function closeMenus(except) { for (const d of document.querySelectorAll('.mn-menu[open]')) if (d !== except) d.open = false; }
document.addEventListener('click', (e) => { const m = e.target.closest('.mn-menu'); closeMenus(m); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const m = document.querySelector('.mn-menu[open]'); if (m) { m.open = false; m.querySelector('summary').focus(); return; }
  if (!$('mn-evpop').hidden) { closeEvent(true); }
});
for (const m of document.querySelectorAll('.mn-menu')) m.addEventListener('toggle', () => { if (m.open) closeMenus(m); });

// keyboard on the chart
$('mn-chart').addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === ']' || e.key === '[') { e.preventDefault(); stepEvent(e.key === ']' ? 1 : -1); return; }
  if (e.key === 'Enter' && chart.cursor >= 0) { const ev = eventAtIndex(chart.cursor); if (ev) { e.preventDefault(); openEvent(ev, null, true); } return; }
  if (chart.key(e)) e.preventDefault();
});
$('mn-chart').addEventListener('blur', () => { if (chart.cursor >= 0 && !chart.hover) chart.clearCursor(); });

/* ---------- loading ---------- */
function indicators(c) { return { ma20: sma(c, 20), ma50: sma(c, 50), ma200: sma(c, 200), rsi: rsi(c, 14), dd: drawdown(c) }; }

async function load(view, { fit = false, force = false, keepView = false } = {}) {
  const seq = ++loadSeq;
  const prefer = prefs.source === 'auto' ? null : prefs.source;
  if (!current || fit) setState('Loading market data…', '', false, !!current);
  const r = await market.view(view, { prefer, force });
  if (seq !== loadSeq) return; // a newer request won
  if (!r.ok) {
    if (!current || current.view !== view) {
      chart.setData({ candles: [], ind: {} }); current = null;
      setState('Market data is not reachable right now', `This browser could not reach ${r.tried.map((t) => ADAPTERS[t.id].name).join(', ')}. Some networks block exchange sites. The page tries again every minute.`, true);
      $('mn-src').textContent = 'No market data yet.';
    } else markStale();
    return;
  }
  setState(null);
  const a = r.adapter;
  current = { ...r, ind: indicators(r.candles) };
  chart.setData({ candles: r.candles, ind: current.ind, lineOnly: !!a.lineOnly, quote: a.quote, keepView: keepView && !fit, step: { '1h': 3600000, '4h': 14400000, '1d': 86400000, '1w': 604800000, all: 86400000 }[view] });
  chart.timeLabel = (t) => (view === '1h' || view === '4h' ? F.dateTimeUTC(t) : view === '1w' ? 'Week of ' + F.dateUTC(t) : F.dateUTC(t));
  if (fit) chart.fit(FIT[view]);
  $('mn-pair').textContent = a.pair;
  showSource();
  showReadout(chart.cursor);
  summarise();
  if (view === '1d' || view === 'all') { daily = { source: r.source, candles: r.candles, adapter: a }; showHigh(); }
  else if (!daily || daily.source !== r.source) loadDaily(r.source);
  renderEventList();
}
async function loadDaily(source) {
  const r = await market.view('1d', { prefer: source });
  if (r.ok) { daily = { source: r.source, candles: r.candles, adapter: r.adapter }; showHigh(); renderEventList(); }
}
async function loadOlder() {
  if (olderBusy || !current || !['1h', '4h'].includes(current.view) || current.stale) return;
  const a = ADAPTERS[current.source]; if (!a.native[current.view]) return;
  olderBusy = true;
  try {
    const e = await market.older(current.source, current.view);
    if (e && e.candles.length > current.candles.length) {
      current = { ...current, candles: e.candles, ind: indicators(e.candles) };
      chart.setData({ candles: e.candles, ind: current.ind, lineOnly: !!a.lineOnly, quote: a.quote, keepView: true, step: chart.step });
      summarise();
    }
    if (e && e.exhausted) current.exhausted = true;
  } catch { /* stays as it is; no console noise */ }
  setTimeout(() => { olderBusy = !!(current && current.exhausted); }, 1500);
}
function setState(title, detail = '', retry = false, quiet = false) {
  const s = $('mn-state');
  if (!title || quiet) { s.hidden = true; return; }
  $('mn-state-t').textContent = title; $('mn-state-d').textContent = detail; $('mn-retry').hidden = !retry; s.hidden = false;
}
function markStale() { if (current) { current.stale = true; showSource(); } }

function showSource() {
  const el = $('mn-src'); el.textContent = '';
  if (!current) return;
  const a = current.adapter;
  el.append('Data: ');
  const link = document.createElement('a'); link.href = a.link; link.textContent = a.credit; link.rel = 'noopener'; el.append(link);
  el.append(` · ${a.pair} · ${VIEW_NAME[current.view]} candles · updated ${F.localTime(current.at)}`);
  if (a.lineOnly) el.append(' · closing prices only');
  if (current.stale) { const b = document.createElement('span'); b.className = 'mn-badge'; b.textContent = `saved copy, ${F.ago(current.at)}`; el.append(' ', b); }
}

/* ---------- readout, summary and screen reader announcements ---------- */
function showReadout(i) {
  const el = $('mn-readout'); el.textContent = '';
  if (!current || !current.candles.length) return;
  const C = current.candles; if (i == null || i < 0) i = C.length - 1;
  const k = C[i], prev = C[i - 1];
  const add = (label, value, cls) => { const s = document.createElement('span'); if (label) { const kk = document.createElement('span'); kk.className = 'k'; kk.textContent = label; s.append(kk); } const b = document.createElement('b'); b.textContent = value; if (cls) b.className = cls; s.append(b, '  '); el.append(s); };
  add('', chart.timeLabel ? chart.timeLabel(k.t) : F.dateUTC(k.t));
  if (!current.adapter.lineOnly) { add('O', F.price(k.o)); add('H', F.price(k.h)); add('L', F.price(k.l)); }
  add('C', F.price(k.c));
  if (prev) { const ch = k.c / prev.c - 1; add('', F.pct(ch), ch >= 0 ? 'mn-up' : 'mn-down'); }
  add('Vol', F.big(k.v) + ' DOGE');
  for (const n of [20, 50, 200]) if (prefs['ma' + n] && current.ind['ma' + n][i] != null) add('MA' + n, F.price(current.ind['ma' + n][i]), 'ma' + n);
  if (prefs.rsi && current.ind.rsi[i] != null) add('RSI', current.ind.rsi[i].toFixed(1));
  if (prefs.dd) add('DD', F.pct(current.ind.dd[i], 1));
}
function describe(i) {
  const k = current.candles[i], prev = current.candles[i - 1];
  const when = chart.timeLabel ? chart.timeLabel(k.t) : F.dateUTC(k.t);
  let s = current.adapter.lineOnly ? `${when}. Price ${F.price(k.c)}.` : `${when}. Open ${F.price(k.o)}, high ${F.price(k.h)}, low ${F.price(k.l)}, close ${F.price(k.c)}.`;
  if (prev) s += ` ${F.pct(k.c / prev.c - 1)} on the previous candle.`;
  s += ` Volume ${F.big(k.v)} DOGE.`;
  const ev = eventAtIndex(i); if (ev) s += ` Event: ${ev.title}. Press Enter to read it.`;
  return s;
}
function announce(i) {
  const now = performance.now(); const live = $('mn-live');
  const say = () => { if (current && current.candles[i]) live.textContent = describe(i); };
  clearTimeout(announce.t);
  if (now - lastAnnounce > 400) { lastAnnounce = now; say(); } else announce.t = setTimeout(say, 400);
}
function summarise() {
  if (!current) return;
  const C = current.candles, a = current.adapter, first = C[0], last = C[C.length - 1];
  let lo = Infinity, hi = -Infinity; for (const k of C) { if (k.l < lo) lo = k.l; if (k.h > hi) hi = k.h; }
  $('mn-summary').textContent = `Dogecoin, ${a.pair}, ${VIEW_NAME[current.view]} candles from ${a.name}: ${F.int(C.length)} candles from ${F.dateUTC(first.t)} to ${F.dateUTC(last.t)}. Last price ${F.price(last.c)}. Lowest ${F.price(lo)}, highest ${F.price(hi)} in this data. Download the data as CSV from the More menu.`;
}

/* ---------- the rails ---------- */
async function loadStats() {
  const prefer = prefs.source === 'auto' ? null : prefs.source;
  const r = await market.view('1h', { prefer });
  if (!r.ok) { if (!$('st-price').dataset.set) $('st-src').textContent = 'Market data not reachable yet.'; return; }
  const s = last24h(r.candles, Date.now());
  if (!s) return;
  const a = r.adapter;
  const set = (id, text, cls) => { const el = $(id); el.textContent = text; el.className = cls || ''; el.dataset.set = '1'; };
  set('st-price', F.money(s.price, a.quote));
  set('st-chg', F.pct(s.change), s.change >= 0 ? 'mn-up' : 'mn-down');
  const vol = $('st-vol'); vol.textContent = F.big(s.volume) + ' DOGE'; const sm = document.createElement('small'); sm.textContent = '≈ ' + (a.quote === 'USDT' ? '' : '$') + F.big(s.volumeQuote) + (a.quote === 'USDT' ? ' USDT' : ''); vol.append(sm);
  set('st-range', `${F.price(s.low)} – ${F.price(s.high)}`);
  $('mn-last').textContent = F.price(s.price);
  const chg = $('mn-chg'); chg.textContent = F.pct(s.change) + ' 24h'; chg.className = 'mn-chg ' + (s.change >= 0 ? 'mn-up' : 'mn-down');
  $('st-src').textContent = `${a.name}, ${a.pair}${r.stale ? ', saved copy' : ''}. Updated ${F.localTime(r.at)}.`;
  document.title = `${F.price(s.price)} DOGE · Doge Moon Predictor | DogeJS`;
  stats24 = s; showHigh();
}
let stats24 = null;
function showHigh() {
  if (!daily || !daily.candles.length) return;
  const ath = allTimeHigh(daily.candles);
  $('st-ath').textContent = '';
  $('st-ath').append(F.price(ath.price)); const sm = document.createElement('small'); sm.textContent = F.dateUTC(ath.t); $('st-ath').append(sm);
  $('st-ath-note').textContent = `(since ${F.dateUTC(daily.candles[0].t)})`;
  const p = stats24 ? stats24.price : daily.candles[daily.candles.length - 1].c;
  const f = p / ath.price - 1; const el = $('st-fromath'); el.textContent = F.pct(f, 1); el.className = f >= 0 ? 'mn-up' : 'mn-down';
}
async function loadChain() {
  const r = await market.chain();
  if (!r.ok) { $('nw-src').textContent = 'Blockchair not reachable yet.'; return; }
  const d = r.data; chainInfo = d;
  $('nw-height').textContent = F.int(d.height);
  $('nw-tx').textContent = F.int(d.tx24h);
  $('nw-hash').textContent = F.hashrate(d.hashrate);
  $('nw-diff').textContent = F.big(d.difficulty);
  const sup = $('nw-supply'); sup.textContent = '≈ ' + (d.supply / 1e9).toFixed(1) + ' billion';
  if (d.issued24h) { const sm = document.createElement('small'); sm.textContent = `+${F.big(d.issued24h, 1)} in 24h`; sup.append(sm); }
  const fee = $('nw-fee'); fee.textContent = d.avgFee != null ? d.avgFee.toFixed(2) + ' DOGE' : '–';
  if (d.avgFeeUsd != null) { const sm = document.createElement('small'); sm.textContent = '≈ $' + d.avgFeeUsd.toFixed(3); fee.append(sm); }
  const src = $('nw-src'); src.textContent = '';
  const a = document.createElement('a'); a.href = 'https://blockchair.com/dogecoin'; a.textContent = 'Blockchair'; a.rel = 'noopener';
  src.append(a, `${r.stale ? ', saved copy' : ''}. Updated ${F.localTime(r.at)}. Coins: estimate from block height.`);
  showJokes();
}

/* ---------- the jokes ---------- */
function moonPath(k, waxing) {
  const r = 40, rx = Math.abs(1 - 2 * k) * r;
  if (k < 0.005) return '';
  if (k > 0.995) return 'M50 10 A40 40 0 1 1 50 90 A40 40 0 1 1 50 10Z';
  const outer = waxing ? 1 : 0, term = (k < 0.5) === waxing ? 0 : 1;
  return `M50 10 A${r} ${r} 0 0 ${outer} 50 90 A${rx.toFixed(2)} ${r} 0 0 ${term} 50 10Z`;
}
function showJokes() {
  const now = Date.now(), ph = moonPhase(now), f = moonForecast(ph);
  $('mn-moon-lit').setAttribute('d', moonPath(ph.fraction, ph.waxing));
  $('mn-moon-label').textContent = `The Moon tonight: ${ph.name.toLowerCase()}, ${f.pct}% lit`;
  $('mn-forecast').textContent = f.headline;
  $('mn-aside').textContent = f.aside;
  const full = nextPhase(180, now);
  $('mn-phase').textContent = `${ph.name}, ${f.pct}% lit. Next full moon: ${F.dateUTC(full)}, ${F.hhmm(full)} UTC. (The Moon part is real astronomy.)`;
  const w = wowIndex({ now, height: chainInfo ? chainInfo.height : NaN, moonPct: f.pct });
  $('mn-wow-v').textContent = String(w.value);
  $('mn-wow-w').textContent = wowWord(w.value);
  $('mn-wow-f').textContent = `= (vowels in "${w.words}" = ${w.vowels}) × 7 + (${w.heightKnown ? 'last two digits of block height' : 'block height not loaded, so 42'} = ${w.tail}) + (Moon % = ${w.moonPct}), mod 101. Means nothing.`;
  $('mn-fortune').textContent = fortune(now);
  updateShareLink();
}

/* ---------- events ---------- */
async function loadEvents() {
  try {
    const res = await fetch('events.json?v=202612011942', { credentials: 'omit' });
    const j = await res.json();
    events = (j.events || []).filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date) && typeof e.title === 'string')
      .map((e) => ({ ...e, t: Date.parse(e.date + 'T00:00:00Z'), sources: Array.isArray(e.sources) ? e.sources : [] }))
      .sort((a, b) => a.t - b.t);
    buildCats(j.categories || {});
    chart.setEvents(events);
    renderEventList();
  } catch { $('mn-ev-count').textContent = ''; }
}
function buildCats(names) {
  const box = document.querySelector('.mn-cats');
  for (const [key, label] of Object.entries(names)) {
    if (!CATEGORY_MARK[key]) continue;
    const l = document.createElement('label'); l.className = 'mn-cat';
    const c = document.createElement('input'); c.type = 'checkbox'; c.value = key; c.checked = !prefs.cats || prefs.cats.includes(key);
    const d = document.createElement('span'); d.className = 'mn-dot'; d.style.background = CATEGORY_COLOR[key]; d.textContent = CATEGORY_MARK[key]; d.setAttribute('aria-hidden', 'true');
    l.append(c, d, label); box.append(l);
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
  let shown = 0;
  for (const e of events) {
    const li = document.createElement('li');
    if (prefs.cats && !prefs.cats.includes(e.category)) li.hidden = true; else shown++;
    const b = document.createElement('button'); b.type = 'button';
    const d = document.createElement('span'); d.className = 'mn-dot d'; d.style.background = CATEGORY_COLOR[e.category] || '#999'; d.textContent = CATEGORY_MARK[e.category] || ''; d.setAttribute('aria-hidden', 'true');
    const w = document.createElement('span'); w.className = 'w'; w.textContent = F.dateUTC(e.t);
    if (start && e.t < start) { const pre = document.createElement('em'); pre.className = 'pre'; pre.textContent = ' · before the chart'; w.append(pre); }
    const n = document.createElement('span'); n.className = 'n'; n.textContent = e.title;
    b.append(d, w, n); b.addEventListener('click', () => goToEvent(e, b));
    li.append(b); list.append(li);
  }
  $('mn-ev-count').textContent = `(${shown})`;
}
function eventIndex(e) {
  if (!current) return -1; const C = current.candles;
  if (!C.length || e.t < C[0].t || e.t > C[C.length - 1].t + (chart.step || 0)) return -1;
  let i = indexAt(C, e.t); if (C[i].t > e.t && i > 0) i--; return i;
}
function eventAtIndex(i) { return events.find((e) => (!prefs.cats || prefs.cats.includes(e.category)) && eventIndex(e) === i) || null; }
async function goToEvent(e, from) {
  if (current && eventIndex(e) < 0 && daily && e.t >= daily.candles[0].t && !['1d', 'all', '1w'].includes(prefs.view)) {
    prefs.view = '1d'; savePrefs(); applyPrefs(); await load('1d', { fit: true });
  }
  const i = eventIndex(e);
  if (i >= 0) { chart.centerOn(i); chart.setCursor(i); }
  if (innerWidth <= 1100) $('mn-chart').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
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
  $('mn-evpop-h').textContent = e.title;
  $('mn-evpop-t').textContent = e.text || '';
  $('mn-evpop-px').textContent = priceOn(e);
  const ul = $('mn-evpop-src'); ul.textContent = '';
  for (const s of e.sources.slice(0, 4)) {
    if (typeof s.url !== 'string' || !/^https:\/\//.test(s.url)) continue;
    const li = document.createElement('li'); const a = document.createElement('a'); a.href = s.url; a.rel = 'noopener'; a.target = '_blank';
    a.textContent = `${s.publisher || 'Source'}: ${s.title || s.url}`; const vh = document.createElement('span'); vh.className = 'mn-vh'; vh.textContent = ' (opens in a new tab)'; a.append(vh);
    li.append(a); ul.append(li);
  }
  pop.hidden = false;
  const wrap = pop.parentElement.getBoundingClientRect(), pw = pop.offsetWidth;
  const x = at ? Math.min(Math.max(8, at.x - pw / 2), wrap.width - pw - 8) : 12;
  pop.style.left = x + 'px'; pop.style.top = (at ? Math.max(8, Math.min(at.y + 18, wrap.height - pop.offsetHeight - 8)) : 12) + 'px';
  if (focus) $('mn-evpop-x').focus({ preventScroll: true });
}
function priceOn(e) {
  const src = daily || (current && ['1d', 'all'].includes(current.view) ? current : null);
  if (!src || !src.candles.length) return '';
  const C = src.candles;
  if (e.t < C[0].t) return `Before the chart's data, which starts on ${F.dateUTC(C[0].t)}.`;
  const i = indexAt(C, e.t); const k = C[i];
  if (Math.abs(k.t - e.t) > 86400000) return '';
  return `Close that day: ${F.price(k.c)} ${src.adapter.quote} (${src.adapter.name}, UTC day).`;
}
function closeEvent(restore) {
  const pop = $('mn-evpop'); if (pop.hidden) return; pop.hidden = true; chart.selectedEvent = null; chart.invalidate();
  if (restore && evReturn && evReturn.focus) evReturn.focus({ preventScroll: true });
}
$('mn-evpop-x').addEventListener('click', () => closeEvent(true));

/* ---------- sharing and data ---------- */
function updateShareLink() {
  const ph = moonPhase(Date.now()); const pct = Math.round(ph.fraction * 100);
  const text = prefs.serious ? 'Studying the Dogecoin chart, with dated events and network stats, on DogeJS.' : `Studying the Dogecoin chart on DogeJS. The Moon is ${pct}% full, so Doge is ${pct}% to the moon. (It is a joke. Much science.)`;
  $('mn-share-x').href = 'https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent('https://dogejs.com/moon/');
}
function shareImage() {
  if (!current) return;
  const shot = chart.snapshot(), dpr = chart.dpr, head = Math.round(56 * dpr), footH = Math.round(30 * dpr);
  const c = document.createElement('canvas'); c.width = shot.width; c.height = shot.height + head + footH;
  const x = c.getContext('2d'); const dark = prefs.theme === 'dark';
  x.fillStyle = dark ? '#0E1116' : '#FFFFFF'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(shot, 0, head);
  x.scale(dpr, dpr);
  const W = c.width / dpr, H = c.height / dpr; const a = current.adapter, last = current.candles[current.candles.length - 1];
  x.fillStyle = dark ? '#F2F5F9' : '#10151C'; x.font = '700 18px Figtree, system-ui, sans-serif'; x.textBaseline = 'middle';
  x.fillText(`${a.pair} · ${VIEW_NAME[current.view]} · ${F.price(last.c)}`, 14, 22);
  x.fillStyle = dark ? '#8B95A5' : '#5B6474'; x.font = '500 12px "JetBrains Mono", monospace';
  x.fillText(`Data: ${a.credit} · ${F.dateTimeUTC(current.at)}${prefs.serious ? '' : ' · pink notes are jokes'}`, 14, 42);
  x.fillText('Not financial advice.', 14, H - 15);
  x.textAlign = 'right'; x.fillStyle = '#F5C542'; x.beginPath(); x.arc(W - 104, H - 15, 7, 0, Math.PI * 2); x.fill();
  x.fillStyle = dark ? '#F2F5F9' : '#10151C'; x.font = '700 13px Figtree, system-ui, sans-serif'; x.fillText('dogejs.com/moon', W - 10, H - 15);
  c.toBlob(async (blob) => {
    if (!blob) return;
    const name = `doge-${current.view}-${F.isoDay(Date.now())}.png`;
    const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
    if (file && navigator.canShare && matchMedia('(hover: none)').matches && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Doge Moon Predictor' }); return; } catch { /* cancelled: fall through to download */ }
    }
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, 'image/png');
}
function downloadCSV() {
  if (!current) return;
  const C = current.candles, I = current.ind, a = current.adapter;
  const rows = [['time_utc', 'open', 'high', 'low', 'close', 'volume_doge', 'ma20', 'ma50', 'ma200', 'rsi14', 'drawdown', 'pair', 'source']];
  const n = (v, d = 8) => (v == null || !Number.isFinite(v) ? '' : +v.toFixed(d));
  C.forEach((k, i) => rows.push([new Date(k.t).toISOString(), k.o, k.h, k.l, k.c, n(k.v, 2), n(I.ma20[i]), n(I.ma50[i]), n(I.ma200[i]), n(I.rsi[i], 2), n(I.dd[i], 4), a.pair, a.credit]));
  const csv = rows.map((r) => r.map(F.csvField).join(',')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const link = document.createElement('a'); link.href = url; link.download = `doge-${a.id}-${current.view}-${F.isoDay(Date.now())}.csv`; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ---------- refresh, politely ---------- */
let lastRefresh = Date.now();
async function refresh() {
  if (document.visibilityState !== 'visible') return;
  lastRefresh = Date.now();
  await load(prefs.view, { keepView: true });
  await loadStats();
  await loadChain();
}
setInterval(refresh, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastRefresh > 60000) refresh(); });

/* ---------- start ---------- */
applyPrefs();
showJokes();
updateShareLink();
(async () => {
  await load(prefs.view, { fit: true });
  loadEvents();
  await loadStats();
  loadChain();
})();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => chart.invalidate());
// for the capture and test scripts only: draw timings and the requests made (no data leaves the page)
window.__moon = { chart, market, get current() { return current; } };
