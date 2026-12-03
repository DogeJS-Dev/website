/* Home hero: hover "boop" for each doge and coin (a jump, a megaphone blast, a poke, a Doge-speak word),
   plus a small pointer-follow parallax on desktop. Does nothing with reduced motion or without a mouse. */
(function () {
  'use strict';
  var hero = document.querySelector('.hero');
  if (!hero || !window.matchMedia) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)');

  function boop(el) {
    if (!el || el.classList.contains('is-boop')) return;
    var say = el.querySelector('.hh-say');
    var words = (el.getAttribute('data-say') || '').split('|').filter(Boolean);
    if (say && words.length) {
      var i = (parseInt(el.getAttribute('data-i') || '0', 10) || 0) % words.length;
      say.textContent = words[i];
      el.setAttribute('data-i', String(i + 1));
    }
    el.classList.add('is-boop');
    setTimeout(function () { el.classList.remove('is-boop'); }, 1350);
  }

  var parts = hero.querySelectorAll('.hh-dog, .hh-coin');
  Array.prototype.forEach.call(parts, function (el) {
    el.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'mouse') boop(el);
    });
  });

  // parallax: --mx/--my in -1..1, written at most once a frame
  var raf = 0, mx = 0, my = 0;
  function apply() {
    raf = 0;
    hero.style.setProperty('--mx', mx.toFixed(3));
    hero.style.setProperty('--my', my.toFixed(3));
  }
  hero.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' || !fine.matches || window.innerWidth < 900) return;
    var r = hero.getBoundingClientRect();
    if (!r.width || !r.height) return;
    mx = ((e.clientX - r.left) / r.width) * 2 - 1;
    my = ((e.clientY - r.top) / r.height) * 2 - 1;
    if (!raf) raf = requestAnimationFrame(apply);
  });
  hero.addEventListener('pointerleave', function () {
    mx = 0; my = 0;
    if (!raf) raf = requestAnimationFrame(apply);
  });
})();
