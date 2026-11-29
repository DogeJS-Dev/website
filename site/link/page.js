/* /link/ is the product page; the builder is at /link/app/.
   Old links to the tool (/link/#make, /link/#demo) are sent there with the fragment and query kept. Any other fragment (the documentation anchors) stays here. */
(function () {
  var l = location, h = l.hash;
  if (h === '#make' || h === '#demo' || /[?&]demo\b/.test(l.search)) l.replace('app/' + l.search + h);
})();
