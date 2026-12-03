/* Doge on X page: touch screens have no hover, so each tool card plays its rollover once
   when it scrolls into view, and again when it is pressed. Decoration only: does nothing
   if the cards are missing or the reader prefers reduced motion. */
(function () {
  'use strict';
  try {
    var cards = document.querySelectorAll('.xf-card');
    if (!cards.length) return;
    var mq = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };
    if (mq('(prefers-reduced-motion: reduce)')) return;
    var fineHover = mq('(hover: hover) and (pointer: fine)');
    var timers = typeof WeakMap === 'function' ? new WeakMap() : null;

    function play(card) {
      if (timers && timers.get(card)) clearTimeout(timers.get(card));
      card.classList.remove('xf-play');
      void card.offsetWidth;
      card.classList.add('xf-play');
      var t = setTimeout(function () { card.classList.remove('xf-play'); }, 3200);
      if (timers) timers.set(card, t);
    }

    Array.prototype.forEach.call(cards, function (card) {
      card.addEventListener('pointerdown', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') play(card);
      }, { passive: true });
    });

    if (fineHover || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        play(en.target);
      });
    }, { threshold: 0.6 });
    Array.prototype.forEach.call(cards, function (card) { io.observe(card); });
  } catch (err) { /* decoration only */ }
})();
