// Demo data for the /core/ page: a throwaway testnet key and coins that do not exist.
// Everything is made in the browser and kept in memory. Nothing is stored or sent.
import {
  HDNode, generateMnemonic, bip44Path, testnet, mainnet, addressToScript, parseDoge,
  encodeTransactionHex, getTxid, DogeError, p2pkhAddress,
} from '../lib/core.js?v=202612022138';

let cached = null;

/** One demo key (testnet) per page load. */
export function demo() {
  if (cached) return cached;
  const root = HDNode.fromMnemonic(generateMnemonic(), { network: testnet });
  const node = (change, index) => root.derive(bip44Path({ network: testnet, change, index }));
  const me = node(0, 0);
  cached = {
    root,
    wif: me.toWif(),
    address: me.toAddress(),
    mainnetAddress: p2pkhAddress(me.publicKey, mainnet),
    changeAddress: node(1, 0).toAddress(),
    shopAddress: node(0, 1).toAddress(),
  };
  return cached;
}

/** Coins that look real but do not exist: each one carries its full previous transaction. */
export function makeCoins(values, address) {
  const script = addressToScript(address, testnet);
  return values.map((value, i) => {
    const earlier = {
      version: 1,
      locktime: 0,
      inputs: [{ txid: (0xb0 + i).toString(16).repeat(32), vout: 0, scriptSig: new Uint8Array(), sequence: 0xffffffff }],
      outputs: [{ value: parseDoge(value), script }],
    };
    return { txid: getTxid(earlier), vout: 0, value: parseDoge(value), script, prevTxHex: encodeTransactionHex(earlier) };
  });
}

export function describeError(e) {
  if (e instanceof DogeError) return { code: e.code, message: e.message };
  return { code: 'ERROR', message: String((e && e.message) || e) };
}

export { mainnet, testnet };
