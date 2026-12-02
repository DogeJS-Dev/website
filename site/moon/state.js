// Doge Moon: settings kept on this device, the shareable link (#...), drawings and alerts. Storage that is full,
// blocked or broken never stops the page: everything falls back to memory for this visit.

export const TF = ['1m', '5m', '15m', '1h', '4h', '1d', '1w', 'all'];
export const TYPES = ['candles', 'ha', 'line', 'area'];
export const INDICATORS = ['ma20', 'ma50', 'ma200', 'ema', 'bb', 'vwap', 'volume', 'rsi', 'macd', 'atr', 'dd', 'pins'];
export const MARKS = ['H', 'L', 'N', 'big', 'busy', 'runs'];
export const PANELS = ['watch', 'info', 'book', 'tape', 'sizes', 'get', 'study', 'helper', 'views', 'fun'];
export const PAIR_KEYS = { 'DOGE/USDT': 'DOGE-USDT', 'DOGE/USD': 'DOGE-USD', 'DOGE/BTC': 'DOGE-BTC', 'DOGE/EUR': 'DOGE-EUR' };

export const DEFAULTS = Object.freeze({
  pair: 'DOGE/USDT', tf: '1d', type: 'candles', log: false,
  ind: { ma20: true, ma50: true, ma200: false, ema: false, bb: false, vwap: false, volume: true, rsi: false, macd: false, atr: false, dd: false, pins: true },
  marks: { H: true, L: true, N: true, big: false, busy: false, runs: false },
  layout: 1, cells: ['1h', '4h', '1w'],
  compare: { BTC: false, ETH: false },
  serious: false, notes: true, source: 'auto', cats: null, view: 'returns',
  panels: { watch: true, info: true, book: true, tape: true, sizes: true, get: true, study: true, helper: true, views: true, fun: true },
});
// Moon mode is deliberately NOT a setting: it is never on when the page opens, and never in a shared link.

const clone = (o) => JSON.parse(JSON.stringify(o));
const pick = (src, keys, fallback) => { const o = { ...fallback }; if (src && typeof src === 'object') for (const k of keys) if (typeof src[k] === 'boolean') o[k] = src[k]; return o; };

/** Settings from a saved object, every field checked (unknown or broken values fall back to the defaults). */
export function cleanPrefs(raw) {
  const d = clone(DEFAULTS), r = raw && typeof raw === 'object' ? raw : {};
  return {
    pair: PAIR_KEYS[r.pair] ? r.pair : d.pair,
    tf: TF.includes(r.tf) ? r.tf : d.tf,
    type: TYPES.includes(r.type) ? r.type : d.type,
    log: typeof r.log === 'boolean' ? r.log : d.log,
    ind: pick(r.ind, INDICATORS, d.ind),
    marks: pick(r.marks, MARKS, d.marks),
    layout: [1, 2, 4].includes(r.layout) ? r.layout : d.layout,
    cells: Array.isArray(r.cells) && r.cells.length === 3 && r.cells.every((x) => TF.includes(x)) ? r.cells.slice() : d.cells.slice(),
    compare: pick(r.compare, ['BTC', 'ETH'], d.compare),
    serious: typeof r.serious === 'boolean' ? r.serious : d.serious,
    notes: typeof r.notes === 'boolean' ? r.notes : d.notes,
    source: ['auto', 'binance', 'coinbase', 'coingecko'].includes(r.source) ? r.source : d.source,
    cats: Array.isArray(r.cats) ? r.cats.filter((x) => typeof x === 'string').slice(0, 10) : null,
    view: ['returns', 'cycles', 'vsbtc', 'chain', 'convert', 'events'].includes(r.view) ? r.view : d.view,
    panels: pick(r.panels, PANELS, d.panels),
  };
}

/** The shareable part of the settings as a URL fragment: pair, time frame, chart type, scale and indicators. */
export function encodeHash(p) {
  const on = INDICATORS.filter((k) => p.ind[k]);
  const cmp = ['BTC', 'ETH'].filter((k) => p.compare && p.compare[k]);
  const parts = [`pair=${PAIR_KEYS[p.pair]}`, `tf=${p.tf}`, `type=${p.type}`, `ind=${on.join('.') || 'none'}`];
  if (p.log) parts.push('log=1');
  if (cmp.length) parts.push('cmp=' + cmp.join('.'));
  if (p.layout !== 1) parts.push('layout=' + p.layout);
  return '#' + parts.join('&');
}
/** Reads a fragment made by encodeHash into a partial settings object (only fields it holds, all checked). */
export function decodeHash(hash) {
  const out = {};
  const q = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  const pair = Object.keys(PAIR_KEYS).find((k) => PAIR_KEYS[k] === q.get('pair'));
  if (pair) out.pair = pair;
  if (TF.includes(q.get('tf'))) out.tf = q.get('tf');
  if (TYPES.includes(q.get('type'))) out.type = q.get('type');
  if (q.has('ind')) {
    const on = new Set(q.get('ind').split('.'));
    out.ind = Object.fromEntries(INDICATORS.map((k) => [k, on.has(k)]));
  }
  if (q.has('log')) out.log = q.get('log') === '1';
  if (q.has('cmp')) { const on = new Set(q.get('cmp').split('.')); out.compare = { BTC: on.has('BTC'), ETH: on.has('ETH') }; }
  if (['1', '2', '4'].includes(q.get('layout'))) out.layout = Number(q.get('layout'));
  return out;
}

/** A small key-value store on top of localStorage (or anything with the same methods) that never throws. */
export function deviceStore(storage, prefix = 'dogejs.moon.') {
  return {
    get(k, fallback = null) { try { const s = storage && storage.getItem(prefix + k); return s ? JSON.parse(s) : fallback; } catch { return fallback; } },
    set(k, v) { try { storage.setItem(prefix + k, JSON.stringify(v)); return true; } catch { return false; } },
    del(k) { try { storage.removeItem(prefix + k); } catch { /* nothing saved */ } },
    clearAll() {
      try { for (let i = storage.length - 1; i >= 0; i--) { const k = storage.key(i); if (k && k.startsWith(prefix)) storage.removeItem(k); } return true; } catch { return false; }
    },
  };
}

/* ---------- drawings ---------- */
export const DRAW_TYPES = ['level', 'trend', 'measure', 'note'];
/** Keeps only well-formed drawings: {id, type, a:{t, p}, b?:{t, p}, text?} (prices > 0, times finite, notes up to 80 characters). */
export function cleanDrawings(list) {
  if (!Array.isArray(list)) return [];
  const pt = (x) => x && Number.isFinite(x.t) && x.p > 0;
  return list.filter((d) => d && DRAW_TYPES.includes(d.type) && pt(d.a) && (d.type === 'level' || d.type === 'note' || pt(d.b)))
    .slice(-100)
    .map((d) => ({ id: String(d.id || Math.random().toString(36).slice(2)).slice(0, 24), type: d.type, a: { t: d.a.t, p: d.a.p }, ...(d.b ? { b: { t: d.b.t, p: d.b.p } } : {}), ...(d.type === 'note' ? { text: String(d.text || '').slice(0, 80) } : {}) }));
}
/** Alerts: {id, pair, dir: 'above'|'below', level}. */
export function cleanAlerts(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((a) => a && PAIR_KEYS[a.pair] && (a.dir === 'above' || a.dir === 'below') && a.level > 0).slice(-30)
    .map((a) => ({ id: String(a.id || Math.random().toString(36).slice(2)).slice(0, 24), pair: a.pair, dir: a.dir, level: a.level }));
}
