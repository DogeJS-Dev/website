/* Home page: "What do you want to do?" chooser (round AI2).
   Without this script every tile is a plain link (the three grouped tiles go to their main product).
   With it, a grouped tile becomes a disclosure button that opens a small list of two or three products
   right under its row. One list open at a time; Escape closes it and returns focus to its tile. */
(function () {
  var grid = document.querySelector('.hm-pick-grid');
  if (!grid) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var pairs = [];

  Array.prototype.forEach.call(grid.querySelectorAll('a.hm-pick-t[data-pick]'), function (a) {
    var panel = document.getElementById(a.getAttribute('data-pick'));
    if (!panel) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = a.className;
    while (a.firstChild) b.appendChild(a.firstChild);
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', panel.id);
    a.parentNode.replaceChild(b, a);
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', b.querySelector('strong').textContent);
    pairs.push({ b: b, p: panel });
    b.addEventListener('click', function () { toggle(b, b.getAttribute('aria-expanded') !== 'true'); });
  });

  function place(pair) {
    // point the panel's notch at the middle of its tile
    var g = pair.p.getBoundingClientRect(), t = pair.b.getBoundingClientRect();
    pair.p.style.setProperty('--x', Math.round(t.left + t.width / 2 - g.left) + 'px');
  }
  function toggle(b, open) {
    pairs.forEach(function (pair) {
      var on = open && pair.b === b;
      pair.b.setAttribute('aria-expanded', on ? 'true' : 'false');
      pair.p.hidden = !on;
      if (on) {
        place(pair);
        var r = pair.p.getBoundingClientRect();
        if (r.bottom > window.innerHeight) pair.p.scrollIntoView({ block: 'nearest', behavior: reduce.matches ? 'auto' : 'smooth' });
      }
    });
  }
  grid.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    pairs.forEach(function (pair) {
      if (pair.b.getAttribute('aria-expanded') === 'true' && (pair.b === e.target || pair.p.contains(e.target))) {
        toggle(pair.b, false); pair.b.focus(); e.preventDefault();
      }
    });
  });
  window.addEventListener('resize', function () {
    pairs.forEach(function (pair) { if (!pair.p.hidden) place(pair); });
  });
})();
