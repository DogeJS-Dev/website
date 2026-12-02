// Example stage for /core/. Four tabs, each a small interface on the left and the matching
// @dogejs/core code on the right. The code shows public values only: never a key or a phrase.
import {
  HDNode, generateMnemonic, bip44Path, testnet, decodeAddress, isValidAddress,
  signMessage, verifyMessage, TransactionBuilder, signInputs, verifyTransaction, parseDoge, formatDoge,
  mainnet, decodeTransaction, encodeTransactionHex, getTxid, getTransactionSize, classifyScript, scriptToAddress,
} from '../lib/core.js?v=202612011741';
import { $, h, clear, kv, setCode, initTabs, short, toHex, modal, copyButton, copyRows, verdict, card, mark, setRow, toggle, choice, settingsButton, chips } from './d2-kit.js?v=202612011741';
import { demo, makeCoins, describeError } from './core-common.js?v=202612011741';

const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const looksLikeAddress = (v) => v.length >= 20 && v.length <= 36 && /^[1-9A-HJ-NP-Za-km-z]+$/.test(v);

const doneBtn = (m) => { const b = h('button', { type: 'button', class: 'u-btn sm accent', text: 'Done' }); b.addEventListener('click', m.close); return b; };

/* 1. Make a wallet */
function walletTab() {
  const out = $('w-out');
  const code = $('w-code');
  const set = { network: 'testnet', count: 3, change: false };
  const sNet = choice('w-s-net', [['testnet', 'Testnet'], ['mainnet', 'Mainnet']], set.network);
  const sCount = choice('w-s-count', [['1', '1 address'], ['3', '3 addresses'], ['5', '5 addresses']], String(set.count));
  const sChange = toggle('w-s-change', set.change);
  const m = modal({
    id: 'w-set', title: 'Wallet settings',
    body: [
      setRow('w-s-net', 'Network', 'Testnet addresses start with n. Mainnet with D.', sNet),
      setRow('w-s-count', 'Receiving addresses', 'How many to derive from the account.', sCount),
      setRow('w-s-change', 'Change addresses', 'Also derive one change address.', sChange),
    ],
  });
  m.dialog.querySelector('.m-body').after(h('div', { class: 'm-foot' }, doneBtn(m)));
  const bar = $('w-setbar');
  bar.append(settingsButton('w-settings'));
  $('w-settings').addEventListener('click', () => m.open($('w-settings')));
  function make() {
    const net = set.network === 'mainnet' ? mainnet : testnet;
    const root = HDNode.fromMnemonic(generateMnemonic(), { network: net });
    const rows = [];
    for (let index = 0; index < set.count; index++) {
      const path = bip44Path({ network: net, index });
      rows.push([`Receive ${index} · ${path}`, root.derive(path).toAddress(), `Copy address ${index}`]);
    }
    if (set.change) {
      const path = bip44Path({ network: net, change: 1, index: 0 });
      rows.push([`Change 0 · ${path}`, root.derive(path).toAddress(), 'Copy change address']);
    }
    const acct = `m/44'/${net === mainnet ? 3 : 1}'/0'`;
    const xpub = root.derive(acct).toExtendedPublicKey();
    root.wipe();
    clear(out).append(card(
      verdict('ok', 'Wallet created', `24-word phrase kept in memory, not shown. ${net.name}.`),
      copyRows([...rows, ['Account public key', xpub, 'Copy account public key']]),
    ));
    clear($('w-chips')).append(chips([net.name, `${set.count} receiving`, set.change ? 'with change' : 'no change']));
    const netName = net === mainnet ? 'mainnet' : 'testnet';
    setCode(code,
`import { generateMnemonic, HDNode, bip44Path, ${netName} }
  from '@dogejs/core';

const phrase = generateMnemonic(); // 24 words, a secret
const root = HDNode.fromMnemonic(phrase, { network: ${netName} });

for (let index = 0; index < ${set.count}; index++) {
  const path = bip44Path({ network: ${netName}, index });
  console.log(path, root.derive(path).toAddress());
}
${rows.map(([p, a]) => `// ${p.split(' · ')[1]}  ${a}`).join('\n')}

const account = root.derive("${acct}");
account.toExtendedPublicKey();
// ${short(xpub, 14, 8)}  (public)
root.wipe();`);
  }
  $('w-make').addEventListener('click', make);
  sNet.addEventListener('change', () => { set.network = sNet.value; make(); });
  sCount.addEventListener('change', () => { set.count = Number(sCount.value); make(); });
  sChange.addEventListener('change', () => { set.change = sChange.checked; make(); });
  make();
}

/* 2. Check an address */
function addressTab() {
  const input = $('a-input');
  const out = $('a-out');
  const code = $('a-code');
  const d = demo();
  const typo = d.address.slice(0, 12) + (d.address[12] === 'a' ? 'b' : 'a') + d.address.slice(13);
  const presets = { 'a-testnet': d.address, 'a-mainnet': d.mainnetAddress, 'a-typo': typo };
  function render() {
    const text = input.value.trim();
    clear(out);
    if (!text) {
      out.append(h('p', { class: 'd2-empty', text: 'Paste an address, or pick an example, to check it.' }));
      setCode(code, `import { decodeAddress, isValidAddress } from '@dogejs/core';\n\nconst text = 'n...';\nisValidAddress(text);          // true or false, never throws\nconst d = decodeAddress(text); // throws a DogeError when it is not valid`);
      return;
    }
    const shown = looksLikeAddress(text) ? q(text) : "'(not shown)'";
    let lines;
    try {
      const a = decodeAddress(text);
      const names = a.networks.map((n) => n.name);
      const hash = toHex(a.hash);
      const onTest = isValidAddress(text, testnet);
      out.append(card(
        verdict('ok', 'Valid address', `${a.type} on ${names.join(' and ')}`),
        kv([
          ['Type', a.type],
          ['Network', names.join(', ')],
          ['Checksum', 'correct', 'ok'],
          ['On testnet', onTest ? 'yes' : 'no', onTest ? 'ok' : 'bad'],
          ['hash160', hash],
        ]),
      ));
      lines = `isValidAddress(text);              // true\nisValidAddress(text, testnet);     // ${onTest}\nconst d = decodeAddress(text);\nd.type;                            // '${a.type}'\nd.networks.map((n) => n.name);     // [${names.map(q).join(', ')}]`;
    } catch (e) {
      const err = describeError(e);
      out.append(card(
        verdict('bad', 'Not a valid address', err.message),
        kv([['Code', err.code, 'bad'], ['Checksum', 'does not match', 'bad']]),
      ));
      lines = `isValidAddress(text);              // false\ndecodeAddress(text);               // throws DogeError ${err.code}\n// ${err.message}`;
    }
    setCode(code, `import { decodeAddress, isValidAddress, testnet } from '@dogejs/core';\n\nconst text = ${shown};\n${lines}`);
  }
  input.addEventListener('input', render);
  for (const [id, value] of Object.entries(presets)) $(id).addEventListener('click', () => { input.value = value; render(); });
  input.value = d.address;
  render();
}

/* 3. Sign a message */
function signTab() {
  const msg = $('s-message');
  const out = $('s-out');
  const code = $('s-code');
  const d = demo();
  let signature = '';
  let signedText = '';
  function render() {
    clear(out);
    const message = msg.value;
    let ok = null;
    if (!signature) {
      out.append(h('p', { class: 'd2-empty', text: 'Press Sign to make a signature, then check it.' }));
    } else {
      ok = verifyMessage(message, d.address, signature);
      const steps = h('ul', { class: 'u-checklist small' },
        h('li', { text: 'Message hashed with the Dogecoin prefix' }),
        h('li', { text: 'Signed with the demo key (testnet)' }),
        h('li', { class: ok ? '' : 'bad', text: ok ? 'Signature recovered the address below' : 'The message changed after it was signed' }));
      out.append(card(
        ok ? verdict('ok', 'Signature verified', 'It matches this message and this address.') : verdict('bad', 'Signature does not match', `The message is no longer "${signedText.slice(0, 40)}".`),
        steps,
        copyRows([['Address', d.address, 'Copy address'], ['Signature', signature, 'Copy signature']]),
      ));
    }
    setCode(code,
`import { signMessage, verifyMessage } from '@dogejs/core';

const message = ${q(message.length > 70 ? `${message.slice(0, 70)}...` : message)};
const signature = signMessage(message, wif); // wif: the demo key, not shown
// ${signature ? q(short(signature, 16, 6)) : '(press Sign)'}

verifyMessage(message, ${q(d.address)}, signature);
// ${ok === null ? '(press Sign)' : ok}`);
  }
  $('s-sign').addEventListener('click', () => { signature = signMessage(msg.value, d.wif); signedText = msg.value; render(); });
  msg.addEventListener('input', render);
  signature = signMessage(msg.value, d.wif); signedText = msg.value; // show a signed example on first load
  render();
}

/* 4. Build a payment */
function payTab() {
  const amount = $('p-amount');
  const out = $('p-out');
  const code = $('p-code');
  const d = demo();
  const coins = makeCoins(['6', '4'], d.address);
  const set = { rate: '0.01', to: 'testnet' };
  const sRate = h('input', { type: 'text', id: 'p-rate', value: set.rate, inputmode: 'decimal', autocomplete: 'off', class: 'd2-set-ctl' });
  const sTo = choice('p-to', [['testnet', 'A testnet address'], ['mainnet', 'A mainnet address']], set.to);
  const m = modal({
    id: 'p-set', title: 'Payment settings',
    body: [
      setRow('p-rate', 'Fee rate', 'DOGE per kB. The builder checks it against its limits.', sRate),
      setRow('p-to', 'Send to', 'Pick a mainnet address to see the network guard refuse.', sTo),
    ],
  });
  m.dialog.querySelector('.m-body').after(h('div', { class: 'm-foot' }, doneBtn(m)));
  $('p-setbar').append(settingsButton('p-settings'));
  $('p-settings').addEventListener('click', () => m.open($('p-settings')));

  const view = modal({ id: 'p-view', title: 'Decoded transaction', wide: true, body: [] });
  let lastHex = '';
  let viewBtn = null;
  const row = (label, value, strong) => h('div', { class: 'd2-rcpt-row' }, h('span', {}, label), strong ? h('b', { text: value }) : h('code', { text: value }));

  function openView() {
    const tx = decodeTransaction(lastHex);
    const body = view.body;
    clear(body).append(
      kv([['Txid', getTxid(tx)], ['Version', String(tx.version)], ['Locktime', String(tx.locktime)], ['Size', `${getTransactionSize(tx)} bytes`]]),
      h('div', { class: 'd2-spacer' }),
      h('p', { class: 'd2-rcpt-title', text: `Inputs (${tx.inputs.length})` }),
      kv(tx.inputs.map((i, n) => [`#${n}`, `${short(i.txid, 12, 8)}:${i.vout}  ·  scriptSig ${i.scriptSig.length} bytes  ·  signed`])),
      h('div', { class: 'd2-spacer' }),
      h('p', { class: 'd2-rcpt-title', text: `Outputs (${tx.outputs.length})` }),
      kv(tx.outputs.map((o, n) => [`#${n}`, `${formatDoge(o.value)} DOGE  ·  ${classifyScript(o.script).type}  ·  ${scriptToAddress(o.script, testnet)}`])),
      h('div', { class: 'd2-spacer' }),
      h('p', { class: 'd2-rcpt-title', text: 'Raw hex' }),
      h('pre', { class: 'd2-pre', tabindex: '0', text: lastHex }),
    );
    view.dialog.querySelector('.m-foot')?.remove();
    view.dialog.append(h('div', { class: 'm-foot' }, copyButton(() => lastHex, { label: 'Copy hex' }), doneBtn(view)));
    view.open(viewBtn);
  }

  function render() {
    clear(out);
    const a = amount.value.trim();
    const r = set.rate.trim() || '0.01';
    const wrong = set.to === 'mainnet';
    const recipient = wrong ? d.mainnetAddress : d.shopAddress;
    clear($('p-chips')).append(chips([`Fee ${r} DOGE/kB`, wrong ? 'mainnet recipient' : 'testnet recipient']));
    const call =
`import { TransactionBuilder, signInputs, verifyTransaction, parseDoge, testnet } from '@dogejs/core';

// two made-up coins (6 and 4 DOGE), each with its prevTxHex
const built = new TransactionBuilder({ network: testnet, requirePrevTx: true, feeRate: parseDoge(${q(r)}) })
  .addUtxo(coins[0]).addUtxo(coins[1])
  .addOutput(${wrong ? 'mainnetAddress /* wrong network */' : 'shopAddress'}, parseDoge(${q(a)}))
  .setChangeAddress(changeAddress)
  .build();
`;
    try {
      const built = new TransactionBuilder({ network: testnet, requirePrevTx: true, feeRate: parseDoge(r) })
        .addUtxo(coins[0]).addUtxo(coins[1])
        .addOutput(recipient, parseDoge(a))
        .setChangeAddress(d.changeAddress)
        .build();
      const signed = signInputs(built.tx, built.prevouts, [d.wif]);
      const valid = verifyTransaction(signed, built.prevouts).valid;
      lastHex = encodeTransactionHex(signed);
      const D = (k) => `${formatDoge(k)} DOGE`;
      const total = coins.reduce((s, c) => s + c.value, 0n);
      viewBtn = h('button', { type: 'button', class: 'u-btn alt sm', id: 'p-viewbtn', text: 'View transaction' });
      viewBtn.addEventListener('click', openView);
      const outs = built.tx.outputs.map((o, n) => row(n === built.changeIndex ? 'Change' : 'Pays', D(o.value), true));
      const res = card(
        verdict(valid ? 'ok' : 'bad', valid ? 'Ready to sign' : 'Signatures do not verify', `${built.tx.inputs.length} inputs, ${built.tx.outputs.length} outputs, signed with the demo key.`),
        h('div', { class: 'd2-rcpt-sec' }, h('p', { class: 'd2-rcpt-title', text: 'Inputs' }), ...coins.map((c, n) => row(`Coin ${n + 1} · ${short(c.txid, 6, 4)}:${c.vout}`, D(c.value), true)),
          h('div', { class: 'd2-rcpt-row d2-rcpt-total' }, h('span', {}, 'Total in'), h('b', { text: D(total) }))),
        h('div', { class: 'd2-rcpt-sec' }, h('p', { class: 'd2-rcpt-title', text: 'Outputs' }), ...outs, row('Fee', D(built.fee), true)),
      );
      res.append(h('div', { class: 'd2-res-foot' }, mark(valid, valid ? 'Signatures valid' : 'Signatures invalid'), viewBtn));
      out.append(res);
      setCode(code, `${call}\nbuilt.fee;                                  // ${built.fee}n koinu (${formatDoge(built.fee)} DOGE)\nconst signed = signInputs(built.tx, built.prevouts, [wif]);\nverifyTransaction(signed, built.prevouts).valid; // ${valid}`);
    } catch (e) {
      const err = describeError(e);
      out.append(card(
        verdict('bad', 'The builder said no', err.message),
        kv([['Code', err.code, 'bad']]),
      ));
      setCode(code, `${call}// throws DogeError ${err.code}\n// ${err.message}`);
    }
  }
  amount.addEventListener('input', render);
  sRate.addEventListener('input', () => { set.rate = sRate.value; render(); });
  sTo.addEventListener('change', () => { set.to = sTo.value; render(); });
  render();
}

walletTab();
addressTab();
signTab();
payTab();
initTabs($('example'));
