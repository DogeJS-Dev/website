// Small helpers shared by the /pay/ and /signin/ pages: tabs, Settings modals, copy buttons.
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Tabs with arrow keys. `onSelect(tab)` runs after a tab is shown. */
export function tabs(onSelect) {
  const list = document.querySelector('.u-tabs[role=tablist]');
  const all = Array.from(list.querySelectorAll('[role=tab]'));
  const select = (tab, focus) => {
    for (const t of all) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !on;
    }
    if (onSelect) onSelect(tab);
    if (focus) tab.focus();
  };
  all.forEach((t) => t.addEventListener('click', () => select(t, false)));
  list.addEventListener('keydown', (e) => {
    const i = all.indexOf(document.activeElement);
    if (i < 0) return;
    let j = null;
    if (e.key === 'ArrowRight') j = (i + 1) % all.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + all.length) % all.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = all.length - 1;
    if (j === null) return;
    e.preventDefault();
    select(all[j], true);
  });
  return select;
}

/** Wires a native <dialog class="u-modal">: X and backdrop close it, focus goes back to the opener. */
export function modal(dialog, openers) {
  let last = null;
  const open = (opener) => {
    last = opener || document.activeElement;
    dialog.showModal();
  };
  dialog.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { if (last && last.focus) last.focus(); });
  for (const o of openers) o.addEventListener('click', () => open(o));
  return { open, close: () => dialog.close() };
}

/** Copies text; the button label changes for a moment. */
export function copyButton(btn, getText, label) {
  const text = label || btn.textContent;
  btn.addEventListener('click', async () => {
    let msg = 'Copied';
    try { await navigator.clipboard.writeText(getText()); } catch { msg = 'Select and copy'; }
    btn.textContent = msg;
    btn.classList.toggle('is-done', msg === 'Copied');
    setTimeout(() => { btn.textContent = text; btn.classList.remove('is-done'); }, 1600);
  });
}
