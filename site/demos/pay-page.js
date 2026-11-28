// Demos for /pay/. <doge-pay> comes from ../pay.js. Everything here runs in the page; the chain is simulated.
import { FakeChain, koinuFromDoge } from './backends-fakechain.js?v=202611281125';
import { decodeAddress, getNetwork } from '../lib/core.js?v=202611281125';
import { $, esc, tabs, modal, copyButton } from '../buttons/kit.js?v=202611281125';
import { BUTTONS } from '../buttons/catalog.js?v=202611281125';

const ADDRESS = 'nUCAGGgZEPN1QyknmQe1oAku817bQAFKFt';
const DEMO_ADDRESS = { testnet: ADDRESS, mainnet: 'D596YFweJQuHY1BbjazZYmAbt8jJPbKehC' };

function newChain(network = 'testnet') {
  const chain = new FakeChain({ address: ADDRESS, name: 'simulated' });
  chain.network = network;
  return chain;
}

/** Hand the card a simulated chain BEFORE it gets an api attribute, so nothing is ever requested. */
function attachChain(card, chain) {
  card.backendFactory = () => chain.backend();
  card.setAttribute('api', 'simulated');
}

function dogeNumber(text, fallback) {
  const n = Number(String(text).trim());
  return Number.isFinite(n) && n > 0 && n < 1e9 ? n : fallback;
}

/* ---------- Stage: two inputs above each card, code that follows them ---------- */
function stagePanel(key, { extra = [], sim = false, onChange, getExtra } = {}) {
  const card = $(`${key}-card`);
  const amount = $(`${key}-amount`);
  const label = $(`${key}-label`);
  const code = $(`${key}-code`);
  const chain = sim ? newChain() : null;
  if (sim) card.backendFactory = () => chain.backend();

  const render = () => {
    const a = amount.value.trim();
    const l = label.value.trim();
    const attrs = [['address', ADDRESS], ['network', 'testnet']];
    if (a) attrs.push(['amount', a]);
    if (l) attrs.push(['label', l]);
    for (const e of extra) attrs.push(e);
    if (getExtra) for (const e of getExtra()) attrs.push(e);
    if (sim) attrs.push(['api', '/esplora'], ['confirmations', '2']);
    code.textContent = `<script src="pay.js" defer></script>\n\n<doge-pay${attrs.map(([k, v]) => `\n  ${k}="${esc(v)}"`).join('')}>\n</doge-pay>`;
  };
  const apply = () => {
    for (const [k, el] of [['amount', amount], ['label', label]]) {
      const v = el.value.trim();
      if (v === '') card.removeAttribute(k);
      else card.setAttribute(k, v);
    }
    if (sim) {
      chain.reset();
      card.setAttribute('api', 'simulated');
    }
    render();
    if (onChange) onChange();
  };
  amount.addEventListener('input', apply);
  label.addEventListener('input', apply);
  render();
  if (sim) card.setAttribute('api', 'simulated');
  return { card, chain, amount, apply, render };
}

/** One button walks a payment through: seen, one block, two blocks, green check. Then it offers another run. */
function simPanel() {
  const card = $('sim-card');
  const chain = newChain();
  card.backendFactory = () => chain.backend();
  const go = $('sim-go');
  let timers = [];
  const reset = () => {
    timers.forEach(clearTimeout);
    timers = [];
    chain.reset();
    card.setAttribute('api', 'simulated');
    go.disabled = false;
    go.textContent = 'Simulate a payment';
  };
  card.addEventListener('doge-pay:confirmed', () => {
    go.disabled = false;
    go.textContent = 'Simulate another payment';
  });
  go.addEventListener('click', () => {
    if (go.textContent !== 'Simulate a payment') reset();
    go.disabled = true;
    chain.addPayment(koinuFromDoge(dogeNumber(card.getAttribute('amount'), 10)));
    timers.push(setTimeout(() => chain.mine(1), 2200), setTimeout(() => chain.mine(1), 4400));
  });
  card.setAttribute('api', 'simulated');
}

/* ---------- Buttons: shared settings, the stage button and the gallery ---------- */
const DEFAULTS = { address: ADDRESS, amount: '20', label: 'Order 1042', network: 'testnet', style: 'solid', size: 'lg' };

function snippet(attrs, script) {
  const lines = attrs.map(([k, v]) => (v === '' ? `\n  ${k}` : `\n  ${k}="${esc(v)}"`)).join('');
  return `${script ? '<script src="pay.js" defer></script>\n\n' : ''}<doge-pay${lines}>\n</doge-pay>`;
}

function buttons() {
  const st = { ...DEFAULTS };
  const cards = []; // { card, chain, spec }

  const payAttrs = () => {
    const a = [['address', st.address.trim()], ['network', st.network]];
    if (st.amount.trim()) a.push(['amount', st.amount.trim()]);
    if (st.label.trim()) a.push(['label', st.label.trim()]);
    return a;
  };

  /** Gives a button a simulated chain and, inside its window, the buttons that make a payment arrive. */
  function simulate(card) {
    const chain = newChain(st.network);
    chain.address = st.address.trim();
    card.backendFactory = () => chain.backend();
    const bar = document.createElement('div');
    bar.slot = 'modal';
    bar.className = 'pg-simbar';
    const note = document.createElement('p');
    note.textContent = 'Simulated chain: send the payment, then mine a block.';
    const row = document.createElement('div');
    row.className = 'u-row';
    const mk = (text, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'u-btn alt sm';
      b.textContent = text;
      b.addEventListener('click', fn);
      row.append(b);
    };
    mk('Send payment', () => chain.addPayment(koinuFromDoge(dogeNumber(st.amount, 10))));
    mk('Mine a block', () => chain.mine(1));
    bar.append(note, row);
    card.append(bar);
    let paid = false;
    card.addEventListener('doge-pay:confirmed', () => { paid = true; });
    card.addEventListener('doge-pay:close', () => {
      if (!paid) return;
      paid = false;
      // After a confirmed payment, start the next visitor from a clean window.
      chain.reset();
      card.setAttribute('api', 'simulated');
      setTimeout(() => card.shadowRoot.querySelector('.trig')?.focus(), 0);
    });
    return chain;
  }

  function configure(entry) {
    const { card, chain, spec } = entry;
    const set = (k, v) => { if (v === '') card.removeAttribute(k); else card.setAttribute(k, v); };
    set('address', st.address.trim());
    set('network', st.network);
    set('amount', st.amount.trim());
    set('label', st.label.trim());
    chain.address = st.address.trim();
    chain.network = st.network;
    chain.reset();
    card.setAttribute('api', 'simulated');
    if (spec) card.setAttribute('data-id', spec.id);
  }

  /* The stage button */
  const stage = $('bt-card');
  const stageChain = simulate(stage);
  const stageEntry = { card: stage, chain: stageChain };
  stage.setAttribute('api', 'simulated');
  stage.setAttribute('confirmations', '1');
  stage.setAttribute('poll', '1');
  stage.setAttribute('since', '0');
  let pick = BUTTONS[0];
  const picker = $('bt-picker');
  const BTN_ATTRS = ['button-style', 'button-size', 'button-label', 'button-block'];
  const applyPick = () => {
    for (const a of BTN_ATTRS) stage.removeAttribute(a);
    for (const [k, v] of Object.entries(pick.attrs)) stage.setAttribute(k, v);
    stage.parentElement.classList.toggle('dark', !!pick.dark);
    for (const b of picker.children) { const on = b.dataset.id === pick.id; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }
  };
  const stageCode = () => {
    $('bt-code').textContent = snippet([['mode', 'button'], ...Object.entries(pick.attrs), ...payAttrs()], true);
  };

  /* The gallery */
  const grid = $('bt-grid');
  const dl = (file) => new URL(`../buttons/${file}`, import.meta.url).href;
  for (const spec of BUTTONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `pg-pick${spec.dark ? ' dark' : ''}`;
    b.setAttribute('role', 'radio');
    b.dataset.id = spec.id;
    b.title = `${spec.name}: ${spec.note}`;
    const im = document.createElement('img');
    im.src = dl(spec.svg); im.alt = `${spec.name}, ${spec.note}`; im.width = spec.w; im.height = spec.h;
    b.append(im);
    b.addEventListener('click', () => { pick = spec; applyPick(); stageCode(); });
    picker.append(b);
  }
  picker.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const i = (BUTTONS.indexOf(pick) + d + BUTTONS.length) % BUTTONS.length;
    picker.children[i].focus(); picker.children[i].click();
  });
  const htmlFor = (spec) => snippet([['mode', 'button'], ...Object.entries(spec.attrs), ...payAttrs()], false);
  for (const spec of BUTTONS) {
    const art = document.createElement('article');
    art.className = 'pg-bcard';
    const prev = document.createElement('div');
    prev.className = `pg-bprev${spec.dark ? ' dark' : ''}`;
    const card = document.createElement('doge-pay');
    card.setAttribute('mode', 'button');
    for (const [k, v] of Object.entries(spec.attrs)) card.setAttribute(k, v);
    for (const [k, v] of [['confirmations', '1'], ['poll', '1'], ['since', '0']]) card.setAttribute(k, v);
    const chain = simulate(card);
    prev.append(card);
    let img = null;
    if (spec.svg) {
      img = document.createElement('img');
      img.src = dl(spec.svg);
      img.alt = `${spec.name}, image`;
      img.width = spec.w;
      img.height = spec.h;
      img.hidden = true;
      prev.append(img);
    }
    const head = document.createElement('div');
    head.className = 'pg-bhead';
    const text = document.createElement('div');
    const h = document.createElement('h3');
    h.textContent = spec.name;
    const note = document.createElement('p');
    note.textContent = spec.note;
    text.append(h, note);
    head.append(text);
    const actions = document.createElement('div');
    actions.className = 'pg-bact';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'u-btn alt sm';
    copy.textContent = 'Copy HTML';
    copyButton(copy, () => htmlFor(spec), 'Copy HTML');
    actions.append(copy);
    if (spec.svg) {
      const seg = document.createElement('div');
      seg.className = 'pg-seg';
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', `${spec.name} ${spec.note}: view`);
      const mkSeg = (label, imageView) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.setAttribute('aria-pressed', String(!imageView));
        b.addEventListener('click', () => {
          card.hidden = imageView;
          img.hidden = !imageView;
          for (const o of seg.children) o.setAttribute('aria-pressed', String(o === b));
        });
        seg.append(b);
      };
      mkSeg('Button', false);
      mkSeg('Image', true);
      head.append(seg);
      const link = document.createElement('button');
      link.type = 'button';
      link.className = 'u-btn alt sm';
      link.textContent = 'Copy image link';
      copyButton(link, () => `https://dogejs.com/buttons/${spec.svg}`, 'Copy image link');
      const a = document.createElement('a');
      a.className = 'u-btn alt sm';
      a.href = dl(spec.svg);
      a.download = spec.svg;
      a.textContent = 'Download SVG';
      actions.append(link, a);
    }
    art.append(prev, head, actions);
    grid.append(art);
    const entry = { card, chain, spec };
    cards.push(entry);
  }

  /* Settings modal */
  const f = Object.fromEntries(['address', 'amount', 'label', 'network'].map((k) => [k, $(`set-${k}`)]));
  modal($('settings-modal'), [$('cu-open'), $('bt-settings')]);
  const netName = { testnet: 'Testnet', mainnet: 'Mainnet' };
  const short = (a) => (a.length > 16 ? `${a.slice(0, 6)}...${a.slice(-4)}` : a);
  const checkAddress = () => {
    const out = $('set-address-state');
    const v = st.address.trim();
    out.className = 'u-help';
    if (!v) { out.textContent = 'Enter an address.'; return; }
    try {
      decodeAddress(v, getNetwork(st.network));
      out.textContent = `Valid ${st.network} address`;
      out.className = 'u-help u-ok';
    } catch (e) {
      out.textContent = `Not a valid ${st.network} address${e && e.message ? `: ${e.message}` : ''}`;
      out.className = 'u-help u-bad';
    }
  };
  const summary = () => {
    const parts = [netName[st.network], short(st.address.trim()) || 'no address'];
    if (st.amount.trim()) parts.push(`${st.amount.trim()} DOGE`);
    if (st.label.trim()) parts.push(st.label.trim());
    $('cu-summary').textContent = parts.join(', ');
  };
  const refreshAll = () => {
    cards.forEach(configure);
    configure(stageEntry);
    applyPick();
    stageCode();
    summary();
    checkAddress();
  };
  const readFields = () => { for (const k of Object.keys(f)) st[k] = f[k].value; };
  const writeFields = () => { for (const k of Object.keys(f)) f[k].value = st[k]; };
  for (const k of ['address', 'amount', 'label']) {
    f[k].addEventListener('input', () => { readFields(); refreshAll(); });
  }
  f.network.addEventListener('change', () => {
    const was = st.network;
    readFields();
    if (st.address.trim() === DEMO_ADDRESS[was]) { st.address = DEMO_ADDRESS[st.network]; f.address.value = st.address; }
    refreshAll();
  });
  $('set-reset').addEventListener('click', () => { Object.assign(st, DEFAULTS); writeFields(); refreshAll(); });
  refreshAll();
}

tabs((tab) => {
  $('stage-cap').textContent = tab.id === 'tab-sim'
    ? 'Simulated chain. The demo swaps in a fake data source; in your page, api points to your own indexer.'
    : tab.id === 'tab-buttons'
      ? 'Demo data on the Dogecoin test network. The payment window reads a simulated chain.'
      : 'Demo data on the Dogecoin test network.';
});
let look = '';
const checkout = stagePanel('checkout', { getExtra: () => (look === 'dark' ? [['theme', 'dark']] : look === 'compact' ? [['size', 'compact']] : []) });
$('checkout-look').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  look = b.dataset.look;
  for (const o of $('checkout-look').children) o.setAttribute('aria-pressed', String(o === b));
  const c = checkout.card;
  c.removeAttribute('theme');
  c.removeAttribute('size');
  if (look === 'dark') c.setAttribute('theme', 'dark');
  if (look === 'compact') c.setAttribute('size', 'compact');
  $('checkout-live').classList.toggle('pp-dark', look === 'dark');
  checkout.render();
});
simPanel();
customElements.whenDefined('doge-pay').then(() => {
  buttons();
});
