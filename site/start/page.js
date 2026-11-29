/* /start/ is the product page; the three-step builder is at /start/app/.
   Old links to the tool (/start/#make) are sent there with the fragment and query kept. Any other fragment (the documentation anchors) stays here. */
(function () {
  var l = location, h = l.hash;
  if (h === '#make') l.replace('app/' + l.search + h);
})();
