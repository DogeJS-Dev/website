// The header check behind the "Check a real block header in your browser" demo.
// It calls the real verification code from @dogejs/node (bundled in ../lib/node-verify.js):
// header parsing, the scrypt proof of work, compact target maths and the AuxPoW check.
// It runs inside a Web Worker (node-verify-worker.js) so the page never freezes.
// If a Worker cannot start, the page imports this file and runs it on the main thread instead.
import * as V from '../lib/node-verify.js?v=202612022116';

// The ten steps of CAuxPow::check, in the order the package runs them (auxpow.ts, from Core's auxpow.cpp:80-161).
export const AUXPOW_STEPS = [
  { label: 'The parent coinbase has index 0 ("is a generate")', match: ['not a generate'] },
  { label: "The parent block does not use our chain ID (0x62)", match: ['has our chain ID'] },
  { label: 'The chain merkle branch is at most 30 hashes long', match: ['branch too long'] },
  { label: "The coinbase is in the parent block's merkle tree", match: ['merkle root incorrect'] },
  { label: 'The coinbase has an input', match: ['no inputs'] },
  { label: "Our block hash (through the chain branch) is inside the coinbase", match: ['missing chain merkle root in'] },
  { label: 'The marker fa be 6d 6d appears once, right before that hash', match: ['Multiple merged mining', 'not just before', 'must start in the first 20'] },
  { label: 'The tree size and nonce bytes follow the hash', match: ['missing chain merkle tree size'] },
  { label: 'The tree size equals 2 to the power of the branch length', match: ['size does not match'] },
  { label: 'Our slot in the tree matches the index worked out from the nonce', match: ['wrong index'] },
];

const hex = V.bytesToHex;
const hexOf = (n, width) => '0x' + n.toString(16).padStart(width, '0');

function bitLength(n) {
  return n === 0n ? 0 : n.toString(2).length;
}

/** Verifies one raw header (80 bytes, plus the AuxPoW proof for merged-mined blocks). Returns plain data. */
export function verifyRaw(raw) {
  const t0 = performance.now();
  const out = { checks: [], fields: null, pow: null, aux: null, verdict: null, ms: {} };
  const add = (id, ok, label, detail) => out.checks.push({ id, ok, label, detail: detail || '' });

  let header;
  try {
    header = V.parseBlockHeader(raw);
  } catch (e) {
    add('parse', false, 'Parse the header', e.message);
    out.verdict = { ok: false, text: `Could not parse: ${e.message}` };
    out.ms.total = performance.now() - t0;
    return out;
  }
  add('parse', true, 'Parse the header', `${V.HEADER_SIZE} bytes${header.auxpow ? ' plus an AuxPoW proof of ' + (raw.length - V.HEADER_SIZE) + ' bytes' : ''}`);

  const hash = V.headerHash(header);
  const version = header.version | 0;
  out.fields = {
    version,
    versionHex: '0x' + (version >>> 0).toString(16).padStart(8, '0'),
    baseVersion: V.getBaseVersion(version),
    chainId: V.getChainId(version),
    auxpowFlag: V.isAuxpowVersion(version),
    legacy: V.isLegacyVersion(version),
    prevHash: V.hashToHex(header.prevHash),
    merkleRoot: V.hashToHex(header.merkleRoot),
    time: header.time,
    bits: header.bits >>> 0,
    bitsHex: '0x' + (header.bits >>> 0).toString(16).padStart(8, '0'),
    nonce: header.nonce >>> 0,
    hash: V.hashToHex(hash),
    hasAuxpow: Boolean(header.auxpow),
  };
  if (header.auxpow) {
    const a = header.auxpow;
    out.fields.parent = {
      version: a.parentBlock.version | 0,
      time: a.parentBlock.time,
      nonce: a.parentBlock.nonce >>> 0,
      hash: V.hashToHex(V.headerHash(a.parentBlock)),
      coinbaseTxid: V.hashToHex(a.coinbaseTx.txid),
      chainBranchLength: a.chainMerkleBranch.length,
      chainIndex: a.chainIndex,
    };
  }

  // Proof of work: scrypt of the block itself, or of the parent (Litecoin) block for merged-mined blocks.
  const t1 = performance.now();
  const pre = V.powPreimage(header);
  const powHash = V.powHash(pre);
  out.ms.scrypt = performance.now() - t1;
  const { target, negative, overflow } = V.compactToTarget(header.bits);
  const powNum = V.hashToBigInt(powHash);
  const limit = V.mainnetParams.powLimit;
  const meets = V.checkProofOfWork(powHash, header.bits, limit);
  out.pow = {
    onParent: Boolean(header.auxpow),
    scryptHex: hexOf(powNum, 64),
    targetHex: hexOf(target, 64),
    hashBits: bitLength(powNum),
    targetBits: bitLength(target),
    limitBits: bitLength(limit),
    ratio: target === 0n ? 0 : Number((powNum * 1000000n) / target) / 1000000,
    negative,
    overflow,
    meets,
    difficulty: V.difficulty(header.bits),
  };
  add('pow', meets, header.auxpow ? "Scrypt hash of the parent (Litecoin) block is at or below the target" : 'Scrypt hash of this header is at or below the target', meets ? 'hash <= target' : 'hash is above the target');

  // AuxPoW: run the real check and tick the steps it got through.
  if (header.auxpow) {
    let failedAt = -1;
    let message = '';
    try {
      V.checkAuxPow(header.auxpow, hash, V.getChainId(version), { strictChainId: V.mainnetParams.strictChainId });
    } catch (e) {
      message = e.message;
      failedAt = AUXPOW_STEPS.findIndex((s) => s.match.some((m) => message.includes(m)));
      if (failedAt === -1) failedAt = AUXPOW_STEPS.length - 1;
    }
    out.aux = { failedAt, message, steps: AUXPOW_STEPS.map((s, i) => ({ label: s.label, state: failedAt === -1 || i < failedAt ? 'ok' : i === failedAt ? 'fail' : 'skip' })) };
    add('aux', failedAt === -1, 'AuxPoW proof (10 steps)', failedAt === -1 ? 'all steps pass' : message);
  }

  // The package's own combined rule, exactly as the header sync applies it (chain ID rule, PoW, AuxPoW).
  let verdictError = '';
  try {
    V.checkAuxPowProofOfWork(header, V.mainnetParams);
  } catch (e) {
    verdictError = e.message;
  }
  out.verdict = verdictError ? { ok: false, text: verdictError } : { ok: true, text: 'checkAuxPowProofOfWork() accepted this header' };
  out.ms.total = performance.now() - t0;
  return out;
}

/** Hashes `count` copies of the header with different nonces, to show how fast scrypt runs here. */
export function speedTest(raw80, count, onProgress) {
  const buf = raw80.slice(0, V.HEADER_SIZE);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const t0 = performance.now();
  for (let i = 0; i < count; i++) {
    view.setUint32(76, i, true);
    V.powHash(buf);
    if (onProgress && i % 50 === 49) onProgress(i + 1);
  }
  const ms = performance.now() - t0;
  return { count, ms, perSecond: Math.round((count * 1000) / ms) };
}
