/* Everything to Doge (/swap/). Plain script, no build step, no third-party code.
   1. Pauses the hero animation when it is off-screen or the tab is hidden.
   2. Loads ChangeNOW's exchange widget only when the visitor presses "Start the swap".
   3. Opens ChangeNOW's full-screen swap window when the widget asks for it (the job of their stepper-connector.js,
      done here so no outside script runs in this page), accepting messages only from the widget's own frames.
   4. The joke wow meter. */
(function () {
  'use strict';
  var ORIGIN = 'https://changenow.io';
  var BASE = ORIGIN + '/embeds/exchange-widget/v2/';
  var SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox';
  var WAIT_MS = 15000;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (id) { return document.getElementById(id); };

  /* ---- settings ---- */
  var cfg = window.DOGEJS_SWAP_CONFIG || {};
  var linkId = typeof cfg.linkId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(cfg.linkId) ? cfg.linkId : '';
  if (cfg.linkId && !linkId) console.warn('swap: config.js linkId ignored (letters, digits, - and _ only)');

  function query(obj) {
    var p = [];
    Object.keys(obj).forEach(function (k) { p.push(encodeURIComponent(k) + '=' + encodeURIComponent(obj[k])); });
    return p.join('&');
  }
  var widgetUrl = BASE + 'widget.html?' + query({
    from: 'btc', to: 'doge', amount: '0.01', lang: 'en-US', locales: 'false',
    primaryColor: '8A5A00', backgroundColor: 'FFFFFF', darkMode: 'false',
    logo: 'true', FAQ: 'false', horizontal: 'false', link_id: linkId
  });
  var outUrl = ORIGIN + '/exchange?' + query(linkId ? { from: 'btc', to: 'doge', link_id: linkId } : { from: 'btc', to: 'doge' });

  document.querySelectorAll('[data-sw-out]').forEach(function (a) { a.href = outUrl; });
  if (linkId) document.querySelectorAll('[data-sw-earn]').forEach(function (el) { el.hidden = false; });

  /* ---- 1. hero animation: run only while seen ---- */
  var scene = $('sw-scene');
  if (scene) {
    var seen = true;
    var sync = function () { scene.classList.toggle('is-paused', !seen || document.hidden); };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { seen = es[es.length - 1].isIntersecting; sync(); }, { rootMargin: '40px' }).observe(scene);
    }
    document.addEventListener('visibilitychange', sync);
  }

  /* ---- 2. the widget, on request ---- */
  var start = $('sw-start'), prev = $('sw-prev'), live = $('sw-live'), box = $('sw-frame'), status = $('sw-status');
  var widget = null, stepper = null, modal = null, ready = false, timer = 0, lastFocus = null;

  function failed() {
    if (ready) return;
    box.classList.remove('is-waiting'); box.classList.add('is-failed');
    status.textContent = '';
    var p = document.createElement('span');
    p.textContent = 'The swap did not load here. Your browser, an extension or your network may be blocking changenow.io. You can do the same swap on their site.';
    var a = document.createElement('a');
    a.className = 'u-btn'; a.href = outUrl; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = 'Open the swap on changenow.io';
    var vh = document.createElement('span'); vh.className = 'sw-vh'; vh.textContent = ' (opens in a new tab)'; a.append(vh);
    var row = document.createElement('span'); row.style.display = 'block'; row.append(a);
    status.append(p, row);
  }
  function isReady() {
    if (ready) return;
    ready = true; clearTimeout(timer);
    box.classList.remove('is-waiting', 'is-failed');
    status.textContent = '';
  }

  if (start && box) {
    start.hidden = false; $('sw-start-note').hidden = false;
    start.addEventListener('click', function () {
      if (widget) return;
      widget = document.createElement('iframe');
      widget.id = 'iframe-widget';
      widget.title = 'ChangeNOW swap: turn your coins into Dogecoin';
      widget.setAttribute('sandbox', SANDBOX);
      widget.setAttribute('allow', 'clipboard-write');
      widget.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      widget.setAttribute('loading', 'lazy');
      widget.src = widgetUrl;
      box.classList.add('is-waiting');
      status.textContent = 'Loading the swap from changenow.io…';
      box.append(widget);
      prev.hidden = true; live.hidden = false;
      timer = setTimeout(failed, WAIT_MS);
      widget.focus({ preventScroll: true });
      live.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  /* the fields ChangeNOW's connector passes from the widget to the swap window */
  var STEP_KEYS = [
    ['fromCurrency'], ['toCurrency'], ['fromNetwork'], ['toNetwork'], ['fromAmount'], ['address', 'recipientAddress'],
    ['logo'], ['FAQ'], ['rate'], ['lang'], ['locales'], ['isCheckTx'], ['currencies_from', 'availableFromCurrencies'],
    ['currencies_to', 'availableToCurrencies'], ['mode'], ['activeTab'], ['toTheMoon'], ['primaryColor'], ['isLedger'],
    ['topUpMode'], ['topUpCurrency'], ['topUpNetwork'], ['topUpAddress'], ['topUpExtraId'], ['isReverse', 'reverse'],
    ['amountTo'], ['from'], ['to'], ['fromFiat'], ['toFiat'], ['amount'], ['amountFiat'], ['stepperDarkMode'],
    ['stepperBackgroundColor'], ['stepperFullScreen'], ['closeButtonHidden']
  ];
  function plain(v) {
    if (typeof v === 'boolean') return String(v);
    if (typeof v === 'number') return isFinite(v) ? String(v) : null;
    if (typeof v === 'string') return v && v.length <= 200 ? v : null;
    if (Array.isArray(v)) { var s = v.filter(function (x) { return typeof x === 'string' && x.length <= 40; }).join(','); return s && s.length <= 2000 ? s : null; }
    return null;
  }
  function stepperUrl(q) {
    var o = {};
    STEP_KEYS.forEach(function (k) { var v = plain(q[k[1] || k[0]]); if (v !== null) o[k[0]] = v; });
    o.link_id = linkId;
    return BASE + 'stepper.html?' + query(o);
  }
  function setInert(on) {
    Array.prototype.forEach.call(document.body.children, function (el) { if (el !== modal) el.inert = on; });
    document.documentElement.classList.toggle('sw-lock', on);
  }
  function openStepper(q) {
    if (modal || !q || typeof q !== 'object') return;
    lastFocus = document.activeElement;
    modal = document.createElement('div');
    modal.className = 'sw-modal';
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', 'Swap by ChangeNOW');
    var x = document.createElement('button');
    x.type = 'button'; x.className = 'sw-modal-x'; x.textContent = 'Close';
    x.addEventListener('click', askClose);
    stepper = document.createElement('iframe');
    stepper.id = 'iframe-stepper';
    stepper.title = 'ChangeNOW swap window';
    stepper.setAttribute('sandbox', SANDBOX);
    stepper.setAttribute('allow', 'camera; clipboard-write');
    stepper.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    stepper.src = stepperUrl(q);
    modal.append(stepper, x);
    document.body.append(modal);
    setInert(true);
    stepper.focus();
  }
  /* our own Close is a safety net; like ChangeNOW's own button it asks once, so a swap screen is not lost by one tap */
  var armed = 0;
  function askClose() {
    var x = modal && modal.querySelector('.sw-modal-x');
    if (!x) return;
    if (armed) { closeStepper(); return; }
    x.textContent = 'Close the swap window? Press again';
    armed = setTimeout(function () { armed = 0; if (x.isConnected) x.textContent = 'Close'; }, 5000);
  }
  function closeStepper() {
    if (!modal) return;
    clearTimeout(armed); armed = 0;
    setInert(false);
    modal.remove(); modal = null; stepper = null;
    var back = lastFocus && document.contains(lastFocus) ? lastFocus : widget;
    if (back) back.focus({ preventScroll: true });
  }
  document.addEventListener('keydown', function (e) { if (modal && e.key === 'Escape') askClose(); });

  window.addEventListener('message', function (e) {
    if (e.origin !== ORIGIN) return;
    var fromWidget = widget && e.source === widget.contentWindow;
    var fromStepper = stepper && e.source === stepper.contentWindow;
    if (!fromWidget && !fromStepper) return;
    var d = e.data;
    if (!d || typeof d !== 'object') return;
    if (fromWidget && (d.type === 'WIDGET_INITIALIZED' || d.type === 'WIDGET_CURRENCY_LIST')) isReady();
    if (fromWidget && d.messageText === 'Open modal') { isReady(); openStepper(d.dataQuery); }
    if (d.messageText === 'Close modal') closeStepper();
    if (d.messageText === 'Guardarian' && typeof d.redirectUrl === 'string') {
      try { var u = new URL(d.redirectUrl); if (u.protocol === 'https:') window.open(u.href, '_blank', 'noopener'); } catch (err) { /* ignore */ }
    }
  });

  /* ---- 4. the wow meter: a joke, counted in words, never in numbers ---- */
  var LEVELS = ['wow', 'much wow', 'many wow', 'so many wow', 'very lots of wow', 'such all the wow', 'all coins. wow.', 'too much wow'];
  var out = $('sw-meter-out'), fill = $('sw-meter-fill'), more = $('sw-more'), meter = $('sw-meter');
  if (out && more) {
    var lvl = 0, rolled = false, rollTimer = 0;
    var show = function (n, bump) {
      lvl = n; out.textContent = LEVELS[n];
      fill.style.width = Math.round(((n + 1) / LEVELS.length) * 100) + '%';
      if (bump && !reduce) { out.classList.remove('is-bump'); void out.offsetWidth; out.classList.add('is-bump'); }
    };
    out.setAttribute('aria-live', 'off');
    var roll = function () {
      if (rolled) return; rolled = true;
      if (reduce) { show(4, false); out.setAttribute('aria-live', 'polite'); return; }
      var n = 0;
      rollTimer = setInterval(function () {
        n += 1; show(n, true);
        if (n >= 4) { clearInterval(rollTimer); out.setAttribute('aria-live', 'polite'); }
      }, 750);
    };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { if (es[es.length - 1].isIntersecting) { roll(); io.disconnect(); } }, { threshold: 0.5 });
      io.observe(meter);
    } else roll();
    more.addEventListener('click', function () {
      rolled = true; clearInterval(rollTimer); out.setAttribute('aria-live', 'polite');
      show(lvl >= LEVELS.length - 1 ? 0 : lvl + 1, true);
    });
  }
})();
