// /verified/ : the form that writes a list entry and opens GitHub with it, and the table of the public list.
// Nothing typed here is sent anywhere by this page: it only builds a link to GitHub that you open yourself.
(function () {
  'use strict';
  var REPO = 'https://github.com/DogeJS-Dev/verified';
  var LIVE = 'https://raw.githubusercontent.com/DogeJS-Dev/verified/main/list.json';
  var SHARED = ['x.com', 'twitter.com', 'github.com', 'youtube.com', 'twitch.tv', 'instagram.com', 'facebook.com', 'tiktok.com', 'reddit.com', 'linktr.ee', 'kick.com', 'patreon.com', 'medium.com', 'substack.com', 't.me', 'bsky.app', 'threads.net', 'linkedin.com', 'mydoge.com'];
  var ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  var $ = function (id) { return document.getElementById(id); };

  // ---- address check (base58 with checksum, main network) ----
  function decode58(text) {
    if (!/^[1-9A-HJ-NP-Za-km-z]{26,35}$/.test(text)) return null;
    var n = 0n;
    for (var i = 0; i < text.length; i++) n = n * 58n + BigInt(ALPHABET.indexOf(text[i]));
    var hex = n.toString(16);
    if (hex.length % 2) hex = '0' + hex;
    var zeros = text.length - text.replace(/^1+/, '').length;
    var bytes = new Uint8Array(zeros + hex.length / 2);
    for (var j = 0; j < hex.length / 2; j++) bytes[zeros + j] = parseInt(hex.substr(j * 2, 2), 16);
    return bytes.length === 25 ? bytes : null;
  }
  async function addressProblem(text) {
    if (!text) return 'empty';
    if (/\s/.test(text)) return 'An address has no spaces. Paste just the address.';
    var raw = decode58(text);
    if (!raw) return text.length < 34 ? 'Not finished yet. A Dogecoin address has 34 characters and starts with D.' : 'That is not a Dogecoin address. Check for a typo.';
    if (raw[0] !== 0x1e && raw[0] !== 0x16) return 'That is not a Dogecoin main-network address. They start with D.';
    var h = new Uint8Array(await crypto.subtle.digest('SHA-256', await crypto.subtle.digest('SHA-256', raw.slice(0, 21))));
    for (var i = 0; i < 4; i++) if (h[i] !== raw[21 + i]) return 'One letter is wrong. Copy the address again from your wallet.';
    return '';
  }
  function nameProblem(v) {
    if (!v) return 'empty';
    if (v.length > 40) return 'Keep it to 40 characters.';
    if (/[\u0000-\u001f\u007f<>]/.test(v)) return 'Plain text only, please.';
    if (/verified|official|✓|✔|☑|✅/i.test(v)) return 'Leave out "verified" and "official". The page adds the badge itself.';
    return '';
  }
  function parseUrl(v) {
    if (!v || /\s/.test(v) || v.length > 200) return null;
    try {
      var u = new URL(v);
      return u.protocol === 'https:' && !u.username && !u.password && u.hostname.indexOf('.') > 0 ? u : null;
    } catch (e) { return null; }
  }
  function urlProblem(v, own) {
    if (!v) return 'empty';
    var u = parseUrl(v);
    if (!u) return 'Use a full web address that starts with https://';
    var host = u.hostname.replace(/^www\./, '');
    if (own && SHARED.indexOf(host) >= 0 && u.pathname.replace(/\/+$/, '') === '') return 'Give the address of your own page on ' + host + ', for example https://' + host + '/yourname';
    return '';
  }
  function ownerLabel(v) {
    var u = parseUrl(v);
    if (!u) return '';
    var host = u.hostname.replace(/^www\./, '');
    var first = u.pathname.split('/').filter(Boolean)[0];
    return SHARED.indexOf(host) >= 0 && first ? host + '/' + first : host;
  }

  // ---- the form ----
  var form = $('vf-form');
  if (form) {
    var fields = [
      { el: $('vf-addr'), msg: $('vf-addr-m'), ok: 'Address checks out.', check: function (v) { return addressProblem(v); } },
      { el: $('vf-name'), msg: $('vf-name-m'), ok: 'Looks good.', check: function (v) { return Promise.resolve(nameProblem(v)); } },
      { el: $('vf-url'), msg: $('vf-url-m'), ok: '', check: function (v) { return Promise.resolve(urlProblem(v, true)); } },
      { el: $('vf-proof'), msg: $('vf-proof-m'), ok: 'We will look for your address on this page.', check: function (v) { return Promise.resolve(urlProblem(v, false)); } },
    ];
    fields.forEach(function (f) { f.help = f.msg.textContent; });
    var go = $('vf-go'), state = $('vf-state'), file = $('vf-file'), json = $('vf-json'), path = $('vf-path');
    var run = 0;
    var today = function () {
      var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    };
    var update = async function () {
      var mine = ++run;
      var vals = fields.map(function (f) { return f.el.value.trim(); });
      var problems = await Promise.all(fields.map(function (f, i) { return f.check(vals[i]); }));
      if (mine !== run) return;
      var allOk = true;
      fields.forEach(function (f, i) {
        var p = problems[i], box = f.el.closest('.vf-field');
        box.classList.toggle('is-ok', p === '');
        box.classList.toggle('is-bad', p !== '' && p !== 'empty');
        f.msg.textContent = p === '' ? (i === 2 ? 'The badge will show: ' + ownerLabel(vals[2]) : f.ok) : p === 'empty' ? f.help : p;
        f.el.setAttribute('aria-invalid', String(p !== '' && p !== 'empty'));
        if (p !== '') allOk = false;
      });
      if (!allOk) {
        go.setAttribute('aria-disabled', 'true');
        go.setAttribute('href', '#add');
        go.setAttribute('tabindex', '-1');
        state.textContent = 'Fill in the four boxes to continue.';
        file.hidden = true;
        return;
      }
      var entry = { address: vals[0], name: vals[1], url: vals[2], proof: vals[3], added: today() };
      var text = JSON.stringify(entry, null, 2) + '\n';
      var name = 'entries/' + entry.address + '.json';
      json.textContent = text;
      path.textContent = name;
      file.hidden = false;
      go.setAttribute('href', REPO + '/new/main?filename=' + encodeURIComponent(name) + '&value=' + encodeURIComponent(text));
      go.setAttribute('aria-disabled', 'false');
      go.removeAttribute('tabindex');
      state.textContent = 'Ready. GitHub opens in a new tab with your file filled in.';
    };
    fields.forEach(function (f) { f.el.addEventListener('input', update); });
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    go.addEventListener('click', function (e) { if (go.getAttribute('aria-disabled') === 'true') e.preventDefault(); });
    $('vf-copy').addEventListener('click', function () {
      var b = $('vf-copy');
      navigator.clipboard.writeText(json.textContent).then(function () { b.textContent = 'Copied'; }, function () { b.textContent = 'Select and copy'; });
      setTimeout(function () { b.textContent = 'Copy'; }, 1600);
    });
    update();
  }

  // ---- the table: GitHub's list when it answers, else the copy next to this page ----
  var rows = $('vf-rows');
  function getList(url) {
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 4000);
    return fetch(url, { signal: ctl.signal }).then(function (r) { return r.ok ? r.json() : null; }).then(function (v) {
      return v && v.version === 1 && Array.isArray(v.entries) ? v.entries : null;
    }).catch(function () { return null; }).finally(function () { clearTimeout(timer); });
  }
  function cell(child) { var td = document.createElement('td'); td.append(child); return td; }
  function link(href, text) { var a = document.createElement('a'); a.href = href; a.textContent = text; a.rel = 'noopener noreferrer'; return a; }
  if (rows) {
    Promise.all([getList(LIVE), getList('list.json')]).then(function (r) {
      var list = r[0] || r[1];
      if (!list) return; // keep the rows written in the page
      var good = [];
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (!e || typeof e.address !== 'string' || !decode58(e.address) || typeof e.name !== 'string' || e.name.length > 40 || !parseUrl(e.url) || !parseUrl(e.proof) || !/^\d{4}-\d{2}-\d{2}$/.test(e.added)) continue;
        good.push(e);
      }
      if (!good.length) return;
      good.sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; });
      rows.textContent = '';
      good.forEach(function (e) {
        var tr = document.createElement('tr');
        var code = document.createElement('code');
        code.textContent = e.address;
        var when = document.createElement('span');
        when.append(e.added + ' (', link(e.proof, 'proof'), ')');
        tr.append(cell(e.name), cell(link(e.url, ownerLabel(e.url))), cell(code), cell(when));
        rows.append(tr);
      });
    });
  }
})();
