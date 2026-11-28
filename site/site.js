// DogeJS site: small progressive enhancements. The pages read fine without it.
document.querySelectorAll('.chip[data-v]').forEach(function (b) {
  b.addEventListener('click', function () {
    document.querySelectorAll('.chip[data-v]').forEach(function (c) { c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); });
    var pay = document.getElementById('demo-pay'); if (pay) pay.setAttribute('amount', b.dataset.v);
  });
});
document.querySelectorAll('.codebox, .u-code').forEach(function (box) {
  var pre = box.querySelector('pre'); var btn = box.querySelector('button');
  if (!pre || !btn) return;
  btn.addEventListener('click', function () {
    var done = function (label) { btn.textContent = label; setTimeout(function () { btn.textContent = 'Copy'; }, 1600); };
    try { navigator.clipboard.writeText(pre.textContent).then(function () { done('Copied'); }, function () { done('Select and copy'); }); }
    catch (e) { done('Select and copy'); }
  });
});

/* Site menu. Without this script the dropdowns are plain <details> and the menu button jumps to the
   footer site map. With it: click or hover to open, Escape / outside click / focus leaving to close,
   arrow keys inside the panels, and on narrow screens a full-height sheet with focus kept inside. */
(function () {
  var top = document.querySelector('header.top');
  var nav = top && top.querySelector('.mainnav');
  if (!nav) return;
  var burger = top.querySelector('.nav-burger');
  var dds = Array.prototype.slice.call(nav.querySelectorAll('.nav-dd details'));
  var narrow = window.matchMedia('(max-width: 899.98px)');
  var hover = window.matchMedia('(hover: hover) and (pointer: fine)');
  var sheet = function () { return narrow.matches; };
  var visible = function (el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); };
  var panelLinks = function (d) { return Array.prototype.slice.call(d.querySelectorAll('.nav-panel a')); };

  function setOpen(d, open) {
    d.open = open;
    d.querySelector('summary').setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open) d.byHover = false;
  }
  function closeAll(except) { dds.forEach(function (d) { if (d !== except && d.open) setOpen(d, false); }); }

  dds.forEach(function (d, i) {
    var s = d.querySelector('summary');
    var panel = d.querySelector('.nav-panel');
    panel.id = panel.id || 'nav-panel-' + i;
    s.setAttribute('aria-controls', panel.id);
    s.setAttribute('aria-expanded', d.open ? 'true' : 'false');
    s.addEventListener('click', function (e) {
      e.preventDefault();
      if (sheet()) return;
      if (d.open && d.byHover && Date.now() - d.openedAt < 600) { d.byHover = false; return; } // hover already opened it
      var open = !d.open;
      closeAll(d); setOpen(d, open); d.byHover = false;
    });
    s.addEventListener('keydown', function (e) {
      if (sheet()) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); closeAll(d); setOpen(d, true);
        var l = panelLinks(d); (e.key === 'ArrowDown' ? l[0] : l[l.length - 1]).focus();
      }
    });
    panel.addEventListener('keydown', function (e) {
      if (sheet()) return;
      var l = panelLinks(d), at = l.indexOf(document.activeElement), to = -1;
      if (e.key === 'ArrowDown') to = (at + 1) % l.length;
      else if (e.key === 'ArrowUp') to = (at - 1 + l.length) % l.length;
      else if (e.key === 'Home') to = 0;
      else if (e.key === 'End') to = l.length - 1;
      if (to > -1) { e.preventDefault(); l[to].focus(); }
    });
    var li = d.parentNode, timer;
    li.addEventListener('mouseenter', function () {
      if (!hover.matches || sheet()) return;
      clearTimeout(timer);
      timer = setTimeout(function () {
        closeAll(d);
        if (!d.open) { setOpen(d, true); d.byHover = true; d.openedAt = Date.now(); }
      }, 110);
    });
    li.addEventListener('mouseleave', function () {
      if (!hover.matches || sheet()) return;
      clearTimeout(timer);
      if (d.byHover) timer = setTimeout(function () { if (!d.contains(document.activeElement) || document.activeElement === s) setOpen(d, false); }, 260);
    });
    d.addEventListener('focusout', function (e) {
      if (sheet()) return;
      if (e.relatedTarget && !d.contains(e.relatedTarget)) setOpen(d, false);
    });
  });

  // Left and right arrows move between the top-level items.
  var tops = Array.prototype.slice.call(top.querySelectorAll('.nav-top, .nav-cta'));
  tops.forEach(function (t, i) {
    t.addEventListener('keydown', function (e) {
      if (sheet() || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      e.preventDefault();
      closeAll();
      tops[(i + (e.key === 'ArrowRight' ? 1 : tops.length - 1)) % tops.length].focus();
    });
  });

  document.addEventListener('click', function (e) {
    if (sheet()) return;
    dds.forEach(function (d) { if (d.open && !d.contains(e.target)) setOpen(d, false); });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (top.classList.contains('is-open')) { closeSheet(true); return; }
      dds.forEach(function (d) {
        if (!d.open) return;
        var had = d.contains(document.activeElement);
        setOpen(d, false);
        if (had) d.querySelector('summary').focus();
      });
    } else if (e.key === 'Tab' && top.classList.contains('is-open')) {
      var f = Array.prototype.slice.call(top.querySelectorAll('a[href], summary')).filter(function (el) { return visible(el) && el.tabIndex >= 0; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !top.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !top.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  });

  // The narrow-screen sheet.
  if (!burger) return;
  burger.setAttribute('role', 'button');
  burger.setAttribute('aria-expanded', 'false');
  function openSheet() {
    top.classList.add('is-open');
    document.documentElement.classList.add('nav-locked');
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', 'Close menu');
    dds.forEach(function (d) { setOpen(d, true); d.querySelector('summary').tabIndex = -1; });
    var first = Array.prototype.filter.call(nav.querySelectorAll('a[href]'), visible)[0]; if (first) first.focus();
  }
  function closeSheet(focusBurger) {
    if (!top.classList.contains('is-open')) return;
    top.classList.remove('is-open');
    document.documentElement.classList.remove('nav-locked');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Menu');
    dds.forEach(function (d) { setOpen(d, false); d.querySelector('summary').removeAttribute('tabindex'); });
    if (focusBurger) burger.focus();
  }
  burger.addEventListener('click', function (e) {
    e.preventDefault();
    if (top.classList.contains('is-open')) closeSheet(true); else openSheet();
  });
  burger.addEventListener('keydown', function (e) {
    if (e.key === ' ') { e.preventDefault(); burger.click(); }
  });
  nav.addEventListener('click', function (e) {
    if (sheet() && e.target.closest && e.target.closest('a[href]')) closeSheet(false);
  });
  var onChange = function () { if (!narrow.matches) closeSheet(false); };
  if (narrow.addEventListener) narrow.addEventListener('change', onChange); else narrow.addListener(onChange);
  window.addEventListener('pageshow', function (e) { if (e.persisted) closeSheet(false); });
})();
