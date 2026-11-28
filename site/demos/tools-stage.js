// Tab switching for the example stage on /tools/. No network, no tool code: the pictures are screenshots.
const root = document.getElementById('example');
if (root) {
  const tabs = Array.from(root.querySelectorAll('[role=tab]'));
  const guis = Array.from(root.querySelectorAll('.stage-gui'));
  const panes = Array.from(root.querySelectorAll('.stage-pane'));
  const show = (i, focus) => {
    tabs.forEach((t, n) => { t.setAttribute('aria-selected', String(n === i)); t.tabIndex = n === i ? 0 : -1; });
    guis.forEach((g) => { g.hidden = g.id !== tabs[i].dataset.gui; });
    panes.forEach((p) => { p.hidden = p.id !== tabs[i].dataset.code; });
    if (focus) tabs[i].focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(i, false));
    t.addEventListener('keydown', (e) => {
      let n = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i + tabs.length - 1) % tabs.length;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = tabs.length - 1;
      if (n !== null) { e.preventDefault(); show(n, true); }
    });
  });
  show(0, false);
}
