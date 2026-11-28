// DogeJS site: small progressive enhancements. The pages read fine without it.
document.querySelectorAll('.chip').forEach(function (b) {
  b.addEventListener('click', function () {
    document.querySelectorAll('.chip').forEach(function (c) { c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); });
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
