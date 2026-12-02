// Example stage for /node/. Three tabs. The first two run the real verification code of @dogejs/node
// (bundled in ../lib/node-verify.js) on real Dogecoin mainnet block headers. The third is a simulated sync.
import { merkleBranch, checkMerkleBranch, hashPair, hexToHash, hashToHex } from '../lib/node-verify.js?v=202612021611';
import { BLOCKS } from './node-data.js?v=202612021611';
import { verifyRaw } from './node-verify-run.js?v=202612021611';
import { $, h, clear, kv, setCode, initTabs, fmtInt, short, colorStaticCode, modal, verdict, card, copyButton, toHex } from './d2-kit.js?v=202612021611';

const doneBtn = (m) => { const b = h('button', { type: 'button', class: 'u-btn sm accent', text: 'Done' }); b.addEventListener('click', m.close); return b; };

const hexToBytes = (hex) => Uint8Array.from(hex.match(/../g), (x) => parseInt(x, 16));
const byHeight = (v) => BLOCKS.find((b) => String(b.height) === String(v));

const detailsModal = modal({ id: 'v-modal', title: 'Header details', wide: true, body: [] });
function openDetails(b, r, raw, opener) {
  const f = r.fields;
  const body = detailsModal.body;
  clear(body).append(
    kv([
      ['Height', fmtInt(b.height)],
      ['Block hash', f.hash],
      ['Previous block', f.prevHash],
      ['Merkle root', f.merkleRoot],
      ['Version', `${f.versionHex}${f.auxpowFlag ? ' (merged mining)' : ''}`],
      ['Bits', f.bitsHex],
      ['Nonce', String(f.nonce)],
      ...(f.parent ? [['Parent block', f.parent.hash], ['Chain index', String(f.parent.chainIndex)]] : []),
    ]),
  );
  if (r.aux) {
    body.append(h('div', { class: 'd2-spacer' }), h('p', { class: 'd2-rcpt-title', text: 'Merged-mining proof, 10 steps' }),
      h('ul', { class: 'u-checklist small' }, r.aux.steps.map((st) => h('li', { class: st.state === 'ok' ? '' : st.state === 'fail' ? 'bad' : 'skip', text: st.label }))));
  }
  body.append(h('div', { class: 'd2-spacer' }), h('p', { class: 'd2-rcpt-title', text: 'First 80 bytes of the header' }), h('pre', { class: 'd2-pre', tabindex: '0', text: toHex(raw.slice(0, 80)) }));
  detailsModal.dialog.querySelector('.m-foot')?.remove();
  detailsModal.dialog.append(h('div', { class: 'm-foot' }, copyButton(() => toHex(raw.slice(0, 80)), { label: 'Copy header hex' }), doneBtn(detailsModal)));
  detailsModal.open(opener);
}

/* 1. Verify a real block */
function verifyTab() {
  const sel = $('v-block');
  const tamper = $('v-tamper');
  const out = $('v-out');
  const code = $('v-code');
  const PICK = [
    [0, 'genesis block'], [145000, 'first DigiShield block'], [371337, 'first merged-mined block'],
    [1000000, 'merged-mined'], [3000000, 'merged-mined'], [5322720, 'merged-mined'],
  ];
  for (const [height, note] of PICK) sel.append(h('option', { value: String(height), text: `Block ${fmtInt(height)}, ${note}` }));
  sel.value = '371337';
  function render() {
    const b = byHeight(sel.value);
    const raw = hexToBytes(b.rawHeader);
    const bad = tamper.getAttribute('aria-pressed') === 'true';
    if (bad) raw[76] ^= 1;
    const r = verifyRaw(raw);
    const f = r.fields;
    const ok = r.verdict.ok;
    const rows = [['Block hash', short(f.hash, 14, 10)], ['Time', new Date(f.time * 1000).toISOString().replace('.000Z', ' UTC')], ['Difficulty', r.pow ? Number(r.pow.difficulty).toLocaleString('en-US', { maximumSignificantDigits: 6 }) : ''], ['Header', `${raw.length} bytes${f.hasAuxpow ? ', with merged-mining proof' : ''}`]];
    const items = r.checks.map((c) => h('li', { class: c.ok ? '' : 'bad' }, h('div', {}, c.label, c.detail ? h('small', { text: c.detail }) : null)));
    items.push(h('li', { class: ok ? '' : 'bad' }, h('div', {}, 'Accepted by checkAuxPowProofOfWork()', h('small', { text: ok ? 'The same rule the header sync applies' : r.verdict.text.slice(0, 160) }))));
    const detailsBtn = h('button', { type: 'button', class: 'u-btn alt sm', id: 'v-details', text: 'Details' });
    detailsBtn.addEventListener('click', () => openDetails(b, r, raw, detailsBtn));
    const res = card(
      verdict(ok ? 'ok' : 'bad', ok ? 'Block accepted' : 'Block rejected', ok ? `Block ${fmtInt(b.height)}: proof of work${f.hasAuxpow ? ' and merged-mining proof' : ''} check out.` : `Block ${fmtInt(b.height)} fails the check${bad ? ' after one bit was changed' : ''}.`),
      kv(rows),
      h('ul', { class: 'u-checklist small' }, items),
    );
    res.querySelector('.d2-verdict').classList.add('big');
    res.append(h('div', { class: 'd2-res-foot' }, h('span', { class: 'u-help', text: `Checked in ${Math.max(1, Math.round(r.ms.total))} ms in your browser.` }), detailsBtn));
    clear(out).append(res);
    setCode(code,
`import { parseBlockHeader, headerHash, hashToHex, checkAuxPowProofOfWork, mainnetParams, hexToBytes }
  from '@dogejs/node/verify';

// Real mainnet block ${fmtInt(b.height)}, as sent on the wire:
// ${raw.length} bytes, ${b.rawHeader.slice(0, 24)}...
const raw = hexToBytes(rawHex);${bad ? '\nraw[76] ^= 1;                  // change one bit of the nonce' : ''}
const header = parseBlockHeader(raw);

hashToHex(headerHash(header));
// ${f.hash.slice(0, 32)}...

checkAuxPowProofOfWork(header, mainnetParams);
// ${r.verdict.ok ? 'returns: the work and the proof are valid' : `throws NodeError: ${r.verdict.text.slice(0, 90)}`}`);
  }
  sel.addEventListener('change', render);
  tamper.addEventListener('click', () => {
    const on = tamper.getAttribute('aria-pressed') !== 'true';
    tamper.setAttribute('aria-pressed', String(on));
    tamper.textContent = on ? 'Undo the change' : 'Change one bit';
    render();
  });
  document.addEventListener('node-show-block', (e) => {
    sel.value = String(e.detail.height);
    if (sel.value !== String(e.detail.height)) { sel.append(h('option', { value: String(e.detail.height), text: `Block ${fmtInt(e.detail.height)}` })); sel.value = String(e.detail.height); }
    tamper.setAttribute('aria-pressed', 'false');
    tamper.textContent = 'Change one bit';
    stage.show(0);
    render();
  });
  render();
}

/* 2. Check a merkle proof */
function merkleTab() {
  const sel = $('m-block');
  const tamper = $('m-tamper');
  const tree = $('m-tree');
  const out = $('m-out');
  const code = $('m-code');
  const choices = BLOCKS.filter((b) => b.txids && b.txids.length >= 4 && b.txids.length <= 8);
  for (const b of choices) sel.append(h('option', { value: String(b.height), text: `Block ${fmtInt(b.height)}, ${b.txids.length} transactions` }));
  sel.value = '371337';
  let index = 1;
  const levelsOf = (leaves) => {
    const levels = [leaves];
    let level = leaves;
    while (level.length > 1) {
      const next = [];
      for (let i = 0; i < level.length; i += 2) next.push(hashPair(level[i], level[Math.min(i + 1, level.length - 1)]));
      levels.push(next);
      level = next;
    }
    return levels;
  };
  function render() {
    const b = byHeight(sel.value);
    const leaves = b.txids.map((t) => hexToHash(t));
    index = Math.min(index, leaves.length - 1);
    const bad = tamper.getAttribute('aria-pressed') === 'true';
    const levels = levelsOf(leaves);
    const proof = merkleBranch(leaves, index).map((x) => x.slice());
    if (bad && proof.length) proof[0][0] ^= 1;
    const computed = checkMerkleBranch(leaves[index], proof, index);
    const ok = hashToHex(computed) === b.merkleroot;
    const pathIdx = levels.map((_, k) => index >> k);
    clear(tree);
    for (let k = levels.length - 1; k >= 0; k--) {
      const row = h('div', { class: 'd2-lvl', role: 'group', 'aria-label': k === levels.length - 1 ? 'merkle root' : k === 0 ? 'transactions' : `level ${k}` });
      levels[k].forEach((node, i) => {
        const cover = Math.min((i + 1) * 2 ** k, leaves.length) - i * 2 ** k;
        const onPath = pathIdx[k] === i;
        const sib = k < levels.length - 1 && Math.min(pathIdx[k] ^ 1, levels[k].length - 1) === i && !onPath;
        const cls = `d2-node${onPath ? ' onpath' : ''}${sib ? ' sib' : ''}${k === levels.length - 1 ? ' root' : ''}${onPath && bad && k > 0 ? ' wrong' : ''}`;
        const label = k === 0 ? `tx ${i}` : k === levels.length - 1 ? 'root' : 'hash';
        const kids = [h('b', { text: label }), hashToHex(node).slice(0, 6)];
        const el = k === 0
          ? h('button', { type: 'button', class: cls, 'aria-pressed': String(onPath), 'data-i': i, 'aria-label': `Prove transaction ${i}` }, ...kids)
          : h('div', { class: cls }, ...kids);
        el.style.flexGrow = String(cover);
        row.append(el);
      });
      tree.append(row);
    }
    tree.querySelectorAll('button[data-i]').forEach((btn) => btn.addEventListener('click', () => { index = Number(btn.dataset.i); tamper.setAttribute('aria-pressed', 'false'); tamper.textContent = 'Change one byte'; render(); btn.focus(); }));
    clear(out).append(
      card(verdict(ok ? 'ok' : 'bad', ok ? 'Proof valid' : 'Proof invalid', ok ? `Transaction ${index} leads to the merkle root in the header.` : 'The result does not match the merkle root in the header.')),
      h('p', { class: 'u-help', text: 'Filled boxes are the path from your transaction. Dashed boxes are the neighbour hashes the proof carries.' }),
    );
    setCode(code,
`import { merkleBranch, checkMerkleBranch, hexToHash, hashToHex } from '@dogejs/node/verify';

// transaction ids of real mainnet block ${fmtInt(b.height)}, and the merkle root from its header
const txids = [${b.txids.map((t) => `'${t.slice(0, 8)}...'`).join(', ')}];
const headerRoot = '${b.merkleroot.slice(0, 16)}...';

const index = ${index};
const leaves = txids.map(hexToHash);
const branch = merkleBranch(leaves, index);  // the neighbour hashes a server would send${bad ? '\nbranch[0][0] ^= 1;                           // change one byte of the proof' : ''}
const root = checkMerkleBranch(leaves[index], branch, index);
hashToHex(root) === headerRoot;              // ${ok}`);
  }
  sel.addEventListener('change', () => { index = 1; tamper.setAttribute('aria-pressed', 'false'); tamper.textContent = 'Change one byte'; render(); });
  tamper.addEventListener('click', () => {
    const on = tamper.getAttribute('aria-pressed') !== 'true';
    tamper.setAttribute('aria-pressed', String(on));
    tamper.textContent = on ? 'Undo the change' : 'Change one byte';
    render();
  });
  render();
}

/* 3. Follow a sync (simulated) */
function syncTab() {
  const PEER = '203.0.113.7:22556';
  const TOP = 7;
  const HAVE = 2;
  const BAD = 5;
  const chain = $('s-chain');
  const title = $('s-title');
  const text = $('s-text');
  const wire = $('s-wire');
  const count = $('s-count');
  const next = $('s-next');
  const back = $('s-back');
  const badBox = $('s-bad');
  let step = 0;
  let log = [];
  const heights = Array.from({ length: TOP + 1 }, (_, i) => i);
  const frames = (bad) => {
    const st = (f) => Object.fromEntries(heights.map((i) => [i, f(i)]));
    const base = (i) => (i <= HAVE ? 'ok' : '');
    const out = [
      { t: 'Start', x: `The node has verified headers 0 to ${HAVE}. A simulated peer says it has more.`, w: '', s: st(base) },
      { t: 'Connect', x: 'The node opens a connection and both sides exchange version and verack.', w: `node -> ${PEER}: version\n${PEER} -> node: version, height ${TOP}\nboth: verack`, s: st(base) },
      { t: 'Ask for headers', x: 'The node sends getheaders with a locator: a short list of hashes from its tip back toward genesis.', w: `node -> ${PEER}: getheaders`, s: st(base) },
      { t: 'Headers arrive', x: `The peer sends ${TOP - HAVE} headers in one message. They are only claims so far.`, w: `${PEER} -> node: headers (${TOP - HAVE})`, s: st((i) => (i <= HAVE ? 'ok' : 'recv')) },
    ];
    if (!bad) {
      out.push({ t: 'Check every header', x: 'For each header the node checks proof of work, the difficulty rule, the timestamp and the link to the previous header.', w: '', s: st((i) => (i <= HAVE ? 'ok' : 'chk')) });
      out.push({ t: 'Store them', x: 'Every header passed, so all of them are stored. The node is synced when enough peers have nothing more to offer.', w: `peer ${PEER}: synced to height ${TOP}`, s: st(() => 'ok') });
    } else {
      out.push({ t: 'A header fails', x: `The header at height ${BAD} has a hash above its target. The proof of work is not real.`, w: `invalid header: high-hash`, s: st((i) => (i <= HAVE ? 'ok' : i < BAD ? 'ok' : i === BAD ? 'bad' : 'recv')) });
      out.push({ t: 'Disconnect and ban', x: `The node drops the peer and throws away the bad header and the ones after it. Headers ${HAVE + 1} to ${BAD - 1} were already checked, so they stay.`, w: `peer ${PEER} closed and banned`, s: st((i) => (i <= BAD - 1 ? 'ok' : 'gone')) });
    }
    return out;
  };
  function render() {
    const fr = frames(badBox.checked);
    step = Math.min(step, fr.length - 1);
    const f = fr[step];
    clear(chain);
    heights.forEach((i) => chain.append(h('div', { class: `d2-blk ${f.s[i]}` }, h('b', { text: String(i) }), f.s[i] || 'none')));
    title.textContent = f.t;
    text.textContent = f.x;
    wire.textContent = f.w;
    count.textContent = `Step ${step + 1} of ${fr.length}`;
    $('s-bar').style.setProperty('--w', `${Math.round(((step + 1) / fr.length) * 100)}%`);
    $('s-barlabel').textContent = `${Math.round(((step + 1) / fr.length) * 100)}%`;
    $('s-prog').setAttribute('aria-valuenow', String(Math.round(((step + 1) / fr.length) * 100)));
    const fin = $('s-final');
    clear(fin);
    if (step === fr.length - 1) {
      const bad = badBox.checked;
      fin.append(card(
        bad ? verdict('bad', 'Peer banned', `The header at height ${BAD} failed proof of work. Headers ${HAVE + 1} to ${BAD - 1} stay.`) : verdict('ok', `Synced to height ${TOP}`, `${TOP - HAVE} new headers verified and stored.`),
        h('ul', { class: 'u-checklist small' },
          h('li', { text: 'Connected and exchanged version and verack' }),
          h('li', { text: `Received ${TOP - HAVE} headers with getheaders` }),
          h('li', { class: bad ? 'bad' : '', text: bad ? `Header ${BAD} rejected: high-hash` : 'Every header passed proof of work, difficulty, time and link checks' }),
          h('li', { class: bad ? 'skip' : '', text: bad ? 'Remaining headers thrown away' : `Stored: chain height is now ${TOP}` })),
      ));
    }
    log = fr.slice(0, step + 1).filter((x) => x.w).map((x) => x.w);
    back.disabled = step === 0;
    next.disabled = step === fr.length - 1;
  }
  next.addEventListener('click', () => { step += 1; render(); });
  back.addEventListener('click', () => { step -= 1; render(); });
  $('s-restart').addEventListener('click', () => { step = 0; render(); });
  badBox.addEventListener('change', () => { step = 0; render(); });
  const wm = modal({ id: 's-modal', title: 'Messages on the wire', wide: true, body: [] });
  $('s-details').addEventListener('click', () => {
    clear(wm.body).append(h('p', { class: 'u-help', text: `Simulated peer ${PEER}, up to step ${step + 1}.` }), h('pre', { class: 'd2-pre', tabindex: '0', text: log.join('\n\n') || 'Nothing sent yet.' }));
    wm.dialog.querySelector('.m-foot')?.remove();
    wm.dialog.append(h('div', { class: 'm-foot' }, doneBtn(wm)));
    wm.open($('s-details'));
  });
  render();
}

const stage = { show: () => {} };
verifyTab();
merkleTab();
syncTab();
Object.assign(stage, initTabs($('example')));
colorStaticCode();
