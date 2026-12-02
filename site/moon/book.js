// Doge Moon: the order book, the trades tape and the live market-data stream. Read-only market data from Binance's
// public market-data host (data-api / data-stream.binance.vision, CC BY-NC-SA 4.0 like its candles). We are not an
// exchange: nothing here places orders. Pure maths first (unit-tested), then the websocket with reconnect and pause.

/** Binance depth answer ({bids:[[price, qty]], asks:[[price, qty]]}, REST or the depth20 stream) -> numbers,
 *  bids best (highest) first, asks best (lowest) first; zero or broken levels dropped. */
export function parseDepth(body) {
  if (!body || !Array.isArray(body.bids) || !Array.isArray(body.asks)) throw new Error('shape');
  const side = (rows, desc) => rows.map((r) => [Number(r[0]), Number(r[1])]).filter(([p, q]) => p > 0 && q > 0).sort((a, b) => (desc ? b[0] - a[0] : a[0] - b[0]));
  return { bids: side(body.bids, true), asks: side(body.asks, false), id: body.lastUpdateId ?? null };
}

/** Spread, mid price and the depth within 1% of the mid on each side (in DOGE and in the quote currency). */
export function bookStats(book, band = 0.01) {
  if (!book || !book.bids.length || !book.asks.length) return null;
  const bid = book.bids[0][0], ask = book.asks[0][0], mid = (bid + ask) / 2;
  const depth = (levels, inside) => levels.reduce((s, [p, q]) => (inside(p) ? { doge: s.doge + q, quote: s.quote + p * q } : s), { doge: 0, quote: 0 });
  const bids = depth(book.bids, (p) => p >= mid * (1 - band)), asks = depth(book.asks, (p) => p <= mid * (1 + band));
  // how far the visible book reaches; if it ends inside the band the 1% figure is a lower bound
  const bidsShort = book.bids[book.bids.length - 1][0] > mid * (1 - band), asksShort = book.asks[book.asks.length - 1][0] < mid * (1 + band);
  return { bid, ask, mid, spread: ask - bid, spreadPct: (ask - bid) / mid, bids, asks, bidsShort, asksShort };
}

/** The average price of taking `size` DOGE from the book levels (asks to buy, bids to sell), level by level.
 *  {avg, worst, cost, filled, complete, impact} where impact = avg / best price - 1. */
export function averageFill(levels, size) {
  if (!levels || !levels.length || !(size > 0)) return null;
  let left = size, cost = 0, worst = levels[0][0];
  for (const [p, q] of levels) {
    if (left <= 0) break;
    const take = Math.min(q, left);
    cost += take * p; left -= take; worst = p;
  }
  const filled = size - left;
  if (!(filled > 0)) return null;
  const avg = cost / filled;
  return { avg, worst, cost, filled, complete: left <= 1e-9, impact: avg / levels[0][0] - 1 };
}

/** Cumulative depth for the depth chart: [[price, cumulative DOGE]] each side, out to `band` from the mid. */
export function depthCurve(book, band = 0.02) {
  const s = bookStats(book); if (!s) return null;
  const run = (levels, keep) => { let sum = 0; const out = []; for (const [p, q] of levels) { if (!keep(p)) break; sum += q; out.push([p, sum]); } return out; };
  return { mid: s.mid, bids: run(book.bids, (p) => p >= s.mid * (1 - band)), asks: run(book.asks, (p) => p <= s.mid * (1 + band)), band };
}

/** One trade from Binance (aggTrade stream/REST or trade stream): {id, t, p, q, side}. side is the taker's:
 *  'buy' when the buyer took the offer (m = false: the buyer was not the maker), 'sell' otherwise. */
export function parseTrade(x) {
  if (!x) throw new Error('shape');
  const p = Number(x.p ?? x.price), q = Number(x.q ?? x.qty), t = Number(x.T ?? x.time);
  const m = x.m ?? x.isBuyerMaker;
  if (!(p > 0) || !(q > 0) || !Number.isFinite(t)) throw new Error('shape');
  return { id: x.a ?? x.t ?? x.id, t, p, q, side: m ? 'sell' : 'buy' };
}

/** A mini ticker from the stream (24hrMiniTicker): {sym, price, open, high, low, volume, volumeQuote, change}. */
export function parseMini(x) {
  const price = Number(x.c), open = Number(x.o);
  if (!x || !x.s || !(price > 0)) throw new Error('shape');
  return { sym: x.s, price, open, high: Number(x.h), low: Number(x.l), volume: Number(x.v), volumeQuote: Number(x.q), change: open > 0 ? price / open - 1 : null };
}

/** Reconnect delays after the stream drops: 1, 2, 4, 8, 16, then every 30 seconds. */
export const backoff = (n) => Math.min(30000, 1000 * 2 ** Math.max(0, n));

/** The live stream. One websocket for the selected pair's trades and book and the watchlist tickers.
 *  It reconnects with growing pauses, stops while the tab is hidden (pause/resume), and never throws. */
export class LiveFeed {
  constructor({ base, WS = globalThis.WebSocket, onMessage = () => {}, onState = () => {}, timers = globalThis } = {}) {
    this.base = base; this.WS = WS; this.onMessage = onMessage; this.onState = onState; this.timers = timers;
    this.streams = []; this.ws = null; this.tries = 0; this.timer = null; this.paused = false; this.state = 'off'; this.opened = 0;
  }
  setState(s, info) { this.state = s; this.onState(s, info); }
  /** Connect to these stream names (e.g. ['dogeusdt@aggTrade', 'dogeusdt@depth20@1000ms']). Same list: nothing happens. */
  start(streams) {
    const same = streams.join('/') === this.streams.join('/');
    this.streams = streams.slice();
    if (same && this.ws && this.state !== 'off') return;
    this.close(); this.tries = 0;
    if (!this.paused) this.connect();
  }
  connect() {
    if (!this.WS || !this.streams.length) { this.setState('unavailable'); return; }
    this.clearTimer();
    let ws;
    try { ws = new this.WS(this.base + this.streams.join('/')); } catch { this.retry(); return; }
    this.ws = ws; this.setState('connecting');
    ws.onopen = () => { if (ws !== this.ws) return; this.opened++; this.setState('live'); };
    ws.onmessage = (ev) => {
      if (ws !== this.ws) return;
      this.tries = 0;
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m && m.stream && m.data) { try { this.onMessage(m.stream, m.data); } catch { /* a bad message never stops the feed */ } }
    };
    ws.onerror = () => { /* followed by close */ };
    ws.onclose = () => { if (ws !== this.ws) return; this.ws = null; if (!this.paused) this.retry(); };
  }
  retry() {
    this.clearTimer();
    const wait = backoff(this.tries++);
    this.setState('waiting', wait);
    this.timer = this.timers.setTimeout(() => { this.timer = null; if (!this.paused) this.connect(); }, wait);
  }
  clearTimer() { if (this.timer) { this.timers.clearTimeout(this.timer); this.timer = null; } }
  close() {
    this.clearTimer();
    const ws = this.ws; this.ws = null;
    if (ws) { try { ws.onclose = null; ws.close(); } catch { /* already closed */ } }
  }
  /** Tab hidden: close the socket and do not reconnect until resume(). */
  pause() { if (this.paused) return; this.paused = true; this.close(); this.setState('paused'); }
  resume() { if (!this.paused) return; this.paused = false; this.tries = 0; if (this.streams.length) this.connect(); }
  stop() { this.streams = []; this.close(); this.setState('off'); }
}
