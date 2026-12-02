// Doge Moon Predictor: where the numbers come from.
// Each source has an adapter (URL builder + parser). The Market class tries them in order, keeps what it got in
// memory and in localStorage (with the time it was fetched), fetches long history once, then only asks for the
// newest candles, at most once a minute. Nothing is logged to the console: a blocked or offline host is a normal
// state here, shown on the page in words.
import { mergeCandles, resample, bucket4h, bucketWeek, last24h } from './indicators.js?v=202612012048';

const HOUR = 3600000, DAY = 86400000;
export const STEP = { '1h': HOUR, '4h': 4 * HOUR, '1d': DAY };

const num = (x) => (typeof x === 'number' ? x : parseFloat(x));
const ok = (k) => [k.t, k.o, k.h, k.l, k.c, k.v].every(Number.isFinite) && k.h >= k.l && k.o > 0 && k.c > 0;
const sortClean = (rows) => {
  const m = new Map();
  for (const k of rows) if (ok(k)) m.set(k.t, k);
  return [...m.values()].sort((a, b) => a.t - b.t);
};
const iso = (ms) => new Date(Math.floor(ms / 1000) * 1000).toISOString().replace('.000Z', 'Z');

/* ---------- adapters: one per exchange, each checked against the shape in its API documentation ---------- */
export const ADAPTERS = {
  // https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints  (GET /api/v3/klines)
  // rows: [openTime, open, high, low, close, volume, closeTime, quoteVolume, trades, takerBase, takerQuote, ignore]
  binance: {
    id: 'binance', name: 'Binance', pair: 'DOGE/USDT', quote: 'USDT', host: 'data-api.binance.vision',
    credit: 'Binance Vision (CC BY-NC-SA 4.0)', link: 'https://data.binance.vision/',
    since: Date.UTC(2019, 6, 5), pageSize: 1000, native: { '1h': '1h', '4h': '4h', '1d': '1d' },
    url(iv, start, end, limit = 1000) {
      let u = `https://data-api.binance.vision/api/v3/klines?symbol=DOGEUSDT&interval=${this.native[iv]}&limit=${limit}`;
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
  // rows: [time (s), low, high, open, close, volume], newest first, at most 300 per request; granularity 60..86400 s
  coinbase: {
    id: 'coinbase', name: 'Coinbase Exchange', pair: 'DOGE/USD', quote: 'USD', host: 'api.exchange.coinbase.com',
    credit: 'Coinbase Exchange', link: 'https://exchange.coinbase.com/',
    since: Date.UTC(2021, 5, 3), pageSize: 300, native: { '1h': 3600, '1d': 86400 },
    url(iv, start, end) {
      let u = `https://api.exchange.coinbase.com/products/DOGE-USD/candles?granularity=${this.native[iv]}`;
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
    id: 'coingecko', name: 'CoinGecko', pair: 'DOGE/USD', quote: 'USD', host: 'api.coingecko.com',
    credit: 'Powered by CoinGecko', link: 'https://www.coingecko.com/', lineOnly: true, maxAge: DAY, refresh: 5 * 60000,
    since: 0, pageSize: Infinity, native: { '1h': 30, '1d': 365 },
    url(iv) { return `https://api.coingecko.com/api/v3/coins/dogecoin/market_chart?vs_currency=usd&days=${this.native[iv]}${iv === '1d' ? '&interval=daily' : ''}`; },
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
  // Written and tested, but NOT used: their terms do not allow this use (see the About section of the page).
  // https://docs.kraken.com/api/docs/rest-api/get-ohlc-data  rows: [time (s), open, high, low, close, vwap, volume, count]
  kraken: {
    id: 'kraken', name: 'Kraken', pair: 'DOGE/USD', quote: 'USD', host: 'api.kraken.com', disabled: 'terms', since: 0, pageSize: 720,
    native: { '1h': 60, '4h': 240, '1d': 1440 },
    url(iv) { return `https://api.kraken.com/0/public/OHLC?pair=XDGUSD&interval=${this.native[iv]}`; },
    parse(body) {
      if (!body || (body.error && body.error.length) || !body.result) throw new Error('shape');
      const key = Object.keys(body.result).find((k) => Array.isArray(body.result[k]));
      return sortClean(body.result[key].map((r) => ({ t: num(r[0]) * 1000, o: num(r[1]), h: num(r[2]), l: num(r[3]), c: num(r[4]), v: num(r[6]) })));
    },
  },
  // https://www.okx.com/docs-v5/en/ (GET /api/v5/market/candles)  rows: [ts, o, h, l, c, vol, volCcy, volCcyQuote, confirm]
  okx: {
    id: 'okx', name: 'OKX', pair: 'DOGE/USDT', quote: 'USDT', host: 'www.okx.com', disabled: 'terms', since: 0, pageSize: 300,
    native: { '1h': '1H', '4h': '4H', '1d': '1Dutc' },
    url(iv, start, end) { let u = `https://www.okx.com/api/v5/market/candles?instId=DOGE-USDT&bar=${this.native[iv]}&limit=300`; if (end != null) u += `&after=${Math.floor(end) + 1}`; return u; },
    parse(body) {
      if (!body || body.code !== '0' || !Array.isArray(body.data)) throw new Error('shape');
      return sortClean(body.data.map((r) => ({ t: num(r[0]), o: num(r[1]), h: num(r[2]), l: num(r[3]), c: num(r[4]), v: num(r[5]), q: num(r[7]) })));
    },
  },
};

/** Sources the page uses, in order of preference. The page can narrow this with data-sources="binance coinbase". */
export const DEFAULT_ORDER = ['binance', 'coinbase', 'coingecko'];
/** Every host the page may contact (the tests check that nothing else is ever requested). */
export const HOSTS = ['data-api.binance.vision', 'api.exchange.coinbase.com', 'api.coingecko.com', 'api.blockchair.com'];

/* ---------- the chain: Blockchair ---------- */
// https://blockchair.com/api/docs  (GET /dogecoin/stats). Free without a key for up to 1440 requests a day.
export const CHAIN_URL = 'https://api.blockchair.com/dogecoin/stats';
export function parseChain(body) {
  const d = body && body.data;
  if (!d || !Number.isFinite(d.best_block_height)) throw new Error('shape');
  const n = (x) => (x == null ? null : Number(x));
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
    issued24h: d.inflation_24h != null ? d.inflation_24h / 1e8 : null,
    mempool: n(d.mempool_transactions),
    supply: supplyAt(d.best_block_height),
  };
}

/** Coins issued up to and including block h, from Dogecoin Core's reward rules (src/dogecoin.cpp):
 *  blocks 1-144,999 paid a random 1..(1,000,000 >> halvings) DOGE (counted here at its average), then fixed rewards
 *  halving every 100,000 blocks from 250,000, and 10,000 DOGE per block from block 600,000. An estimate: the early
 *  random rewards are averaged and lost or burned coins are not subtracted. */
export function supplyAt(h) {
  if (!(h >= 0)) return null;
  let s = 0;
  const seg = (from, to, each) => { if (h >= from) s += (Math.min(h, to) - from + 1) * each; };
  seg(1, 99999, 500000.5);
  seg(100000, 144999, 250000.5);
  seg(145000, 199999, 250000);
  seg(200000, 299999, 125000);
  seg(300000, 399999, 62500);
  seg(400000, 499999, 31250);
  seg(500000, 599999, 15625);
  if (h >= 600000) s += (h - 600000 + 1) * 10000;
  return s;
}

/* ---------- storage ---------- */
const KEY = 'dogejs.moon.v1.';
function store(storage) {
  return {
    get(k) { try { const s = storage && storage.getItem(KEY + k); return s ? JSON.parse(s) : null; } catch { return null; } },
    set(k, v) { try { storage && storage.setItem(KEY + k, JSON.stringify(v)); } catch { /* full or blocked: memory only */ } },
    del(k) { try { storage && storage.removeItem(KEY + k); } catch { /* ignore */ } },
  };
}
const pack = (c) => c.map((k) => (k.q != null ? [k.t, k.o, k.h, k.l, k.c, k.v, k.q] : [k.t, k.o, k.h, k.l, k.c, k.v]));
const unpack = (rows) => (Array.isArray(rows) ? rows.map((r) => { const k = { t: r[0], o: r[1], h: r[2], l: r[3], c: r[4], v: r[5] }; if (r.length > 6) k.q = r[6]; return k; }).filter(ok) : []);

/* ---------- the market ---------- */
// views the page offers -> the candles they are built from
export const VIEWS = {
  '1h': { base: '1h', want: 1000 },
  '4h': { base: '4h', want: 1000 },
  '1d': { base: '1d', want: Infinity },
  '1w': { base: '1d', want: Infinity, resample: bucketWeek },
  'all': { base: '1d', want: Infinity },
};

export class Market {
  constructor({ fetch: f = globalThis.fetch?.bind(globalThis), storage = globalThis.localStorage, now = () => Date.now(), order = DEFAULT_ORDER, minGap = 300 } = {}) {
    this.fetch = f; this.now = now; this.db = store(storage); this.minGap = minGap;
    this.order = order.filter((id) => ADAPTERS[id] && !ADAPTERS[id].disabled);
    this.mem = new Map();      // `${source}.${base}` -> {candles, at, source}
    this.lastTail = new Map(); // `${source}.${base}` -> time of the last "newest candles" request
    this.down = new Map();     // source -> time until which we leave it alone (after a 429 or similar)
    this.lastHit = new Map();  // host -> time of the last request (requests to one host are spaced out)
    this.requests = [];        // every URL asked for (tests and the page's "sources" list read this)
  }

  async get(url) {
    const host = new URL(url).host;
    const wait = (this.lastHit.get(host) || 0) + this.minGap - this.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.lastHit.set(host, this.now());
    this.requests.push(url);
    const res = await this.fetch(url, { headers: { accept: 'application/json' }, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) { const e = new Error('http ' + res.status); e.status = res.status; throw e; }
    return res.json();
  }

  /** Candles for one source and one base interval: from memory, else from storage + newest, else full history. */
  async series(id, base, { want = Infinity, force = false } = {}) {
    const a = ADAPTERS[id];
    const key = `${id}.${base}`;
    let entry = this.mem.get(key);
    if (!entry) {
      const saved = this.db.get(key);
      if (saved && saved.rows && !(a.maxAge && this.now() - saved.at > a.maxAge)) entry = { candles: unpack(saved.rows), at: saved.at, source: id, cached: true };
    }
    const fresh = entry && this.now() - (this.lastTail.get(key) || 0) < (a.refresh || 60000) && !force;
    if (entry && fresh) return entry;
    if (!a.native[base]) {
      // derived: 4h from 1h (Coinbase has no 4-hour candles)
      if (base === '4h' && a.native['1h']) {
        const h = await this.series(id, '1h', { want: Math.min(1500, want * 4), force });
        const out = { candles: resample(h.candles, bucket4h), at: h.at, source: id, derived: '1h' };
        this.mem.set(key, out); return out;
      }
      throw new Error('interval');
    }
    let candles = entry ? entry.candles : [];
    if (candles.length && !a.lineOnly) candles = mergeCandles(candles, await this.newest(a, base, candles[candles.length - 1].t));
    else candles = await this.history(a, base, want);
    this.lastTail.set(key, this.now());
    const out = { candles, at: this.now(), source: id };
    this.mem.set(key, out);
    this.db.set(key, { at: out.at, rows: pack(candles) });
    return out;
  }

  /** Full history, newest page first, going back until the listing date (or `want` candles). */
  async history(a, base, want) {
    if (a.lineOnly) return a.parse(await this.get(a.url(base)), base);
    const step = STEP[base];
    let end = this.now(), all = [];
    for (let page = 0; page < 12 && all.length < want; page++) {
      const start = Math.max(a.since, end - a.pageSize * step + 1);
      const rows = a.parse(await this.get(a.url(base, start, end)), base).filter((k) => k.t <= end);
      if (rows.length) all = mergeCandles(rows, all);
      if (start <= a.since) break;
      if (!rows.length && page > 0) break;
      end = start - 1;
    }
    if (want < Infinity && all.length > want) all = all.slice(all.length - want);
    return all;
  }

  /** The newest candles since `from` (inclusive: the last one may still be moving). */
  async newest(a, base, from) {
    const step = STEP[base];
    let start = from, got = [];
    for (let page = 0; page < 12; page++) {
      const end = Math.min(this.now(), start + a.pageSize * step - 1);
      const rows = a.parse(await this.get(a.url(base, start, end)), base);
      got = mergeCandles(got, rows);
      if (end >= this.now() || !rows.length) break;
      start = end + 1;
    }
    return got;
  }

  /** One more page of older candles for intraday views (when someone scrolls past the left edge). */
  async older(id, base) {
    const a = ADAPTERS[id], key = `${id}.${base}`, entry = this.mem.get(key);
    if (!entry || !entry.candles.length || !a.native[base] || a.lineOnly) return entry;
    const first = entry.candles[0].t;
    if (first <= a.since) return entry;
    const end = first - 1, start = Math.max(a.since, end - a.pageSize * STEP[base] + 1);
    const rows = a.parse(await this.get(a.url(base, start, end)), base);
    entry.candles = mergeCandles(rows, entry.candles);
    entry.exhausted = !rows.length;
    this.db.set(key, { at: entry.at, rows: pack(entry.candles.slice(-6000)) });
    return entry;
  }

  /** Candles for a view ('1h','4h','1d','1w','all'), trying each source in order. Never throws. */
  async view(view, { prefer = null, force = false } = {}) {
    const v = VIEWS[view];
    const tried = [];
    const order = prefer && this.order.includes(prefer) ? [prefer, ...this.order.filter((x) => x !== prefer)] : this.order;
    for (const id of order) {
      const a = ADAPTERS[id];
      if ((this.down.get(id) || 0) > this.now()) { tried.push({ id, error: 'resting' }); continue; }
      if (!a.native[v.base] && !(v.base === '4h' && a.native['1h'])) { tried.push({ id, error: 'interval' }); continue; }
      try {
        const s = await this.series(id, v.base, { want: v.want, force });
        if (!s.candles.length) throw new Error('empty');
        const candles = v.resample ? resample(s.candles, v.resample) : s.candles;
        return { ok: true, view, source: id, adapter: a, candles, at: s.at, tried };
      } catch (e) {
        if (e.status === 429 || e.status === 418 || e.status === 403) this.down.set(id, this.now() + 5 * 60000);
        tried.push({ id, error: e.status ? 'http ' + e.status : e.message === 'shape' ? 'unexpected answer' : 'unreachable' });
      }
    }
    // nothing answered: the newest copy we kept, if any, marked as old
    for (const id of order) {
      const saved = this.mem.get(`${id}.${v.base}`) || (() => { const s = this.db.get(`${id}.${v.base}`); return s && s.rows ? { candles: unpack(s.rows), at: s.at } : null; })();
      if (saved && saved.candles.length) {
        const candles = v.resample ? resample(saved.candles, v.resample) : saved.candles;
        return { ok: true, stale: true, view, source: id, adapter: ADAPTERS[id], candles, at: saved.at, tried };
      }
    }
    return { ok: false, view, tried };
  }

  /** The last 24 hours from hourly candles of the first source that answers. */
  async day() {
    const r = await this.view('1h', { prefer: null });
    if (!r.ok) return r;
    return { ...r, stats: last24h(r.candles, this.now()) };
  }

  /** Chain numbers from Blockchair, kept for 10 minutes. */
  async chain({ force = false } = {}) {
    const saved = this.chainMem || this.db.get('chain');
    if (saved && !force && this.now() - saved.at < 10 * 60000) { this.chainMem = saved; return { ok: true, ...saved }; }
    if ((this.down.get('blockchair') || 0) > this.now()) return saved ? { ok: true, stale: true, ...saved } : { ok: false };
    try {
      const data = parseChain(await this.get(CHAIN_URL));
      this.chainMem = { at: this.now(), data };
      this.db.set('chain', this.chainMem);
      return { ok: true, ...this.chainMem };
    } catch (e) {
      if (e.status === 402 || e.status === 429 || e.status === 430) this.down.set('blockchair', this.now() + 15 * 60000);
      return saved ? { ok: true, stale: true, ...saved } : { ok: false };
    }
  }
}
