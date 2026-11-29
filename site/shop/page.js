/* /shop/ is the product page; the till lives at /shop/app/.
   Old links (/shop/#demo, /shop/?demo) and Shop installed from /shop/ before 0.3 go straight to the till. */
(function () {
  var l = location;
  var standalone = false;
  try {
    standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  } catch (e) { /* old browser */ }
  if (l.hash === '#demo' || /[?&]demo\b/.test(l.search) || standalone) {
    l.replace('app/' + (l.hash === '#demo' || /[?&]demo\b/.test(l.search) ? '#demo' : ''));
    return;
  }
  var saved = false;
  try {
    var c = JSON.parse(localStorage.getItem('dogejs.shop.config') || 'null');
    saved = !!(c && c.address);
  } catch (e) { /* storage blocked */ }
  if (!saved) return;
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('sp-open');
    var n = document.getElementById('sp-saved');
    if (b) b.textContent = 'Open your shop';
    if (n) n.hidden = false;
  });
})();
