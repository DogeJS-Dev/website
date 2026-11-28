// Example stage for /backends/. Three tabs. The first two run the real @dogejs/backends code against a
// simulated chain in this page ("Simulated"). The third makes a request only when you press the button.
import { watchAddress, FallbackBackend, EsploraBackend, BackendError, assertNetwork } from '../lib/backends.js?v=202611281125';
import { FakeChain, koinuFromDoge } from './backends-fakechain.js?v=202611281125';
import { $, h, clear, kv, setCode, initTabs, colorStaticCode, modal, verdict, card, mark, setRow, choice, settingsButton, chips } from './d2-kit.js?v=202611281125';

const ADDRESS = 'nUCAGGgZEPN1QyknmQe1oAku817bQAFKFt';
const q = (s) => `'${s}'`;
const dogeText = (k) => {
  const whole = k / 100000000n;
  const frac = (k % 100000000n).toString().padStart(8, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
};
const clock = (t0) => `+${((Date.now() - t0) / 1000).toFixed(1)}s`;

const doneBtn = (m) => { const b = h('button', { type: 'button', class: 'u-btn sm accent', text: 'Done' }); b.addEventListener('click', m.close); return b; };
const withFoot = (m) => { m.dialog.append(h('div', { class: 'm-foot' }, doneBtn(m))); return m; };
const txShort = (t) => `${t.slice(0, 8)}...${t.slice(-6)}`;

/* 1. Watch an address: steps turn into green check marks */
function watchTab() {
  const chain = new FakeChain({ address: ADDRESS, name: 'simulated' });
  chain.network = 'testnet';
  const list = $('w-tl');
  const done = $('w-done');
  const code = $('w-code');
  const reorgBtn = $('w-reorg');
  const set = { conf: 2, poll: 0.5 };
  const sConf = choice('w-s-conf', [['1', '1 confirmation'], ['2', '2 confirmations'], ['3', '3 confirmations']], String(set.conf));
  const sPoll = choice('w-s-poll', [['0.5', 'Every 0.5 seconds'], ['1', 'Every second'], ['2', 'Every 2 seconds']], String(set.poll));
  const m = withFoot(modal({
    id: 'w-set', title: 'Watcher settings',
    body: [
      setRow('w-s-conf', 'Confirmations', 'How deep the payment must be before it counts.', sConf),
      setRow('w-s-poll', 'Poll interval', 'How often the watcher asks the server.', sPoll),
    ],
  }));
  $('w-setbar').append(settingsButton('w-settings'));
  $('w-settings').addEventListener('click', () => m.open($('w-settings')));
  let watcher = null;
  let t0 = 0;
  let notes = [];
  let paid = null;
  const state = { on: new Set(), text: {}, time: {} };

  function steps() {
    return [
      { key: 'watching', title: 'Watching', text: `Asking the server ${set.poll < 1 ? 'every half second' : set.poll === 1 ? 'every second' : `every ${set.poll} seconds`}.` },
      { key: 'detected', title: 'Payment detected', text: 'Not in a block yet.' },
      { key: 'confirmation', title: 'Confirmations', text: `Needs ${set.conf}.` },
      { key: 'confirmed', title: 'Confirmed', text: 'Enough value, enough depth.' },
    ];
  }
  function draw() {
    clear(list);
    const detected = state.on.has('detected');
    for (const s of steps()) {
      let cls;
      if (s.key === 'watching') cls = detected ? '' : 'now';
      else if (s.key === 'detected') cls = detected ? '' : 'pend';
      else if (s.key === 'confirmation') cls = state.on.has('confirmed') ? '' : (state.on.has('confirmation') ? 'now' : 'pend');
      else cls = state.on.has('confirmed') ? '' : 'pend';
      const text = (s.key === 'confirmation' && state.on.has('confirmed')) ? `${set.conf} of ${set.conf}.` : (state.text[s.key] || s.text);
      list.append(h('li', { class: cls }, h('div', {}, h('strong', {}, s.title, state.time[s.key] ? h('time', { text: state.time[s.key] }) : null), h('span', { class: 'd2-ev', text: text }))));
    }
    for (const n of notes) list.append(h('li', { class: 'bad' }, h('div', {}, h('strong', {}, n.title, h('time', { text: n.time })), h('span', { class: 'd2-ev', text: n.text }))));
    clear(done);
    if (paid && state.on.has('confirmed')) {
      done.append(card(
        verdict('ok', 'Payment confirmed', `${paid.amount} DOGE received and ${set.conf} confirmation${set.conf === 1 ? '' : 's'} deep.`),
        kv([['Address', ADDRESS], ['Amount', `${paid.amount} DOGE`], ['Transaction', paid.txid ? txShort(paid.txid) : 'n/a'], ['Confirmations', `${set.conf} of ${set.conf}`, 'ok']]),
      ));
    }
    reorgBtn.disabled = chain.confirmedTxs().length === 0;
  }
  function note(key, text) { state.on.add(key); state.text[key] = text; state.time[key] = clock(t0); draw(); }

  function start() {
    watcher?.stop();
    chain.reset();
    chain.network = 'testnet';
    state.on = new Set(['watching']); state.text = {}; state.time = {}; notes = []; paid = null;
    t0 = Date.now();
    watcher = watchAddress(chain.backend(), { address: ADDRESS, minAmountKoinu: koinuFromDoge(1), confirmations: set.conf, pollSeconds: set.poll, maxBackoffSeconds: 2 });
    watcher.on('detected', (d) => note('detected', `${dogeText(d.amountKoinu)} DOGE seen, satisfied: ${d.satisfied}.`));
    watcher.on('confirmation', (c) => note('confirmation', `${c.confirmations} of ${set.conf}.`));
    watcher.on('confirmed', (c) => { paid = { amount: dogeText(c.amountKoinu), txid: (c.txids && c.txids[0]) || '' }; note('confirmed', `${dogeText(c.amountKoinu)} DOGE confirmed.`); });
    watcher.on('reorged', (r) => { notes.push({ title: 'Reorged', time: clock(t0), text: `The payment moved: ${r.reason}.` }); state.on.delete('confirmed'); state.on.delete('confirmation'); delete state.text.confirmation; delete state.text.confirmed; paid = null; draw(); });
    clear($('w-chips')).append(chips(['testnet', `${set.conf} confirmation${set.conf === 1 ? '' : 's'}`, `poll ${set.poll}s`, 'Simulated']));
    draw();
    renderCode();
  }
  function renderCode() {
    setCode(code,
`import { watchAddress } from '@dogejs/backends';

const watcher = watchAddress(backend, {
  address: '${ADDRESS}',
  minAmountKoinu: 100_000_000n, // 1 DOGE
  confirmations: ${set.conf},
  pollSeconds: ${set.poll},
});

watcher.on('detected',     (d) => show(d.txid, d.satisfied));
watcher.on('confirmation', (c) => show(c.confirmations));
watcher.on('confirmed',    (c) => show(c.txids, c.amountKoinu));
watcher.on('reorged',      (r) => show(r.reason));
watcher.on('poll',         (p) => show(new Date(p.at)));
watcher.on('error',        (e) => show(e.retryInMs));

watcher.stop(); // when you are done`);
  }
  $('w-send').addEventListener('click', () => { chain.addPayment(koinuFromDoge(1)); });
  $('w-mine').addEventListener('click', () => { chain.mine(1); draw(); });
  reorgBtn.addEventListener('click', () => { chain.reorgToMempool(); });
  $('w-reset').addEventListener('click', start);
  sConf.addEventListener('change', () => { set.conf = Number(sConf.value); start(); });
  sPoll.addEventListener('change', () => { set.poll = Number(sPoll.value); start(); });
  start();
}

/* 2. Compare servers: a table with marks and an agreement banner */
function compareTab() {
  const out = $('c-out');
  const code = $('c-code');
  const KINDS = { honest: 'Honest', hides: 'Hides the payment', offline: 'Offline', wrongnet: 'Serves mainnet' };
  const names = ['a', 'b', 'c'];
  const sels = names.map((n) => $(`c-${n}`));
  const quorum = $('c-quorum');
  const TXID = 'ab'.repeat(32);
  const status = { confirmed: true, blockHeight: 5000000, blockHash: 'b'.repeat(64), blockTime: 1700000000 };
  function server(name, mode) {
    const unsupported = async () => { throw new BackendError('UNSUPPORTED', `${name}: not part of this simulation.`); };
    const guard = () => { if (mode === 'offline') throw new BackendError('NETWORK', `${name}: network error`); };
    return {
      name,
      capabilities: { getTipHeight: false, getAddressUtxos: false, getAddressTransactions: true, getTransaction: false, getRawTransaction: false, broadcastTransaction: false, getFeeEstimates: false, getNetwork: true },
      async getNetwork() { guard(); return mode === 'wrongnet' ? 'mainnet' : 'testnet'; },
      async getAddressTransactions() {
        guard();
        return mode === 'hides' ? [] : [{ txid: TXID, outputs: [{ index: 0, valueKoinu: koinuFromDoge(12.5), address: ADDRESS }], status }];
      },
      getTipHeight: unsupported, getAddressUtxos: unsupported, getTransaction: unsupported, getRawTransaction: unsupported, broadcastTransaction: unsupported, getFeeEstimates: unsupported,
    };
  }
  const cell = (ok, text) => h('td', {}, mark(ok, text));
  async function probe(srv) {
    const r = { net: null, netOk: false, ans: '', ansOk: false };
    try { r.net = await srv.getNetwork(); r.netOk = r.net === 'testnet'; } catch (e) { r.net = 'no reply'; }
    try {
      const txs = await srv.getAddressTransactions(ADDRESS);
      r.ans = txs.length ? '1 payment, 12.5 DOGE' : 'No payments';
      r.ansOk = txs.length > 0;
    } catch (e) { r.ans = 'No reply'; }
    return r;
  }
  async function run() {
    const modes = sels.map((s) => s.value);
    const qn = Number(quorum.value);
    const servers = names.map((n, i) => server(`server-${n}`, modes[i]));
    const opts = { expectedNetwork: 'testnet', ...(qn >= 2 ? { agreement: { quorum: qn, critical: ['getAddressTransactions'] } } : {}) };
    const fb = new FallbackBackend(servers, opts);
    const probes = await Promise.all(servers.map(probe));
    let banner;
    let detail = null;
    try {
      const txs = await fb.getAddressTransactions(ADDRESS);
      const answers = new Set(probes.filter((p) => p.ans !== 'No reply').map((p) => p.ans));
      const split = answers.size > 1;
      if (split) banner = verdict('bad', 'Servers disagree', `${txs.length ? 'The payment is reported' : 'No payment is reported'} because ${qn >= 2 ? 'enough servers agreed' : 'the first answer wins'}.`);
      else if (txs.length) banner = verdict('ok', 'Servers agree', 'The answer is 1 payment of 12.5 DOGE.');
      else banner = verdict('bad', 'Answer: no payments', qn >= 2 ? 'Enough servers agreed on the empty answer. A quorum protects against one liar, not against several.' : 'With one server required, the first answer wins, so a server that hides a payment is believed.');
    } catch (e) {
      banner = verdict('bad', 'Servers disagree', 'The setup refused to answer instead of guessing.');
      const lines = [['Error', e instanceof BackendError ? e.code : 'ERROR', 'bad'], ['Message', e.message.replace(/\s+/g, ' ').slice(0, 200)]];
      detail = kv(lines);
    }
    const rows = probes.map((p, i) => h('tr', {},
      h('td', {}, h('strong', { text: `Server ${names[i].toUpperCase()}` }), h('div', { class: 'u-help', text: KINDS[modes[i]] })),
      cell(p.netOk, p.net === 'no reply' ? 'No reply' : p.net),
      cell(p.ansOk, p.ans)));
    clear(out).append(card(banner, h('div', { class: 'u-tablewrap' }, h('table', { class: 'd2-srv' },
      h('thead', {}, h('tr', {}, h('th', { text: 'Server' }), h('th', { text: 'Network' }), h('th', { text: 'Says' }))), h('tbody', {}, ...rows))), detail));
    clear($('c-chips')).append(chips(['expects testnet', qn >= 2 ? `${qn} must agree` : 'first answer wins', 'Simulated']));
    const agreement = qn >= 2 ? `,\n  agreement: { quorum: ${qn}, critical: ['getAddressTransactions'] },` : ',';
    setCode(code,
`import { FallbackBackend } from '@dogejs/backends';

// a, b, c: three Esplora backends, each on its own base URL
const backend = new FallbackBackend([a, b, c], {
  expectedNetwork: 'testnet'${agreement}
});

await backend.getAddressTransactions(address);
// Simulated here: a ${KINDS[modes[0]].toLowerCase()}, b ${KINDS[modes[1]].toLowerCase()}, c ${KINDS[modes[2]].toLowerCase()}`);
  }
  [...sels, quorum].forEach((el) => el.addEventListener('change', run));
  run();
}

/* 3. Try your own server: settings modal and a capability checklist */
function ownTab() {
  const out = $('o-out');
  const code = $('o-code');
  const HINTS = {
    NETWORK: 'No answer came back. Common causes: the server does not allow this site (CORS), an https page asking an http server, a wrong address, or being offline.',
    TIMEOUT: 'The server did not answer in time.',
    HTTP: 'The server answered with an error status. This expects an Esplora-style API.',
    BAD_RESPONSE: 'The answer was not Esplora JSON.',
    WRONG_NETWORK: 'The server works, but it serves a different network from the one you chose.',
  };
  const originOf = (v) => { try { const u = new URL(v); return u.protocol === 'http:' || u.protocol === 'https:' ? u.origin : null; } catch (e) { return null; } };
  const safeAddr = (v) => (v.length >= 20 && v.length <= 36 && /^[1-9A-HJ-NP-Za-km-z]+$/.test(v) ? v : null);
  const url = h('input', { type: 'url', id: 'o-url', placeholder: 'https://your-indexer.example', autocomplete: 'off', spellcheck: 'false' });
  const addr = h('input', { type: 'text', id: 'o-addr', value: ADDRESS, autocomplete: 'off', spellcheck: 'false' });
  const net = choice('o-net', [['testnet', 'Testnet'], ['mainnet', 'Mainnet'], ['regtest', 'Regtest']], 'testnet');
  const timeout = choice('o-timeout', [['5000', '5 seconds'], ['10000', '10 seconds'], ['30000', '30 seconds']], '10000');
  const m = withFoot(modal({
    id: 'o-set', title: 'Server settings',
    body: [
      h('div', { class: 'd2-field' }, h('label', { for: 'o-url', text: 'Esplora server URL' }), url, h('p', { class: 'u-help', text: 'There is no default server. Use your own indexer.' })),
      h('div', { class: 'd2-field' }, h('label', { for: 'o-addr', text: 'Address to look up' }), addr, h('p', { class: 'u-help', text: 'Prefilled with the demo testnet address.' })),
      setRow('o-net', 'Network', 'The server must serve this chain.', net),
      setRow('o-timeout', 'Request timeout', 'Per request.', timeout),
    ],
  }));
  $('o-setbar').append(settingsButton('o-settings'));
  $('o-settings').addEventListener('click', () => m.open($('o-settings')));
  const go = $('o-go');
  function summary() {
    const o = originOf(url.value.trim());
    clear($('o-chips')).append(chips([o ? o.replace(/^https?:\/\//, '') : 'no server set', net.value, `${Number(timeout.value) / 1000}s timeout`]));
    const a = safeAddr(addr.value.trim()) ?? 'n...';
    setCode(code,
`import { EsploraBackend, assertNetwork } from '@dogejs/backends';

const backend = new EsploraBackend({ baseUrl: '${o ?? 'https://your-indexer.example'}', timeoutMs: ${timeout.value} });

await assertNetwork(backend, '${net.value}'); // throws WRONG_NETWORK for another chain
await backend.getTipHeight();
await backend.getAddressUtxos('${a}');
await backend.getAddressTransactions('${a}');
await backend.getFeeEstimates();`);
  }
  for (const el of [url, addr, net, timeout]) { el.addEventListener('input', summary); el.addEventListener('change', summary); }
  summary();
  // First load: an example of a healthy answer, so the panel is never empty. Nothing is sent until the button is pressed.
  const exampleResults = [['Serves testnet', 'genesis block matches'], ['Tip height', 'block 1,452,310'], ['Address history', '3 transactions'], ['Spendable coins', '2 coins, 12.5 DOGE'], ['Fee estimates', '6 targets']];
  clear(out).append(card(
    verdict('ok', 'Example: a ready server', 'This is what a healthy answer looks like. Open Settings, enter your server URL, then press the button. Nothing is sent until you do.'),
    h('ul', { class: 'u-checklist small' }, exampleResults.map(([label, detail]) => h('li', {}, h('div', {}, label, h('small', { text: detail })))))));

  async function check(label, fn) {
    try { const detail = await fn(); return { label, ok: true, detail }; } catch (err) {
      const c = err instanceof BackendError ? err.code : 'ERROR';
      return { label, ok: false, detail: `${c}: ${String(err.message).replace(/\s+/g, ' ').slice(0, 140)}`, code: c };
    }
  }
  go.addEventListener('click', async () => {
    const base = url.value.trim();
    const address = addr.value.trim();
    if (!base || !address) { m.open($('o-settings')); url.focus(); return; }
    go.disabled = true;
    clear(out).append(card(h('div', { class: 'd2-verdict neutral' }, h('span', { class: 'd2-spin', 'aria-hidden': 'true' }), h('div', {}, h('p', { class: 'd2-verdict-t', text: 'Asking the server...' })))));
    let backend;
    try { backend = new EsploraBackend({ baseUrl: base, timeoutMs: Number(timeout.value) }); } catch (err) {
      clear(out).append(card(verdict('bad', 'That URL cannot be used', err.message)));
      go.disabled = false;
      return;
    }
    const results = [];
    results.push(await check(`Serves ${net.value}`, async () => { await assertNetwork(backend, net.value); return 'genesis block matches'; }));
    results.push(await check('Tip height', async () => `block ${await backend.getTipHeight()}`));
    results.push(await check('Address history', async () => { const t = await backend.getAddressTransactions(address); return `${t.length} transaction${t.length === 1 ? '' : 's'}`; }));
    results.push(await check('Spendable coins', async () => { const u = await backend.getAddressUtxos(address); const total = u.reduce((s2, x) => s2 + x.valueKoinu, 0n); return `${u.length} coin${u.length === 1 ? '' : 's'}, ${dogeText(total)} DOGE`; }));
    results.push(await check('Fee estimates', async () => { const f = await backend.getFeeEstimates(); return `${Object.keys(f.koinuPerKb).length} targets`; }));
    const ok = results.filter((r) => r.ok).length;
    const first = results.find((r) => !r.ok);
    const allOk = ok === results.length;
    const banner = allOk ? verdict('ok', 'Server ready', `All ${results.length} checks passed.`)
      : ok === 0 ? verdict('bad', 'No answer', HINTS[first.code] || first.detail)
        : verdict('bad', `${ok} of ${results.length} checks passed`, first.code === 'WRONG_NETWORK' ? HINTS.WRONG_NETWORK : 'This server does not support everything. Backends that lack a method are skipped by the fallback.');
    const list = h('ul', { class: 'u-checklist small' }, results.map((r) => h('li', { class: r.ok ? '' : 'bad' }, h('div', {}, r.label, h('small', { text: r.detail })))));
    clear(out).append(card(banner, list));
    go.disabled = false;
  });
}

watchTab();
compareTab();
ownTab();
initTabs($('example'));
colorStaticCode();
