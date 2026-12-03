// Examples in the docs of /backends/: wrong-network detection and watching a sent transaction.
// Both run the real @dogejs/backends code against a simulated chain ("Simulated").
import { assertNetwork, watchTransaction } from '../lib/backends.js?v=202612022116';
import { FakeChain, koinuFromDoge } from './backends-fakechain.js?v=202612022116';
import { $, h, clear, kv, head, setCode } from './d2-kit.js?v=202612022116';

const ADDRESS = 'nUCAGGgZEPN1QyknmQe1oAku817bQAFKFt';
const clock = (t0) => `+${((Date.now() - t0) / 1000).toFixed(1)}s`;

/* Wrong-network detection */
function networkExample() {
  const root = $('wn-demo');
  if (!root) return;
  const serves = $('wn-serves');
  const expect = $('wn-expect');
  const out = $('wn-out');
  const code = $('wn-code');
  async function run() {
    const chain = new FakeChain({ address: ADDRESS, name: 'indexer' });
    chain.network = serves.value;
    clear(out);
    let line;
    try {
      await assertNetwork(chain.backend(), expect.value);
      out.append(head(`Accepted: the server serves ${expect.value}`, 'ok'));
      line = '// resolves: the genesis block matches';
    } catch (e) {
      const rows = [['Code', e.code, 'bad'], ['Message', e.message]];
      if (e.expectedNetwork) rows.push(['expectedNetwork', e.expectedNetwork], ['actualNetwork', e.actualNetwork]);
      out.append(head('Refused', 'bad'), kv(rows));
      line = `// throws BackendError ${e.code}: expectedNetwork '${e.expectedNetwork}', actualNetwork '${e.actualNetwork}'`;
    }
    setCode(code, `import { assertNetwork } from '@dogejs/backends';\n\n// Simulated: the server's genesis block says ${serves.value}\nawait assertNetwork(backend, '${expect.value}');\n${line}`);
  }
  serves.addEventListener('change', run);
  expect.addEventListener('change', run);
  run();
}

/* Watching a sent transaction */
function txExample() {
  const root = $('wt-demo');
  if (!root) return;
  const chain = new FakeChain({ address: ADDRESS, name: 'simulated' });
  chain.network = 'testnet';
  const list = $('wt-tl');
  const code = $('wt-code');
  const send = $('wt-send');
  const mine = $('wt-mine');
  let watcher = null;
  let t0 = 0;
  let txid = null;
  const items = [];
  function draw() {
    clear(list);
    if (!items.length) list.append(h('li', {}, h('strong', { text: txid ? 'Waiting' : 'Nothing sent yet' }), h('span', { class: 'd2-ev', text: txid ? 'The server does not know the transaction yet.' : 'Press Broadcast.' })));
    for (const i of items) list.append(h('li', { class: `on${i.done ? ' done' : ''}${i.warn ? ' warn' : ''}` }, h('strong', {}, i.title, h('time', { text: i.time })), h('span', { class: 'd2-ev', text: i.text })));
    send.disabled = !!txid;
    mine.disabled = !txid;
  }
  const add = (title, text, extra) => { items.push({ title, text, time: clock(t0), ...extra }); draw(); };
  function reset() {
    watcher?.stop();
    chain.reset();
    chain.network = 'testnet';
    items.length = 0;
    txid = null;
    watcher = null;
    draw();
    render();
  }
  function render() {
    setCode(code,
`import { watchTransaction } from '@dogejs/backends';

const txid = ${txid ? `'${txid.slice(0, 16)}...'` : 'await backend.broadcastTransaction(signedHex)'};
const watcher = watchTransaction(backend, { txid, confirmations: 3, pollSeconds: 0.5 });

watcher.on('seen',         (s) => show(s.confirmations));
watcher.on('confirmation', (c) => show(c.confirmations));
watcher.on('confirmed',    (c) => show(c.blockHeight));
watcher.on('reorged',      (r) => show(r.reason));`);
  }
  send.addEventListener('click', () => {
    t0 = Date.now();
    txid = chain.addPayment(koinuFromDoge(1)).txid;
    watcher = watchTransaction(chain.backend(), { txid, confirmations: 3, pollSeconds: 0.5, maxBackoffSeconds: 2 });
    watcher.on('seen', (s) => add('Seen', `The server has it. ${s.confirmations} confirmations.`));
    watcher.on('confirmation', (c) => add('Confirmation', `${c.confirmations} of 3.`));
    watcher.on('confirmed', (c) => add('Confirmed', `In block ${c.blockHeight}.`, { done: true }));
    watcher.on('reorged', (r) => add('Reorged', r.reason, { warn: true }));
    draw();
    render();
  });
  mine.addEventListener('click', () => { chain.mine(1); });
  $('wt-reset').addEventListener('click', reset);
  reset();
}

networkExample();
txExample();
