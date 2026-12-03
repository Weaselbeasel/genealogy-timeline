/* ---------- Boot ---------- */
applyLineStyles();
loadPrefs();
$('#cols').value = UI.cols;
$('#dens').value = UI.dens;
setDensity(UI.dens);
$('#btnPack').classList.toggle('on', UI.pack);
$('#btnPack').setAttribute('aria-pressed', UI.pack);
$('#btnReset').textContent = RESET_LABEL;
reindex();
renderAll();
syncView();
showInitialTree();
fitTimelineToData();
setStatus(
  (function () {
    try {
      return localStorage.getItem(KEY) ? 'Saved in this browser' : STARTS_BLANK ? 'Empty' : 'Sample data';
    } catch (e) {
      return STARTS_BLANK ? 'Empty' : 'Sample data';
    }
  })()
);
window.__gtm = {
  load: function (d) {
    loadData(d);
  },
  refresh: function () {
    drawTree();
  },
  fam: function (id) {
    return index.fam.get(id);
  },
  famDepth: function (id) {
    return index.famDepth.get(id);
  },
  famParent: function (id) {
    return index.famParent.get(id);
  },
  layout: function () {
    return lastLayout;
  },
  select: selectItem,
  toggleCOL: function (id) {
    if (collapsedIds.has(id)) collapsedIds.delete(id);
    else collapsedIds.add(id);
  },
  parOf: function (id) {
    return index.par.get(id);
  },
  tyOf: function (id) {
    return index.treeType.get(id);
  },
  S: function () {
    return state;
  },
  UI: UI,
  select: selectItem,
  act: handleAction,
  drawGantt: drawTimeline,
  drawTree: drawTree,
  layout: function () {
    return lastLayout;
  },
  fromP: fromDecimalYear,
  toP: toDecimalYear,
  spanText: dateSpanText,
  syncView: syncView,
};
