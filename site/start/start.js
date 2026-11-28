// Get started: a three-step wizard that builds a <doge-pay mode="button"> snippet.
import { decodeAddress, detectAddressNetworks, isValidWif } from '../lib/core.js?v=202611271859';
import { $, esc, modal } from '../buttons/kit.js?v=202611271859';
import { BUTTONS } from '../buttons/catalog.js?v=202611271859';

const st = { address: '', network: null, pick: BUTTONS[0], amount: '', label: '', picked: false, copied: false };
const NET = { mainnet: 'main network', testnet: 'test network' };
const steps = [$('step-1'), $('step-2'), $('step-3')];

/* Something that looks like a private key or a recovery phrase must never stay in the page. */
function looksSecret(v) {
  const t = v.trim();
  if (!t) return false;
  const words = t.split(/\s+/);
  if (words.length >= 8 && words.every((w) => /^[a-z]{3,10}$/.test(w))) return true;
  if (/^(xprv|dgpv|tprv|kprv)[1-9A-HJ-NP-Za-km-z]{20,}$/.test(t)) return true;
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(t)) return true;
  if (/^[1-9A-HJ-NP-Za-km-z]{50,53}$/.test(t)) return true;
  try { if (isValidWif(t)) return true; } catch { /* not a key */ }
  return false;
}

function setState(el, text, kind) {
  el.textContent = text;
  el.className = `u-help ap-state${kind ? ` u-${kind}` : ''}`;
}

function checkAddress() {
  const input = $('addr');
  const out = $('addr-state');
  let v = input.value.trim();
  if (looksSecret(v)) {
    input.value = '';
    v = '';
    setState(out, 'That looks like a private key or recovery phrase, so we cleared it. Paste your receiving address instead. It starts with D.', 'bad');
    return setAddress('', null);
  }
  if (!v) { setState(out, 'Payments will arrive at this address.'); return setAddress('', null); }
  let nets = [];
  try { nets = detectAddressNetworks(v).map((n) => n.name); } catch { nets = []; }
  const net = nets.includes('mainnet') ? 'mainnet' : nets.includes('testnet') ? 'testnet' : nets[0] === 'regtest' ? null : null;
  if (!net) {
    let hint;
    if (/\s/.test(v)) hint = 'An address has no spaces. Paste just the address.';
    else if (/^[Bb]c1|^0x|^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(v) || /^(bc1|0x|ltc|bnb)/i.test(v)) hint = 'That is not a Dogecoin address. Dogecoin addresses start with D.';
    else if (v.length < 34) hint = 'Not finished yet. A Dogecoin address has 34 characters and starts with D.';
    else if (v.length > 34) hint = 'That is too long for a Dogecoin address. Check that you copied only the address.';
    else if (!/^[D9A]/.test(v)) hint = 'Dogecoin addresses start with D. Check what you copied.';
    else hint = 'One character looks wrong. Copy the address again from your wallet.';
    setState(out, hint, 'bad');
    return setAddress('', null);
  }
  try { decodeAddress(v); } catch { setState(out, 'One character looks wrong. Copy the address again from your wallet.', 'bad'); return setAddress('', null); }
  setState(out, `Valid address on the ${NET[net]}.`, 'ok');
  setAddress(v, net);
}

function setAddress(addr, net) {
  st.address = addr;
  st.network = net;
  update();
}

function checkAmount() {
  const v = $('amount').value.trim().replace(',', '.');
  const out = $('amount-state');
  if (!v) { st.amount = ''; setState(out, 'Leave blank to let the customer choose.'); return; }
  if (/^\d{1,10}(\.\d{1,8})?$/.test(v) && Number(v) > 0) {
    st.amount = v;
    setState(out, `Customers pay ${st.amount} DOGE.`);
  } else {
    st.amount = '';
    setState(out, 'Use a number like 20 or 5.5.', 'bad');
  }
}

function attrs() {
  const a = [['mode', 'button'], ...Object.entries(st.pick.attrs), ['address', st.address]];
  if (st.network === 'testnet') a.push(['network', 'testnet']);
  if (st.amount) a.push(['amount', st.amount]);
  const l = $('label').value.trim();
  if (l) a.push(['label', l]);
  return a;
}
const attrText = (a) => a.map(([k, v]) => (v === '' ? k : `${k}="${esc(v)}"`)).join(' ');
const snippet = () => `<script src="https://dogejs.com/pay.js" defer></script>\n<doge-pay ${attrText(attrs())}></doge-pay>`;

function renderPreview() {
  const host = $('preview');
  host.replaceChildren();
  host.classList.toggle('dark', !!st.pick.dark);
  if (!st.address) return;
  const card = document.createElement('doge-pay');
  for (const [k, v] of attrs()) card.setAttribute(k, v);
  host.append(card);
  $('preview-note').textContent = st.network === 'mainnet'
    ? 'This is your real address: payments made here are real.'
    : 'Demo on the Dogecoin test network. Click the button to open the payment window.';
}

let lastSnippet = null;
let lastPick = null;
function update() {
  const ok = !!st.address;
  for (const s of [steps[1], steps[2]]) {
    s.classList.toggle('is-dim', !ok);
    s.toggleAttribute('inert', !ok);
    s.setAttribute('aria-disabled', String(!ok));
  }
  const done = [ok, ok && st.picked, ok && st.copied];
  const cur = done.indexOf(false);
  document.querySelectorAll('#ap-progress li').forEach((li, i) => {
    li.classList.toggle('is-done', done[i]);
    li.classList.toggle('is-current', i === cur || (cur === -1 && i === 2));
    if (done[i]) li.setAttribute('aria-label', `Step ${i + 1} done`); else li.removeAttribute('aria-label');
  });
  const text = ok ? snippet() : '';
  if (text === lastSnippet && st.pick.id === lastPick) return;
  lastSnippet = text; lastPick = st.pick.id;
  const code = $('code');
  code.textContent = text || '<script src="https://dogejs.com/pay.js" defer></script>\n<doge-pay mode="button" address="YOUR ADDRESS"></doge-pay>';
  const dl = $('download');
  if (dl.dataset.url) URL.revokeObjectURL(dl.dataset.url);
  if (ok) {
    const page = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Dogecoin button test</title>\n</head>\n<body style="font-family:sans-serif;padding:40px">\n<h1>Dogecoin button test</h1>\n${snippet()}\n</body>\n</html>\n`;
    const url = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
    dl.href = url;
    dl.dataset.url = url;
  } else { dl.href = '#'; delete dl.dataset.url; }
  renderPreview();
}

/* Picker */
const picker = $('picker');
const dl = (file) => new URL(`../buttons/${file}`, import.meta.url).href;
function applyPick() {
  for (const b of picker.children) { const on = b.dataset.id === st.pick.id; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }
}
function choose(spec) { st.pick = spec; st.picked = true; applyPick(); update(); }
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
  b.addEventListener('click', () => choose(spec));
  picker.append(b);
}
picker.addEventListener('keydown', (e) => {
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!d) return;
  e.preventDefault();
  const i = (BUTTONS.indexOf(st.pick) + d + BUTTONS.length) % BUTTONS.length;
  picker.children[i].focus(); picker.children[i].click();
});
applyPick();

/* Fields */
$('addr').addEventListener('input', checkAddress);
$('addr').addEventListener('paste', () => setTimeout(checkAddress, 0));
$('amount').addEventListener('input', () => { checkAmount(); update(); });
$('label').addEventListener('input', update);
modal($('noaddr-modal'), [$('no-addr')]);

/* Copy */
let timer;
$('copy').addEventListener('click', async () => {
  const btn = $('copy');
  const note = $('copied');
  let ok = true;
  try { await navigator.clipboard.writeText(snippet()); } catch {
    ok = false;
    const r = document.createRange(); r.selectNodeContents($('code'));
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    try { ok = document.execCommand('copy'); } catch { ok = false; }
  }
  clearTimeout(timer);
  btn.textContent = ok ? 'Copied' : 'Press Ctrl+C to copy';
  btn.classList.toggle('is-done', ok);
  note.textContent = ok ? 'Now paste it into your page.' : '';
  if (ok) { st.copied = true; update(); }
  timer = setTimeout(() => { btn.textContent = 'Copy code'; btn.classList.remove('is-done'); note.textContent = ''; }, 2400);
});
$('download').addEventListener('click', (e) => { if (!st.address) e.preventDefault(); else { st.copied = true; update(); } });

update();
