/* DogeOS teaser (/os/): small life for the decorative product mock in the hero. Made-up coins only.
   New coins slide into the list, rows light up in turn, numbers tick and trades arrive. Nothing runs with
   reduced motion, when the tab is hidden or when the mock is off screen. Without this file the mock is still complete. */
(function () {
  'use strict';
  try {
    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (mq && mq.matches) return;
    var mock = document.querySelector('.os-mock');
    var list = document.getElementById('os-rows');
    var trades = document.getElementById('os-trades');
    var price = document.getElementById('os-price');
    var chg = document.getElementById('os-chg');
    var out = document.getElementById('os-out');
    var rate = document.getElementById('os-rate');
    if (!mock || !list) return;

    var phone = window.matchMedia && window.matchMedia('(max-width: 700px)').matches;
    var visible = true, timers = [];
    var SVGNS = 'http://www.w3.org/2000/svg';
    var pool = [
      ['Floof', 'FLOOF', 'floof'], ['Stick', 'STICK', 'stick'], ['Belly Rub', 'RUB', 'rub'],
      ['Ball', 'BALL', 'ball'], ['Much Wow 2', 'WOW2', 'wow'], ['Treato Jr', 'TREATJR', 'treat'],
      ['Bork Bork', 'BORKBORK', 'bork'], ['Snooze', 'SNOOZE', 'nap']
    ];
    var poolAt = 0, hlAt = 0, wow = 0.0042, base = 0.0042;

    function el(tag, cls, text) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    }
    function icon(id) {
      var s = document.createElementNS(SVGNS, 'svg');
      s.setAttribute('viewBox', '0 0 32 32');
      var u = document.createElementNS(SVGNS, 'use');
      u.setAttribute('href', '#os-i-' + id);
      s.appendChild(u);
      return s;
    }
    function fmt(n, d) { return n.toFixed(d); }

    function newCoin() {
      var c = pool[poolAt++ % pool.length];
      var li = el('li', 'os-row is-new');
      li.appendChild(icon(c[2]));
      var nm = el('span', 'os-nm'); nm.appendChild(el('b', null, c[0])); nm.appendChild(el('small', null, c[1]));
      var px = el('span', 'os-px'); px.appendChild(el('b', 'os-mono', 'Ð 0.0001')); px.appendChild(el('small', 'up', 'new'));
      li.appendChild(nm); li.appendChild(px); li.appendChild(el('span', 'os-age os-mono', 'now'));
      var prev = list.querySelector('.is-new');
      if (prev) {
        prev.classList.remove('is-new');
        var a = prev.querySelector('.os-age'); if (a) a.textContent = '1m';
      }
      list.style.transition = 'none';
      list.style.transform = 'translateY(-48px)';
      list.insertBefore(li, list.firstChild);
      void list.offsetHeight;
      list.style.transition = 'transform .7s cubic-bezier(.2,.8,.2,1)';
      list.style.transform = 'translateY(0)';
      var rows = list.children;
      while (rows.length > 8) list.removeChild(list.lastChild);
    }

    function highlight() {
      var rows = list.children, n = Math.min(rows.length, phone ? 3 : 7);
      for (var i = 0; i < rows.length; i++) rows[i].classList.remove('is-hl');
      if (n) rows[hlAt++ % n].classList.add('is-hl');
    }

    function tick() {
      wow = Math.max(base * 0.96, Math.min(base * 1.08, wow * (1 + (Math.random() - 0.42) * 0.02)));
      if (price) price.textContent = 'Ð ' + fmt(wow, 5);
      var pct = (wow / 0.00403 - 1) * 100;
      if (chg) { chg.textContent = (pct >= 0 ? '+' : '') + fmt(pct, 1) + '%'; chg.className = pct >= 0 ? 'up' : 'dn'; }
      if (out) out.textContent = Math.round(10 / wow).toLocaleString('en-US');
      if (rate) rate.textContent = String(Math.round(1 / wow));
    }

    function trade() {
      if (!trades) return;
      var buy = Math.random() > 0.35;
      var amt = Math.round((100 + Math.random() * 2900) / 10) * 10;
      var li = el('li', 'is-new');
      li.appendChild(el('span', buy ? 'up' : 'dn', buy ? 'Swap in' : 'Swap out'));
      li.appendChild(el('span', 'os-mono', amt.toLocaleString('en-US') + ' WOW'));
      li.appendChild(el('span', 'os-mono', fmt(amt * wow, 2)));
      li.appendChild(el('span', 'os-mono', 'now'));
      var first = trades.firstElementChild;
      if (first) { var t = first.lastElementChild; if (t && t.textContent === 'now') t.textContent = '3s'; }
      trades.insertBefore(li, first);
      while (trades.children.length > 5) trades.removeChild(trades.lastChild);
    }

    function every(fn, ms) {
      timers.push(setInterval(function () {
        if (!visible || document.hidden) return;
        try { fn(); } catch (e) { /* decoration only */ }
      }, ms));
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(mock);
    }
    if (mq && mq.addEventListener) {
      mq.addEventListener('change', function (e) {
        if (e.matches) { timers.forEach(clearInterval); timers = []; }
      });
    }

    highlight();
    every(highlight, 1600);
    every(newCoin, phone ? 6000 : 4500);
    every(tick, phone ? 2400 : 1500);
    if (!phone) every(trade, 2800);
  } catch (e) { /* decoration only: never break the page */ }
})();
