// Small helpers shared by the Core, Backends, Light node and Command line pages.
// No framework. Everything is built with DOM calls, never with inline handlers.

export const $ = (id) => document.getElementById(id);

/** h('div', { class: 'x', text: 'hi' }, child, ...) */
export function h(tag, attrs, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'text') node.textContent = v;
    else if (k === 'class') node.className = v;
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) {
    if (kid === undefined || kid === null || kid === false) continue;
    node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  return node;
}

export const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Key/value rows as a <dl class="d2-kv">. rows: [[key, value, 'ok'|'bad'|undefined], ...] */
export function kv(rows) {
  const dl = h('dl', { class: 'd2-kv' });
  for (const [k, v, cls] of rows) dl.append(h('dt', { text: k }), h('dd', { class: cls || false, text: v }));
  return dl;
}

/** A small status line: coloured dot and a headline. */
export function head(text, state) {
  return h('p', { class: 'd2-out-head' }, h('span', { class: `d2-dot ${state || ''}`.trim() }), text);
}

/**
 * Light syntax colouring for the code panes. Comments, strings and a few keywords only.
 * Input is plain text; output is escaped HTML with the .c / .k / .s spans from ui.css.
 */
const KEYWORDS = /\b(import|from|const|let|await|async|new|return|for|of|if|else|throw|try|catch|export|function)\b/g;
export function highlight(code) {
  return code.split('\n').map((line) => {
    const cm = line.search(/(^|\s)\/\/ /);
    let body = line;
    let comment = '';
    if (cm !== -1) {
      const at = line[cm] === '/' ? cm : cm + 1;
      body = line.slice(0, at);
      comment = line.slice(at);
    }
    if (/^\s*(#|\$)/.test(body) && !comment) return `<span class="c">${esc(body)}</span>`;
    const parts = [];
    const re = /('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)/g;
    let last = 0;
    let m;
    while ((m = re.exec(body))) {
      parts.push(esc(body.slice(last, m.index)).replace(KEYWORDS, '<span class="k">$1</span>'));
      parts.push(`<span class="s">${esc(m[0])}</span>`);
      last = m.index + m[0].length;
    }
    parts.push(esc(body.slice(last)).replace(KEYWORDS, '<span class="k">$1</span>'));
    return parts.join('') + (comment ? `<span class="c">${esc(comment)}</span>` : '');
  }).join('\n');
}

/** Put code text into a <code> element with colouring. */
export function setCode(el, text) {
  el.innerHTML = highlight(text);
}

/**
 * Tabs with arrow keys, Home and End. Each tab has aria-controls pointing at a panel.
 * onSelect(index) runs after a change.
 */
export function initTabs(root, onSelect) {
  const tabs = Array.from(root.querySelectorAll('[role=tab]'));
  const panels = tabs.map((t) => $(t.getAttribute('aria-controls')));
  const shared = new Set(panels).size === 1;
  function show(i, focus) {
    tabs.forEach((t, n) => {
      const on = n === i;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (panels[n] && !shared) panels[n].hidden = !on;
    });
    if (focus) tabs[i].focus();
    if (onSelect) onSelect(i);
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(i));
    t.addEventListener('keydown', (e) => {
      let n = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i + tabs.length - 1) % tabs.length;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = tabs.length - 1;
      if (n !== null) {
        e.preventDefault();
        show(n, true);
      }
    });
  });
  show(0);
  return { show };
}

export function fmtInt(n) {
  return Number(n).toLocaleString('en-US');
}

export function short(text, head = 10, tail = 8) {
  const s = String(text);
  return s.length <= head + tail + 3 ? s : `${s.slice(0, head)}...${s.slice(-tail)}`;
}

export const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Colour every <code class="js"> block on the page (static code samples). */
export function colorStaticCode() {
  document.querySelectorAll('pre code.js').forEach((el) => {
    if (!el.children.length) setCode(el, el.textContent);
  });
}

/* ---------- Product-screen kit: modals, copy buttons, verdicts, settings rows ---------- */

/** A native <dialog class="u-modal"> with a header, body and foot. Closes on X, Escape and backdrop; focus returns to the opener. */
export function modal({ id, title, wide, body, foot }) {
  const tid = `${id}-title`;
  const x = h('button', { type: 'button', class: 'm-x', 'aria-label': 'Close' }, '×');
  const dialog = h('dialog', { class: `u-modal${wide ? ' wide' : ''}`, id, 'aria-labelledby': tid },
    h('div', { class: 'm-head' }, h('h3', { id: tid, text: title }), x),
    h('div', { class: 'm-body' }, ...[].concat(body || [])),
    foot ? h('div', { class: 'm-foot' }, ...[].concat(foot)) : null);
  let opener = null;
  const close = () => { if (dialog.open) dialog.close(); };
  x.addEventListener('click', close);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
  dialog.addEventListener('close', () => { if (opener && opener.isConnected) opener.focus(); });
  (document.querySelector('main.ui') || document.body).append(dialog);
  return {
    dialog,
    close,
    body: dialog.querySelector('.m-body'),
    open(from) { opener = from || document.activeElement; if (!dialog.open) dialog.showModal(); },
  };
}

/** Copy text. Returns true on success. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    const ta = h('textarea', { 'aria-hidden': 'true', tabindex: '-1', class: 'd2-sr' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    ta.remove();
    return ok;
  }
}

/** A Copy button. getText() runs on click. Shows a green "Copied" for a moment. */
export function copyButton(getText, { label = 'Copy', cls = 'u-btn alt sm', aria } = {}) {
  const b = h('button', { type: 'button', class: cls, 'aria-label': aria || label, text: label });
  let t = 0;
  b.addEventListener('click', async () => {
    const ok = await copyText(typeof getText === 'function' ? getText() : getText);
    clearTimeout(t);
    b.textContent = ok ? 'Copied' : 'Select and copy';
    b.classList.toggle('d2-copied', ok);
    t = setTimeout(() => { b.textContent = label; b.classList.remove('d2-copied'); }, 1800);
  });
  return b;
}

/** Big mark and headline. state: 'ok' | 'bad' */
export function verdict(state, title, sub) {
  return h('div', { class: `d2-verdict ${state}` },
    h('span', { class: `u-bigcheck${state === 'bad' ? ' bad' : ''}`, 'aria-hidden': 'true' }),
    h('div', {}, h('p', { class: 'd2-verdict-t', text: title }), sub ? h('p', { class: 'd2-verdict-s', text: sub }) : null));
}

/** A result card: optional verdict banner on top, body below. */
export function card(banner, ...body) {
  return h('div', { class: 'd2-res' }, banner || null, body.length ? h('div', { class: 'd2-res-body' }, ...body) : null);
}

/** Inline mark line: green check or red cross with text. */
export const mark = (ok, text) => h('span', { class: ok ? 'u-ok' : 'u-bad', text });

/** Rows with a label, a value and a copy button. rows: [[label, value], ...] */
export function copyRows(rows) {
  return h('div', { class: 'd2-copyrows' }, rows.map(([k, v, aria]) => h('div', { class: 'd2-copyrow' },
    h('div', {}, h('span', { class: 'd2-k', text: k }), h('code', { text: v })),
    copyButton(v, { aria: aria || `Copy ${k}` }))));
}

/** A settings row: title, small help and a control. */
export function setRow(id, title, help, control) {
  return h('div', { class: 'u-set' }, h('label', { for: id }, h('b', { text: title }), help ? h('small', { text: help }) : null), control);
}

export function toggle(id, on) {
  return h('input', { type: 'checkbox', class: 'u-switch', id, role: 'switch', checked: on ? true : false });
}

export function choice(id, options, value) {
  const s = h('select', { id, class: 'd2-set-ctl' }, options.map(([v, t]) => h('option', { value: v, text: t })));
  s.value = value;
  return s;
}

/** The small Settings button with a gear. */
export function settingsButton(id, label = 'Settings') {
  return h('button', { type: 'button', class: 'u-btn alt sm d2-gearbtn', id, 'aria-haspopup': 'dialog' }, h('span', { class: 'd2-gear', 'aria-hidden': 'true' }), label);
}

/** One line of chips that echo the current settings. */
export function chips(list) {
  return h('p', { class: 'd2-chips' }, list.map((t) => h('span', { class: 'd2-chip', text: t })));
}
