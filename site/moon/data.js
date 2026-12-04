// Doge Moon: where the numbers come from.
//
// THE ONE-LINE SOURCE SETTING. Market-data sources in the order every pair tries them. Binance Vision is free for
// non-commercial use only (CC BY-NC-SA 4.0); if DogeJS ever becomes commercial, put 'coingecko' first (with a paid
// CoinGecko plan) or agree a licence. Kraken and OKX must not be added: their terms do not allow this use.
export const SOURCE_ORDER = ['binance', 'coinbase', 'coingecko'];
//
// Each source has an adapter (URL builder + parser, checked against its documentation and recorded answers). The
// Market class tries the sources in order, keeps what it got in memory and in localStorage (with the time it was
// fetched), fetches long history once, then only asks for the newest candles, at most once a minute per series.
// Nothing is logged to the console: a blocked or offline host is a normal state here, said on the page in words.
import { mergeCandles, resample, bucket4h, bucketWeek, last24h } from './indicators.js?v=202612041441';
import { supplyAt } from './study.js?v=202612041441';
export { supplyAt };

const MIN = 60000, HOUR = 3600000, DAY = 86400000;
export const STEP = { '1m': MIN, '5m': 5 * MIN, '15m': 15 * MIN, '1h': HOUR, '4h': 4 * HOUR, '1d': DAY, '1w': 7 * DAY };

const num = (x) => (typeof x === 'number' ? x : parseFloat(x));
const ok = (k) => [k.t, k.o, k.h, k.l, k.c, k.v].every(Number.isFinite) && k.h >= k.l && k.o > 0 && k.c > 0;
const sortClean = (rows) => {
  const m = new Map();
  for (const k of rows) if (ok(k)) m.set(k.t, k);
  return [...m.values()].sort((a, b) => a.t - b.t);
};
const iso = (ms) => new Date(Math.floor(ms / 1000) * 1000).toISOString().replace('.000Z', 'Z');

/* ---------- pairs: which symbol each source uses for each pair ---------- */
// A source missing from a pair does not have it. The pair a source really trades is always shown (Coinbase has
// DOGE/USD, not DOGE/USDT, so when it stands in for Binance the page says DOGE/USD).
export const PAIRS = {
  'DOGE/USDT': { quote: 'USDT', src: { binance: 'DOGEUSDT', coinbase: 'DOGE-USD', coingecko: 'dogecoin:usd' } },
  'DOGE/USD': { quote: 'USD', src: { coinbase: 'DOGE-USD', coingecko: 'dogecoin:usd' } },
  'DOGE/BTC': { quote: 'BTC', src: { binance: 'DOGEBTC', coinbase: 'DOGE-BTC', coingecko: 'dogecoin:btc' } },
  'DOGE/EUR': { quote: 'EUR', src: { binance: 'DOGEEUR', coinbase: 'DOGE-EUR', coingecko: 'dogecoin:eur' } },
};
export const PAIR_IDS = Object.keys(PAIRS);
/** Other coins for the Compare overlay and the DOGE vs BTC view (in dollars). */
export const COMPARE = {
  BTC: { binance: 'BTCUSDT', coinbase: 'BTC-USD', coingecko: 'bitcoin:usd' },
  ETH: { binance: 'ETHUSDT', coinbase: 'ETH-USD', coingecko: 'ethereum:usd' },
};
const BINANCE_LABEL = { DOGEUSDT: 'DOGE/USDT', DOGEBTC: 'DOGE/BTC', DOGEEUR: 'DOGE/EUR', BTCUSDT: 'BTC/USDT', ETHUSDT: 'ETH/USDT' };
const GECKO_IDS = { dogecoin: 'DOGE', bitcoin: 'BTC', ethereum: 'ETH' };

/* ---------- adapters: one per source, each checked against the shape in its API documentation ---------- */
export const ADAPTERS = {
  // https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints  (GET /api/v3/klines)
  // Market-data-only host data-api.binance.vision (docs: faqs/market_data_only.md).
  // rows: [openTime, open, high, low, close, volume, closeTime, quoteVolume, trades, takerBase, takerQuote, ignore]
  binance: {
    id: 'binance', name: 'Binance', host: 'data-api.binance.vision',
    credit: 'Binance Vision (CC BY-NC-SA 4.0)', link: 'https://data.binance.vision/',
    since: { DOGEUSDT: Date.UTC(2019, 6, 5), DOGEBTC: Date.UTC(2019, 6, 5), DOGEEUR: Date.UTC(2021, 0, 1), BTCUSDT: Date.UTC(2017, 7, 17), ETHUSDT: Date.UTC(2017, 7, 17) },
    pageSize: 1000, native: { '1m': '1m', '5m': '5m', '15m': '15m', '1h': '1h', '4h': '4h', '1d': '1d' },
    live: true,
    pairLabel: (sym) => BINANCE_LABEL[sym] || sym,
    url(iv, start, end, sym = 'DOGEUSDT', limit = 1000) {
      let u = `https://data-api.binance.vision/api/v3/klines?symbol=${sym}&interval=${this.native[iv]}&limit=${limit}`;
      if (start != null) u += `&startTime=${Math.max(0, Math.floor(start))}`;
      if (end != null) u += `&endTime=${Math.floor(end)}`;
      return u;
    },
    parse(body) {
      if (!Array.isArray(body)) throw new Error('shape');
      return sortClean(body.map((r) => ({ t: num(r[0]), o: num(r[1]), h: num(r[2]), l: num(r[3]), c: num(r[4]), v: num(r[5]), q: num(r[7]) })));
    },
  },
  // https://docs.cdp.coinbase.com/exchange/reference/exchangerestapi_getproductcandles
  // rows: [time (s), low, high, open, close, volume], newest first, at most 300 per request; granularity
  // 60, 300, 900, 3600, 21600 or 86400 s (no 4 hours: built from hourly candles).
  coinbase: {
    id: 'coinbase', name: 'Coinbase Exchange', host: 'api.exchange.coinbase.com',
    credit: 'Coinbase Exchange', link: 'https://exchange.coinbase.com/',
    since: { 'DOGE-USD': Date.UTC(2021, 5, 3), 'DOGE-BTC': Date.UTC(2021, 5, 3), 'DOGE-EUR': Date.UTC(2021, 5, 3), 'BTC-USD': Date.UTC(2015, 0, 1), 'ETH-USD': Date.UTC(2016, 4, 18) },
    pageSize: 300, native: { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '1d': 86400 },
    pairLabel: (sym) => sym.replace('-', '/'),
    url(iv, start, end, sym = 'DOGE-USD') {
      let u = `https://api.exchange.coinbase.com/products/${sym}/candles?granularity=${this.native[iv]}`;
      if (start != null && end != null) u += `&start=${iso(start)}&end=${iso(end)}`;
      return u;
    },
    parse(body) {
      if (!Array.isArray(body)) throw new Error('shape');
      return sortClean(body.map((r) => ({ t: num(r[0]) * 1000, l: num(r[1]), h: num(r[2]), o: num(r[3]), c: num(r[4]), v: num(r[5]) })));
    },
  },
  // https://docs.coingecko.com (GET /coins/{id}/market_chart). Prices only, no open/high/low: drawn as a line.
  // Keyless public API: 365 days at most; 2-90 days come hourly, more than 90 days daily (00:00 UTC).
  coingecko: {
    id: 'coingecko', name: 'CoinGecko', host: 'api.coingecko.com',
    credit: 'Powered by CoinGecko', link: 'https://www.coingecko.com/', lineOnly: true, maxAge: DAY, refresh: 5 * MIN,
    since: {}, pageSize: Infinity, native: { '1h': 30, '1d': 365 },
    pairLabel: (sym) => { const [id, vs] = sym.split(':'); return `${GECKO_IDS[id] || id}/${vs.toUpperCase()}`; },
    url(iv, start, end, sym = 'dogecoin:usd') {
      const [id, vs] = sym.split(':');
      return `https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=${vs}&days=${this.native[iv]}${iv === '1d' ? '&interval=daily' : ''}`;
    },
    parse(body, iv = '1d') {
      if (!body || !Array.isArray(body.prices)) throw new Error('shape');
      const vol = new Map((body.total_volumes || []).map(([t, v]) => [t, v]));
      const step = STEP[iv] || DAY;
      const rows = body.prices.map(([t, p]) => {
        const q = num(vol.get(t)); const k = { t: t - (t % step), o: p, h: p, l: p, c: p, v: Number.isFinite(q) && p > 0 ? q / p : 0 };
        if (Number.isFinite(q)) k.q = q; return k;
      });
      return sortClean(rows); // CoinGecko's 24 h volume is a rolling figure; shown as an estimate only
    },
  },
  // Written and tested, but NOT used: their terms do not allow this use (see "Sources and their terms" on the page).
  // https://docs.kraken.com/api/docs/rest-api/get-ohlc-data  rows: [time (s), open, high, low, close, vwap, volume, count]
  kraken: {
    id: 'kraken', name: 'Kraken', host: 'api.kraken.com', disabled: 'terms', since: {}, pageSize: 720,
    native: { '1h': 60, '4h': 240, '1d': 1440 }, pairLabel: () => 'DOGE/USD',
    url(iv) { return `https://api.kraken.com/0/public/OHLC?pair=XDGUSD&interval=${this.native[iv]}`; },
    parse(body) {
      if (!body || (body.error && body.error.length) || !body.result) throw new Error('shape');
      const key = Object.keys(body.result).find((k) => Array.isArray(body.result[k]));
      return sortClean(body.result[key].map((r) => ({ t: num(r[0]) * 1000, o: num(r[1]), h: num(r[2]), l: num(r[3]), c: num(r[4]), v: num(r[6]) })));
    },
  },
  // https://www.okx.com/docs-v5/en/ (GET /api/v5/market/candles)  rows: [ts, o, h, l, c, vol, volCcy, volCcyQuote, confirm]
  okx: {
    id: 'okx', name: 'OKX', host: 'www.okx.com', disabled: 'terms', since: {}, pageSize: 300,
    native: { '1h': '1H', '4h': '4H', '1d': '1Dutc' }, pairLabel: () => 'DOGE/USDT',
    url(iv, start, end) { let u = `https://www.okx.com/api/v5/market/candles?instId=DOGE-USDT&bar=${this.native[iv]}&limit=300`; if (end != null) u += `&after=${Math.floor(end) + 1}`; return u; },
    parse(body) {
      if (!body || body.code !== '0' || !Array.isArray(body.data)) throw new Error('shape');
      return sortClean(body.data.map((r) => ({ t: num(r[0]), o: num(r[1]), h: num(r[2]), l: num(r[3]), c: num(r[4]), v: num(r[5]), q: num(r[7]) })));
    },
  },
};

/** Kept for older callers: the source order. */
export const DEFAULT_ORDER = SOURCE_ORDER;
/** Every host the page may contact (the tests check that nothing else is ever requested). */
export const HOSTS = ['data-api.binance.vision', 'data-stream.binance.vision', 'api.exchange.coinbase.com', 'api.coingecko.com', 'api.blockchair.com'];
/** The public market-data websocket (Binance's market-data-only host; same CC BY-NC-SA terms as the REST data). */
export const STREAM_URL = 'wss://data-stream.binance.vision/stream?streams=';

/* ---------- 24-hour tickers (watchlist and top bar) ---------- */
// Binance GET /api/v3/ticker/24hr?symbols=[...] (one request for all), Coinbase GET /products/{id}/stats,
// CoinGecko GET /simple/price?...&include_24hr_change=true. Each parser returns {price, open, high, low, change, volume, volumeQuote}.
export const TICKERS = {
  binance: {
    url: (syms) => `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(syms))}`,
    parse(body) {
      if (!Array.isArray(body)) throw new Error('shape');
      const out = {};
      for (const r of body) {
        const price = num(r.lastPrice), open = num(r.openPrice);
        if (!(price > 0)) continue;
        out[r.symbol] = { price, open, high: num(r.highPrice), low: num(r.lowPrice), change: open > 0 ? price / open - 1 : num(r.priceChangePercent) / 100, volume: num(r.volume), volumeQuote: num(r.quoteVolume) };
      }
      return out;
    },
  },
  coinbase: {
    url: (sym) => `https://api.exchange.coinbase.com/products/${sym}/stats`,
    parse(body) {
      if (!body || body.last == null) throw new Error('shape');
      const price = num(body.last), open = num(body.open);
      if (!(price > 0)) throw new Error('shape');
      return { price, open, high: num(body.high), low: num(body.low), change: open > 0 ? price / open - 1 : null, volume: num(body.volume), volumeQuote: num(body.volume) * price };
    },
  },
  coingecko: {
    url: () => 'https://api.coingecko.com/api/v3/simple/price?ids=dogecoin&vs_currencies=usd,eur,btc&include_24hr_change=true&include_24hr_vol=true',
    parse(body) {
      const d = body && body.dogecoin; if (!d || !(d.usd > 0)) throw new Error('shape');
      const out = {};
      for (const vs of ['usd', 'eur', 'btc']) if (d[vs] > 0) out['dogecoin:' + vs] = { price: d[vs], open: null, high: null, low: null, change: Number.isFinite(d[vs + '_24h_change']) ? d[vs + '_24h_change'] / 100 : null, volume: Number.isFinite(d[vs + '_24h_vol']) ? d[vs + '_24h_vol'] / d[vs] : null, volumeQuote: d[vs + '_24h_vol'] ?? null };
      return out;
    },
  },
};

/* ---------- the chain: Blockchair ---------- */
// https://blockchair.com/api/docs  (GET /dogecoin/stats). Free without a key for up to 1440 requests a day.
export const CHAIN_URL = 'https://api.blockchair.com/dogecoin/stats';
export const CHAIN_EVERY = { open: 10 * MIN, closed: 30 * MIN }; // gentle on Blockchair: its free allowance is shared with the wallet on the same connection
/** 30 days of daily network history from Blockchair's blocks table, grouped by date: transactions, fees and the average
 *  difficulty. Its documented price ("request cost") is 2 for the blocks table + 1 for the date filter + 10 for each of
 *  the three sums/averages = 33 of the 1,440 free daily points. Asked at most once a day per device, and only when the
 *  network section is on screen. */
export const CHAIN_HISTORY_COST = 33;
export const CHAIN_HISTORY_EVERY = DAY;
export const chainHistoryUrl = (fromDay) => `https://api.blockchair.com/dogecoin/blocks?a=date,sum(transaction_count),sum(fee_total),avg(difficulty)&q=time(${fromDay}..)`;
/** Daily rows [{t, tx, fees (DOGE), difficulty}] from that answer, oldest first; rows that are not a whole UTC day before
 *  `now` (today, still filling up) are dropped. */
export function parseChainHistory(body, now = Date.now()) {
  const rows = body && Array.isArray(body.data) ? body.data : null;
  if (!rows) throw new Error('shape');
  const today = now - (now % DAY);
  return rows.map((r) => ({ t: Date.parse(String(r.date) + 'T00:00:00Z'), tx: Number(r['sum(transaction_count)']), fees: Number(r['sum(fee_total)']) / 1e8, difficulty: Number(r['avg(difficulty)']) }))
    .filter((r) => Number.isFinite(r.t) && r.t < today && Number.isFinite(r.tx) && r.tx >= 0 && Number.isFinite(r.fees) && r.difficulty > 0)
    .sort((a, b) => a.t - b.t).slice(-30);
}
/** Hashrate from difficulty: difficulty x 2^32 hashes per block, one block every 60 seconds. */
export const hashFromDifficulty = (d) => (d * 4294967296) / 60;
export function parseChain(body) {
  const d = body && body.data;
  if (!d || !Number.isFinite(d.best_block_height)) throw new Error('shape');
  const n = (x) => (x == null || x === '' ? null : Number(x));
  const big = d.largest_transaction_24h;
  return {
    height: d.best_block_height,
    blockTime: d.best_block_time ? Date.parse(d.best_block_time.replace(' ', 'T') + 'Z') : null,
    tx24h: n(d.transactions_24h),
    blocks24h: n(d.blocks_24h),
    hashrate: n(d.hashrate_24h),
    difficulty: n(d.difficulty),
    avgFee: d.average_transaction_fee_24h != null ? d.average_transaction_fee_24h / 1e8 : null,
    avgFeeUsd: n(d.average_transaction_fee_usd_24h),
    medianFee: d.median_transaction_fee_24h != null ? d.median_transaction_fee_24h / 1e8 : null,
    medianFeeUsd: n(d.median_transaction_fee_usd_24h),
    issued24h: d.inflation_24h != null ? d.inflation_24h / 1e8 : null,
    mempool: n(d.mempool_transactions),
    mempoolBytes: n(d.mempool_size),
    nodes: n(d.nodes),
    largest: big && /^[0-9a-f]{64}$/.test(big.hash) ? { hash: big.hash, usd: n(big.value_usd) } : null,
    supply: supplyAt(d.best_block_height),
  };
}

/* ---------- storage ---------- */
const KEY = 'dogejs.moon.v2.';
/** Small wrapper: a full or blocked storage never throws; when full, old saved candles are dropped and it tries once more. */
export function store(storage) {
  const s = {
    get(k) { try { const v = storage && storage.getItem(KEY + k); return v ? JSON.parse(v) : null; } catch { return null; } },
    set(k, v) {
      if (!storage) return false;
      const text = JSON.stringify(v);
      try { storage.setItem(KEY + k, text); return true; } catch { /* full: make room below */ }
      try {
        const keys = []; for (let i = 0; i < storage.length; i++) { const x = storage.key(i); if (x && x.startsWith(KEY + 'c.') && x !== KEY + k) keys.push(x); }
        for (const x of keys) storage.removeItem(x);
        storage.setItem(KEY + k, text); return true;
      } catch { return false; } // blocked or still full: memory only
    },
    del(k) { try { storage && storage.removeItem(KEY + k); } catch { /* ignore */ } },
  };
  return s;
}
const pack = (c) => c.map((k) => (k.q != null ? [k.t, k.o, k.h, k.l, k.c, k.v, k.q] : [k.t, k.o, k.h, k.l, k.c, k.v]));
const unpack = (rows) => (Array.isArray(rows) ? rows.map((r) => { const k = { t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] }; if (r.length > 6) k.q = r[6]; return k; }).filter(ok) : []);

/* ---------- the market ---------- */
// views the page offers -> the candles they are built from
export const VIEWS = {
  '1m': { base: '1m', want: 1000, step: MIN },
  '5m': { base: '5m', want: 1000, step: 5 * MIN },
  '15m': { base: '15m', want: 1000, step: 15 * MIN },
  '1h': { base: '1h', want: 1000, step: HOUR },
  '4h': { base: '4h', want: 1000, step: 4 * HOUR },
  '1d': { base: '1d', want: Infinity, step: DAY },
  '1w': { base: '1d', want: Infinity, resample: bucketWeek, step: 7 * DAY },
  'all': { base: '1d', want: Infinity, step: DAY },
};
export const VIEW_IDS = Object.keys(VIEWS);

/** Which [source, symbol] pairs to try for a pair, in SOURCE_ORDER (a preferred source first). */
export function candidates(pair, prefer = null, order = SOURCE_ORDER) {
  const p = PAIRS[pair] || COMPARE[pair]; if (!p) return [];
  const src = p.src || p;
  const ids = order.filter((id) => ADAPTERS[id] && !ADAPTERS[id].disabled && src[id]);
  if (prefer && ids.includes(prefer)) ids.splice(ids.indexOf(prefer), 1), ids.unshift(prefer);
  return ids.map((id) => [id, src[id]]);
}

export class Market {
  constructor({ fetch: f = globalThis.fetch?.bind(globalThis), storage = globalThis.localStorage, now = () => Date.now(), order = SOURCE_ORDER, minGap = 300 } = {}) {
    this.fetch = f; this.now = now; this.db = store(storage); this.minGap = minGap;
    this.order = order.filter((id) => ADAPTERS[id] && !ADAPTERS[id].disabled);
    this.mem = new Map();      // `${source}.${symbol}.${base}` -> {candles, at, source}
    this.lastTail = new Map(); // same key -> time of the last "newest candles" request
    this.down = new Map();     // source or host -> time until which we leave it alone (after a 429 or similar)
    this.lastHit = new Map();  // host -> time of the last request (requests to one host are spaced out)
    this.inflight = new Map(); // key -> promise (two charts asking for the same series share one request)
    this.requests = [];        // every URL asked for (tests read this)
  }

  async get(url) {
    const host = new URL(url).host;
    const wait = (this.lastHit.get(host) || 0) + this.minGap - this.now();
    this.lastHit.set(host, Math.max(this.now(), (this.lastHit.get(host) || 0) + this.minGap));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.requests.push(url);
    const res = await this.fetch(url, { headers: { accept: 'application/json' }, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) { const e = new Error('http ' + res.status); e.status = res.status; throw e; }
    return res.json();
  }

  /** Candles for one source, symbol and base interval: from memory, else saved copy + newest, else full history. */
  series(id, sym, base, opts = {}) {
    const key = `${id}.${sym}.${base}`;
    if (this.inflight.has(key)) return this.inflight.get(key);
    const p = this._series(id, sym, base, opts).finally(() => this.inflight.delete(key));
    this.inflight.set(key, p); return p;
  }
  async _series(id, sym, base, { want = Infinity, force = false } = {}) {
    const a = ADAPTERS[id];
    const key = `${id}.${sym}.${base}`;
    let entry = this.mem.get(key);
    if (!entry) {
      const saved = this.db.get('c.' + key);
      if (saved && saved.rows && !(a.maxAge && this.now() - saved.at > a.maxAge)) entry = { candles: unpack(saved.rows), at: saved.at, source: id, cached: true };
    }
    const fresh = entry && this.now() - (this.lastTail.get(key) || 0) < (a.refresh || MIN) && !force;
    if (entry && fresh) return entry;
    if (!a.native[base]) {
      // derived: 4h from 1h (Coinbase has no 4-hour candles)
      if (base === '4h' && a.native['1h']) {
        const h = await this.series(id, sym, '1h', { want: Math.min(4000, want * 4), force });
        const out = { candles: resample(h.candles, bucket4h), at: h.at, source: id, derived: '1h' };
        this.mem.set(key, out); return out;
      }
      throw new Error('interval');
    }
    let candles = entry ? entry.candles : [];
    if (candles.length && !a.lineOnly) candles = mergeCandles(candles, await this.newest(a, sym, base, candles[candles.length - 1].t));
    else candles = await this.history(a, sym, base, want);
    this.lastTail.set(key, this.now());
    const out = { candles, at: this.now(), source: id };
    this.mem.set(key, out);
    if (base !== '1m') this.db.set('c.' + key, { at: out.at, rows: pack(candles.slice(-3000)) }); // minute candles go stale too fast to keep
    return out;
  }

  /** Full history, newest page first, going back until the listing date (or `want` candles). */
  async history(a, sym, base, want) {
    if (a.lineOnly) return a.parse(await this.get(a.url(base, null, null, sym)), base);
    const step = STEP[base], since = a.since[sym] || 0;
    let end = this.now(), all = [];
    for (let page = 0; page < 12 && all.length < want; page++) {
      const start = Math.max(since, end - a.pageSize * step + 1);
      const rows = a.parse(await this.get(a.url(base, start, end, sym)), base).filter((k) => k.t <= end);
      if (rows.length) all = mergeCandles(rows, all);
      if (start <= since) break;
      if (!rows.length && page > 0) break;
      end = start - 1;
    }
    if (want < Infinity && all.length > want) all = all.slice(all.length - want);
    return all;
  }

  /** The newest candles since `from` (inclusive: the last one may still be moving). */
  async newest(a, sym, base, from) {
    const step = STEP[base];
    let start = from, got = [];
    for (let page = 0; page < 12; page++) {
      const end = Math.min(this.now(), start + a.pageSize * step - 1);
      const rows = a.parse(await this.get(a.url(base, start, end, sym)), base);
      got = mergeCandles(got, rows);
      if (end >= this.now() || !rows.length) break;
      start = end + 1;
    }
    return got;
  }

  /** One more page of older candles for intraday views (when someone scrolls past the left edge). */
  async older(id, sym, base) {
    const a = ADAPTERS[id], key = `${id}.${sym}.${base}`, entry = this.mem.get(key);
    if (!entry || !entry.candles.length || !a.native[base] || a.lineOnly) return entry;
    const first = entry.candles[0].t, since = a.since[sym] || 0;
    if (first <= since) { entry.exhausted = true; return entry; }
    const end = first - 1, start = Math.max(since, end - a.pageSize * STEP[base] + 1);
    const rows = a.parse(await this.get(a.url(base, start, end, sym)), base);
    entry.candles = mergeCandles(rows, entry.candles);
    entry.exhausted = !rows.length;
    if (base !== '1m') this.db.set('c.' + key, { at: entry.at, rows: pack(entry.candles.slice(-6000)) });
    return entry;
  }

  /** Candles for a pair and view, trying each source in order. Never throws.
   *  {ok, view, pair, source, sym, pairLabel, adapter, candles, at, stale?, tried} or {ok:false, tried, reason}. */
  async view(view, { pair = 'DOGE/USDT', prefer = null, force = false } = {}) {
    const v = VIEWS[view];
    const tried = [];
    const list = candidates(pair, prefer, this.order);
    for (const [id, sym] of list) {
      const a = ADAPTERS[id];
      if ((this.down.get(id) || 0) > this.now()) { tried.push({ id, error: 'resting' }); continue; }
      if (!a.native[v.base] && !(v.base === '4h' && a.native['1h'])) { tried.push({ id, error: 'interval' }); continue; }
      try {
        const s = await this.series(id, sym, v.base, { want: v.want, force });
        if (!s.candles.length) throw new Error('empty');
        const candles = v.resample ? resample(s.candles, v.resample) : s.candles;
        return { ok: true, view, pair, source: id, sym, pairLabel: a.pairLabel(sym), adapter: a, candles, at: s.at, tried, step: v.step };
      } catch (e) {
        if (e.status === 429 || e.status === 418 || e.status === 403) this.down.set(id, this.now() + 5 * MIN);
        tried.push({ id, error: e.status ? 'http ' + e.status : e.message === 'shape' ? 'unexpected answer' : e.message === 'empty' ? 'no candles' : 'unreachable' });
      }
    }
    // nothing answered: the newest copy we kept, if any, marked as old
    for (const [id, sym] of list) {
      const key = `${id}.${sym}.${v.base}`;
      const saved = this.mem.get(key) || (() => { const s = this.db.get('c.' + key); return s && s.rows ? { candles: unpack(s.rows), at: s.at } : null; })();
      if (saved && saved.candles.length) {
        const a = ADAPTERS[id];
        const candles = v.resample ? resample(saved.candles, v.resample) : saved.candles;
        return { ok: true, stale: true, view, pair, source: id, sym, pairLabel: a.pairLabel(sym), adapter: a, candles, at: saved.at, tried, step: v.step };
      }
    }
    const allInterval = tried.length && tried.every((t) => t.error === 'interval');
    return { ok: false, view, pair, tried, reason: !list.length ? 'pair' : allInterval ? 'interval' : 'unreachable' };
  }

  /** Candles of another coin (Compare) from a given source, same view. */
  async other(asset, view, source) {
    const v = VIEWS[view], sym = COMPARE[asset] && COMPARE[asset][source], a = ADAPTERS[source];
    if (!sym || !a || a.disabled) return { ok: false, reason: 'pair' };
    if (!a.native[v.base] && !(v.base === '4h' && a.native['1h'])) return { ok: false, reason: 'interval' };
    try {
      const s = await this.series(source, sym, v.base, { want: v.want });
      const candles = v.resample ? resample(s.candles, v.resample) : s.candles;
      return { ok: true, asset, source, sym, pairLabel: a.pairLabel(sym), candles, at: s.at };
    } catch { return { ok: false, reason: 'unreachable' }; }
  }

  /** The last 24 hours of a pair from hourly candles. */
  async day(pair = 'DOGE/USDT') {
    const r = await this.view('1h', { pair });
    if (!r.ok) return r;
    return { ...r, stats: last24h(r.candles, this.now()) };
  }

  /** 24-hour tickers for every pair (watchlist). {pair: {price, change, high, low, volume, volumeQuote, source, pairLabel}}.
   *  Binance answers all its pairs in one request; Coinbase per pair; CoinGecko as a last resort. At most once a minute. */
  async tickers({ force = false } = {}) {
    if (this.tick && !force && this.now() - this.tick.at < MIN) return this.tick.data;
    const out = {};
    const want = PAIR_IDS.slice();
    for (const id of this.order) {
      const left = want.filter((p) => !out[p] && PAIRS[p].src[id]);
      if (!left.length || (this.down.get(id) || 0) > this.now()) continue;
      try {
        if (id === 'binance') {
          const syms = [...new Set([...left.map((p) => PAIRS[p].src.binance), 'BTCUSDT', 'ETHUSDT'])];
          const r = TICKERS.binance.parse(await this.get(TICKERS.binance.url(syms)));
          for (const p of left) { const s = PAIRS[p].src.binance; if (r[s] && (p === 'DOGE/USDT' || BINANCE_LABEL[s] === p)) out[p] = { ...r[s], source: id, pairLabel: BINANCE_LABEL[s] }; }
          for (const s of ['BTCUSDT', 'ETHUSDT']) if (r[s]) out[s] = { ...r[s], source: id, pairLabel: BINANCE_LABEL[s] };
        } else if (id === 'coinbase') {
          for (const p of left) {
            const s = PAIRS[p].src.coinbase; if (s.replace('-', '/') !== p) continue; // Coinbase only for pairs it really has
            try { out[p] = { ...TICKERS.coinbase.parse(await this.get(TICKERS.coinbase.url(s))), source: id, pairLabel: s.replace('-', '/') }; } catch (e) { if (e.status === 429) break; }
          }
        } else if (id === 'coingecko') {
          const r = TICKERS.coingecko.parse(await this.get(TICKERS.coingecko.url()));
          for (const p of left) { const s = PAIRS[p].src.coingecko; if (r[s]) out[p] = { ...r[s], source: id, pairLabel: ADAPTERS.coingecko.pairLabel(s) }; }
        }
      } catch (e) { if (e.status === 429 || e.status === 418) this.down.set(id, this.now() + 5 * MIN); }
    }
    if (Object.keys(out).length) this.tick = { at: this.now(), data: out };
    return out;
  }

  /** 30 days of network history (see chainHistoryUrl), kept on the device for a day. */
  async chainHistory({ force = false } = {}) {
    const saved = this.histMem || this.db.get('chainhist');
    if (saved && !force && this.now() - saved.at < CHAIN_HISTORY_EVERY && saved.rows && saved.rows.length) { this.histMem = saved; return { ok: true, ...saved }; }
    if ((this.down.get('blockchair') || 0) > this.now()) return saved ? { ok: true, stale: true, ...saved } : { ok: false };
    try {
      const d = new Date(this.now() - 31 * DAY), from = d.toISOString().slice(0, 10);
      const rows = parseChainHistory(await this.get(chainHistoryUrl(from)), this.now());
      if (!rows.length) throw new Error('empty');
      this.histMem = { at: this.now(), rows }; this.db.set('chainhist', this.histMem);
      this.chainPoints = (this.chainPoints || 0) + CHAIN_HISTORY_COST;
      return { ok: true, ...this.histMem };
    } catch (e) {
      if (e.status === 402 || e.status === 429 || e.status === 430) this.down.set('blockchair', this.now() + 15 * MIN);
      return saved ? { ok: true, stale: true, ...saved } : { ok: false };
    }
  }

  /** Chain numbers from Blockchair, kept for `every` ms (10 minutes while the network section is on screen, else 30). */
  async chain({ force = false, every = CHAIN_EVERY.closed } = {}) {
    const saved = this.chainMem || this.db.get('chain');
    if (saved && !force && this.now() - saved.at < every) { this.chainMem = saved; return { ok: true, ...saved }; }
    if ((this.down.get('blockchair') || 0) > this.now()) return saved ? { ok: true, stale: true, ...saved } : { ok: false };
    try {
      const data = parseChain(await this.get(CHAIN_URL));
      this.chainMem = { at: this.now(), data };
      this.db.set('chain', this.chainMem);
      this.chainRequests = (this.chainRequests || 0) + 1; this.chainPoints = (this.chainPoints || 0) + 1;
      return { ok: true, ...this.chainMem };
    } catch (e) {
      if (e.status === 402 || e.status === 429 || e.status === 430) this.down.set('blockchair', this.now() + 15 * MIN);
      return saved ? { ok: true, stale: true, ...saved } : { ok: false };
    }
  }
}
