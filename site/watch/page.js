/* /watch/ is the product page; the dashboard is at /watch/app/.
   Old links to the tool (/watch/#make, /watch/#demo, /watch/#a/ADDRESS) are sent there with the fragment and query kept. Any other fragment (the documentation anchors) stays here. */
(function () {
  var l = location, h = l.hash;
  if (h === '#make' || h === '#demo' || /^#a\/[A-Za-z0-9]+$/.test(h) || /[?&]demo\b/.test(l.search)) l.replace('app/' + l.search + h);
})();
