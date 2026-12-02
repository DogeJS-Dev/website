// Demo for /pay/. <doge-pay> comes from ../pay.js. Everything here runs in the page; the chain is simulated.
import { FakeChain, koinuFromDoge } from './backends-fakechain.js?v=202612021404';
import { decodeAddress, getNetwork } from '../lib/core.js?v=202612021404';
import { $, esc, modal, copyButton } from '../buttons/kit.js?v=202612021404';
import { BUTTONS } from '../buttons/catalog.js?v=202612021404';

const DEMO_ADDRESS = 'nUCAGGgZEPN1QyknmQe1oAku817bQAFKFt';
const PLACEHOLDER = 'YOUR_DOGE_ADDRESS';
const DEFAULTS = { address: '', amount: '20', label: 'Order 1042', theme: '', size: '' };

function dogeNumber(text, fallback) {
  const n = Number(String(text).trim());
  return Number.isFinite(n) && n > 0 && n < 1e9 ? n : fallback;
}

/** Which network an address belongs to, or null when it is not an address. */
function networkOf(address) {
  for (const net of ['mainnet', 'testnet']) {
    try { decodeAddress(address, getNetwork(net)); return net; } catch { /* try the next one */ }
  }
  return null;
}

function snippet(attrs) {
  const lines = attrs.map(([k, v]) => (v === '' ? `\n  ${k}` : `\n  ${k}="${esc(v)}"`)).join('');
  return `<script src="pay.js" defer></script>\n\n<doge-pay${lines}>\n</doge-pay>`;
}

function stage() {
  const st = { ...DEFAULTS };
  let pick = BUTTONS[0];
  const card = $('bt-card');
  const live = card.parentElement;
  const code = $('bt-code');
  const picker = $('bt-picker');
  const BTN_ATTRS = ['button-style', 'button-size', 'button-label', 'button-block'];

  /* The pretend chain behind the live button: only used by the short demo. */
  const chain = new FakeChain({ address: DEMO_ADDRESS, name: 'simulated' });
  chain.network = 'testnet';
  card.backendFactory = () => chain.backend();
  for (const [k, v] of [['confirmations', '1'], ['poll', '1'], ['since', '0']]) card.setAttribute(k, v);
  let timers = [];
  const stop = () => { timers.forEach(clearTimeout); timers = []; };
  const fresh = () => {
    stop();
    chain.reset();
    card.setAttribute('api', 'simulated');
  };
  // Opening the window (either button) plays the same short story: waiting, received, green check.
  card.addEventListener('doge-pay:open', () => {
    stop();
    timers.push(
      setTimeout(() => chain.addPayment(koinuFromDoge(dogeNumber(st.amount, 20))), 1800),
      setTimeout(() => chain.mine(1), 3800),
    );
  });
  card.addEventListener('doge-pay:close', () => {
    fresh();
    setTimeout(() => card.shadowRoot.querySelector('.trig')?.focus(), 0);
  });
  $('bt-demo').addEventListener('click', () => card.open());

  const addressInfo = () => {
    const v = st.address.trim();
    return { v, net: v ? networkOf(v) : null };
  };

  const render = () => {
    const { v, net } = addressInfo();
    const set = (k, val) => { if (val === '') card.removeAttribute(k); else card.setAttribute(k, val); };
    for (const a of BTN_ATTRS) card.removeAttribute(a);
    for (const [k, val] of Object.entries(pick.attrs)) card.setAttribute(k, val);
    const addr = net ? v : DEMO_ADDRESS;
    const network = net ?? 'testnet';
    chain.address = addr;
    chain.network = network;
    set('address', addr);
    set('network', network);
    set('amount', st.amount.trim());
    set('label', st.label.trim());
    set('theme', st.theme);
    set('size', st.size);
    fresh();
    live.classList.toggle('dark', !!pick.dark || st.theme === 'dark');
    for (const b of picker.children) {
      const on = b.dataset.id === pick.id;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    const attrs = [['mode', 'button'], ...Object.entries(pick.attrs), ['address', net ? v : PLACEHOLDER]];
    if (net === 'testnet') attrs.push(['network', 'testnet']);
    if (st.amount.trim()) attrs.push(['amount', st.amount.trim()]);
    if (st.label.trim()) attrs.push(['label', st.label.trim()]);
    if (st.theme) attrs.push(['theme', st.theme]);
    if (st.size) attrs.push(['size', st.size]);
    code.textContent = snippet(attrs);
  };

  /* The picker: every button shown, the chosen one solid, the rest faded. */
  for (const spec of BUTTONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `pg-pick${spec.dark ? ' dark' : ''}`;
    b.setAttribute('role', 'radio');
    b.dataset.id = spec.id;
    b.title = `${spec.name}: ${spec.note}`;
    const im = document.createElement('img');
    im.src = new URL(`../buttons/${spec.svg}`, import.meta.url).href;
    im.alt = `${spec.name}, ${spec.note}`;
    im.width = spec.w;
    im.height = spec.h;
    b.append(im);
    b.addEventListener('click', () => { pick = spec; render(); });
    picker.append(b);
  }
  picker.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const i = (BUTTONS.indexOf(pick) + d + BUTTONS.length) % BUTTONS.length;
    picker.children[i].focus();
    picker.children[i].click();
  });
  copyButton($('bt-copy'), () => code.textContent, 'Copy code');

  /* Advanced: address, amount, label, theme, size. */
  const f = { address: $('set-address'), amount: $('set-amount'), label: $('set-label') };
  modal($('settings-modal'), [$('bt-settings')]);
  const state = $('set-address-state');
  const checkAddress = () => {
    const { v, net } = addressInfo();
    state.className = 'u-help';
    if (!v) state.textContent = 'Leave empty to try the demo.';
    else if (net) { state.textContent = 'Looks good.'; state.className = 'u-help u-ok'; }
    else { state.textContent = 'This is not a Dogecoin address. The demo address is used until it is.'; state.className = 'u-help u-bad'; }
  };
  for (const k of Object.keys(f)) f[k].addEventListener('input', () => { st[k] = f[k].value; checkAddress(); render(); });
  const segs = { theme: $('set-theme'), size: $('set-size') };
  for (const [k, seg] of Object.entries(segs)) {
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      st[k] = b.dataset.v;
      for (const o of seg.children) o.setAttribute('aria-pressed', String(o === b));
      render();
    });
  }
  $('set-reset').addEventListener('click', () => {
    Object.assign(st, DEFAULTS);
    for (const k of Object.keys(f)) f[k].value = st[k];
    for (const seg of Object.values(segs)) for (const o of seg.children) o.setAttribute('aria-pressed', String(o.dataset.v === ''));
    checkAddress();
    render();
  });
  render();
}

/* Buttons to download: small tiles, each a plain SVG file. */
function downloads() {
  const grid = $('bt-grid');
  for (const spec of BUTTONS) {
    const url = new URL(`../buttons/${spec.svg}`, import.meta.url).href;
    const a = document.createElement('a');
    a.className = `pp-tile${spec.dark ? ' dark' : ''}`;
    a.href = url;
    a.download = spec.svg;
    a.title = `Download ${spec.svg}`;
    const im = document.createElement('img');
    im.src = url;
    im.alt = `${spec.name}, ${spec.note}`;
    im.width = spec.w;
    im.height = spec.h;
    im.loading = 'lazy';
    const cap = document.createElement('span');
    cap.textContent = spec.svg.replace('.svg', '');
    a.append(im, cap);
    grid.append(a);
  }
}

downloads();
customElements.whenDefined('doge-pay').then(stage);
