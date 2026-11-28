// Shared helper for the example stage: accessible tabs that swap a GUI pane and a code pane.
// Tab buttons carry data-gui and data-code (ids of the panes to show). Arrow keys, Home and End work.
export function initStage(root, onSelect) {
  const tabs = Array.from(root.querySelectorAll('[role=tab]'));
  const guiPanes = Array.from(root.querySelectorAll('.stage-gui'));
  const codePanes = Array.from(root.querySelectorAll('.stage-pane'));
  function show(i, focus) {
    tabs.forEach((t, n) => {
      t.setAttribute('aria-selected', n === i ? 'true' : 'false');
      t.tabIndex = n === i ? 0 : -1;
    });
    const g = tabs[i].dataset.gui;
    const c = tabs[i].dataset.code;
    guiPanes.forEach((p) => { p.hidden = p.id !== g; });
    codePanes.forEach((p) => { p.hidden = p.id !== c; });
    if (focus) tabs[i].focus();
    if (onSelect) onSelect(tabs[i].dataset.name || String(i), i);
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(i));
    t.addEventListener('keydown', (e) => {
      let n = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i + tabs.length - 1) % tabs.length;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = tabs.length - 1;
      if (n !== null) { e.preventDefault(); show(n, true); }
    });
  });
  show(0);
  return { show };
}

export const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const escAttr = (s) => escHtml(s).replace(/"/g, '&quot;');
