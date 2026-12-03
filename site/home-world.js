/* "The wider Dogecoin world" on the home page: small extras for home-world.css.
   - cards pop in one after another when the list scrolls into view
   - a random Doge-speak word pops where the pointer enters a card, and a "wows so far" counter
   - Libdogecoin card tilts after the pointer
   - touch screens (no hover): each card plays its rollover once when it scrolls into view
   All decoration. Does nothing if the section is missing or the reader prefers reduced motion. */
(function () {
  'use strict';
  try {
    var root = document.getElementById('hw-world');
    if (!root) return;
    var grid = root.querySelector('.hw-grid');
    var cards = root.querySelectorAll('.hw-card');
    if (!grid || !cards.length) return;

    var mq = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };
    var reduce = mq('(prefers-reduced-motion: reduce)');
    var fineHover = mq('(hover: hover) and (pointer: fine)');
    var hasIO = 'IntersectionObserver' in window;

    var WORDS = ['wow', 'such link', 'very click', 'much doge', 'so friend', 'amaze', 'such world', 'very wow', 'much explore', 'so ecosystem', 'excite'];
    var COLORS = ['#C2187E', '#118A45', '#1666C5', '#D2381B', '#7B3FC4', '#9A5B00'];
    var pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };

    /* wow counter */
    var out = root.querySelector('.hw-wow b');
    var wows = 0;
    function wow() {
      wows += 1;
      if (!out) return;
      out.textContent = String(wows);
      if (reduce) return;
      out.classList.remove('hw-bump');
      void out.offsetWidth;
      out.classList.add('hw-bump');
    }

    /* random word where the pointer comes in */
    function pop(card, x, y) {
      if (reduce) return;
      var s = document.createElement('span');
      s.className = 'hw-pop';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = pick(WORDS);
      s.style.setProperty('--c', pick(COLORS));
      s.style.setProperty('--r', (Math.random() * 20 - 10).toFixed(1) + 'deg');
      var w = card.clientWidth;
      var left = Math.max(10, Math.min(w - 120, x - 30));
      s.style.setProperty('--x', left + 'px');
      s.style.setProperty('--y', Math.max(14, y - 34) + 'px');
      card.appendChild(s);
      var gone = function () { if (s.parentNode) s.parentNode.removeChild(s); };
      s.addEventListener('animationend', gone);
      setTimeout(gone, 1600);
    }

    Array.prototype.forEach.call(cards, function (card) {
      card.addEventListener('pointerenter', function (e) {
        if (e.pointerType !== 'mouse') return;
        wow();
        var r = card.getBoundingClientRect();
        if (!card.classList.contains('hw-c1')) pop(card, e.clientX - r.left, e.clientY - r.top);
      });
      card.addEventListener('focus', function () {
        var fv = false;
        try { fv = card.matches(':focus-visible'); } catch (err) { fv = true; }
        if (fv) wow();
      });
      card.addEventListener('touchstart', wow, { passive: true });
    });

    /* Libdogecoin: tilt after the pointer */
    if (!reduce && fineHover) {
      Array.prototype.forEach.call(root.querySelectorAll('.hw-tilt'), function (card) {
        var raf = 0;
        card.addEventListener('pointermove', function (e) {
          if (e.pointerType !== 'mouse') return;
          var r = card.getBoundingClientRect();
          var nx = (e.clientX - r.left) / r.width - 0.5;
          var ny = (e.clientY - r.top) / r.height - 0.5;
          if (raf) cancelAnimationFrame(raf);
          raf = requestAnimationFrame(function () {
            card.style.setProperty('--ry', (nx * 14).toFixed(2) + 'deg');
            card.style.setProperty('--rx', (ny * -12).toFixed(2) + 'deg');
            card.style.setProperty('--px', (nx * 18).toFixed(1) + 'px');
            card.style.setProperty('--py', (ny * 14).toFixed(1) + 'px');
          });
        });
        card.addEventListener('pointerleave', function () {
          if (raf) cancelAnimationFrame(raf);
          ['--rx', '--ry', '--px', '--py'].forEach(function (p) { card.style.removeProperty(p); });
        });
      });
    }

    if (reduce || !hasIO) return;

    /* pop-in, one card after another */
    grid.classList.add('hw-armed');
    var inObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        inObs.disconnect();
        grid.classList.add('hw-in');
        setTimeout(function () { grid.classList.add('hw-done'); }, 1700);
      });
    }, { threshold: 0.12 });
    inObs.observe(grid);

    /* touch screens: play each card once as it comes into view */
    if (!fineHover) {
      var play = function (card) {
        card.classList.remove('hw-play');
        void card.offsetWidth;
        card.classList.add('hw-play');
        wow();
        setTimeout(function () { card.classList.remove('hw-play'); }, 2800);
      };
      var playObs = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          playObs.unobserve(en.target);
          var card = en.target;
          setTimeout(function () { play(card); }, grid.classList.contains('hw-done') ? 150 : 700);
        });
      }, { threshold: 0.65 });
      Array.prototype.forEach.call(cards, function (c) { playObs.observe(c); });
    }
  } catch (e) { /* decoration only: never break the page */ }
})();
