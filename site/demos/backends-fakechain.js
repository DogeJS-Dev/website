// A tiny pretend blockchain for the demos. No network, no real coins.
// It speaks the ChainBackend shape from @dogejs/backends so the real watchAddress,
// FallbackBackend and <doge-pay> can run against it.
import { BackendError } from '../lib/backends.js?v=202612030843';

const KOINU = 100000000n;
export const koinuFromDoge = (doge) => BigInt(Math.round(doge * 100)) * (KOINU / 100n);

function randomHex(bytes) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

export class FakeChain {
  constructor({ address, tip = 5000000, name = 'simulated' } = {}) {
    this.address = address;
    this.name = name;
    this.tip = tip;
    this.txs = []; // { txid, valueKoinu, height|null, blockHash|null, blockTime|null }
    this.failing = false;
    this.network = 'mainnet'; // what getNetwork() reports; set 'testnet' to simulate a source on another network
    this.failMessage = 'simulated network failure';
    this.requests = 0;
  }

  reset(tip = 5000000) {
    this.tip = tip;
    this.txs = [];
    this.failing = false;
  }

  addPayment(valueKoinu) {
    const tx = { txid: randomHex(32), valueKoinu, height: null, blockHash: null, blockTime: null };
    this.txs.push(tx);
    return tx;
  }

  /** Mine n blocks. Unconfirmed payments go into the first one. */
  mine(n = 1) {
    for (let i = 0; i < n; i++) {
      this.tip += 1;
      for (const tx of this.txs) {
        if (tx.height === null) {
          tx.height = this.tip;
          tx.blockHash = randomHex(32);
          tx.blockTime = Math.floor(Date.now() / 1000);
        }
      }
    }
  }

  confirmedTxs() {
    return this.txs.filter((t) => t.height !== null);
  }

  /** The newest confirmed payment goes back to the mempool ('unconfirmed'). */
  reorgToMempool() {
    const t = this.confirmedTxs().sort((a, b) => b.height - a.height)[0];
    if (!t) return null;
    t.height = null;
    t.blockHash = null;
    t.blockTime = null;
    return t;
  }

  /** The newest confirmed payment is now in a different block ('block-changed'). */
  reorgToOtherBlock() {
    const t = this.confirmedTxs().sort((a, b) => b.height - a.height)[0];
    if (!t) return null;
    t.blockHash = randomHex(32);
    t.blockTime = Math.floor(Date.now() / 1000);
    return t;
  }

  /** The newest payment vanishes from the chain ('disappeared'). */
  reorgDrop() {
    const t = [...this.txs].sort((a, b) => (b.height ?? Infinity) - (a.height ?? Infinity))[0];
    if (!t) return null;
    this.txs = this.txs.filter((x) => x !== t);
    return t;
  }

  toTransaction(t) {
    return {
      txid: t.txid,
      outputs: [{ index: 0, valueKoinu: t.valueKoinu, address: this.address }],
      status:
        t.height === null
          ? { confirmed: false }
          : { confirmed: true, blockHeight: t.height, blockHash: t.blockHash, blockTime: t.blockTime },
    };
  }

  /** A ChainBackend for watchAddress / <doge-pay>. */
  backend() {
    const chain = this;
    const guard = () => {
      chain.requests += 1;
      if (chain.failing) throw new BackendError('NETWORK', `${chain.name}: ${chain.failMessage}`);
    };
    const unsupported = (m) => async () => {
      throw new BackendError('UNSUPPORTED', `${chain.name}: ${m} is not part of this simulation.`);
    };
    return {
      name: chain.name,
      capabilities: {
        getTipHeight: true,
        getAddressUtxos: false,
        getAddressTransactions: true,
        getTransaction: true,
        getRawTransaction: false,
        broadcastTransaction: false,
        getFeeEstimates: false,
        getNetwork: true,
      },
      async getNetwork() {
        guard();
        return chain.network;
      },
      async getTipHeight() {
        guard();
        return chain.tip;
      },
      async getAddressTransactions(address) {
        guard();
        if (address !== chain.address) return [];
        const mempool = chain.txs.filter((t) => t.height === null);
        const confirmed = chain.confirmedTxs().sort((a, b) => b.height - a.height);
        return [...mempool, ...confirmed].map((t) => chain.toTransaction(t));
      },
      async getTransaction(txid) {
        guard();
        const t = chain.txs.find((x) => x.txid === txid);
        return t ? chain.toTransaction(t) : null;
      },
      getAddressUtxos: unsupported('getAddressUtxos'),
      getRawTransaction: unsupported('getRawTransaction'),
      broadcastTransaction: unsupported('broadcastTransaction'),
      getFeeEstimates: unsupported('getFeeEstimates'),
    };
  }
}

/** Show a detail object with bigint as 123n, one field per line. */
export function detailLines(detail) {
  const out = [];
  for (const [k, v] of Object.entries(detail)) {
    let s;
    if (typeof v === 'bigint') s = `${v}n`;
    else if (Array.isArray(v)) s = `[${v.map((x) => JSON.stringify(x)).join(', ')}]`;
    else if (v instanceof Error) s = `${v.name}: ${v.message}`;
    else if (v && typeof v === 'object') s = k === 'transaction' ? '{ txid, outputs, status }' : JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? `${x}n` : x));
    else s = typeof v === 'string' ? JSON.stringify(v) : String(v);
    out.push([k, s]);
  }
  return out;
}

export function shortId(txid) {
  return `${txid.slice(0, 8)}...`;
}
