// The four examples in the docs of /core/: who pays the fee, 2-of-3 multisig, a transaction file, and units.
// All keys and coins are made up in this page on the Dogecoin test network. Nothing is sent anywhere.
import {
  HDNode, generateMnemonic, testnet, TransactionBuilder, buildSweep, signInputs, formatDoge, parseDoge, parseKoinu,
  multisigScript, p2shScriptForRedeemScript, p2shAddressFromScript, combineMultisigInput, inspectMultisigInput, verifyInput,
  createTxFile, serializeTxFile, parseTxFile, addTxFileSignatures, KOINU_PER_DOGE,
} from '../lib/core.js?v=202612010052';
import { $, h, clear, kv, head, setCode } from './d2-kit.js?v=202612010052';
import { demo, makeCoins, describeError } from './core-common.js?v=202612010052';

const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/* ---------- 1. Who pays the fee ---------- */
function feeExample() {
  const root = $('fee-demo');
  if (!root) return;
  const d = demo();
  const coins = makeCoins(['6', '4'], d.address);
  const amount = $('fee-amount');
  const radios = Array.from(root.querySelectorAll('input[name="fee-mode"]'));
  const bar = $('fee-bar');
  const legend = $('fee-legend');
  const out = $('fee-out');
  const code = $('fee-code');
  const mode = () => radios.find((r) => r.checked).value;
  const pct = (v, total) => `${total === 0n ? 0 : Number((v * 10000n) / total) / 100}%`;

  function render() {
    const m = mode();
    amount.disabled = m === 'sweep';
    const a = amount.value.trim();
    clear(out);
    clear(legend);
    const base = { network: testnet, requirePrevTx: true };
    let body;
    if (m === 'sweep') body = `const built = buildSweep({ network: testnet, requirePrevTx: true, utxos: coins, to: shopAddress });`;
    else body = `const built = new TransactionBuilder({ network: testnet, requirePrevTx: true${m === 'subtract' ? ', subtractFeeFrom: [0]' : ''} })\n  .addUtxo(coins[0]).addUtxo(coins[1])\n  .addOutput(shopAddress, parseDoge(${q(a)}))${m === 'subtract' ? ' // output 0 pays the fee' : ''}\n  .setChangeAddress(changeAddress)\n  .build();`;
    const lead = `import { TransactionBuilder, buildSweep, formatDoge, parseDoge, testnet } from '@dogejs/core';\n\n// coins: two made-up coins, 6 and 4 DOGE, each with its prevTxHex\n`;
    try {
      let built;
      if (m === 'sweep') built = buildSweep({ ...base, utxos: coins, to: d.shopAddress });
      else {
        const b = new TransactionBuilder(m === 'subtract' ? { ...base, subtractFeeFrom: [0] } : base);
        for (const c of coins) b.addUtxo(c);
        built = b.addOutput(d.shopAddress, parseDoge(a)).setChangeAddress(d.changeAddress).build();
      }
      const pay = built.tx.outputs[0].value;
      const change = built.changeIndex >= 0 ? built.tx.outputs[built.changeIndex].value : 0n;
      const total = built.inputTotal;
      for (const [cls, v] of [['pay', pay], ['chg', change], ['fee', built.fee]]) bar.querySelector(`.${cls}`).style.setProperty('--w', pct(v, total));
      const item = (cls, label, v) => h('li', { class: cls }, h('i'), `${label} `, h('b', { text: formatDoge(v) }));
      legend.append(item('pay', 'Recipient gets', pay), item('chg', 'Change', change), item('fee', 'Fee', built.fee));
      out.append(kv([
        ['Fee paid by', m === 'standard' ? 'You, on top of the payment' : m === 'subtract' ? 'The recipient, out of the payment' : 'The recipient, out of everything swept'],
        ['built.mode', `'${built.mode}'`],
        ['built.feeFromOutputs', `[${built.feeFromOutputs.join(', ')}]`],
      ]));
      setCode(code, `${lead}${body}\n\nbuilt.mode;                                    // '${built.mode}'\nbuilt.tx.outputs.map((o) => formatDoge(o.value)); // [${built.tx.outputs.map((o) => q(formatDoge(o.value))).join(', ')}]\nformatDoge(built.fee);                           // ${q(formatDoge(built.fee))}`);
    } catch (e) {
      const err = describeError(e);
      for (const cls of ['pay', 'chg', 'fee']) bar.querySelector(`.${cls}`).style.setProperty('--w', '0%');
      out.append(head('The builder said no', 'bad'), kv([['Code', err.code, 'bad'], ['Message', err.message]]));
      setCode(code, `${lead}${body}\n// throws DogeError ${err.code}\n// ${err.message}`);
    }
  }
  amount.addEventListener('input', render);
  radios.forEach((r) => r.addEventListener('change', render));
  render();
}

/* ---------- 2. 2-of-3 multisig ---------- */
function multisigExample() {
  const root = $('ms-demo');
  if (!root) return;
  const hd = HDNode.fromMnemonic(generateMnemonic(), { network: testnet });
  const keys = ['0/0', '0/1', '0/2'].map((p) => { const n = hd.derive(p); return { pub: n.publicKey, wif: n.toWif() }; });
  hd.wipe();
  const names = ['Alice', 'Bob', 'Carol'];
  const redeem = multisigScript(2, keys.map((k) => k.pub));
  const address = p2shAddressFromScript(redeem, testnet);
  const prevScript = p2shScriptForRedeemScript(redeem);
  const base = new TransactionBuilder({ network: testnet })
    .addUtxo({ txid: 'ab'.repeat(32), vout: 0, value: parseDoge('10'), script: prevScript, redeemScript: redeem })
    .addOutput(demo().shopAddress, parseDoge('4'))
    .setChangeAddress(address)
    .build();
  const signedBy = new Set();
  const row = $('ms-keys');
  const meter = $('ms-meter');
  const out = $('ms-out');
  const code = $('ms-code');

  function current() {
    const order = [...signedBy].sort();
    if (!order.length) return base.tx;
    let tx = signInputs(base.tx, base.prevouts, [keys[order[0]].wif]);
    for (const i of order.slice(1)) {
      const other = signInputs(base.tx, base.prevouts, [keys[i].wif]);
      tx = combineMultisigInput(tx, 0, [other.inputs[0].scriptSig], redeem, prevScript);
    }
    return tx;
  }

  function render() {
    const tx = current();
    const s = inspectMultisigInput(tx, 0, redeem, prevScript);
    const have = s.signed.length;
    const done = s.complete;
    clear(row);
    keys.forEach((_, i) => {
      const signed = s.signed.some((x) => x.keyIndex === i);
      row.append(h('button', { type: 'button', class: `d2-key${signed ? ' signed' : ''}`, 'aria-pressed': String(signed), 'data-i': i },
        h('strong', { text: `Key ${'ABC'[i]}: ${names[i]}` }), h('span', { text: signed ? 'Signed' : 'Waiting' })));
    });
    row.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.i);
      if (signedBy.has(i)) signedBy.delete(i); else signedBy.add(i);
      render();
      row.querySelector(`button[data-i="${i}"]`).focus();
    }));
    meter.style.setProperty('--w', `${Math.min(100, (have / 2) * 100)}%`);
    meter.setAttribute('aria-valuenow', String(have));
    clear(out).append(head(done ? 'Complete: 2 of 2 signatures, the input verifies' : `${have} of 2 signatures${have === 0 ? '' : ', one more needed'}`, done ? 'ok' : ''),
      kv([['Address', address], ['Missing keys', s.missing.length ? s.missing.map((x) => 'ABC'[x.keyIndex]).join(', ') : 'none'], ['verifyInput().valid', String(verifyInput(tx, 0, prevScript).valid), done ? 'ok' : '']]));
    const picked = [...signedBy].sort().map((i) => 'ABC'[i]);
    setCode(code,
`import { multisigScript, p2shAddressFromScript, p2shScriptForRedeemScript, signInputs,
  combineMultisigInput, inspectMultisigInput, verifyInput, testnet } from '@dogejs/core';

const redeem = multisigScript(2, [pubA, pubB, pubC]);
const address = p2shAddressFromScript(redeem, testnet);
const prevScript = p2shScriptForRedeemScript(redeem);
// built: an unsigned transaction that spends a coin held by address

const first = signInputs(built.tx, built.prevouts, [wifA]);     // OP_0 <sigA> OP_0 <redeem>
const other = signInputs(built.tx, built.prevouts, [wifC]);     // same unsigned tx
const both = combineMultisigInput(first, 0, [other.inputs[0].scriptSig], redeem, prevScript);

// Signed so far in this demo: ${picked.length ? picked.join(', ') : 'nobody'}
inspectMultisigInput(both, 0, redeem, prevScript);
// signed keys ${JSON.stringify(s.signed.map((x) => x.keyIndex))}, missing ${JSON.stringify(s.missing.map((x) => x.keyIndex))}, complete ${s.complete}`);
  }
  render();
}

/* ---------- 3. Transaction file viewer ---------- */
function fileExample() {
  const root = $('tf-demo');
  if (!root) return;
  const d = demo();
  const coins = makeCoins(['6', '4'], d.address);
  const area = $('tf-text');
  const out = $('tf-out');
  const code = $('tf-code');
  const built = new TransactionBuilder({ network: testnet, requirePrevTx: true })
    .addUtxo(coins[0]).addUtxo(coins[1])
    .addOutput(d.shopAddress, parseDoge('7.5'))
    .setChangeAddress(d.changeAddress)
    .build();
  const make = () => createTxFile({ network: testnet, tx: built.tx, prevouts: built.prevouts, changeIndex: built.changeIndex, note: 'Demo file', requirePrevTx: true });
  let file = make();
  let original = serializeTxFile(file);

  function render() {
    clear(out);
    const text = area.value;
    try {
      const f = parseTxFile(text, { network: testnet, requirePrevTx: true });
      out.append(head('Reads back. Everything was checked again.', 'ok'), kv([
        ['state', f.state, f.state === 'signed' ? 'ok' : ''],
        ['fee', `${formatDoge(f.fee)} DOGE`],
        ['inputs', String(f.inputs.length)],
      ]));
    } catch (e) {
      const err = describeError(e);
      out.append(head('Rejected', 'bad'), kv([['Code', err.code, 'bad'], ['Where', e.path === undefined || e.path === '' ? '(whole file)' : String(e.path)], ['Message', err.message]]));
    }
  }
  function set(text) { area.value = text; render(); }
  $('tf-sign').addEventListener('click', () => {
    try {
      const f = parseTxFile(area.value, { network: testnet, requirePrevTx: true });
      const signed = addTxFileSignatures(f, signInputs(f.tx, f.inputs, [d.wif]));
      set(serializeTxFile(signed));
    } catch (e) { render(); }
  });
  $('tf-edit').addEventListener('click', () => {
    const t = area.value;
    const at = t.indexOf('"feeKoinu"');
    const m = /\d/.exec(t.slice(at + 12));
    if (at < 0 || !m) return;
    const i = at + 12 + m.index;
    set(`${t.slice(0, i)}${t[i] === '9' ? '1' : String(Number(t[i]) + 1)}${t.slice(i + 1)}`);
  });
  $('tf-reset').addEventListener('click', () => set(original));
  area.addEventListener('input', render);
  setCode(code,
`import { createTxFile, serializeTxFile, parseTxFile, addTxFileSignatures, signInputs, testnet } from '@dogejs/core/txfile';
// signInputs comes from '@dogejs/core'

// online machine: write the file
const file = createTxFile({ network: testnet, tx: built.tx, prevouts: built.prevouts, changeIndex: built.changeIndex, requirePrevTx: true });
const text = serializeTxFile(file);

// offline machine: read it strictly, sign, write it back
const f = parseTxFile(text, { network: testnet, requirePrevTx: true });
const signed = addTxFileSignatures(f, signInputs(f.tx, f.inputs, [wif]));
signed.state;   // 'signed'

parseTxFile(editedText); // throws DogeError FILE_CHECKSUM after any edit`);
  set(original);
}

/* ---------- 4. Unit converter ---------- */
function unitsExample() {
  const root = $('un-demo');
  if (!root) return;
  const doge = $('un-doge');
  const koinu = $('un-koinu');
  const out = $('un-out');
  function fromDoge() {
    clear(out);
    try {
      const k = parseDoge(doge.value.trim());
      koinu.value = k.toString();
      out.append(head('Exact', 'ok'), kv([['parseDoge()', `${k}n`], ['formatDoge()', formatDoge(k)], ['One DOGE', `${KOINU_PER_DOGE}n koinu`]]));
    } catch (e) {
      const err = describeError(e);
      out.append(head('Refused', 'bad'), kv([['Code', err.code, 'bad'], ['Message', err.message]]));
    }
  }
  function fromKoinu() {
    clear(out);
    try {
      const k = parseKoinu(koinu.value.trim());
      doge.value = formatDoge(k);
      out.append(head('Exact', 'ok'), kv([['parseKoinu()', `${k}n`], ['formatDoge()', formatDoge(k)]]));
    } catch (e) {
      const err = describeError(e);
      out.append(head('Refused', 'bad'), kv([['Code', err.code, 'bad'], ['Message', err.message]]));
    }
  }
  doge.addEventListener('input', fromDoge);
  koinu.addEventListener('input', fromKoinu);
  doge.value = '12.5';
  fromDoge();
}

feeExample();
multisigExample();
fileExample();
unitsExample();
