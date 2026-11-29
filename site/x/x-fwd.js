/* Old links keep working: a shared proof, tip or check link (/x/proof/#1~..., /x/tip/#1~..., /x/giveaway/#c~...) or the old
   #tool / #demo anchors open the tool at <page>/app/ with the fragment and any query intact. Runs before the page paints. */
(function () {
  var h = location.hash;
  if (/^#(1~|c~|tool$|demo$)/.test(h)) location.replace('app/' + location.search + h);
})();
