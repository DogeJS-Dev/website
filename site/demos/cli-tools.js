// The two examples in the docs of /cli/: a command builder and a payout CSV checker.
// Both run in the browser only. Nothing is sent anywhere, and no secret can be typed into the builder.
// The CSV rules are ported from packages/cli/src/csv.ts. Address and amount checks use @dogejs/core.
import { DISCARD_THRESHOLD, MAX_MONEY, decodeAddress, parseDoge, formatDoge, mainnet, testnet, decodeWif, HDNode, validateMnemonic, englishWordlist } from '../lib/core.js?v=202611301232';
import { COMMANDS, KEY_SOURCES } from './cli-spec.js?v=202611301232';
import { $, h, clear, modal, copyButton, verdict, card, mark } from './d2-kit.js?v=202611301232';

/* ---------- Command builder ---------- */
const B58 = /^[1-9A-HJ-NP-Za-km-z]+$/;
const WORDS = new Set(englishWordlist);

// Port of looksLikeSecretToken and the word-run check from packages/cli/src/args.ts.
function looksLikeSecret(value) {
  const t = value.trim();
  if (t.length >= 51 && t.length <= 53 && B58.test(t)) {
    try { decodeWif(t); return true; } catch (e) { /* not a WIF */ }
  }
  if (t.length >= 100 && t.length <= 120 && B58.test(t)) {
    try { if (HDNode.fromExtendedKey(t).isPrivate) return true; } catch (e) { /* not a key */ }
  }
  const words = t.split(/\s+/);
  for (const len of [24, 21, 18, 15, 12]) {
    for (let s = 0; s + len <= words.length; s++) {
      const run = words.slice(s, s + len);
      if (run.every((w) => WORDS.has(w)) && validateMnemonic(run.join(' '))) return true;
    }
  }
  return false;
}

const shq = (v) => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(v) ? v : `'${v.replace(/'/g, "'\\''")}'`);

function builder() {
  const root = $('cb-demo');
  if (!root) return;
  const sel = $('cb-command');
  const fields = $('cb-fields');
  const opts = $('cb-opts');
  const secret = $('cb-secret');
  const summary = $('cb-summary');
  const code = h('code', { id: 'cb-code' });
  const note = h('p', { class: 'u-help', id: 'cb-note', 'aria-live': 'polite' });
  const cm = modal({
    id: 'cb-modal', title: 'Your command',
    body: [h('div', { class: 'u-code' }, h('div', { class: 'bar' }, h('span', { text: 'Shell' })), h('pre', { tabindex: '0' }, code)), note],
  });
  const copyBtn = copyButton(() => code.textContent, { label: 'Copy command', cls: 'u-btn sm alt', aria: 'Copy the command' });
  const closeBtn = h('button', { type: 'button', class: 'u-btn sm accent', text: 'Done' });
  closeBtn.addEventListener('click', cm.close);
  cm.dialog.append(h('div', { class: 'm-foot' }, copyBtn, closeBtn));
  const stepsEl = $('cb-steps');
  const back = $('cb-back');
  const next = $('cb-next');
  const panes = [$('cb-p1'), $('cb-p2'), $('cb-p3')];
  let order = [0, 1, 2];
  let at = 0;
  function showStep(i) {
    at = Math.max(0, Math.min(order.length - 1, i));
    panes.forEach((p, n) => { p.hidden = order[at] !== n; });
    const names = ['Command', 'Details', 'Options'];
    clear(stepsEl).append(...order.map((n, k) => h('li', { class: k < at ? 'done' : k === at ? 'cur' : '', 'aria-current': k === at ? 'step' : false }, h('span', { class: 'n', text: k < at ? '' : String(k + 1) }), names[n])));
    back.disabled = at === 0;
    next.textContent = at === order.length - 1 ? 'Show the command' : 'Next';
    next.classList.toggle('accent', true);
  }
  back.addEventListener('click', () => showStep(at - 1));
  next.addEventListener('click', () => { if (at === order.length - 1) cm.open(next); else showStep(at + 1); });
  for (const c of COMMANDS) sel.append(h('option', { value: c.id, text: c.id }));
  sel.value = 'build';
  let cmd = COMMANDS[0];
  let inputs = [];

  const field = (id, label, el, help) => h('div', { class: 'd2-field' }, h('label', { for: id, text: label }), el, help ? h('p', { class: 'u-help', text: help }) : null);
  const text = (id, placeholder) => { const i = h('input', { type: 'text', id, autocomplete: 'off', spellcheck: 'false', placeholder: placeholder || '' }); i.addEventListener('input', update); return i; };

  function form() {
    cmd = COMMANDS.find((c) => c.id === sel.value);
    summary.textContent = cmd.summary;
    clear(fields);
    clear(opts);
    inputs = [];
    const add = (spec) => { inputs.push(spec); fields.append(spec.node); };
    if (cmd.positional) {
      const el = text('cb-pos', '');
      add({ kind: 'pos', el, node: field('cb-pos', cmd.positional.label, el) });
    }
    for (const name of cmd.required || []) {
      const o = cmd.options.find((x) => x.name === name);
      const el = text(`cb-r-${name}`, o.arg || '');
      add({ kind: 'opt', name, el, node: field(`cb-r-${name}`, `--${name}${o.arg ? ' ' + o.arg : ''}`, el) });
    }
    if (cmd.keys) {
      const ks = h('select', { id: 'cb-ks' }, ...KEY_SOURCES.map((k) => h('option', { value: k.flag, text: `--${k.flag}${k.arg ? ' ' + k.arg : ''}` })));
      const kv = text('cb-kv', 'a file name or variable name');
      ks.addEventListener('change', () => { kv.disabled = ks.value === 'key-prompt'; update(); });
      add({ kind: 'key', ks, kv, node: h('div', { class: 'd2-field-row' }, field('cb-ks', 'Where the key comes from', ks), field('cb-kv', 'File or variable name', kv)) });
    }
    for (const name of ['esplora', 'out']) {
      const o = cmd.options.find((x) => x.name === name);
      if (!o || (cmd.required || []).includes(name)) continue;
      const el = text(`cb-o-${name}`, o.arg || '');
      add({ kind: 'opt', name, el, node: field(`cb-o-${name}`, `--${name} ${o.arg}`, el) });
    }
    const flags = h('div', { class: 'd2-gui-row' });
    const flag = (name, label) => {
      const el = h('input', { type: 'checkbox', id: `cb-f-${name}` });
      el.addEventListener('change', update);
      inputs.push({ kind: 'flag', name, el });
      flags.append(h('label', { class: 'd2-opt', for: `cb-f-${name}` }, el, label));
    };
    if (cmd.send) flag('broadcast', 'Send for real (--broadcast)');
    if (cmd.options.some((o) => o.name === 'subtract-fee')) flag('subtract-fee', 'Recipient pays the fee (--subtract-fee)');
    if (flags.children.length) opts.append(flags);
    if (cmd.net || cmd.send) {
      const ns = h('select', { id: 'cb-net' }, h('option', { value: 'testnet', text: 'testnet (default)' }), h('option', { value: 'mainnet', text: 'mainnet' }), h('option', { value: 'regtest', text: 'regtest' }));
      ns.addEventListener('change', update);
      inputs.push({ kind: 'net', el: ns });
      opts.append(field('cb-net', 'Network', ns));
    }
    order = opts.children.length ? [0, 1, 2] : [0, 1];
    showStep(Math.min(at, order.length - 1));
    update();
  }

  function update() {
    const parts = ['dogejs', ...cmd.id.split(' ')];
    let bad = false;
    const allText = [];
    let hasKey = null;
    let broadcast = false;
    let mainnetOn = false;
    for (const i of inputs) {
      if (i.kind === 'pos' && i.el.value.trim()) { parts.push(shq(i.el.value.trim())); allText.push(i.el.value); }
      else if (i.kind === 'opt') {
        const v = i.el.value.trim();
        allText.push(i.el.value);
        parts.push(v ? `--${i.name} ${shq(v)}` : (cmd.required || []).includes(i.name) ? `--${i.name} ...` : null);
      } else if (i.kind === 'key') {
        hasKey = i.ks.value;
        allText.push(i.kv.value);
        parts.push(i.ks.value === 'key-prompt' ? '--key-prompt' : `--${i.ks.value} ${shq(i.kv.value.trim() || (i.ks.value === 'key-env' ? 'NAME' : 'key.txt'))}`);
      } else if (i.kind === 'flag' && i.el.checked) { parts.push(`--${i.name}`); if (i.name === 'broadcast') broadcast = true; }
      else if (i.kind === 'net' && i.el.value !== 'testnet') { parts.push(`--network ${i.el.value}`); mainnetOn = i.el.value === 'mainnet'; }
    }
    bad = allText.some((v) => v && looksLikeSecret(v));
    const line = parts.filter(Boolean);
    if (bad) {
      code.textContent = '';
      secret.textContent = 'That looks like a secret. It is not used.';
      note.textContent = 'That looks like a secret. Secrets never go on a command line: use --key-file, --key-env or --key-prompt. The real tool refuses it too.';
      return;
    }
    secret.textContent = '';
    code.textContent = line.length > 4 ? line.join(' \\\n  ') : line.join(' ');
    const notes = [];
    if (cmd.send) notes.push(broadcast ? 'This sends the transaction.' : 'Dry run: nothing is sent until you add --broadcast.');
    if (mainnetOn && cmd.yes) notes.push('On mainnet the tool asks you to type "send on mainnet" after a summary.');
    if (hasKey) notes.push('The key stays in the file or variable. It never appears on the command line.');
    note.textContent = notes.join(' ');
  }
  sel.addEventListener('change', () => { at = 0; form(); });
  form();
}

/* ---------- Payout CSV checker ---------- */
export function splitCsvLine(line) {
  const fields = [];
  let i = 0;
  for (;;) {
    let field = '';
    if (line[i] === '"') {
      i++;
      for (;;) {
        if (i >= line.length) return { error: 'unterminated quote' };
        const c = line[i];
        if (c === '"') {
          if (line[i + 1] === '"') { field += '"'; i += 2; continue; }
          i++;
          break;
        }
        field += c;
        i++;
      }
      if (i < line.length && line[i] !== ',') return { error: 'text after a closing quote' };
    } else {
      while (i < line.length && line[i] !== ',') {
        if (line[i] === '"') return { error: 'a quote inside an unquoted field' };
        field += line[i];
        i++;
      }
    }
    fields.push(field);
    if (i >= line.length) return { fields };
    i++;
    if (i >= line.length) { fields.push(''); return { fields }; }
  }
}

const HEADERS = ['address,amount', 'address,amount,label'];

export function parsePayoutCsv(textIn, network, opts) {
  const issues = [];
  const rows = [];
  const src = textIn.charCodeAt(0) === 0xfeff ? textIn.slice(1) : textIn;
  if (/\r(?!\n)/.test(src)) issues.push({ line: 1, message: 'a bare carriage return; use LF or CRLF line endings' });
  const lines = src.split(/\r\n|\n/);
  if (lines[lines.length - 1] === '') lines.pop();
  if (lines.length === 0) return { rows, issues: [{ line: 1, message: 'the file is empty' }], duplicateAddresses: [] };
  const header = lines[0];
  if (!HEADERS.includes(header)) {
    issues.push({ line: 1, message: 'the first line must be the header "address,amount" or "address,amount,label"' });
    return { rows, issues, duplicateAddresses: [] };
  }
  const cols = header.split(',').length;
  const seen = new Map();
  for (let idx = 1; idx < lines.length; idx++) {
    const line = idx + 1;
    const t = lines[idx];
    const err = (message) => void issues.push({ line, message });
    if (t === '') { err('empty line'); continue; }
    const sp = splitCsvLine(t);
    if ('error' in sp) { err(sp.error); continue; }
    if (sp.fields.length !== cols) { err(`expected ${cols} columns, found ${sp.fields.length}`); continue; }
    const [address, amount, label = ''] = sp.fields;
    if (address !== address.trim() || amount !== amount.trim()) { err('spaces around a value'); continue; }
    let ok = true;
    try { decodeAddress(address, network); } catch (e) { ok = false; err(e && e.code === 'WRONG_NETWORK' ? `address is not a ${network.name} address` : 'invalid address'); }
    let value = 0n;
    try { value = parseDoge(amount); } catch (e) { ok = false; err(`amount "${amount.length > 30 ? `${amount.slice(0, 30)}...` : amount}" is not a plain decimal DOGE amount with at most 8 decimals (no exponents, signs or separators)`); }
    if (ok && value < DISCARD_THRESHOLD) { ok = false; err('amount is below the 0.01 DOGE minimum output'); }
    if (ok && value > MAX_MONEY) { ok = false; err('amount is too large'); }
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u001f\u007f]/.test(label) || label.length > 200) { ok = false; err('label has control characters or is longer than 200 characters'); }
    const list = seen.get(address) ?? [];
    list.push(line);
    seen.set(address, list);
    if (ok) rows.push({ row: rows.length + 1, line, address, amountKoinu: value, label });
  }
  const duplicateAddresses = [];
  for (const [addr, ls] of seen) {
    if (ls.length > 1) {
      duplicateAddresses.push(addr);
      if (!opts.allowDuplicates) issues.push({ line: ls[1], message: `duplicate address (also on line ${ls[0]}); pass --allow-duplicates if paying twice is intended` });
    }
  }
  issues.sort((a, b) => a.line - b.line);
  if (rows.length === 0 && issues.length === 0) issues.push({ line: 1, message: 'the file has no payments' });
  return { rows, issues, duplicateAddresses };
}

function csvChecker() {
  const root = $('cc-demo');
  if (!root) return;
  const input = $('cc-input');
  const net = $('cc-network');
  const dups = $('cc-dups');
  const out = $('cc-out');
  const GOOD = 'address,amount,label\nnj25QdFMcch7Rbk4qLpgcKToAz3xoHDLRv,3.00,alice\nnZyjRiebwMst7MdDeMfosDhCtBr5eZ8t5a,4.50,bob\n';
  const BAD = 'address,amount,label\nnj25QdFMcch7Rbk4qLpgcKToAz3xoHDLRv,3.00,alice\nnZyjRiebwMst7MdDeMfosDhCtBr5eZ8t5a,2.5,bob\nnZyjRiebwMst7MdDeMfosDhCtBr5eZ8t5a,1e3,bob again\nnW9CXdnZp2djJ5P1jQgrT1AMHkCpJgV8GN,0.001,tiny\nDSGMMdxzg31CWjX2h6R3h7bCdfff5Bhb5f,5,mainnet by mistake\nnfwz2mwkteurHNvSVAAxrWR3BCnED3sKF6,5\n';
  function run() {
    const network = net.value === 'mainnet' ? mainnet : testnet;
    const result = parsePayoutCsv(input.value, network, { allowDuplicates: dups.checked });
    clear(out);
    const byLine = new Map();
    for (const i of result.issues) byLine.set(i.line, [...(byLine.get(i.line) || []), i.message]);
    let banner;
    if (result.issues.length) {
      const n = result.issues.length;
      banner = verdict('bad', `${n} problem${n === 1 ? '' : 's'} found`, 'Nothing would be paid (exit code 4).');
    } else {
      const total = result.rows.reduce((s2, r) => s2 + r.amountKoinu, 0n);
      banner = verdict('ok', 'File is valid', `${result.rows.length} payments, total ${formatDoge(total, { minDecimals: 2 })} DOGE on ${network.name}.`);
    }
    const lines = input.value.replace(/^\ufeff/, '').split(/\r\n|\n/);
    if (lines[lines.length - 1] === '') lines.pop();
    if (!lines.length) { out.append(card(banner)); return; }
    const tbody = h('tbody');
    lines.forEach((t, i) => {
      const n = i + 1;
      const msgs = byLine.get(n);
      tbody.append(h('tr', {}, h('td', { class: 'num', text: String(n) }), h('td', { class: 'mono', text: t || '(empty line)' }),
        h('td', {}, msgs ? msgs.map((m) => h('div', {}, mark(false, m))) : mark(true, n === 1 ? 'Header ok' : 'Ok'))));
    });
    out.append(card(banner, h('div', { class: 'u-tablewrap' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { class: 'num', text: 'Line' }), h('th', { text: 'Text' }), h('th', { text: 'Result' }))), tbody))));
  }
  input.addEventListener('input', run);
  net.addEventListener('change', run);
  dups.addEventListener('change', run);
  $('cc-good').addEventListener('click', () => { input.value = GOOD; run(); });
  $('cc-bad').addEventListener('click', () => { input.value = BAD; run(); });
  input.value = BAD;
  run();
}

builder();
csvChecker();
