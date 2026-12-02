// Demo for /signin/. <doge-signin> comes from ../signin.js (a classic script).
// The "Demo wallet" row exists only on this page: a testnet key made here with ../lib/core.js.
// The key is never shown, sent or stored.
import { generatePrivateKey, getPublicKey, p2pkhAddress, encodeWif, getNetwork, signMessage } from '../lib/core.js?v=202612020003';
import { $, esc, modal } from '../buttons/kit.js?v=202612020003';

const STYLES = [
  { note: 'Ink, large', attrs: { 'button-style': 'solid', 'button-size': 'lg' } },
  { note: 'Ink, medium', attrs: { 'button-style': 'solid', 'button-size': 'md' } },
  { note: 'Yellow, large', attrs: { 'button-style': 'yellow', 'button-size': 'lg' } },
  { note: 'Yellow, medium', attrs: { 'button-style': 'yellow', 'button-size': 'md' } },
  { note: 'Outline, medium', attrs: { 'button-style': 'outline', 'button-size': 'md' } },
  { note: 'Ink, small', attrs: { 'button-style': 'solid', 'button-size': 'sm' } },
];

/** A wallet adapter backed by a throwaway testnet key made in this page. */
function demoWallet() {
  let wif = '';
  let address = '';
  const make = () => {
    const net = getNetwork('testnet');
    const key = generatePrivateKey();
    wif = encodeWif(key, { network: net });
    address = p2pkhAddress(getPublicKey(key), net);
    key.fill(0);
  };
  return {
    name: 'Demo wallet',
    description: 'Testnet key made in this page',
    async getAddress() {
      if (!address) make();
      await new Promise((r) => setTimeout(r, 450)); // a moment, like a real wallet
      return address;
    },
    async signMessage(text) {
      await new Promise((r) => setTimeout(r, 350));
      return signMessage(text, wif);
    },
  };
}

/** The attributes after the button style: statement, domain and network from Advanced. */
export function fixedAttrs(statement, domain, network) {
  const a = [['network', network], ['statement', statement || 'Sign in to the DogeJS demo.']];
  if (domain) a.push(['domain', domain]);
  return a;
}

function snippet(attrs) {
  const lines = attrs.map(([k, v]) => `\n  ${k}="${esc(v)}"`).join('');
  return `<script src="signin.js" defer></script>\n\n<doge-signin${lines}>\n</doge-signin>`;
}

function stage() {
  const card = $('sb-card');
  card.walletAdapter = demoWallet();
  // After a successful demo, the next click starts fresh.
  let done = false;
  card.addEventListener('doge-signin:verified', () => { done = true; });
  card.addEventListener('doge-signin:close', () => {
    if (!done) return;
    done = false;
    card.newChallenge();
  });

  const picker = $('sb-picker');
  let pick = STYLES[0];
  const refresh = () => {
    for (const [k, v] of Object.entries(pick.attrs)) card.setAttribute(k, v);
    for (const b of picker.children) {
      const on = STYLES[+b.dataset.i] === pick;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    $('sb-code').textContent = snippet([['mode', 'button'], ...Object.entries(pick.attrs), ...fixedAttrs($('sb-statement').value.trim(), $('sb-domain').value.trim(), $('sb-network').value)]);
  };
  const st = $('sb-statement');
  const dm = $('sb-domain');
  st.addEventListener('input', () => { card.setAttribute('statement', st.value.trim() || 'Sign in to the DogeJS demo.'); refresh(); });
  dm.addEventListener('input', refresh);
  $('sb-network').addEventListener('change', refresh);
  modal($('sb-adv'), [$('sb-adv-open')]);
  const copy = $('sb-copy');
  let timer;
  copy.addEventListener('click', async () => {
    let ok = true;
    try { await navigator.clipboard.writeText($('sb-code').textContent); } catch { ok = false; }
    clearTimeout(timer);
    copy.textContent = ok ? 'Copied' : 'Press Ctrl+C to copy';
    copy.classList.toggle('is-done', ok);
    $('sb-copied').textContent = ok ? 'Now paste it into your page.' : '';
    timer = setTimeout(() => { copy.textContent = 'Copy code'; copy.classList.remove('is-done'); $('sb-copied').textContent = ''; }, 2400);
  });
  STYLES.forEach((spec, i) => {
    const b = document.createElement('div');
    b.className = 'pg-pick';
    b.setAttribute('role', 'radio');
    b.dataset.i = String(i);
    b.setAttribute('aria-label', `Sign in with Doge, ${spec.note}`);
    const el = document.createElement('doge-signin');
    el.setAttribute('mode', 'button');
    for (const [k, v] of Object.entries(spec.attrs)) el.setAttribute(k, v);
    el.inert = true;
    b.append(el);
    const choose = () => { pick = spec; refresh(); };
    b.addEventListener('click', choose);
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); return; }
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const n = picker.children[(i + d + STYLES.length) % STYLES.length];
      n.focus();
      n.click();
    });
    picker.append(b);
  });
  refresh();
}

customElements.whenDefined('doge-signin').then(stage);
